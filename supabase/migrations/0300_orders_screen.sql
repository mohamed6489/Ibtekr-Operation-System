-- 0300 — the orders page reads its list in one request (usage plan step 4, decision 24 —
-- docs/superpowers/plans/2026-12-14-usage-architecture.md).
--
-- The orders adapter (app/js/adapter/orders.js) built its list from about 42 requests: orders_v by pages, then order_items,
-- sub_orders, products (pictures and links), product_lead_days in chunks of ids, plus vendors, status_map, woo_states, the
-- archive's count, the added statuses and the customers' shipping charges — on every opening of the system and on every
-- «orders» signal that named more than 8 orders. A refetch of one changed order cost 4–6 more.
--
-- orders_screen answers all of it in one json: the same columns the adapter names today, read as the member (security
-- invoker: orders_v masks the phone by the member's role, every table's RLS and column grants apply — a member without
-- orders.view gets empty lists, exactly as the separate reads gave). Nothing here grants anything new: a member could read
-- every row of it before, request by request.
--   p_ids null: the screen — orders_v placed from p_from on (newest first, 5000 at most), and with p_old the archived ones
--               before it; with vendors, statuses, states and the archive's count.
--   p_ids:      those orders only (a refetch — any date; an order the member cannot see or that was deleted is not
--               returned, and the page drops it), with the vendors their lines name.
-- Depends on 0007 (orders, order_items, sub_orders, products, vendors, status_map), 0010 (woo_states), 0076
-- (product_lead_days), 0095 (orders.status_custom), 0151 (order_shipments), 0245 (order_items.special …) and 0284 (orders_v).

create or replace function public.orders_screen(p_from timestamptz default null, p_old boolean default false, p_ids bigint[] default null)
returns json
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with ord as materialized (
    select x.* from (
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at
         from public.orders_v v
        where p_ids is null and v.placed_at >= p_from
        order by v.placed_at desc, v.id desc
        limit 5000)
      union all
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at
         from public.orders_v v
        where p_ids is null and coalesce(p_old, false) and v.placed_at < p_from and v.archived_at is not null
        order by v.placed_at desc, v.id desc
        limit 5000)
      union all
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at
         from public.orders_v v
        where p_ids is not null and v.id = any (p_ids)
        limit 500)
    ) x
  ), it as materialized (
    select i.id, i.order_id, i.sub_order_id, i.product_id, i.sku, i.name, i.qty, i.total, i.vendor_id, i.status, i.expected_at, i.comment,
           i.ready_at, i.waybill, i.pulled, i.ret, i.store, i.removed, i.commission_rate, i.commission_fee, i.special, i.special_total,
           i.note_files
      from public.order_items i
     where i.order_id in (select o.id from ord o)
  ), su as (
    select s.id, s.order_id, s.vendor_id, s.woo_order_id, s.woo_status
      from public.sub_orders s
     where s.order_id in (select o.id from ord o)
  ), cu as (
    select r.id, r.status_custom
      from public.orders r
     where r.id in (select o.id from ord o) and r.status_custom is not null
  ), pr as (
    select p.sku, p.image_url, p.permalink, p.lang
      from public.products p
     where p.sku in (select distinct i.sku from it i where not i.removed and i.sku is not null)
  ), ld as (
    select l.product_id, l.days
      from public.product_lead_days l
     where l.product_id in (select distinct i.product_id from it i where i.product_id is not null)
  ), sh as (
    select s.order_id, round(sum(coalesce(s.amount, 0))::numeric, 2) as amount
      from public.order_shipments s
     where s.payer = 'customer' and s.order_id in (select o.id from ord o)
     group by s.order_id
  )
  select json_build_object(
    'orders',   coalesce((select json_agg(o order by o.placed_at desc, o.id desc) from ord o), '[]'::json),
    'items',    coalesce((select json_agg(i order by i.id) from it i), '[]'::json),
    'subs',     coalesce((select json_agg(s order by s.id) from su s), '[]'::json),
    'customs',  coalesce((select json_agg(c order by c.id) from cu c), '[]'::json),
    'products', coalesce((select json_agg(p) from pr p), '[]'::json),
    'leads',    coalesce((select json_agg(l) from ld l), '[]'::json),
    'ships',    coalesce((select json_agg(h order by h.order_id) from sh h), '[]'::json),
    'vendors',  coalesce((select json_agg(json_build_object('id', v.id, 'name', v.name, 'lead_days', v.lead_days) order by v.id)
                            from public.vendors v
                           where p_ids is null
                              or v.id in (select i.vendor_id from it i where i.vendor_id is not null
                                          union select s.vendor_id from su s where s.vendor_id is not null)), '[]'::json),
    'statuses', case when p_ids is null then coalesce((select json_agg(json_build_object('system_status', m.system_status, 'woo_status', m.woo_status,
                                                        'direction', m.direction, 'sort', m.sort, 'base', m.base) order by m.sort)
                                                        from public.status_map m), '[]'::json) end,
    'states',   case when p_ids is null then coalesce((select json_agg(json_build_object('code', w.code, 'name', w.name) order by w.code)
                                                        from public.woo_states w), '[]'::json) end,
    'archived', case when p_ids is null then (select count(*) from public.orders_v a where a.archived_at is not null) end
  );
$$;

comment on function public.orders_screen(timestamptz, boolean, bigint[]) is
  'The orders page in one request (0300 — usage plan decision 24): orders_v rows (placed from p_from on, and with p_old the archived ones before it — or the orders p_ids names), their lines, sub-orders, added statuses, product pictures, making days and customer shipping charges, with vendors, statuses, states and the archive''s count. Security invoker: the member''s own RLS and column grants.';

revoke execute on function public.orders_screen(timestamptz, boolean, bigint[]) from public, anon;
grant execute on function public.orders_screen(timestamptz, boolean, bigint[]) to authenticated, service_role;
