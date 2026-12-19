-- Tests for 0268 (ship-money-pickup phase ج / د): bosta_pickups keeps the maker's lines (item_ids) and when they moved (lines_done_at),
-- and where the pickup is from (source: maker | warehouse); a member reads them and writes none. One transaction, rolled back; NOTICE
-- 'rls_ship_pickup: ok' only if every case passed.
begin;
do $$ begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'bosta_pickups'
       and column_name in ('item_ids', 'lines_done_at', 'source')) <> 3 then raise exception 'case columns failed'; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.bosta_pickups'::regclass and contype = 'c'
                 and pg_get_constraintdef(oid) like '%source%warehouse%') then raise exception 'case source check failed'; end if;
  if not has_column_privilege('authenticated', 'public.bosta_pickups', 'item_ids', 'select') then raise exception 'case read failed'; end if;
  if has_column_privilege('authenticated', 'public.bosta_pickups', 'item_ids', 'update') or has_table_privilege('authenticated', 'public.bosta_pickups', 'insert') then
    raise exception 'case no member write failed';
  end if;
end $$;
-- د2: the warehouse pickup the courier took → pieces out, consolidation shipped, products «تم الشحن للعميل», order «قيد الشحن» — once
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (926801, '926801', 'عميل مخزن', '01000268001', 'جاري التنفيذ', 'processing', 'cod', 900, 0, now()),
  (926802, '926802', 'عميل ملغي', '01000268002', 'ملغي', 'cancelled', 'cod', 500, 0, now());
insert into public.order_items (id, order_id, name, qty, total, status) values
  (92680101, 926801, 'مخدة', 1, 400, 'وصل المخزن'), (92680102, 926801, 'كوباية', 1, 500, 'قيد التنفيذ'), (92680201, 926802, 'لمبة', 1, 500, 'وصل المخزن');
insert into public.inv_lots (id, reason, status, sku, name, order_id, item_id, mode) values
  ('00000000-0000-4000-8000-000000268c01', 'تجميع أوردر', 'متاح', 'SKU268', 'مخدة', 926801, 92680101, 'أمانة');
insert into public.inv_moves (lot_id, type, qty) values ('00000000-0000-4000-8000-000000268c01', 'in', 2);
insert into public.inv_consolidations (id, order_id) values ('00000000-0000-4000-8000-000000268d01', 926801);
insert into public.bosta_pickups (vendor_name, location_id, location_name, scheduled_date, slot, source, pickup_id, state, deliveries)
values ('المخزن', 'WH1', 'مكتب فيصل', current_date, '10:00 to 13:00', 'warehouse', 'PKW', 'sent',
  '[{"kind":"order","order_id":926801,"delivery":"dW1"},{"kind":"order","order_id":926802,"delivery":"dW2"}]');
do $$ declare ids bigint[]; pk bigint; begin
  select id into pk from public.bosta_pickups where pickup_id = 'PKW';
  ids := public.bosta_warehouse_shipped(pk);
  if ids <> array[926801::bigint] then raise exception 'case moved orders failed: %', ids; end if;
  if public.inv_lot_on_hand('00000000-0000-4000-8000-000000268c01') <> 0 then raise exception 'case pieces out failed'; end if;
  if (select status from public.inv_consolidations where id = '00000000-0000-4000-8000-000000268d01') <> 'shipped' then raise exception 'case consolidation failed'; end if;
  if (select status from public.order_items where id = 92680101) <> 'تم الشحن للعميل' then raise exception 'case line failed'; end if;
  if (select status from public.order_items where id = 92680102) <> 'قيد التنفيذ' then raise exception 'case other line untouched failed'; end if;
  if (select status from public.orders where id = 926802) <> 'ملغي' then raise exception 'case cancelled order failed'; end if;
  -- once
  ids := public.bosta_warehouse_shipped(pk);
  if cardinality(ids) <> 0 or (select count(*) from public.inv_moves where lot_id = '00000000-0000-4000-8000-000000268c01') <> 2 then raise exception 'case once failed'; end if;
end $$;
set local role authenticated;
do $$ begin
  begin perform public.bosta_warehouse_shipped(1); raise exception 'case member call failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_ship_pickup: ok'; end $$;
rollback;
