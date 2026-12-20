-- Tests for 0271 (the products page's «المخزون» from the real stock — Safwat 19 Dec, docs/superpowers/plans/2026-12-19-product-stock.md):
-- product_stock_list counts a SKU's hub pieces by owner (on hand − held, «متاح للبيع» lots only) and the maker's ready pieces;
-- product_stock_set needs products.edit F, a member with products.view only reads, and the table takes no direct write.
-- One transaction, rolled back; NOTICE 'rls_product_stock: ok' only if every case passed. Live-safe: made-up members and SKUs.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000271a01', 'stock.edit@ibtekr.local', '0100271a01'), ('00000000-0000-4000-8000-000000271a02', 'stock.view@ibtekr.local', '0100271a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000271a01', 'محرر المنتجات', 'stock.edit@ibtekr.local', '0100271a01', 'cs', 'active', '{"products.view":"F","products.edit":"F"}'),
  ('00000000-0000-4000-8000-000000271a02', 'مشاهد المنتجات', 'stock.view@ibtekr.local', '0100271a02', 'cs', 'active', '{"products.view":"F","products.edit":"N","inventory.view":"N"}');
-- the hub: a «أمانة» lot with 3 pieces, one held for an order; a «ملك» lot with 2; a photo lot (not for sale) with 1
insert into public.inv_lots (id, reason, status, sku, name, mode) values
  ('b7271000-0000-4000-8000-000000000001', 'متاح للبيع', 'متاح', 'ZZ-STOCK-271', 'قطعة 1', 'أمانة'),
  ('b7271000-0000-4000-8000-000000000002', 'متاح للبيع', 'متاح', 'ZZ-STOCK-271', 'قطعة 1', 'ملك ابتكر'),
  ('b7271000-0000-4000-8000-000000000003', 'تصوير', 'مستني تصوير', 'ZZ-STOCK-271', 'قطعة 1', 'أمانة');
insert into public.inv_moves (lot_id, type, qty) values
  ('b7271000-0000-4000-8000-000000000001', 'in', 3), ('b7271000-0000-4000-8000-000000000001', 'reserve', 1),
  ('b7271000-0000-4000-8000-000000000002', 'in', 2), ('b7271000-0000-4000-8000-000000000003', 'in', 1);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000271a02","role":"authenticated"}';
do $$ declare r record; begin
  select * into r from public.product_stock_list() where sku = 'ZZ-STOCK-271';
  if r.hub_trust <> 2 or r.hub_mine <> 2 or r.hub_held <> 1 or r.maker_ready <> 0 then raise exception 'case the hub by owner failed: %', row_to_json(r); end if;
  begin perform public.product_stock_set(array['ZZ-STOCK-271'], 5, null, null); raise exception 'case view-only cannot set failed';
  exception when insufficient_privilege then null; end;
  begin insert into public.product_stock (sku, maker_ready) values ('ZZ-STOCK-271', 5); raise exception 'case no direct write failed';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000271a01","role":"authenticated"}';
do $$ declare r record; n int; begin
  n := public.product_stock_set(array['ZZ-STOCK-271', 'ZZ-STOCK-272'], 5, null, null);
  if n <> 2 then raise exception 'case two SKUs set failed (%)', n; end if;
  perform public.product_stock_set(array['ZZ-STOCK-272'], null, true, 'out');
  select * into r from public.product_stock where sku = 'ZZ-STOCK-272';
  if r.maker_ready <> 5 or not r.site_sync or r.when_out <> 'out' then raise exception 'case a null keeps what is there failed: %', row_to_json(r); end if;
  select * into r from public.product_stock_list() where sku = 'ZZ-STOCK-271';
  if r.maker_ready <> 5 or r.hub_trust <> 2 then raise exception 'case the list joins the maker''s pieces failed: %', row_to_json(r); end if;
  begin perform public.product_stock_set(array['ZZ-STOCK-271'], -1, null, null); raise exception 'case a negative is refused failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.product_stock_set(array['ZZ-STOCK-271'], null, null, 'later'); raise exception 'case a bad when_out is refused failed';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

do $$ begin
  if not exists (select 1 from public.data_wipe_map() where section = 'products' and tbl = 'product_stock') then raise exception 'case the wipe map has it failed'; end if;
  raise notice 'rls_product_stock: ok';
end $$;
rollback;
