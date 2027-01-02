-- 0436_acc_pnl: «المحاسب الذكي» بيبقى محاسب بجد — قائمة أرباح وخسائر حقيقية (P&L)، سبب الربح/الخسارة
-- على مستوى الأوردر وعلى مستوى المنتج، ومراجعة يومية بتقول اللي ناقص واللي غلط (Safwat 30 Dec — «عايزه محاسب بجد:
-- يفهم إحنا كسبانين ولا خسرانين وليه، يتابع كل حاجة ويراجعها»; docs/superpowers/plans/2026-12-30-accountant-pnl.md).
--
-- Decision 1 — the shape of the money: Ibtekr is a marketplace. What comes in is its own cut of a line (the site's rate on
--   the line, else the maker's agreement on the order's day, + the line's fee) and the shipping the customer paid. What goes
--   out is the shipping Ibtekr bears (the carrier's real fee, from order_tracking_money), the pickup fees, a returned
--   shipment's fees, a lost or damaged piece in the warehouse (acc_bad_debts), the ads, the subscriptions, the salaries and
--   the rest of acc_expenses. A maker's goods are not Ibtekr's cost: they are his, and his money is dokan_balances /
--   acc_vendor_moves, not here. The warehouse's own cost (inv_lots.cost) counts only for a piece of «ملك ابتكر».
--   Why: every other reading double-counts the maker's money as a cost and shows a loss that never happened.
-- Decision 2 — which orders: «مكتملة» by the day it moved to completed (sales_orders_base, the same definition as
--   accounts_sales — 0193/0244), and «مرتجع» by the day it came back. The revenue of the period is the completed group
--   only, the same as the accounts page's income. A line cancelled inside a live order is not revenue (0184).
-- Decision 3 — one cost per order, never two: the shipping Ibtekr bears is read from order_tracking_money (bearer
--   'ibtekr'), and the «شحن» rows of acc_expenses are LEFT OUT of the period's expenses (they are the same money written a
--   second time by tracking_money_set — 0238). Bosta's own fees (0279) are only in order_tracking_money, never in
--   acc_expenses, so reading expenses alone loses them. The review says both numbers side by side.
-- Decision 4 — the ads: the period's cost is the «الإعلانات» rows of acc_expenses (the sheet's numbers, which are Meta's —
--   accounts.md), and the campaign split is mkt_ad_stats' own daily spend with each order's utm_campaign (0052). The review
--   says when the two disagree by more than 5%.
--   (0052 keeps each pound twice, the campaign's row and its ads' rows: every read here takes level = 'campaign'.)
-- Decision 5 — what is not recorded is said, not guessed: no payment-gateway fee exists anywhere in the system, a product's
--   own cost exists only for a piece that entered the warehouse, and a completed order can have no shipping cost recorded.
--   `missing` carries each of them with its count so the assistant says «مش مسجل» instead of inventing a number.
-- Decision 6 — who reads it: accounts.view <> N (like every accounts read). The salaries line is null for accounts.view = P
--   (the ledger's own rule, 0019); a maker's rate is only computed for is_admin or sensitive.commission = F, and a share
--   whose rate is hidden is null rather than zero (the vendors page's rule).
--   p_salaries = false leaves the salaries out for everyone: what goes to an outside model never carries them (the share card's
--   «ممنوع يخرج أبدًا»), so ai-content asks with false and the answer says «قبل المرتبات».
-- Decision 7 — light: one call computes the whole statement in one statement over the period asked; nothing is stored, no
--   cron, no table, no per-message loop. The assistant's own chat asks for the last 30 days in the same call it already makes.
--
-- Re-runnable: create or replace only, no table, no column, no drop, no delete. Depends on 0007, 0011, 0019, 0193, 0238,
-- 0244, 0245, 0279, 0154, 0052.

-- ---------------------------------------------------------------- the statement

create or replace function public.accounts_pnl(p_from date, p_to date, p_salaries boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F'; -- decision 6
  v_ads boolean := public.is_admin() or coalesce(public.has_perm('marketing.view'), 'N') <> 'N'; -- the campaigns are the marketing page's (0052)
  v_sal boolean := coalesce(p_salaries, true) and coalesce(public.has_perm('accounts.view'), 'N') = 'F';                                -- decision 6
  v_out jsonb;
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700 then
    raise exception 'the range is from <= to, at most ten years' using errcode = '22023';
  end if;

  with sel as ( -- the period's orders: completed, and shipped-then-returned (decision 2)
    select b.id, b.placed_on, b.changed_on,
           case when b.grp = 'completed' then 'done' else 'back' end as kind
    from public.sales_orders_base() b
    where b.grp in ('completed', 'refunded') and b.changed_on between p_from and p_to
  ), o as ( -- one row per order with the money the customer paid and the shipping Ibtekr bore (decision 3)
    select s.id, s.kind, s.placed_on, s.changed_on, x.number, x.status, x.payment_method,
           coalesce(case when (x.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'shipping_total')::numeric else 0 end, 0) as ship_collected,
           coalesce(case when (x.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'discount_total')::numeric else 0 end, 0) as discount,
           x.utm_campaign, x.utm_source, x.ad_platform,
           coalesce((select sum(m.cost) from public.order_tracking_money m where m.order_id = s.id and m.bearer = 'ibtekr'), 0) as ship_cost,
           exists (select 1 from public.order_tracking_money m where m.order_id = s.id) as ship_recorded
    from sel s join public.orders x on x.id = s.id
  ), l as ( -- the live lines of the completed orders (a cancelled line is not revenue — 0184)
    select o.id, i.product_id, i.vendor_id, i.name, coalesce(i.qty_set, i.qty) as qty,
           coalesce(i.special_total, i.total) as value, -- 0245: a special request's price
           coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= o.placed_on order by r.since desc, r.id desc limit 1) end,
                    0) as rate,
           coalesce(i.commission_fee, 0) as fee
    from o join public.order_items i on i.order_id = o.id and not i.removed
    where o.kind = 'done' and i.status is distinct from 'ملغي'
  ), ln as (
    select l.*, round(l.value * l.rate / 100 + l.fee, 2) as share from l
  ), ov as ( -- each completed order's own sales, for splitting its shipping over its lines
    select ln.id, sum(ln.value) as sales from ln group by ln.id
  ), os as (
    select ln.id, sum(ln.value) as sales, sum(ln.share) as share from ln group by ln.id
  ), exp as ( -- the period's expenses by type, voided and recovered left out (0019 / 0250)
    select e.category, round(sum(case when e.direction = 'deposit' then -e.amount else e.amount end), 2) as amount,
           count(*) as n
    from public.acc_expenses e
    where e.voided_at is null and e.recovered_at is null and e.on_date between p_from and p_to
    group by e.category
  ), ads_day as ( -- Meta's own daily spend (decision 4)
    select coalesce(sum(s.spend), 0) as spend from public.mkt_ad_stats s where v_ads and s.level = 'campaign' and s.day between p_from and p_to
  ), spend as (
    select s.campaign_id as cid, round(sum(s.spend), 2) as spend
    from public.mkt_ad_stats s where v_ads and s.level = 'campaign' and s.day between p_from and p_to group by s.campaign_id
  ), camp as ( -- the completed orders of each campaign by their utm_campaign
    select o.utm_campaign as cid, count(distinct o.id) as orders,
           round(coalesce(sum(os.sales), 0), 2) as sales, round(coalesce(sum(os.share), 0), 2) as share
    from o join os on os.id = o.id
    where o.kind = 'done' and coalesce(o.utm_campaign, '') <> '' and v_ads
    group by o.utm_campaign
  ), mk as (
    select ln.vendor_id as id, count(distinct ln.id) as orders,
           round(sum(ln.value), 2) as sales, round(sum(ln.share), 2) as share,
           round(sum(coalesce(o.ship_cost, 0) * case when ov.sales > 0 then ln.value / ov.sales else 0 end), 2) as ship
    from ln join o on o.id = ln.id join ov on ov.id = ln.id
    group by ln.vendor_id
  ), pr as (
    select ln.product_id as id, max(ln.name) as name, sum(ln.qty) as qty,
           round(sum(ln.value), 2) as sales, round(sum(ln.share), 2) as share,
           round(sum(coalesce(o.ship_cost, 0) * case when ov.sales > 0 then ln.value / ov.sales else 0 end), 2) as ship
    from ln join o on o.id = ln.id join ov on ov.id = ln.id
    group by ln.product_id
  ), tot as (
    select
      (select count(*) from o where kind = 'done') as done_orders,
      (select count(*) from o where kind = 'back') as back_orders,
      (select coalesce(sum(ship_collected), 0) from o where kind = 'done') as ship_collected,
      (select coalesce(sum(discount), 0) from o where kind = 'done') as discount,
      (select coalesce(sum(ship_cost), 0) from o where kind = 'done') as ship_done,
      (select coalesce(sum(ship_cost), 0) from o where kind = 'back') as ship_back,
      (select count(*) from o where kind = 'done' and not ship_recorded) as no_ship_cost,
      (select count(*) from o where kind = 'done' and coalesce(payment_method, '') <> 'cod') as prepaid,
      (select coalesce(sum(amount), 0) from public.acc_bad_debts where on_date between p_from and p_to) as bad_debts,
      (select coalesce(sum(amount), 0) from public.bosta_pickup_fees where day between p_from and p_to) as pickup,
      (select coalesce(sum(amount), 0) from exp where category = 'الإعلانات') as exp_ads,
      (select coalesce(sum(amount), 0) from exp where category = 'الاشتراكات') as exp_subs,
      (select coalesce(sum(amount), 0) from exp where category = 'المصروفات') as exp_other,
      (select coalesce(sum(amount), 0) from exp where category = 'شحن') as exp_ship,
      (select coalesce(sum(amount), 0) from exp where category = 'المرتبات') as exp_sal,
      (select coalesce(sum(amount), 0) from exp where category not in ('الإعلانات', 'الاشتراكات', 'المصروفات', 'شحن', 'المرتبات')) as exp_more,
      (select spend from ads_day) as ads_day,
      (select coalesce(sum(m.cost), 0) from public.order_tracking_money m join public.acc_expenses e on e.id = m.expense_id
        where e.on_date between p_from and p_to) as ship_with_expense,
      (select coalesce(sum(share), 0) from os) as share,
      (select coalesce(sum(sales), 0) from os) as sales,
      (select count(*) from ln where rate = 0 and fee = 0) as no_commission_lines
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'basis', jsonb_build_object(
      'group', 'completed',
      'day', 'changed_on',
      'note', 'الإيراد من الأوردرات اللي اتحوّلت لمكتمل جوه الفترة (نفس تعريف accounts_sales)، والمرتجع اللي رجع جوه الفترة تكلفته لوحدها. الشحن اللي على ابتكر من order_tracking_money، ومصروف «شحن» في المصروفات متشالش عشان مايتحسبش مرتين.'
    ),
    'revenue', jsonb_build_object(
      'orders', (select done_orders from tot),
      'sales', round((select sales from tot), 2),
      'commission', round((select coalesce(sum(ln.value * ln.rate / 100), 0) from ln), 2),
      'fees', round((select coalesce(sum(ln.fee), 0) from ln), 2),
      'ibtekrShare', round((select share from tot), 2),
      'shippingCollected', round((select ship_collected from tot), 2),
      'discounts', round((select discount from tot), 2),
      'takePct', case when (select sales from tot) > 0 then round((select share from tot) / (select sales from tot) * 100, 2) else null end
    ),
    'costs', jsonb_build_object(
      'shippingBorne', round((select ship_done from tot), 2),
      'returnsShipping', round((select ship_back from tot), 2),
      'pickup', round((select pickup from tot), 2),
      'badDebts', round((select bad_debts from tot), 2),
      'ads', round((select exp_ads from tot), 2),
      'subscriptions', round((select exp_subs from tot), 2),
      'salaries', case when v_sal then round((select exp_sal from tot), 2) else null end,
      'other', round((select exp_other + (select exp_more from tot)), 2),
      'total', round((select ship_done + ship_back + pickup + bad_debts + exp_ads + exp_subs + exp_other + exp_more from tot)
                     + case when v_sal then (select exp_sal from tot) else 0 end, 2)
    ),
    'contribution', round((select share + ship_collected - discount - ship_done from tot), 2),
    'net', round((select share + ship_collected - discount - ship_done - ship_back - pickup - bad_debts - exp_ads - exp_subs - exp_other - exp_more from tot)
                 - case when v_sal then (select exp_sal from tot) else 0 end, 2),
    'marginPct', case when (select sales from tot) > 0
                      then round(((select share + ship_collected - discount - ship_done - ship_back - pickup - bad_debts - exp_ads - exp_subs - exp_other - exp_more from tot)
                                  - case when v_sal then (select exp_sal from tot) else 0 end) / (select sales from tot) * 100, 2)
                      else null end,
    'byMaker', coalesce((select jsonb_agg(jsonb_build_object(
                 'vendor', coalesce(v.name, '—'), 'orders', m.orders, 'sales', m.sales, 'share', m.share, 'shipping', m.ship,
                 'contribution', round(m.share - m.ship, 2)) order by m.share desc)
               from mk m left join public.vendors v on v.id = m.id), '[]'::jsonb),
    'byProduct', coalesce((select jsonb_agg(jsonb_build_object(
                 'product', p.id, 'name', left(p.name, 120), 'qty', p.qty, 'sales', p.sales, 'share', p.share, 'shipping', p.ship,
                 'contribution', round(p.share - p.ship, 2)) order by (p.share - p.ship) asc)
               from pr p), '[]'::jsonb),
    'byCampaign', coalesce((select jsonb_agg(jsonb_build_object(
                 'campaign', c.cid, 'name', coalesce(o2.name, c.cid), 'spend', coalesce(s.spend, 0), 'orders', c.orders,
                 'sales', c.sales, 'share', c.share,
                 'roas', case when coalesce(s.spend, 0) > 0 then round(c.share / s.spend, 2) else null end,
                 'cpa', case when c.orders > 0 and coalesce(s.spend, 0) > 0 then round(s.spend / c.orders, 2) else null end) order by coalesce(s.spend, 0) desc)
               from camp c left join spend s on s.cid = c.cid left join public.mkt_ad_objects o2 on o2.platform = 'meta' and o2.kind = 'campaign' and o2.id = c.cid), '[]'::jsonb),
    'returns', jsonb_build_object(
      'orders', (select back_orders from tot),
      'shipping', round((select ship_back from tot), 2),
      'note', 'الأوردر اللي رجع جوه الفترة: تكلفة شحنة الرجوع لوحدها. مبيعاته مش في إيراد الفترة (هو مرتجع مش مكتمل).'
    ),
    'missing', (
      select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object('key', 'payment_fees', 'count', (select prepaid from tot),
               'text', 'مصاريف بوابات الدفع مش مسجلة في أي جدول — الأوردر المدفوع قبل الشحن مش عليه رسوم') as x
        where (select prepaid from tot) > 0
        union all
        select jsonb_build_object('key', 'shipping_cost', 'count', (select no_ship_cost from tot),
               'text', 'أوردر مكتمل من غير تكلفة شحن مسجلة — الشحن بتاعه مش في الحساب') as x
        where (select no_ship_cost from tot) > 0
        union all
        select jsonb_build_object('key', 'product_cost', 'count', 0,
               'text', 'تكلفة المنتج مش عندنا: بضاعة المبتكر مش تكلفة على ابتكر، وتكلفة القطعة موجودة بس في المخزن (inv_lots.cost)') as x
        union all
        select jsonb_build_object('key', 'ads_split', 'count', (select count(*) from public.mkt_ad_stats where v_ads and level = 'campaign' and day between p_from and p_to),
               'text', 'صرف ميتا اليومي ' || round((select ads_day from tot), 2) || ' ج.م، ومصروف الإعلانات في الحسابات ' || round((select exp_ads from tot), 2) || ' ج.م') as x
        where v_ads and ((select ads_day from tot) > 0 or (select exp_ads from tot) > 0)
        union all
        select jsonb_build_object('key', 'ads_hidden', 'count', 1,
               'text', 'أرقام الكامبينات مستخبية عنك: محتاجة صلاحية «التسويق». مصروف الإعلانات اللي فوق من الحسابات') as x
        where not v_ads
        union all
        select jsonb_build_object('key', 'rates_hidden', 'count', 1,
               'text', 'نسب العمولة مستخبية عنك: أي سطر نسبته من اتفاق المبتكر محسوب صفر، فحصة ابتكر والصافي أقل من الحقيقي') as x
        where not v_rates
        union all
        select jsonb_build_object('key', 'salaries', 'count', 1,
               'text', 'المرتبات مش داخلة في التكلفة ولا في الصافي هنا — الصافي ده قبل المرتبات') as x
        where not v_sal
      ) q
    ),
    'checks', jsonb_build_object(
      'noCommissionLines', (select no_commission_lines from tot),
      'shippingInExpenses', round((select exp_ship from tot), 2),
      'shippingWithExpense', round((select ship_with_expense from tot), 2),
      'adsDaily', case when v_ads then round((select ads_day from tot), 2) end,
      'salariesHidden', not v_sal
    )
  ) into v_out
  from tot;
  return v_out;
end $$;
revoke execute on function public.accounts_pnl(date, date, boolean) from public, anon;
grant execute on function public.accounts_pnl(date, date, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- one order, and why

create or replace function public.accounts_order_pnl(p_order bigint)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F';
  v_out jsonb;
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' then -- an order's own lines, city and return reason are the orders page's
    raise exception 'orders.view is needed' using errcode = '42501';
  end if;
  if p_order is null then raise exception 'invalid: order' using errcode = '22023'; end if;
  with x as (
    select o.*,
           case when o.status = 'مكتمل' then 'completed'
                when o.status = 'استرجاع' or (o.status = 'ملغي' and o.came_back) then 'refunded'
                when o.status = 'ملغي' then 'cancelled'
                when o.status = 'فشل' then 'failed'
                when o.status in ('جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن') then 'in_progress'
                when o.status = 'معلّق' then 'on_hold' end as grp,
           (o.placed_at at time zone 'Africa/Cairo')::date as placed_on
    from public.orders o
    where o.id = p_order and o.deleted_at is null
  ), l as (
    select i.id, i.product_id, i.vendor_id, i.name, coalesce(i.qty_set, i.qty) as qty,
           coalesce(i.special_total, i.total) as value,
           coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= x.placed_on order by r.since desc, r.id desc limit 1) end,
                    0) as rate,
           coalesce(i.commission_fee, 0) as fee, i.status
    from x join public.order_items i on i.order_id = x.id and not i.removed
  ), ln as (
    select l.*, round(l.value * l.rate / 100 + l.fee, 2) as share from l where l.status is distinct from 'ملغي'
  ), m as (
    select coalesce(sum(t.cost), 0) as cost, coalesce(sum(t.collected), 0) as collected,
           count(*) as n, bool_or(t.bearer = 'ibtekr') as borne
    from public.order_tracking_money t where t.order_id = p_order
  ), r as (
    select count(*) as n, min(kind) as kind, min(reason) as reason
    from public.returns where order_id = p_order
  ), money as (
    select coalesce(sum(ln.value), 0) as sales, coalesce(sum(ln.share), 0) as share
    from ln
  )
  select jsonb_build_object(
    'order', jsonb_build_object(
      'id', x.id, 'number', x.number, 'status', x.status, 'group', x.grp,
      'placed', x.placed_on, 'changed', null, 'payment', coalesce(nullif(x.payment_title, ''), x.payment_method),
      'city', x.customer_city, 'utm', nullif(x.utm_campaign, '')
    ),
    'revenue', jsonb_build_object(
      'sales', round((select sales from money), 2),
      'ibtekrShare', round((select share from money), 2),
      'shippingCollected', coalesce(case when (x.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'shipping_total')::numeric else 0 end, 0),
      'discount', coalesce(case when (x.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'discount_total')::numeric else 0 end, 0)
    ),
    'costs', jsonb_build_object(
      'shippingBorne', round((select cost from m), 2),
      'shippingRecorded', (select n from m) > 0,
      'collectedByCarrier', round((select collected from m), 2)
    ),
    'contribution', round((select share from money)
                          + coalesce(case when (x.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'shipping_total')::numeric else 0 end, 0)
                          - coalesce(case when (x.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'discount_total')::numeric else 0 end, 0)
                          - (select cost from m), 2),
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
                 'product', ln.product_id, 'name', left(ln.name, 120), 'qty', ln.qty, 'value', ln.value,
                 'rate', case when v_rates then ln.rate end, 'share', case when v_rates then ln.share end) order by ln.value desc) from ln), '[]'::jsonb),
    'returns', jsonb_build_object('count', (select n from r), 'kind', (select kind from r), 'reason', (select reason from r)),
    'why', (
      select coalesce(jsonb_agg(y), '[]'::jsonb) from lateral (
        select jsonb_build_object('tag', 'no_commission', 'amount', 0,
               'text', 'الأوردر مفيهوش عمولة على أي سطر — إيراد ابتكر منه صفر') as y
        where v_rates and (select share from money) = 0
        union all
        select jsonb_build_object('tag', 'shipping_over', 'amount', round((select cost from m) - coalesce(case when (x.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'shipping_total')::numeric else 0 end, 0), 2),
               'text', 'الشحن اللي ابتكر دفعته أكتر من اللي العميل دفعها') as y
        where (select cost from m) > coalesce(case when (x.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'shipping_total')::numeric else 0 end, 0)
        union all
        select jsonb_build_object('tag', 'discount', 'amount', coalesce(case when (x.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'discount_total')::numeric else 0 end, 0),
               'text', 'خصم على الأوردر — اللي غطّاه ابتكر') as y
        where coalesce(case when (x.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'discount_total')::numeric else 0 end, 0) > 0
        union all
        select jsonb_build_object('tag', 'no_shipping_cost', 'amount', 0,
               'text', 'مفيش تكلفة شحن مسجلة على الأوردر — الناقص مش في الحساب') as y
        where (select n from m) = 0
        union all
        select jsonb_build_object('tag', 'returned', 'amount', 0,
               'text', 'الأوردر رجع — شحنة الرجوع تكلفة على ابتكر') as y
        where (select n from r) > 0 or x.grp = 'refunded'
      ) q
    )
  ) into v_out
  from x;
  return v_out;
end $$;
revoke execute on function public.accounts_order_pnl(bigint) from public, anon;
grant execute on function public.accounts_order_pnl(bigint) to authenticated, service_role;

-- ---------------------------------------------------------------- the daily review

create or replace function public.accounts_review(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F'; -- decision 6
  v_ads boolean := public.is_admin() or coalesce(public.has_perm('marketing.view'), 'N') <> 'N'; -- the campaigns are the marketing page's (0052)
  v_out jsonb;
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'the range is from <= to, at most 400 days' using errcode = '22023';
  end if;
  with b as (
    select * from public.sales_orders_base()
  ), done as (
    select b.id, b.placed_on from b where b.grp = 'completed' and b.changed_on between p_from and p_to
  ), back as (
    select b.id from b where b.grp = 'refunded' and b.changed_on between p_from and p_to
  ), l as (
    select i.order_id, coalesce(i.special_total, i.total) as value,
           coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= d.placed_on order by r.since desc, r.id desc limit 1) end,
                    0) as rate,
           coalesce(i.commission_fee, 0) as fee
    from public.order_items i join done d on d.id = i.order_id
    where not i.removed and i.status is distinct from 'ملغي'
  ), per as (
    select d.id, d.placed_on,
           coalesce((select sum(x.value) from l x where x.order_id = d.id), 0) as sales,
           coalesce((select sum(round(x.value * x.rate / 100 + x.fee, 2)) from l x where x.order_id = d.id), 0) as share,
           coalesce((select sum(m.cost) from public.order_tracking_money m where m.order_id = d.id and m.bearer = 'ibtekr'), 0) as cost,
           exists (select 1 from public.order_tracking_money m where m.order_id = d.id) as recorded,
           coalesce((select case when (o.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (o.raw ->> 'shipping_total')::numeric else 0 end from public.orders o where o.id = d.id), 0) as ship_in,
           coalesce((select case when (o.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (o.raw ->> 'discount_total')::numeric else 0 end from public.orders o where o.id = d.id), 0) as discount
    from done d
  ), ship_exp as (
    select coalesce(sum(e.amount), 0) as amount from public.acc_expenses e
    where e.voided_at is null and e.recovered_at is null and e.category = 'شحن' and e.on_date between p_from and p_to
  ), ship_money as (
    select coalesce(sum(m.cost), 0) as amount from public.order_tracking_money m
    join public.acc_expenses e on e.id = m.expense_id and e.on_date between p_from and p_to
  ), ads_exp as (
    select coalesce(sum(case when e.direction = 'deposit' then -e.amount else e.amount end), 0) as amount from public.acc_expenses e
    where e.voided_at is null and e.recovered_at is null and e.category = 'الإعلانات' and e.on_date between p_from and p_to
  ), ads_day as (
    select coalesce(sum(s.spend), 0) as amount from public.mkt_ad_stats s where v_ads and s.level = 'campaign' and s.day between p_from and p_to
  ), no_acct as (
    select count(*) as n from public.acc_expenses e
    where e.voided_at is null and e.recovered_at is null and e.on_date between p_from and p_to and e.account is null
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'checks', jsonb_build_array(
      jsonb_build_object('key', 'no_shipping_cost', 'title', 'أوردر مكتمل من غير تكلفة شحن',
        'count', (select count(*) from per where not recorded),
        'amount', null,
        'rows', coalesce((select jsonb_agg(jsonb_build_object('order', p.id) order by p.id) from (select id from per where not recorded order by id limit 5) p), '[]'::jsonb)),
      jsonb_build_object('key', 'no_commission', 'title', 'أوردر مكتمل من غير أي عمولة (إيراد ابتكر منه صفر)',
        'count', case when v_rates then (select count(*) from per where share = 0) end,
        'amount', 0,
        'rows', coalesce((select jsonb_agg(jsonb_build_object('order', p.id, 'sales', round(p.sales, 2)) order by p.id) from (select id, sales from per where v_rates and share = 0 order by id limit 5) p), '[]'::jsonb)),
      jsonb_build_object('key', 'negative', 'title', 'أوردر مساهمة سالبة (الشحن والخصم أكتر من حصتها)',
        'count', case when v_rates then (select count(*) from per where (share + ship_in - discount - cost) < 0) end,
        'amount', round(coalesce((select sum(share + ship_in - discount - cost) from per where v_rates and (share + ship_in - discount - cost) < 0), 0), 2),
        'rows', coalesce((select jsonb_agg(jsonb_build_object('order', p.id, 'contribution', round(p.share + p.ship_in - p.discount - p.cost, 2)) order by p.contribution) from (select id, share, ship_in, discount, cost, (share + ship_in - discount - cost) as contribution from per where v_rates and (share + ship_in - discount - cost) < 0 order by (share + ship_in - discount - cost) limit 5) p), '[]'::jsonb)),
      jsonb_build_object('key', 'return_no_cost', 'title', 'أوردر رجع من غير تكلفة رجوع مسجلة',
        'count', (select count(*) from back k where not exists (select 1 from public.order_tracking_money m where m.order_id = k.id)),
        'amount', null,
        'rows', coalesce((select jsonb_agg(jsonb_build_object('order', k.id)) from (select id from back order by id limit 5) k), '[]'::jsonb)),
      jsonb_build_object('key', 'shipping_double', 'title', 'مصروف «شحن» ومصروف الشحن المسجل على الأوردرات (لازم يكونوا نفس الرقم)',
        'count', case when round((select amount from ship_exp), 2) = round((select amount from ship_money), 2) then 0 else 1 end,
        'amount', round((select amount from ship_exp) - (select amount from ship_money), 2),
        'rows', '[]'::jsonb),
      jsonb_build_object('key', 'ads_gap', 'title', 'مصروف الإعلانات في الحسابات مقابل صرف ميتا اليومي',
        'count', case when not v_ads then null when (select amount from ads_day) > 0 and abs((select amount from ads_exp) - (select amount from ads_day)) > 0.05 * (select amount from ads_day) then 1 else 0 end,
        'amount', case when v_ads then round((select amount from ads_exp) - (select amount from ads_day), 2) end,
        'rows', '[]'::jsonb),
      jsonb_build_object('key', 'expense_no_account', 'title', 'مصروف من غير حساب (مش عارفين اتصرف منين)',
        'count', (select n from no_acct),
        'amount', null,
        'rows', '[]'::jsonb)
    ),
    'note', 'المراجعة دي أرقام فترة مش قيود محاسبية: كل بند بيعدّ اللي النظام شايفه، واللي مش مسجل بيقول عليه.'
  ) into v_out;
  return v_out;
end $$;
revoke execute on function public.accounts_review(date, date) from public, anon;
grant execute on function public.accounts_review(date, date) to authenticated, service_role;
