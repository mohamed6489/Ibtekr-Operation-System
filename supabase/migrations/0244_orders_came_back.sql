-- 0244 — a cancelled order that was shipped on Bosta and came back is a RETURN, not a cancellation (Safwat 12 Dec: «اي حاجة اتبعتت
-- بوسطة و رجعت دي مرتجع اي حاجة اتلغت قبل ما تتبعت ده ملغي»; docs/superpowers/plans/2026-12-12-returns-split.md).
--
-- The site keeps such an order «ملغي» (Cancelled) — the status stays as it is here and on the site; nothing is written on the site.
-- orders.came_back says «its Bosta shipment came back»: Bosta's own word on the order (orders.bosta_state — the plugin's meta) or the
-- tracking's stage (order_tracking, the 30-minute pull — fresher), at «returning» / «returned» (bosta_stage_of). Live, 12 Dec: 183 of
-- the 638 cancelled orders say «Returned to business»; the 188 at «Pickup requested» never left (Bosta itself says so — bosta_probe
-- on four of them).
--
-- The sales by status (0193) read it: a «ملغي» order that came back is in «refunded» («مرتجع» on the screens) on the day it was
-- cancelled, its products with it (a returned order's lines are «ملغي» too — they follow the order, not «cancelled» on their own),
-- and accounts_sales_orders says `back` for it. orders_v gives the screens `came_back` (makers, reports, the orders page).
-- Re-runnable. Depends on 0140, 0182, 0193, 0236.

alter table public.orders add column if not exists came_back boolean not null default false;
grant select (came_back) on public.orders to authenticated;
grant select (came_back), insert (came_back), update (came_back) on public.orders to service_role;

-- «came back»: Bosta's word on the order, or the tracking's stage — the tracking's own row wins when it has a stage
create or replace function public.order_came_back_of(p_order bigint, p_state text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select t.stage from public.order_tracking t where t.order_id = p_order and t.stage is not null), public.bosta_stage_of(p_state))
         in ('returning', 'returned')
$$;
revoke execute on function public.order_came_back_of(bigint, text) from public, anon, authenticated;
grant execute on function public.order_came_back_of(bigint, text) to service_role;

-- the order's own row: after orders_bosta (raw → bosta_state) and the guards (alphabetical) — never from a member
create or replace function public.orders_came_back() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.came_back := coalesce(public.order_came_back_of(new.id, new.bosta_state), false);
  return new;
end $$;
revoke execute on function public.orders_came_back() from public, anon, authenticated;
drop trigger if exists orders_zz_came_back on public.orders;
create trigger orders_zz_came_back before insert or update on public.orders
  for each row execute function public.orders_came_back();

-- the tracking's stage moved: its order follows
create or replace function public.order_tracking_came_back() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.orders o set came_back = coalesce(public.order_came_back_of(o.id, o.bosta_state), false)
   where o.id = new.order_id and o.came_back is distinct from coalesce(public.order_came_back_of(o.id, o.bosta_state), false);
  return null;
end $$;
revoke execute on function public.order_tracking_came_back() from public, anon, authenticated;
drop trigger if exists order_tracking_came_back on public.order_tracking;
create trigger order_tracking_came_back after insert or update of stage on public.order_tracking
  for each row execute function public.order_tracking_came_back();

-- the orders we have (once; the trigger above sets the flag)
update public.orders o set came_back = true
 where not o.came_back and public.order_came_back_of(o.id, o.bosta_state);

-- the screens read it (0182's view + came_back at the end)
create or replace view public.orders_v with (security_invoker = true) as
 SELECT id, number, customer_name, order_customer_phone(id) AS customer_phone, customer_city, customer_address, payment_method, payment_title,
    status, woo_status, confirm, confirm_at, confirm_note, deposit, total, currency, note, customer_note, placed_at, woo_updated_at,
    cancel, ret, synced_at, created_at, updated_at, customer_state, bosta_tracking, bosta_state, bosta_delivery, bosta_cod, bosta_cod_error,
    bosta_district, archived_at, came_back
   FROM orders o
  WHERE deleted_at IS NULL;
grant select on public.orders_v to authenticated;

-- the sales by status (0193), a returned order in «refunded»: the three functions as 0193 has them, three lines changed (marked 0244)
create or replace function public.sales_orders_base()
returns table (id bigint, status text, grp text, changed_at timestamptz, changed_on date, date_src text, placed_on date)
language sql stable security definer set search_path = public as $$
  with ev as ( -- the last status change the system logged for each order
    select distinct on (e.order_id) e.order_id, e.at, e.new_value, e.source
    from public.order_events e
    where e.kind = 'status' and e.item_id is null
    order by e.order_id, e.at desc, e.id desc
  )
  select x.id, x.status,
         case when x.status = 'مكتمل' then 'completed'
              when x.status = 'استرجاع' or (x.status = 'ملغي' and x.came_back) then 'refunded' -- 0244: shipped and came back
              when x.status = 'ملغي' then 'cancelled'
              when x.status = 'فشل' then 'failed'
              when x.status in ('جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن') then 'in_progress'
              when x.status = 'معلّق' then 'on_hold' end,
         c.at, (c.at at time zone 'Africa/Cairo')::date, c.src, (x.placed_at at time zone 'Africa/Cairo')::date
  from public.orders x
  left join ev on ev.order_id = x.id and ev.new_value = x.status
  cross join lateral (select case when x.status = 'مكتمل' then public.site_gmt(x.raw ->> 'date_completed_gmt') end as done_at) d
  cross join lateral (select coalesce(d.done_at, x.woo_updated_at) as at,
                             case when d.done_at is not null then 'site_completed' when x.woo_updated_at is not null then 'site_modified' end as src) s
  cross join lateral ( -- the log's row is the day of the move unless the sync wrote it long after the site's own date
    select ev.at is not null and (
             ev.source <> 'woo' or s.at is null or ev.at - s.at <= public.sales_log_window()
             or (x.deleted_at is not null and abs(extract(epoch from (x.deleted_at - ev.at))) < 3600)) as by_log
  ) t
  cross join lateral (
    select case when t.by_log then ev.at else coalesce(s.at, ev.at, x.placed_at) end as at,
           case when t.by_log then 'log' when s.at is not null then s.src when ev.at is not null then 'log' else 'placed' end as src
  ) c
$$;
revoke execute on function public.sales_orders_base() from public, anon, authenticated;
grant execute on function public.sales_orders_base() to service_role;

-- the sales by status: the same shape as before (0019), the groups above
create or replace function public.accounts_sales(p_from date, p_to date)
returns table (vendor_id uuid, grp text, orders bigint, sales numeric, share numeric, is_total boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F'; -- the agreement stays theirs
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700 then
    raise exception 'the range is from <= to, at most ten years' using errcode = '22023';
  end if;
  return query
  with b as (
    select * from public.sales_orders_base()
  ), iv as ( -- the last time each line was cancelled, by the system's log
    select distinct on (e.item_id) e.item_id, e.at, e.source
    from public.order_events e
    where e.kind = 'item_status' and e.new_value = 'ملغي' and e.item_id is not null
    order by e.item_id, e.at desc, e.id desc
  ), l0 as ( -- every live line: its order's group and day, and whether it is a cancelled product outside a cancelled order
    select i.id, i.vendor_id as v, b.id as order_id, b.grp as og, b.changed_on as od, b.placed_on, i.total,
           (i.status = 'ملغي' and coalesce(b.status, '') <> 'ملغي') as dropped, -- 0244: a returned order's lines follow it
           (coalesce(case when iv.at is not null and (iv.source <> 'woo' or sm.at is null or iv.at - sm.at <= public.sales_log_window()) then iv.at end,
                     sm.at, iv.at, b.changed_at) at time zone 'Africa/Cairo')::date as dropped_on,
           coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= b.placed_on order by r.since desc, r.id desc limit 1) end,
                    0) as rate,
           coalesce(i.commission_fee, 0) as fee
    from b
    join public.order_items i on i.order_id = b.id and not i.removed
    left join iv on iv.item_id = i.id
    left join public.sub_orders s on s.id = i.sub_order_id
    cross join lateral (select case when s.woo_status = 'cancelled' then public.site_gmt(s.raw ->> 'date_modified_gmt') end as at) sm -- the day the site cancelled its sub-order
  ), l as ( -- each line once in the group it counts in (a cancelled product: «cancelled», on its own day) …
    select l0.v, l0.order_id, case when l0.dropped then 'cancelled' else l0.og end as g, l0.total, l0.rate, l0.fee
    from l0
    where case when l0.dropped then l0.dropped_on between p_from and p_to
               when l0.og in ('completed', 'refunded', 'cancelled', 'failed') then l0.od between p_from and p_to
               else l0.og in ('in_progress', 'on_hold') end
    union all -- … and once more under «placed»: every order placed in the period, whatever its status, all its products
    select l0.v, l0.order_id, 'placed', l0.total, l0.rate, l0.fee
    from l0 where l0.placed_on between p_from and p_to
  ), money as (
    select l.g, round(sum(l.total), 2) as total_sales, round(sum(l.total * l.rate / 100 + l.fee), 2) as total_share
    from l group by l.g
  ), counted as ( -- an order once, under its own status and day, even when several makers share it
    select b.grp as g, count(*) as n from b
    where b.grp in ('in_progress', 'on_hold') or (b.grp in ('completed', 'refunded', 'cancelled', 'failed') and b.changed_on between p_from and p_to)
    group by b.grp
    union all
    select 'placed', count(*) from b where b.placed_on between p_from and p_to
  )
  select l.v, l.g, count(distinct l.order_id), round(sum(l.total), 2), round(sum(l.total * l.rate / 100 + l.fee), 2), false
  from l where l.v is not null group by l.v, l.g
  union all -- one total row per group
  select null::uuid, coalesce(m.g, c.g), coalesce(c.n, 0), coalesce(m.total_sales, 0), coalesce(m.total_share, 0), true
  from money m full join counted c on c.g = m.g
  where coalesce(c.n, 0) > 0 or coalesce(m.total_sales, 0) <> 0;
end $$;
revoke execute on function public.accounts_sales(date, date) from public, anon;
grant execute on function public.accounts_sales(date, date) to authenticated, service_role;

-- the orders of one group (2.3 — the table «أوردرات الفترة» and its filter): placed (default) | completed | refunded |
-- cancelled | failed | on_hold | in_progress — the same definitions as accounts_sales. One JSON array (a long period is more
-- rows than the API's page), newest first. The customer's name only for a member who may see the orders; no phone, no address.
-- Each order: its own total, shipping, discount and coupons from the site's order; the sale = its products (in a status group a
-- cancelled product is left out unless the whole order is cancelled — its value is in «cancelled»; «placed» takes every
-- product, as accounts_sales does), Ibtekr's share = the product × the site's rate on it (or the agreement's on its day) + the
-- fee, the makers' share = the sale − Ibtekr's share. `src` = where the day of the move came from (log | site_completed |
-- site_modified | placed); `deleted` = the order was removed from the screens («مسح») and is still counted by its status.
create or replace function public.accounts_sales_orders(p_from date, p_to date, p_group text default 'placed')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F';
  v_names boolean := coalesce(public.has_perm('orders.view'), 'N') <> 'N';
  v_group text := coalesce(nullif(btrim(p_group), ''), 'placed');
  v_out jsonb;
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700 then
    raise exception 'the range is from <= to, at most ten years' using errcode = '22023';
  end if;
  if v_group not in ('placed', 'completed', 'refunded', 'cancelled', 'failed', 'on_hold', 'in_progress') then
    raise exception 'invalid: group' using errcode = '22023';
  end if;
  with b as (
    select * from public.sales_orders_base()
  ), pick as (
    select b.* from b
    where case when v_group = 'placed' then b.placed_on between p_from and p_to
               when v_group in ('in_progress', 'on_hold') then b.grp = v_group
               else b.grp = v_group and b.changed_on between p_from and p_to end
  ), li as (
    select p.id,
           round(sum(i.total) filter (where v_group = 'placed' or p.status = 'ملغي' or i.status is distinct from 'ملغي'), 2) as sales,
           round(sum(i.total * (coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= p.placed_on order by r.since desc, r.id desc limit 1) end,
                    0)) / 100 + coalesce(i.commission_fee, 0)) filter (where v_group = 'placed' or p.status = 'ملغي' or i.status is distinct from 'ملغي'), 2) as share,
           array_agg(distinct v.name order by v.name) filter (where v.name is not null) as makers
    from pick p
    join public.order_items i on i.order_id = p.id and not i.removed
    left join public.vendors v on v.id = i.vendor_id
    group by p.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'number', x.number, 'placed', p.placed_on, 'changed', p.changed_on, 'src', p.date_src,
           'customer', case when v_names then x.customer_name end,
           'makers', coalesce(to_jsonb(li.makers), '[]'::jsonb),
           'status', x.status, 'custom', x.status_custom, 'back', x.came_back, 'deleted', x.deleted_at is not null,
           'payment', coalesce(nullif(x.payment_title, ''), x.payment_method),
           'total', x.total,
           'shipping', case when (x.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'shipping_total')::numeric else 0 end,
           'discount', case when (x.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'discount_total')::numeric else 0 end,
           'coupons', coalesce((select jsonb_agg(c ->> 'code') from jsonb_array_elements(case when jsonb_typeof(x.raw -> 'coupon_lines') = 'array' then x.raw -> 'coupon_lines' else '[]'::jsonb end) c where coalesce(c ->> 'code', '') <> ''), '[]'::jsonb),
           'sales', coalesce(li.sales, 0), 'share', coalesce(li.share, 0), 'makers_share', coalesce(li.sales, 0) - coalesce(li.share, 0))
         order by case when v_group = 'placed' then p.placed_on else p.changed_on end desc, x.id desc), '[]'::jsonb)
    into v_out
  from pick p
  join public.orders x on x.id = p.id
  left join li on li.id = p.id;
  return v_out;
end $$;
revoke execute on function public.accounts_sales_orders(date, date, text) from public, anon;
grant execute on function public.accounts_sales_orders(date, date, text) to authenticated, service_role;
