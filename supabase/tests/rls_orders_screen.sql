-- Tests for 0300 (usage plan decision 24): orders_screen answers the orders page in one request — the same rows the separate
-- reads gave, read as the member (security invoker): orders_v from p_from on (newest first), the archived ones before it only
-- with p_old, a deleted order never; every line (removed ones too), the sub-orders, the added statuses, the pictures of the shown
-- lines' products (both languages, a removed line's product not asked), the making days, the customers' shipping charges summed
-- (the maker's not), the vendors, statuses, states and the archive's count; with p_ids those orders only, the vendors their
-- lines name and no lists. The phone masked by the member's role; a member without orders.view gets empty lists; anon cannot call it.
-- Depends on 0001 … 0300. One transaction, rolled back; NOTICE 'rls_orders_screen: ok' only if every case passed.
-- Live-safe: made-up members, makers, products and orders placed in 2098–2099 (p_from in 2098 keeps the live orders out of the
-- screen's window; the archived-before case and the lists are checked by these ids and by counts, never by totals).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000300a01', 'scr-masked.dev@ibtekr.local', '0100300a01'),
  ('00000000-0000-4000-8000-000000300a02', 'scr-phone.dev@ibtekr.local', '0100300a02'),
  ('00000000-0000-4000-8000-000000300a03', 'scr-none.dev@ibtekr.local', '0100300a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000300a01', 'شاشة مطموس', 'scr-masked.dev@ibtekr.local', '0100300a01', 'accounts', 'active',
   '{"orders.view":"F","products.view":"F","vendors.view":"F","sensitive.customer_phone":"N"}'),
  ('00000000-0000-4000-8000-000000300a02', 'شاشة بالرقم', 'scr-phone.dev@ibtekr.local', '0100300a02', 'cs', 'active',
   '{"orders.view":"F","products.view":"F","vendors.view":"F","sensitive.customer_phone":"F"}'),
  ('00000000-0000-4000-8000-000000300a03', 'شاشة من غير أوردرات', 'scr-none.dev@ibtekr.local', '0100300a03', 'viewer', 'active',
   '{"orders.view":"N"}');

insert into public.vendors (id, woo_vendor_id, name, status, lead_days) values
  ('00000000-0000-4000-8000-000000300b01', 930001, 'مبتكر الشاشة الأول', 'active', 9);
insert into public.vendors (id, woo_vendor_id, name, status) values
  ('00000000-0000-4000-8000-000000300b02', 930002, 'مبتكر الشاشة التاني', 'active');
insert into public.products (id, sku, name, vendor_id, price, status, permalink, image_url, lang) values
  (9300011, 'SCR-300-A', 'Screen Lamp', '00000000-0000-4000-8000-000000300b01', 500, 'publish', 'https://stage.example.test/product/scr-a/', 'https://stage.example.test/a.jpg', 'en'),
  (9300012, 'SCR-300-A', 'لمبة الشاشة', '00000000-0000-4000-8000-000000300b01', 500, 'publish', 'https://stage.example.test/ar/product/scr-a/', 'https://stage.example.test/a.jpg', 'ar'),
  (9300013, 'SCR-300-B', 'Screen Vase', '00000000-0000-4000-8000-000000300b02', 300, 'publish', null, null, 'en'),
  (9300014, 'SCR-300-GONE', 'Removed Piece', '00000000-0000-4000-8000-000000300b02', 100, 'publish', null, null, 'en');
insert into public.product_lead_days (product_id, days) values (9300011, 12);
insert into public.status_map (system_status, woo_status, direction, sort, base)
  select 'متابعة الشاشة', null, 'both', 300, 'جاري التنفيذ' where not exists (select 1 from public.status_map where system_status = 'متابعة الشاشة');

-- 930101: recent, two makers, a removed line; 930102: recent, an added status; 930103: archived before p_from;
-- 930104: recent but deleted; 930105: before p_from and not archived (never on the screen)
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (930101, '930101', 'عميل الشاشة', '01100930101', 'جاري التنفيذ', 'processing', 'cod', 800, 0, '2099-01-02T10:00:00Z'),
  (930102, '930102', 'عميل تاني', '01100930102', 'جاري التنفيذ', 'processing', 'cod', 300, 50, '2099-01-01T10:00:00Z'),
  (930103, '930103', 'عميل قديم', '01100930103', 'مكتمل', 'completed', 'cod', 200, 0, '2098-06-01T10:00:00Z'),
  (930104, '930104', 'عميل ممسوح', '01100930104', 'ملغي', 'cancelled', 'cod', 100, 0, '2099-01-03T10:00:00Z'),
  (930105, '930105', 'عميل برّه', '01100930105', 'مكتمل', 'completed', 'cod', 100, 0, '2098-05-01T10:00:00Z');
update public.orders set status_custom = 'متابعة الشاشة' where id = 930102;
update public.orders set archived_at = now() where id = 930103;
update public.orders set deleted_at = now(), delete_reason = 'اختبار' where id = 930104;
insert into public.sub_orders (id, order_id, vendor_id, woo_order_id, woo_status) values
  (9301011, 930101, '00000000-0000-4000-8000-000000300b01', 9301011, 'processing'),
  (9301012, 930101, '00000000-0000-4000-8000-000000300b02', 9301012, 'on-hold');
insert into public.order_items (id, order_id, sub_order_id, product_id, sku, name, qty, total, vendor_id, removed) values
  (93010101, 930101, 9301011, 9300011, 'SCR-300-A', 'Screen Lamp', 1, 500, '00000000-0000-4000-8000-000000300b01', false),
  (93010102, 930101, 9301012, 9300013, 'SCR-300-B', 'Screen Vase', 1, 300, '00000000-0000-4000-8000-000000300b02', false),
  (93010103, 930101, 9301012, 9300014, 'SCR-300-GONE', 'Removed Piece', 1, 100, '00000000-0000-4000-8000-000000300b02', true),
  (93010201, 930102, null, 9300013, 'SCR-300-B', 'Screen Vase', 1, 300, '00000000-0000-4000-8000-000000300b02', false),
  (93010301, 930103, null, 9300011, 'SCR-300-A', 'Screen Lamp', 1, 200, '00000000-0000-4000-8000-000000300b01', false),
  (93010401, 930104, null, 9300013, 'SCR-300-B', 'Screen Vase', 1, 100, '00000000-0000-4000-8000-000000300b02', false);
insert into public.order_shipments (order_id, item_id, leg, method, app_name, amount, payer) values
  (930101, null, 'customer', 'ride', 'أوبر', 60, 'customer'),
  (930101, null, 'customer', 'ride', 'إن درايف', 15.5, 'customer'),
  (930101, 93010101, 'warehouse', 'ride', 'أوبر', 80, 'maker');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;
-- the ids of a list in the json (as text, in its order) that are among this test's own
create or replace function pg_temp.ids(p json, p_key text, p_col text default 'id') returns text language sql as $$
  select coalesce(string_agg(e ->> p_col, ',' order by n), '')
    from json_array_elements(p -> p_key) with ordinality as t(e, n)
   where (e ->> p_col) like '930%' or (e ->> p_col) like '9300%';
$$;

-- the function itself: invoker, its own search_path, members only
do $$ begin
  if (select prosecdef from pg_proc where oid = 'public.orders_screen(timestamptz, boolean, bigint[])'::regprocedure) then
    raise exception 'case orders_screen is security invoker failed'; end if;
  if not exists (select 1 from pg_proc where oid = 'public.orders_screen(timestamptz, boolean, bigint[])'::regprocedure
                  and array_to_string(proconfig, ',') like '%search_path=%') then
    raise exception 'case orders_screen sets its search_path failed'; end if;
  if has_function_privilege('anon', 'public.orders_screen(timestamptz, boolean, bigint[])', 'execute') then
    raise exception 'case anon cannot call orders_screen failed'; end if;
  if not has_function_privilege('authenticated', 'public.orders_screen(timestamptz, boolean, bigint[])', 'execute') then
    raise exception 'case members call orders_screen failed'; end if;
end $$;

-- ================================================================ a member with the phone masked
select pg_temp.as_member('00000000-0000-4000-8000-000000300a01');
do $$ declare r json; o json; begin
  r := public.orders_screen('2098-12-31T00:00:00Z', false, null);
  -- the window, newest first: the deleted one and the ones before p_from are not there
  if pg_temp.ids(r, 'orders') <> '930101,930102' then raise exception 'case the screen''s orders (newest first, no deleted, none before p_from) failed: %', pg_temp.ids(r, 'orders'); end if;
  select e into o from json_array_elements(r -> 'orders') e where e ->> 'id' = '930101';
  if o ->> 'customer_phone' is not distinct from '01100930101' or o ->> 'customer_phone' is null then raise exception 'case the phone is masked (sensitive.customer_phone N) failed'; end if;
  if (o ->> 'total')::numeric <> 800 or o ->> 'status' <> 'جاري التنفيذ' or o -> 'archived_at' is null then raise exception 'case the order''s columns failed'; end if;
  if (select count(*) from json_object_keys(o)) <> 31 then raise exception 'case the order carries the adapter''s 31 columns failed: %', (select count(*) from json_object_keys(o)); end if;
  -- every line of those orders (a removed one too), in id order; their sub-orders
  if pg_temp.ids(r, 'items') <> '93010101,93010102,93010103,93010201' then raise exception 'case the lines (removed one included) failed: %', pg_temp.ids(r, 'items'); end if;
  if pg_temp.ids(r, 'subs') <> '9301011,9301012' then raise exception 'case the sub-orders failed'; end if;
  if (select (e ->> 'removed')::boolean from json_array_elements(r -> 'items') e where e ->> 'id' = '93010103') is not true then raise exception 'case a removed line says so failed'; end if;
  -- the added status of the shown order
  if pg_temp.ids(r, 'customs') <> '930102'
     or (select e ->> 'status_custom' from json_array_elements(r -> 'customs') e where e ->> 'id' = '930102') <> 'متابعة الشاشة' then
    raise exception 'case the added status failed'; end if;
  -- the pictures: both languages of a shown line's sku, the removed line's sku not asked
  if (select count(*) from json_array_elements(r -> 'products') e where e ->> 'sku' = 'SCR-300-A') <> 2 then raise exception 'case both languages of a product failed'; end if;
  if (select count(*) from json_array_elements(r -> 'products') e where e ->> 'sku' = 'SCR-300-B') <> 1 then raise exception 'case a shown line''s product failed'; end if;
  if exists (select 1 from json_array_elements(r -> 'products') e where e ->> 'sku' = 'SCR-300-GONE') then raise exception 'case a removed line''s product is not asked failed'; end if;
  -- the making days, the customer's shipping charges summed (not the maker's ride)
  if (select (e ->> 'days')::int from json_array_elements(r -> 'leads') e where e ->> 'product_id' = '9300011') is distinct from 12 then raise exception 'case the making days failed'; end if;
  if (select (e ->> 'amount')::numeric from json_array_elements(r -> 'ships') e where e ->> 'order_id' = '930101') is distinct from 75.50 then raise exception 'case the customer''s shipping charges failed'; end if;
  if exists (select 1 from json_array_elements(r -> 'ships') e where e ->> 'order_id' = '930102') then raise exception 'case no charges, no row failed'; end if;
  -- the lists
  if (select count(*) from json_array_elements(r -> 'vendors') e where e ->> 'id' in ('00000000-0000-4000-8000-000000300b01', '00000000-0000-4000-8000-000000300b02')) <> 2 then raise exception 'case the vendors failed'; end if;
  if (select (e ->> 'lead_days')::int from json_array_elements(r -> 'vendors') e where e ->> 'id' = '00000000-0000-4000-8000-000000300b01') is distinct from 9 then raise exception 'case the maker''s making days failed'; end if;
  if json_array_length(r -> 'statuses') <> (select count(*) from public.status_map) then raise exception 'case the statuses failed'; end if;
  if (select e ->> 'base' from json_array_elements(r -> 'statuses') e where e ->> 'system_status' = 'متابعة الشاشة') <> 'جاري التنفيذ' then raise exception 'case a status''s base failed'; end if;
  if json_array_length(r -> 'states') <> (select count(*) from public.woo_states) then raise exception 'case the states failed'; end if;
  if (r ->> 'archived')::bigint <> (select count(*) from public.orders_v where archived_at is not null) or (r ->> 'archived')::bigint < 1 then raise exception 'case the archive''s count failed'; end if;
  -- with p_old: the archived order before p_from joins (the one not archived does not)
  r := public.orders_screen('2098-12-31T00:00:00Z', true, null);
  if pg_temp.ids(r, 'orders') <> '930101,930102,930103' then raise exception 'case p_old adds the archived orders before p_from failed: %', pg_temp.ids(r, 'orders'); end if;
  if position('93010301' in pg_temp.ids(r, 'items')) = 0 then raise exception 'case the archived order''s lines failed'; end if;
  -- p_ids: those orders only (any date), a deleted one not returned, the vendors their lines name, no lists
  r := public.orders_screen(null, false, array[930102, 930104, 930103]::bigint[]);
  if pg_temp.ids(r, 'orders') <> '930102,930103' then raise exception 'case p_ids reads those orders (not the deleted one) failed: %', pg_temp.ids(r, 'orders'); end if;
  if pg_temp.ids(r, 'items') <> '93010201,93010301' then raise exception 'case p_ids reads their lines failed'; end if;
  if (select count(*) from json_array_elements(r -> 'vendors')) <> 2 then raise exception 'case p_ids reads the vendors of their lines failed'; end if;
  if r -> 'statuses' is not null and json_typeof(r -> 'statuses') <> 'null' then raise exception 'case p_ids has no statuses failed'; end if;
  if r -> 'archived' is not null and json_typeof(r -> 'archived') <> 'null' then raise exception 'case p_ids has no archive count failed'; end if;
  r := public.orders_screen(null, false, array[930105]::bigint[]);
  if pg_temp.ids(r, 'orders') <> '930105' then raise exception 'case p_ids reads an order of any date failed'; end if;
end $$;
reset role;

-- ================================================================ a member who sees the phone
select pg_temp.as_member('00000000-0000-4000-8000-000000300a02');
do $$ declare r json; begin
  r := public.orders_screen('2098-12-31T00:00:00Z', false, null);
  if (select e ->> 'customer_phone' from json_array_elements(r -> 'orders') e where e ->> 'id' = '930101') <> '01100930101' then
    raise exception 'case the phone in full (sensitive.customer_phone F) failed'; end if;
end $$;
reset role;

-- ================================================================ a member without orders.view: empty lists, no error
select pg_temp.as_member('00000000-0000-4000-8000-000000300a03');
do $$ declare r json; begin
  r := public.orders_screen('2098-12-31T00:00:00Z', true, null);
  if json_array_length(r -> 'orders') <> 0 or json_array_length(r -> 'items') <> 0 or json_array_length(r -> 'subs') <> 0 or json_array_length(r -> 'ships') <> 0 then
    raise exception 'case no orders.view = empty lists failed'; end if;
  if (r ->> 'archived')::bigint <> 0 then raise exception 'case no orders.view = no archive count failed'; end if;
  r := public.orders_screen(null, false, array[930101]::bigint[]);
  if json_array_length(r -> 'orders') <> 0 then raise exception 'case no orders.view = no order by id failed'; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_orders_screen: ok'; end $$;
rollback;
