-- Tests for 0268 (ship-money-pickup phase ب — Safwat 15 / 19 Dec, decisions 7–17): an order may have more than one shipment (a whole one
-- and a maker's part of a group order); «شحن مع… › المبتكر» (tracking_maker_open) with the four ways the customer pays — instapay /
-- wallet = a customer deposit in its account, the maker's courier = a «تحصيل المبتكر» withdraw on the maker (once an order × maker),
-- «مدفوع قبل كده» = nothing; a member never writes that kind directly; the maker shipment's «اتسلّمت» asks no money. Depends on 0001 …
-- 0268. One transaction, rolled back; NOTICE 'rls_ship_maker: ok' only if every case passed. Live-safe: made-up rows far from the site's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000268a01', 'mk-ops.dev@ibtekr.local', '0100268a01'),
  ('00000000-0000-4000-8000-000000268a02', 'mk-acc.dev@ibtekr.local', '0100268a02'),
  ('00000000-0000-4000-8000-000000268a03', 'mk-noacc.dev@ibtekr.local', '0100268a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000268a01', 'عمليات مبتكر', 'mk-ops.dev@ibtekr.local', '0100268a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F","orders.edit":"F","accounts.add":"F","accounts.view":"F"}'),
  ('00000000-0000-4000-8000-000000268a02', 'حسابات فقط', 'mk-acc.dev@ibtekr.local', '0100268a02', 'accounts', 'active', '{"orders.view":"F","orders.status":"N","accounts.add":"F","accounts.view":"F"}'),
  ('00000000-0000-4000-8000-000000268a03', 'شحن من غير حسابات', 'mk-noacc.dev@ibtekr.local', '0100268a03', 'ops', 'active', '{"orders.view":"F","orders.status":"F","orders.edit":"F","accounts.add":"N"}');
insert into public.vendors (id, name) values
  ('00000000-0000-4000-8000-000000268b01', 'مبتكر كبير 267'), ('00000000-0000-4000-8000-000000268b02', 'مبتكر صغير 267');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (926701, '926701', 'عميل جماعي', '01000268001', 'جاري التنفيذ', 'processing', 'cod', 3000, 0, now()),
  (926702, '926702', 'عميل فردي', '01000268002', 'جاري التنفيذ', 'processing', 'cod', 1000, 200, now()),
  (926703, '926703', 'عميل محفظة', '01000268003', 'جاري التنفيذ', 'processing', 'cod', 800, 0, now()),
  (926704, '926704', 'عميل مدفوع', '01000268004', 'جاري التنفيذ', 'processing', 'bacs', 500, 0, now());
insert into public.order_items (id, order_id, name, qty, total, vendor_id, status) values
  (92670101, 926701, 'كنبة', 1, 2500, '00000000-0000-4000-8000-000000268b01', 'مؤكد'),
  (92670102, 926701, 'مخدة', 1, 500, '00000000-0000-4000-8000-000000268b02', 'مؤكد'),
  (92670201, 926702, 'ترابيزة', 1, 1000, '00000000-0000-4000-8000-000000268b01', 'مؤكد'),
  (92670301, 926703, 'لمبة', 1, 800, '00000000-0000-4000-8000-000000268b02', 'مؤكد'),
  (92670401, 926704, 'مراية', 1, 500, '00000000-0000-4000-8000-000000268b02', 'مؤكد');

do $$ begin
  if not exists (select 1 from public.shipping_companies where id = 'maker' and kind = 'manual') then raise exception 'case maker company failed'; end if;
  if (select count(*) from pg_indexes where indexname in ('order_tracking_whole', 'order_tracking_part')) <> 2 then raise exception 'case indexes failed'; end if;
end $$;

set local role authenticated;
-- a member never writes «تحصيل المبتكر» (or a move with an order) directly
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000268a02","role":"authenticated"}';
do $$ begin
  begin
    insert into public.acc_vendor_moves (vendor_id, on_date, direction, kind, amount) values ('00000000-0000-4000-8000-000000268b01', current_date, 'withdraw', 'تحصيل المبتكر', 10);
    raise exception 'case a member writes the kind failed';
  exception when insufficient_privilege then null; end;
  -- accounts without orders.status: no shipping
  begin perform public.tracking_maker_open(926702, '00000000-0000-4000-8000-000000268b01', 'paid', 0); raise exception 'case no status ships failed';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000268a01","role":"authenticated"}';
do $$
declare j jsonb; m record; n int;
begin
  -- a group order: the big maker's part, collected by his courier (2500) → his part shipment + «تحصيل المبتكر» 2500 on him
  j := public.tracking_maker_open(926701, '00000000-0000-4000-8000-000000268b01', 'maker', 2500, 'القطعة الكبيرة');
  if not (j->>'part')::boolean then raise exception 'case group = a part failed: %', j; end if;
  select * into m from public.acc_vendor_moves where id = (j->>'move')::bigint;
  if m.kind <> 'تحصيل المبتكر' or m.amount <> 2500 or m.direction <> 'withdraw' or m.order_id <> 926701 or m.vendor_id <> '00000000-0000-4000-8000-000000268b01' then
    raise exception 'case the collect move failed: %', row_to_json(m); end if;
  -- the small maker of the same order: a second shipment of the same order
  j := public.tracking_maker_open(926701, '00000000-0000-4000-8000-000000268b02', 'paid', 0);
  select count(*) into n from public.order_tracking where order_id = 926701 and finished_at is null;
  if n <> 2 then raise exception 'case two shipments for one order failed (%)', n; end if;
  -- the same maker's part twice: refused; a whole «شحن مع…» over the open parts: skipped
  begin perform public.tracking_maker_open(926701, '00000000-0000-4000-8000-000000268b01', 'paid', 0); raise exception 'case the part twice failed';
  exception when invalid_parameter_value then null; end;
  j := public.tracking_manual_open(array[926701]::bigint[], 'uber', null);
  if jsonb_array_length(j->'opened') <> 0 then raise exception 'case whole over parts failed: %', j; end if;
  -- the maker company never through the plain «شحن مع…»
  begin perform public.tracking_manual_open(array[926704]::bigint[], 'maker', null); raise exception 'case maker as plain failed';
  exception when invalid_parameter_value then null; end;
  -- a part's stage by its maker; «اتسلّمت» asks no money
  j := public.tracking_stage_set(926701, 'delivered', null, '00000000-0000-4000-8000-000000268b01');
  if (j->>'money')::boolean then raise exception 'case maker delivered money failed: %', j; end if;
  if (select stage from public.order_tracking where order_id = 926701 and vendor_id = '00000000-0000-4000-8000-000000268b02') <> 'waiting' then raise exception 'case the other part untouched failed'; end if;
  -- a one-maker order ships whole, instapay = a customer deposit in «حساب البنك» on top of the deposit (200 + 800)
  j := public.tracking_maker_open(926702, '00000000-0000-4000-8000-000000268b01', 'instapay', 800);
  if (j->>'part')::boolean then raise exception 'case one maker = whole failed'; end if;
  if (select deposit from public.orders where id = 926702) <> 1000 then raise exception 'case instapay deposit failed'; end if;
  if not exists (select 1 from public.acc_account_moves where order_id = 926702 and account = 'حساب البنك' and amount = 1000 and voided_at is null) then raise exception 'case instapay move failed'; end if;
  -- more than what is left: refused
  begin perform public.tracking_maker_open(926703, '00000000-0000-4000-8000-000000268b02', 'wallet', 900); raise exception 'case too much failed';
  exception when invalid_parameter_value then null; end;
  j := public.tracking_maker_open(926703, '00000000-0000-4000-8000-000000268b02', 'wallet', 800);
  if not exists (select 1 from public.acc_account_moves where order_id = 926703 and account like 'محفظة%' and amount = 800 and voided_at is null) then raise exception 'case wallet move failed'; end if;
  -- a maker not on the order: refused
  begin perform public.tracking_maker_open(926704, '00000000-0000-4000-8000-000000268b01', 'paid', 0); raise exception 'case other maker failed';
  exception when invalid_parameter_value then null; end;
  -- paid: nothing written
  j := public.tracking_maker_open(926704, '00000000-0000-4000-8000-000000268b02', 'paid', 0);
  if j->>'move' is not null or (j->>'deposit')::boolean then raise exception 'case paid writes failed: %', j; end if;
  -- the collect move cannot be changed by a member
  begin update public.acc_vendor_moves set amount = 1 where order_id = 926701 and kind = 'تحصيل المبتكر'; raise exception 'case edit collect failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ب4: the internal request settles the collection move only — 300 carried on the maker, his deposit move untouched, no cash
insert into public.acc_vendor_moves (vendor_id, on_date, direction, kind, amount, note) values ('00000000-0000-4000-8000-000000268b01', current_date, 'withdraw', 'عربون', 150, 'عربون قديم');
insert into public.dokan_withdrawals (id, woo_vendor_id, vendor_id, amount, status) values (92670001, 92670001, '00000000-0000-4000-8000-000000268b01', 1750, 'approved');
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare d record; s record; mv bigint; n int;
begin
  -- the due list: 926701 is not «مكتمل» yet
  select count(*) into n from public.maker_collect_due(20) where order_id = 926701;
  if n <> 0 then raise exception 'case not completed yet failed'; end if;
  update public.orders set status = 'مكتمل' where id = 926701;
  update public.vendors set woo_vendor_id = 92670001 where id = '00000000-0000-4000-8000-000000268b01';
  select * into d from public.maker_collect_due(20) where order_id = 926701;
  if d.move_id is null or d.amount <> 2500 then raise exception 'case due failed'; end if;
  select * into s from public.acc_settle_collect(92670001, d.move_id);
  if s.consumed <> 1750 or s.carry_out <> 750 or s.cash <> 0 then raise exception 'case settle collect failed: %', row_to_json(s); end if;
  if exists (select 1 from public.acc_vendor_moves where kind = 'عربون' and note = 'عربون قديم' and settled_by is not null) then raise exception 'case other moves untouched failed'; end if;
  if not (select internal from public.dokan_withdrawals where id = 92670001) then raise exception 'case internal failed'; end if;
  -- the normal settlement on the same request returns the same row
  select * into s from public.acc_settle_withdrawal(92670001, 'dokan', null);
  if s.moves <> 1 then raise exception 'case idempotent failed'; end if;
  select count(*) into n from public.maker_collect_due(20) where order_id = 926701;
  if n <> 0 then raise exception 'case settled not due failed'; end if;
end $$;

-- security review (19 Dec): a request above the collected move is refused; money without accounts.add is refused, «مدفوع» is not
insert into public.acc_vendor_moves (vendor_id, on_date, direction, kind, amount, order_id) values ('00000000-0000-4000-8000-000000268b02', current_date, 'withdraw', 'تحصيل المبتكر', 100, 926703);
insert into public.dokan_withdrawals (id, woo_vendor_id, vendor_id, amount, status) values (92670002, 92670002, '00000000-0000-4000-8000-000000268b02', 150, 'approved');
do $$ declare mv bigint; begin
  select id into mv from public.acc_vendor_moves where order_id = 926703 and kind = 'تحصيل المبتكر' and amount = 100;
  begin perform public.acc_settle_collect(92670002, mv); raise exception 'case request above the move failed';
  exception when sqlstate '22023' then null; end;
end $$;
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (926705, '926705', 'عميل صلاحية', '01000268005', 'جاري التنفيذ', 'processing', 'cod', 600, 0, now());
insert into public.order_items (id, order_id, name, qty, total, vendor_id, status) values (92670501, 926705, 'شمعة', 1, 600, '00000000-0000-4000-8000-000000268b02', 'مؤكد');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000268a03","role":"authenticated"}';
do $$ declare j jsonb; begin
  begin perform public.tracking_maker_open(926705, '00000000-0000-4000-8000-000000268b02', 'maker', 600); raise exception 'case maker without accounts failed';
  exception when insufficient_privilege then null; end;
  begin perform public.tracking_maker_open(926705, '00000000-0000-4000-8000-000000268b02', 'instapay', 600); raise exception 'case instapay without accounts failed';
  exception when insufficient_privilege then null; end;
  j := public.tracking_maker_open(926705, '00000000-0000-4000-8000-000000268b02', 'paid', 0);
  if j->>'move' is not null then raise exception 'case paid without accounts failed'; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_ship_maker: ok'; end $$;
rollback;
