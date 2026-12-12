-- Tests for 0244_orders_came_back (Safwat 12 Dec — docs/superpowers/plans/2026-12-12-returns-split.md): a cancelled order whose Bosta
-- shipment came back is «مرتجع» (the sales group «refunded»), one cancelled before it left stays «ملغي»; the flag follows Bosta's word on
-- the order (the plugin's meta → bosta_state) and the tracking's stage; a returned order's products go with it, not to «cancelled».
-- Depends on 0001 … 0244. One transaction, rolled back; NOTICE 'rls_returns_split: ok' only if every case passed.
-- Live-safe: made-up orders (99_244_…) in 2005, a made-up maker and member.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000244a01', 'rs-acc.dev@ibtekr.local', '0100244a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000244a01', 'حسابات المرتجع', 'rs-acc.dev@ibtekr.local', '0100244a01', 'ops', 'active', '{"accounts.view":"F","sensitive.commission":"F","orders.view":"F"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000002440a1', 'مبتكر مرتجع تجريبي 0244');

-- R: cancelled, its Bosta shipment «Returned to business» · K: cancelled, Bosta «Pickup requested» (never left) · N: cancelled, never on
-- Bosta · T: cancelled, Bosta's word stale («Pickup requested»), the tracking says it came back (set below)
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at, woo_updated_at, raw) values
  (99244001, '99244001', 'عميل ر', '01000244001', 'ملغي', 'cancelled', 1000, '2005-03-01T09:00:00Z', '2005-03-10T09:00:00Z', '{"meta_data":[{"key":"bosta_status","value":"Returned to business"}]}'),
  (99244002, '99244002', 'عميل ك', '01000244002', 'ملغي', 'cancelled', 400, '2005-03-02T09:00:00Z', '2005-03-11T09:00:00Z', '{"meta_data":[{"key":"bosta_status","value":"Pickup requested"}]}'),
  (99244003, '99244003', 'عميل ن', '01000244003', 'ملغي', 'cancelled', 300, '2005-03-03T09:00:00Z', '2005-03-12T09:00:00Z', null),
  (99244004, '99244004', 'عميل ت', '01000244004', 'ملغي', 'cancelled', 700, '2005-03-04T09:00:00Z', '2005-03-13T09:00:00Z', '{"meta_data":[{"key":"bosta_status","value":"Pickup requested"}]}');
insert into public.order_items (id, order_id, name, qty, total, vendor_id, commission_rate, commission_fee, status) values
  (99244101, 99244001, 'منتج ر', 1, 1000, '00000000-0000-4000-8000-0000002440a1', 20, 0, 'ملغي'),
  (99244102, 99244002, 'منتج ك', 1, 400, '00000000-0000-4000-8000-0000002440a1', 20, 0, 'ملغي'),
  (99244103, 99244003, 'منتج ن', 1, 300, '00000000-0000-4000-8000-0000002440a1', 20, 0, 'ملغي'),
  (99244104, 99244004, 'منتج ت', 1, 700, '00000000-0000-4000-8000-0000002440a1', 20, 0, 'ملغي');

do $$ begin
  if (select string_agg(id::text || ':' || came_back::text, ' ' order by id) from public.orders where id between 99244001 and 99244004)
     <> '99244001:true 99244002:false 99244003:false 99244004:false' then
    raise exception 'case the flag from Bosta''s word on the order failed (%)', (select string_agg(id::text || ':' || came_back::text, ' ' order by id) from public.orders where id between 99244001 and 99244004);
  end if;
  -- the tracking's stage is fresher than the plugin's word: T came back
  delete from public.order_tracking where order_id = 99244004;
  insert into public.order_tracking (order_id, company, tracking, stage, carrier_state) values (99244004, 'bosta', 'T99244004', 'waiting', 'Pickup requested');
  if (select came_back from public.orders where id = 99244004) then raise exception 'case the tracking at «waiting» is no return failed'; end if;
  update public.order_tracking set stage = 'returned', carrier_state = 'Returned to business' where order_id = 99244004;
  if not (select came_back from public.orders where id = 99244004) then raise exception 'case the tracking''s «returned» flips the order failed'; end if;
  -- a later sync of the order (raw again, the stale word) keeps it: the tracking wins
  update public.orders set raw = '{"meta_data":[{"key":"bosta_status","value":"Pickup requested"}]}' where id = 99244004;
  if not (select came_back from public.orders where id = 99244004) then raise exception 'case a later sync with the stale word keeps the return failed'; end if;
  -- the base: R and T refunded, K and N cancelled
  if (select string_agg(id::text || ':' || grp, ' ' order by id) from public.sales_orders_base() where id between 99244001 and 99244004)
     <> '99244001:refunded 99244002:cancelled 99244003:cancelled 99244004:refunded' then
    raise exception 'case base: the returned orders in refunded failed (%)', (select string_agg(id::text || ':' || grp, ' ' order by id) from public.sales_orders_base() where id between 99244001 and 99244004);
  end if;
  -- a member cannot set the flag
  begin
    set local role authenticated;
    set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000244a01","role":"authenticated"}';
    update public.orders set came_back = false where id = 99244001;
    raise exception 'case a member writes came_back: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000244a01","role":"authenticated"}';
do $$ declare r record; begin
  if (select string_agg(id::text, ' ' order by id) from public.orders_v where id between 99244001 and 99244004 and came_back) <> '99244001 99244004' then
    raise exception 'case orders_v gives the screens came_back failed';
  end if;
  -- March 2005: two returns (1000 + 700), two cancellations (400 + 300) — a returned order's product is not «cancelled» on its own
  select * into r from public.accounts_sales('2005-03-01', '2005-03-31') where is_total and grp = 'refunded';
  if r.orders <> 2 or r.sales <> 1700 then raise exception 'case March 2005 refunded: 2 orders, 1700 (got %, %) failed', r.orders, r.sales; end if;
  select * into r from public.accounts_sales('2005-03-01', '2005-03-31') where is_total and grp = 'cancelled';
  if r.orders <> 2 or r.sales <> 700 then raise exception 'case March 2005 cancelled: 2 orders, 700 (got %, %) failed', r.orders, r.sales; end if;
  -- the list: the returns under «refunded», marked back, with their products' value
  if (select string_agg((e ->> 'number') || ':' || (e ->> 'back') || ':' || ((e ->> 'sales')::numeric)::int, ' ' order by e ->> 'number') from jsonb_array_elements(public.accounts_sales_orders('2005-03-01', '2005-03-31', 'refunded')) e)
     <> '99244001:true:1000 99244004:true:700' then
    raise exception 'case the list of refunded: the returns, marked back, with their value failed';
  end if;
  if (select string_agg((e ->> 'number') || ':' || (e ->> 'back'), ' ' order by e ->> 'number') from jsonb_array_elements(public.accounts_sales_orders('2005-03-01', '2005-03-31', 'cancelled')) e)
     <> '99244002:false 99244003:false' then
    raise exception 'case the list of cancelled: the never-shipped only failed';
  end if;
end $$;
reset role;

do $$ begin raise notice 'rls_returns_split: ok'; end $$;
rollback;
