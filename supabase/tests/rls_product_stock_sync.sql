-- Tests for 0273 (product stock stage 2 — Safwat 19 Dec, docs/superpowers/plans/2026-12-19-product-stock.md): a live order line takes
-- the hub's free pieces first then the maker's ready ones (maker_ready goes down); a cancel gives the maker's back; pulling closes the
-- hub take; the switch (product_stock_sync_set) needs products.edit F and the mirror's SKU; product_stock_due() tells the site's figure
-- and the put-back when the switch goes off. One transaction, rolled back; NOTICE 'rls_product_stock_sync: ok'. Made-up rows only.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000273a01', 'sync.edit@ibtekr.local', '0100273a01'), ('00000000-0000-4000-8000-000000273a02', 'sync.view@ibtekr.local', '0100273a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000273a01', 'محرر المنتجات', 'sync.edit@ibtekr.local', '0100273a01', 'cs', 'active', '{"products.view":"F","products.edit":"F"}'),
  ('00000000-0000-4000-8000-000000273a02', 'مشاهد المنتجات', 'sync.view@ibtekr.local', '0100273a02', 'cs', 'active', '{"products.view":"F","products.edit":"N"}');
insert into public.products (id, sku, name, status, permalink) values (9927301, 'ZZ-SYNC-273', 'منتج تجربة', 'publish', 'https://example.test/p');
-- the hub: 2 «أمانة» pieces for sale; the maker says he has 3
insert into public.inv_lots (id, reason, status, sku, name, mode) values ('b7273000-0000-4000-8000-000000000001', 'متاح للبيع', 'متاح', 'ZZ-SYNC-273', 'قطعة', 'أمانة');
insert into public.inv_moves (lot_id, type, qty) values ('b7273000-0000-4000-8000-000000000001', 'in', 2);
insert into public.product_stock (sku, maker_ready) values ('ZZ-SYNC-273', 3);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000273a02","role":"authenticated"}';
do $$ begin
  begin perform public.product_stock_sync_set(9927301, '[{"sku":"ZZ-SYNC-273"}]', true, 'demand'); raise exception 'case view-only cannot switch failed';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000273a01","role":"authenticated"}';
do $$ declare r record; begin
  begin perform public.product_stock_sync_set(9927301, '[{"sku":"ZZ-OTHER"}]', true, 'demand'); raise exception 'case a SKU not the product''s is refused failed';
  exception when invalid_parameter_value then null; end;
  perform public.product_stock_sync_set(9927301, '[{"sku":"ZZ-SYNC-273"}]', true, 'demand');
  select * into r from public.product_stock where sku = 'ZZ-SYNC-273';
  if not r.site_sync or r.product_id <> 9927301 or r.sync_since is null or r.maker_ready <> 3 then raise exception 'case the switch is on failed: %', row_to_json(r); end if;
  begin perform public.product_stock_due(); raise exception 'case due is the server''s failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ declare d record; begin
  select * into d from public.product_stock_due() where sku = 'ZZ-SYNC-273';
  if d.desired <> '{"manage_stock":true,"stock_quantity":5,"backorders":"yes"}'::jsonb then raise exception 'case 2 hub + 3 maker = 5 on the site failed: %', d.desired; end if;
  if public.product_stock_desired(0, 'out') <> '{"manage_stock":true,"stock_quantity":0,"backorders":"no"}'::jsonb
     or public.product_stock_desired(0, 'demand') <> '{"manage_stock":false,"stock_status":"onbackorder"}'::jsonb then raise exception 'case the empty states failed'; end if;
end $$;

-- a live order of 3: 2 from the hub (pending), 1 from the maker (3 → 2); an old order (before the system) takes nothing
insert into public.orders (id, number, customer_name, status, placed_at) values
  (992730, '992730', 'عميلة تجربة', 'جاري التنفيذ', '2026-12-19T10:00:00Z'),
  (992731, '992731', 'عميلة قديمة', 'جاري التنفيذ', '2026-08-01T10:00:00Z');
insert into public.order_items (id, order_id, name, sku, qty, total) values (927301, 992730, 'سطر', 'ZZ-SYNC-273', 3, 900), (927302, 992731, 'سطر', 'ZZ-SYNC-273', 1, 300);
do $$ declare r record; d record; begin
  if (select qty from public.product_stock_takes where item_id = 927301 and src = 'hub') <> 2
     or (select qty from public.product_stock_takes where item_id = 927301 and src = 'maker') <> 1 then raise exception 'case hub first then maker failed'; end if;
  if exists (select 1 from public.product_stock_takes where item_id = 927302) then raise exception 'case an old order takes nothing failed'; end if;
  if (select maker_ready from public.product_stock where sku = 'ZZ-SYNC-273') <> 2 then raise exception 'case maker_ready goes down failed'; end if;
  select * into d from public.product_stock_due() where sku = 'ZZ-SYNC-273';
  if (d.desired->>'stock_quantity')::int <> 2 then raise exception 'case the site figure after the order (2 − 2 pending + 2) failed: %', d.desired; end if;
  select * into r from public.product_stock_list() where sku = 'ZZ-SYNC-273';
  if r.hub_pending <> 2 then raise exception 'case the list tells the pending hub take failed: %', row_to_json(r); end if;
end $$;

-- pulled: the hub take closes (the hub holds the pieces now); then the order is cancelled: the maker's piece comes back
update public.order_items set pulled = true where id = 927301;
do $$ begin
  if exists (select 1 from public.product_stock_takes where item_id = 927301 and src = 'hub' and closed_at is null) then raise exception 'case pulled closes the hub take failed'; end if;
  if not exists (select 1 from public.product_stock_takes where item_id = 927301 and src = 'maker' and closed_at is null) then raise exception 'case pulled keeps the maker take failed'; end if;
end $$;
update public.orders set status = 'ملغي' where id = 992730;
do $$ begin
  if (select maker_ready from public.product_stock where sku = 'ZZ-SYNC-273') <> 3 then raise exception 'case a cancel gives the maker''s piece back failed'; end if;
  if exists (select 1 from public.product_stock_takes where item_id = 927301 and closed_at is null) then raise exception 'case a cancel closes the takes failed'; end if;
end $$;

-- written: nothing due; switched off: the put-back is due (the site's own state before)
update public.product_stock p set pushed = d.desired, pushed_at = now(), site_before = '{"manage_stock":false,"stock_status":"instock"}'
  from public.product_stock_due() d where d.sku = p.sku and p.sku = 'ZZ-SYNC-273';
do $$ begin
  if exists (select 1 from public.product_stock_due() where sku = 'ZZ-SYNC-273') then raise exception 'case nothing due after the write failed'; end if;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000273a01","role":"authenticated"}';
select public.product_stock_sync_set(9927301, '[{"sku":"ZZ-SYNC-273"}]', false);
reset role;
do $$ declare d record; begin
  select * into d from public.product_stock_due() where sku = 'ZZ-SYNC-273';
  if d.site_sync or d.desired <> '{"manage_stock":false,"stock_status":"instock"}'::jsonb then raise exception 'case the switch off puts the site back failed: %', row_to_json(d); end if;
  if not exists (select 1 from public.data_wipe_map() where section = 'products' and tbl = 'product_stock_takes') then raise exception 'case the wipe map has the takes failed'; end if;
  raise notice 'rls_product_stock_sync: ok';
end $$;
rollback;
