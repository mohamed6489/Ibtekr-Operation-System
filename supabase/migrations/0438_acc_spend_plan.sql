-- 0438_acc_spend_plan: «خطة الصرف» — المحاسب يبني خطة الفترة الجاية من أرقامه الحقيقية (Safwat 1 Jan — «يقدر يجاوبني لما أقول
-- له إحنا بنكسب ولا لأ وقدامنا إيه، ويساعدني في إن إحنا نبني مع بعض الخطة المالية الجاية: هنعمل إيه وهنصرف قد إيه أو محتاجين
-- نصرف قد إيه»; docs/superpowers/plans/2027-01-01-accountant-spend-plan.md). Uses 0436 (accounts_pnl), 0238 (tracking_cairo_today),
-- 0203 / 0209 (acc_subscriptions).
--
-- Decision 1 — the plan never reads the money by itself: the asked period and each of the three complete months before it are
--   public.accounts_pnl (0436) — the one statement of truth (accounts.md: any new money read goes through accounts_pnl). An
--   expense line is broken down by its own category from acc_expenses, the same rows and the same filters the statement uses
--   (voided / recovered out, a deposit is a minus). «شحن» is never a line of its own: the statement reads the shipping Ibtekr
--   bore from order_tracking_money, and the «شحن» expense rows are that same money written a second time (0238) — counting
--   them again would double the biggest cost we have. «المرتبات» and «الاشتراكات» are read from the statement too, because
--   the statement is what nulls a salary the member may not see (0019): reading the rows instead would show a zero that reads
--   as «مفيش مرتبات».
-- Decision 2 — every figure is one of two things, and the JSON says which. `actual` is a number out of the system (null when
--   the system does not hold it — never a zero standing in for a missing figure). `plan` is a recommendation, each line
--   carrying the rule that produced it and the actual figure it was built from. A month with no rows is not a zero average,
--   and a plan with no complete month behind it says so in `missing` instead of inventing a basis.
-- Decision 3 — the rules are arithmetic on the recorded data, written here and returned in `rules` so the assistant cites
--   them instead of inventing a method:
--   · a fixed line (الاشتراكات) = what actually renews inside the horizon — the latest sub_ends of each name, with a paused,
--     held or deleted subscription left out, the same rule the renewal alert reads (0203 / 0209 / notify) — else last
--     complete month;
--   · a fixed line (المرتبات) = the average of the three complete months, null when the member may not see it;
--   · a variable line = the average of the months that have rows among the three complete months, rounded to 10;
--   · deferrable = the part of the last complete month above that average, when it is 10% or more over it.
-- Decision 4 — the horizon is the next p_days days from today in Cairo (default 30), whatever period was asked for: «قدامنا
--   إيه» is about what is ahead, and the asked period is the evidence the plan is built on. `range` is what the same three
--   months actually cost — the expense range read off the data, not a stored budget (the system has none).
-- Decision 6 — «إحنا محتاجين نبيع بكام؟» is the break-even, and it is arithmetic on the same three months (v3 #5 / #6): what
--   has to be covered is the FIXED lines only (the salaries, the ads, the subscriptions, the other expenses the member
--   entered); a returned shipment, the pickup and a loss are per-order costs, so they come off the contribution before it is
--   divided by the orders. The contribution ratio = that contribution ÷ the sales, the break-even sales = cover ÷ ratio, and
--   the break-even orders = cover ÷ one order's share. Check: 10 orders with 2,000 contribution, 300 returned and lost,
--   3,400 fixed → (2,000 − 300) ÷ 10 = 170 an order, 3,400 ÷ 170 = 20 orders. Every extra pound of sales leaves the ratio, not the pound
--   itself — so `margin.contributionPct` is the answer to «ونكسب كام بعد كده». A month whose contribution is not positive has
--   no break-even: the figures come back null with the reason, never a made-up target. When the member may not see the
--   salaries the cover is short of the truth, so the block says `partial` and `missing` says the break-even is lower than it is.
--
-- Decision 5 — who reads it: accounts.view <> N, like every accounts read. Nothing is stored: no table, no cron, no column.
--   Read on request only (get_data kind `plan`), never on every message — it is four statements (the period + three months),
--   so the accountant's ordinary chat does not pay for it. The one write in this file is the accountant row's own `about`.
--
-- Re-runnable: create or replace only, one update of a builtin's label, no table, no column, no drop, no delete.
-- Depends on 0019, 0203, 0209, 0238, 0436.

create or replace function public.accounts_spend_plan(p_from date, p_to date, p_days integer default 30, p_salaries boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := public.tracking_cairo_today();
  v_sal boolean := coalesce(p_salaries, true) and coalesce(public.has_perm('accounts.view'), 'N') = 'F'; -- 0019: the salaries' own rule
  v_days integer := coalesce(p_days, 30);
  v_h_from date; v_h_to date;
  v_1f date; v_1t date; v_2f date; v_2t date; v_3f date; v_3t date;
  v_now jsonb;
  v_m1 jsonb; v_m2 jsonb; v_m3 jsonb;
  v_subs numeric; v_up jsonb;
  v_out jsonb;
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'the range is from <= to, at most 400 days' using errcode = '22023';
  end if;
  if v_days < 1 or v_days > 370 then
    raise exception 'the plan is 1 to 370 days' using errcode = '22023';
  end if;

  v_h_from := v_today + 1;
  v_h_to := v_today + v_days;

  -- the three complete months before the month of p_to (v_3 is the most recent of them)
  v_3t := (date_trunc('month', p_to::timestamp) - interval '1 day')::date;
  v_3f := date_trunc('month', v_3t::timestamp)::date;
  v_2t := v_3f - 1;
  v_2f := date_trunc('month', v_2t::timestamp)::date;
  v_1t := v_2f - 1;
  v_1f := date_trunc('month', v_1t::timestamp)::date;

  -- decision 1: the four statements, each one accounts_pnl
  v_now := public.accounts_pnl(p_from, p_to, v_sal);
  v_m1 := public.accounts_pnl(v_1f, v_1t, v_sal);
  v_m2 := public.accounts_pnl(v_2f, v_2t, v_sal);
  v_m3 := public.accounts_pnl(v_3f, v_3t, v_sal);

  -- what actually renews inside the horizon: the latest renewal date of each name, a quiet subscription left out (decision 3)
  with last_pay as (
    select lower(btrim(e.sub_name)) as k, e.sub_name as name, e.amount, e.sub_ends,
           row_number() over (partition by lower(btrim(e.sub_name)) order by e.sub_ends desc, e.on_date desc, e.id desc) as rn
    from public.acc_expenses e
    where e.voided_at is null and e.category = 'الاشتراكات' and e.sub_name is not null and e.sub_ends is not null
  ), due as (
    select p.k, p.name, round(p.amount, 2) as amount, p.sub_ends
    from last_pay p
    where p.rn = 1
      and p.sub_ends between v_h_from and v_h_to
      and not exists (
        select 1 from public.acc_subscriptions a
        where a.name_key = p.k
          and (a.deleted_at is not null or a.status = 'paused'
               or (a.status = 'hold' and (a.hold_until is null or a.hold_until >= v_today)))
      )
  )
  select coalesce(sum(d.amount), 0),
         coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'amount', d.amount, 'day', d.sub_ends,
                                               'days', d.sub_ends - v_today) order by d.sub_ends, d.name), '[]'::jsonb)
    into v_subs, v_up
    from due d;

  with hm as ( -- the three complete months, each one the same statement (decision 1)
    select m.i, m.d_from, m.d_to,
           round(coalesce((m.p -> 'revenue' ->> 'ibtekrShare')::numeric, 0)
                 + coalesce((m.p -> 'revenue' ->> 'shippingCollected')::numeric, 0)
                 - coalesce((m.p -> 'revenue' ->> 'discounts')::numeric, 0), 2) as inflow,
           round(coalesce((m.p -> 'costs' ->> 'total')::numeric, 0), 2) as outflow,
           round(coalesce((m.p ->> 'net')::numeric, 0), 2) as net,
           round(coalesce((m.p -> 'revenue' ->> 'sales')::numeric, 0), 2) as sales,
           round(coalesce((m.p ->> 'contribution')::numeric, 0), 2) as contribution,
           coalesce((m.p -> 'revenue' ->> 'orders')::integer, 0) as orders,
           m.p
    from (values (1, v_1f, v_1t, v_m1), (2, v_2f, v_2t, v_m2), (3, v_3f, v_3t, v_m3)) m(i, d_from, d_to, p)
  ), hexp as ( -- the expense rows of those months by category — the statement's own filters
    select e.category, date_trunc('month', e.on_date::timestamp)::date as m,
           round(sum(case when e.direction = 'deposit' then -e.amount else e.amount end), 2) as amount
    from public.acc_expenses e
    where e.voided_at is null and e.recovered_at is null
      and e.on_date between v_1f and v_3t
      and e.category not in ('شحن', 'المرتبات', 'الاشتراكات')
    group by 1, 2
  ), cats as ( -- every kind of expense that has rows in the window or in the asked period
    select distinct e.category
    from public.acc_expenses e
    where e.voided_at is null and e.recovered_at is null
      and e.category not in ('شحن', 'المرتبات', 'الاشتراكات')
      and e.on_date between least(v_1f, p_from) and greatest(v_3t, p_to)
  ), exp_lines as ( -- a kind the admin added in «القوائم والحالات» is a line like the rest
    select c.category as key, c.category as name, 'variable'::text as kind,
           round(coalesce((select x.amount from hexp x where x.category = c.category and x.m = v_1f), 0), 2) as a1,
           round(coalesce((select x.amount from hexp x where x.category = c.category and x.m = v_2f), 0), 2) as a2,
           round(coalesce((select x.amount from hexp x where x.category = c.category and x.m = v_3f), 0), 2) as a3,
           (select count(*) from hexp x where x.category = c.category) as months
    from cats c
  ), order_lines as ( -- the costs the statement totals from the orders themselves (decision 1: not from the expense rows)
    select k.key, k.name, 'variable'::text as kind,
           round(coalesce((select (m.p -> 'costs' ->> k.key)::numeric from hm m where m.i = 1), 0), 2) as a1,
           round(coalesce((select (m.p -> 'costs' ->> k.key)::numeric from hm m where m.i = 2), 0), 2) as a2,
           round(coalesce((select (m.p -> 'costs' ->> k.key)::numeric from hm m where m.i = 3), 0), 2) as a3,
           -- the months that were worked: in them no return is a true zero, and a month before the work is not counted (as `basis` does)
           (select count(*) from hm m where m.orders > 0 or m.outflow > 0) as months
    from (values ('shippingBorne', 'الشحن اللي علينا'), ('returnsShipping', 'شحن المرتجعات'),
                 ('pickup', 'رسوم الاستلام'), ('badDebts', 'تالف وفقد')) k(key, name)
  ), fixed_lines as ( -- «الاشتراكات» و«المرتبات» من القائمة نفسها: المرتبات null لو مش من حقك تشوفها (decision 1)
    select k.key, k.name, 'fixed'::text as kind,
           (select (m.p -> 'costs' ->> k.key)::numeric from hm m where m.i = 1) as a1,
           (select (m.p -> 'costs' ->> k.key)::numeric from hm m where m.i = 2) as a2,
           (select (m.p -> 'costs' ->> k.key)::numeric from hm m where m.i = 3) as a3,
           -- the months it was really paid in: a month whose salaries nobody entered is not a zero month (decision 2)
           (select count(*) from hm m where (m.p -> 'costs' ->> k.key)::numeric <> 0) as months
    from (values ('subscriptions', 'الاشتراكات'), ('salaries', 'المرتبات')) k(key, name)
  ), all_lines as (
    select * from order_lines
    union all select * from fixed_lines
    union all select * from exp_lines
  ), calc as ( -- the average over the months that have rows; nothing is averaged into a zero (decision 2)
    select l.key, l.name, l.kind, l.a1, l.a2, l.a3, l.months,
           case when l.months = 0 or (l.a1 is null and l.a2 is null and l.a3 is null) then null
                else round((coalesce(l.a1, 0) + coalesce(l.a2, 0) + coalesce(l.a3, 0)) / l.months, 2) end as avg
    from all_lines l
  ), planned as ( -- decision 3: the rule of each kind of line, and the figure it was built from
    select c.*,
           case when c.kind = 'fixed' and c.key = 'subscriptions' and v_subs > 0 then v_subs
                when c.avg is null then null
                else round(c.avg / 10) * 10 end as amount, -- v3 #6: every line off the three-month average, fixed or variable
           case when c.kind = 'fixed' and c.key = 'subscriptions' and v_subs > 0 then 'committed'
                when c.avg is null then 'none'
                else 'avg_months' end as rule,
           case when c.kind = 'fixed' and c.key = 'subscriptions' and v_subs > 0 then v_subs
                else c.avg end as basis
    from calc c
  ), d as (
    select p.*,
           case when p.kind = 'variable' and p.avg is not null and p.a3 is not null and p.a3 > p.avg * 1.1
                then round(p.a3 - p.avg, 0) end as defer_amount
    from planned p
  ), basis as ( -- v3 #6: the plan is compared against the average of the three complete months, so one odd month cannot flip it
    select round(avg(h.inflow) filter (where h.orders > 0 or h.outflow > 0), 2) as inflow,
           min(h.d_from) as from_m, max(h.d_from) as to_m,
           count(*) filter (where h.orders > 0 or h.outflow > 0) as months
    from hm h
  ), tot as (
    select coalesce(sum(d.amount), 0) as planned,
           coalesce(sum(d.defer_amount), 0) as defer_total,
           (select inflow from basis) as inflow
    from d
 ), cover as ( -- v3 #5: the fixed lines only — a returned shipment, the pickup and a loss are per-order costs, not cover
    select coalesce(sum(d.avg), 0) as total,
           coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'amount', d.avg, 'kind', d.kind)
                              order by d.avg desc, d.name), '[]'::jsonb) as lines
    from d
    where d.key not in ('shippingBorne', 'returnsShipping', 'pickup', 'badDebts') and d.avg is not null
  ), be as ( -- v3 #5 + #6: the average month's contribution after the per-order costs, and the cover over one order's share of it
    select a.orders, a.sales, a.contribution, a.variable, c.total as cover, c.lines, a.from_m, a.to_m, a.months,
           case when a.orders > 0 then round((a.contribution - a.variable) / a.orders, 2) end as per_order,
           case when a.sales > 0 then round((a.contribution - a.variable) / a.sales, 4) end as pct
    from (select avg(h.orders) filter (where h.orders > 0 or h.outflow > 0) as orders,
                 round(avg(h.sales) filter (where h.orders > 0 or h.outflow > 0), 2) as sales,
                 round(avg(h.contribution) filter (where h.orders > 0 or h.outflow > 0), 2) as contribution,
                 round(avg(coalesce((h.p -> 'costs' ->> 'returnsShipping')::numeric, 0)
                         + coalesce((h.p -> 'costs' ->> 'pickup')::numeric, 0)
                         + coalesce((h.p -> 'costs' ->> 'badDebts')::numeric, 0)) filter (where h.orders > 0 or h.outflow > 0), 2) as variable,
                 min(h.d_from) as from_m, max(h.d_from) as to_m,
                 count(*) filter (where h.orders > 0 or h.outflow > 0) as months
          from hm h) a
    cross join cover c
  )
  select jsonb_build_object(
    'today', v_today,
    'period', jsonb_build_object('from', p_from, 'to', p_to, 'days', p_to - p_from + 1),
    'horizon', jsonb_build_object('from', v_h_from, 'to', v_h_to, 'days', v_days),
    'actual', jsonb_build_object(
      'now', jsonb_build_object(
        'from', p_from, 'to', p_to,
        'orders', coalesce((v_now -> 'revenue' ->> 'orders')::integer, 0),
        'sales', round(coalesce((v_now -> 'revenue' ->> 'sales')::numeric, 0), 2),
        'inflow', round(coalesce((v_now -> 'revenue' ->> 'ibtekrShare')::numeric, 0)
                        + coalesce((v_now -> 'revenue' ->> 'shippingCollected')::numeric, 0)
                        - coalesce((v_now -> 'revenue' ->> 'discounts')::numeric, 0), 2),
        'outflow', round(coalesce((v_now -> 'costs' ->> 'total')::numeric, 0), 2),
        'contribution', round(coalesce((v_now ->> 'contribution')::numeric, 0), 2),
        'net', round(coalesce((v_now ->> 'net')::numeric, 0), 2),
        'marginPct', case when v_now ->> 'marginPct' is null then null else round((v_now ->> 'marginPct')::numeric, 2) end
      ),
      'months', coalesce((select jsonb_agg(jsonb_build_object(
                   'month', to_char(h.d_from, 'YYYY-MM'), 'inflow', h.inflow, 'outflow', h.outflow,
                   'net', h.net, 'orders', h.orders) order by h.i)
                 from hm h), '[]'::jsonb),
      'range', jsonb_build_object(
        'months', (select count(*) from hm h where h.orders > 0 or h.outflow > 0),
        'outflowMin', (select min(h.outflow) from hm h where h.orders > 0 or h.outflow > 0),
        'outflowAvg', (select round(avg(h.outflow), 2) from hm h where h.orders > 0 or h.outflow > 0),
        'outflowMax', (select max(h.outflow) from hm h where h.orders > 0 or h.outflow > 0),
        'inflowMin', (select min(h.inflow) from hm h where h.orders > 0 or h.outflow > 0),
        'inflowAvg', (select round(avg(h.inflow), 2) from hm h where h.orders > 0 or h.outflow > 0),
        'inflowMax', (select max(h.inflow) from hm h where h.orders > 0 or h.outflow > 0)
      ),
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                   'key', d.key, 'name', d.name, 'kind', d.kind,
                   'months', jsonb_build_array(d.a1, d.a2, d.a3), 'monthCount', d.months, 'avg', d.avg)
                 order by coalesce(d.a3, 0) desc, d.name)
               from d), '[]'::jsonb)
    ),
    'plan', jsonb_build_object(
      'kind', 'recommendation',
      'lines', coalesce((select jsonb_agg(jsonb_build_object(
                   'key', d.key, 'name', d.name, 'kind', d.kind, 'amount', d.amount, 'rule', d.rule, 'basis', d.basis,
                   'deferrable', d.defer_amount is not null, 'deferAmount', coalesce(d.defer_amount, 0))
                 order by coalesce(d.amount, 0) desc, d.name)
               from d), '[]'::jsonb),
      'totals', jsonb_build_object(
        'inflowBasis', (select inflow from tot),
        'inflowBasisMonths', (select case when months = 0 then null else to_char(from_m, 'YYYY-MM') || ' – ' || to_char(to_m, 'YYYY-MM') end from basis),
        'plannedOutflow', round((select planned from tot), 2),
        'headroom', case when (select inflow from tot) is null then null
                         else round((select inflow from tot) - (select planned from tot), 2) end,
        'covers', case when (select inflow from tot) is null then null
                       else (select inflow from tot) >= (select planned from tot) end,
        'cutNeeded', case when (select inflow from tot) is null then null
                          when (select inflow from tot) >= (select planned from tot) then 0
                          else round((select planned from tot) - (select inflow from tot), 2) end,
        'deferrableTotal', round((select defer_total from tot), 2),
        'afterDefer', case when (select inflow from tot) is null then null
                           else round((select inflow from tot) - (select planned from tot) + (select defer_total from tot), 2) end
      ),
      'cutFirst', coalesce((select jsonb_agg(jsonb_build_object('key', x.key, 'name', x.name, 'amount', x.amount)
                   order by x.amount desc, x.name)
                 from (select d.key, d.name, round(d.defer_amount, 0) as amount from d
                        where coalesce(d.defer_amount, 0) > 0) x), '[]'::jsonb)
    ),
    'break_even', (
      select jsonb_build_object(
        'basis', 'avg_months',
        'from', to_char(be.from_m, 'YYYY-MM'), 'to', to_char(be.to_m, 'YYYY-MM'), 'months', be.months,
        'coverTotal', round(be.cover, 2),
        'coverLines', be.lines,
        'perOrderCosts', be.variable,
        'margin', jsonb_build_object('contributionPct', be.pct, 'perOrder', be.per_order,
                                     'avgOrder', case when be.orders > 0 then round(be.sales / be.orders, 2) end,
                                     'orders', round(be.orders, 2), 'sales', be.sales,
                                     'contribution', round(be.contribution - be.variable, 2)),
        'sales', case when be.pct > 0 then round(be.cover / be.pct, 2) end,
        'orders', case when be.per_order > 0 then ceil(be.cover / be.per_order) end,
        'above', case when be.pct > 0 then round(be.sales - be.cover / be.pct, 2) end,
        'profit', round(be.contribution - be.variable - be.cover, 2),
        'partial', not v_sal,
        'note', 'التعادل = اللي لازم يتغطى (الثابت) ÷ مساهمة الأوردر بعد تكاليف الأوردر (المرتجع والاستلام والتالف). المساهمة = حصة إبتكر + الشحن اللي العميل دفعه − الخصم − الشحن اللي علينا. كل جنيه مبيعات زيادة بيسيب نسبة المساهمة، مش الجنيه كله.'
      )
      from be
    ),
    'upcoming', v_up,
    'missing', (
      coalesce((select jsonb_agg(x ->> 'text')
                from jsonb_array_elements(case when jsonb_typeof(v_now -> 'missing') = 'array'
                                               then v_now -> 'missing' else '[]'::jsonb end) x), '[]'::jsonb)
      || case when not v_sal then jsonb_build_array('المرتبات مش في الخطة ولا في نقطة التعادل هنا — التعادل الحقيقي أعلى من اللي مكتوب') else '[]'::jsonb end
      || case when (select count(*) from hm h where h.orders > 0 or h.outflow > 0) = 0
              then jsonb_build_array('مفيش شهر كامل مسجل قبل الفترة — مفيش أساس للخطة، واللي في actual هو الفترة المطلوبة بس')
              else '[]'::jsonb end
      || case when (select inflow from tot) is null
              then jsonb_build_array('مفيش داخل مسجل في آخر شهر كامل — الداخل اللي الخطة بتتقارن بيه مش معروف')
              else '[]'::jsonb end
      || case when v_subs > 0 then '[]'::jsonb
              else jsonb_build_array('مفيش اشتراك بيتجدد في مدة الخطة — بند الاشتراكات اتبنى على آخر شهر') end
    ),
    'rules', jsonb_build_array(
      'fixed_committed: الاشتراكات = اللي بيتجدد فعلًا في مدة الخطة (آخر تاريخ تجديد لكل اشتراك شغّال، والمتوقف أو المعلّق بره)، وإلا آخر شهر كامل.',
      'fixed_last: المرتبات = متوسط التلات شهور الكاملة (null لو مش من حقك تشوفها).',
      'avg_months: كل بند = متوسط الشهور اللي فيها صرف من التلاتة الكاملة قبل الفترة، مقرّب لأقرب ١٠ — شهر واحد غريب مابيقلبش الخطة.',
      'defer_above_avg: اللي ممكن يتأجل = اللي الشهر اللي فات صرف فيه أكتر من متوسطه بـ١٠٪ أو أكتر.',
      'inflow_basis: الداخل اللي الخطة بتتقارن بيه = متوسط داخل التلات شهور الكاملة، مش توقّع.',
      'break_even: اللي لازم يتغطى = البنود الثابتة بس (مرتبات · إعلانات · اشتراكات · باقي المصروفات). المرتجع والاستلام والتالف تكاليف أوردر، بتتخصم من المساهمة قبل القسمة على الأوردرات.'
    )
  ) into v_out;

  return v_out;
end $$;
revoke execute on function public.accounts_spend_plan(date, date, integer, boolean) from public, anon;
grant execute on function public.accounts_spend_plan(date, date, integer, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- the accountant says it has the plan

update public.ai_agents
   set about = 'المصروفات والمبيعات وحصة إبتكر، وقائمة أرباح وخسارة على الأوردر والمنتج، ومراجعة اللي ناقص، وخطة الصرف الجاية من أرقامك',
       updated_at = now()
 where id = 'accountant' and builtin;
