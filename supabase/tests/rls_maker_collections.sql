-- Tests for 0278 («تحصيل خارجي» — Safwat 21 Dec, decision 12 in docs/superpowers/plans/2026-12-15-ship-money-pickup.md):
-- maker_collections() = each collection with the maker's earning and Ibtekr's share (an open one from the lines at Dokan's rate, a
-- settled one from its own request); accounts.view N reads nothing; an ordinary withdrawal never settles a collection move.
-- Depends on 0001 … 0278. One transaction, rolled back; NOTICE 'rls_maker_collections: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000278a01', 'col-acc.dev@ibtekr.local', '0100278a01'),
  ('00000000-0000-4000-8000-000000278a02', 'col-none.dev@ibtekr.local', '0100278a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000278a01', 'حسابات تحصيل', 'col-acc.dev@ibtekr.local', '0100278a01', 'accounts', 'active', '{"accounts.view":"F"}'),
  ('00000000-0000-4000-8000-000000278a02', 'من غير حسابات', 'col-none.dev@ibtekr.local', '0100278a02', 'ops', 'active', '{"accounts.view":"N"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-000000278b01', 'مبتكر تحصيل 278');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (927801, '927801', 'عميل أ', '01000278001', 'جاري التنفيذ', 'processing', 'cod', 49250, 0, now()),
  (927802, '927802', 'عميل ب', '01000278002', 'مكتمل', 'completed', 'cod', 1150, 0, now());
insert into public.order_items (id, order_id, name, qty, total, vendor_id, status, commission_rate, commission_fee) values
  (92780101, 927801, 'قطعة', 100, 49100, '00000000-0000-4000-8000-000000278b01', 'مؤكد', 30, 0),
  (92780201, 927802, 'قطعة', 1, 1000, '00000000-0000-4000-8000-000000278b01', 'مؤكد', 20, 10);
insert into public.acc_vendor_moves (id, vendor_id, on_date, direction, kind, amount, order_id) values
  (9278001, '00000000-0000-4000-8000-000000278b01', current_date, 'withdraw', 'تحصيل المبتكر', 49250, 927801),
  (9278002, '00000000-0000-4000-8000-000000278b01', current_date, 'withdraw', 'تحصيل المبتكر', 1150, 927802),
  (9278003, '00000000-0000-4000-8000-000000278b01', current_date, 'withdraw', 'عربون', 100, null);
insert into public.dokan_withdrawals (id, woo_vendor_id, vendor_id, amount, status, method, requested_at) values
  (9278901, 278, '00000000-0000-4000-8000-000000278b01', 790, 'approved', 'bank', now()),
  (9278902, 278, '00000000-0000-4000-8000-000000278b01', 5000, 'approved', 'bank', now());

do $$
declare s public.acc_vendor_settlements;
begin
  -- the second order's own collection request (Dokan credited 790): settled, Ibtekr's share 360
  s := public.acc_settle_collect(9278901, 9278002);
  if s.consumed <> 790 or s.carry_out <> 360 then raise exception 'case collect settle failed: %', row_to_json(s); end if;
  -- an ordinary withdrawal: the deposit move is settled, the open collection is not
  s := public.acc_settle_withdrawal(9278902, 'dokan');
  if s.moves <> 1 or s.moves_net <> 100 then raise exception 'case ordinary settle took a collection: %', row_to_json(s); end if;
  if (select settled_by from public.acc_vendor_moves where id = 9278001) is not null then raise exception 'case open collection stays open failed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000278a01","role":"authenticated"}';
do $$
declare r record;
begin
  select * into r from public.maker_collections() where move_id = 9278001;
  if r.earning <> 34370 or r.share <> 14880 or r.settled or not r.estimated then raise exception 'case open collection failed: %', row_to_json(r); end if;
  select * into r from public.maker_collections() where move_id = 9278002;
  if r.earning <> 790 or r.share <> 360 or not r.settled or r.estimated then raise exception 'case settled collection failed: %', row_to_json(r); end if;
  if exists (select 1 from public.maker_collections() where move_id = 9278003) then raise exception 'case other kinds left out failed'; end if;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000278a02","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.maker_collections() where move_id between 9278001 and 9278003) then raise exception 'case accounts.view N reads nothing failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_maker_collections: ok'; end $$;
rollback;
