-- Tests for 0239 (the shipping plan task 5 — Safwat 7 / 12 Dec, decision 12): a delivered Bosta shipment from 12 Dec 2026 (Cairo) on =
-- its net (Bosta's cod − Bosta's shipmentFees) as one move in «حساب بوسطة» (a withdraw when the fees are more), no expense, once a
-- shipment; a returned shipment, one delivered before the start day, a manual company's and a member's call are refused or skipped;
-- the functions are server only. Depends on 0001 … 0239. One transaction, rolled back; NOTICE 'rls_bosta_money: ok' only if every case
-- passed. Live-safe: made-up orders far from the site's, rolled back.

begin;

insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (923901, '923901', 'عميل بوسطة 1', '01000239001', 'قيد الشحن', 'processing', 'cod', 1700, 150, now()),
  (923902, '923902', 'عميل بوسطة 2', '01000239002', 'قيد الشحن', 'processing', 'bacs', 900, 0, now()),
  (923903, '923903', 'عميل مرتجع', '01000239003', 'قيد الشحن', 'processing', 'cod', 500, 0, now()),
  (923904, '923904', 'عميل قديم', '01000239004', 'قيد الشحن', 'processing', 'cod', 500, 0, now()),
  (923905, '923905', 'مرتجع قديم', '01000239005', 'قيد الشحن', 'processing', 'cod', 500, 0, now());
insert into public.order_tracking (order_id, company, delivery_id, stage, started_at, finished_at) values
  (923901, 'bosta', 'dT239a', 'delivered', now() - interval '3 days', greatest(now(), public.tracking_bosta_money_from() + interval '1 hour')),
  (923902, 'bosta', 'dT239b', 'delivered', now() - interval '3 days', greatest(now(), public.tracking_bosta_money_from() + interval '2 hours')),
  (923903, 'bosta', 'dT239c', 'returned', now() - interval '3 days', greatest(now(), public.bosta_fees_from() + interval '1 hour')),
  (923905, 'bosta', 'dT239e', 'returned', now() - interval '9 days', public.bosta_fees_from() - interval '1 hour'),
  (923904, 'bosta', 'dT239d', 'delivered', now() - interval '9 days', public.tracking_bosta_money_from() - interval '1 day')
on conflict (order_id) where vendor_id is null do update set company = excluded.company, delivery_id = excluded.delivery_id, stage = excluded.stage,
  started_at = excluded.started_at, finished_at = excluded.finished_at;

-- a member can call none of it
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}';
do $$ begin
  begin perform public.tracking_bosta_money(923901, 1550, 122.5); raise exception 'case a member records failed';
  exception when insufficient_privilege then null; end;
  begin perform * from public.tracking_bosta_due(10); raise exception 'case a member reads the due list failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare j jsonb; due bigint[]; m record; n int;
begin
  select array_agg(order_id order by order_id) into due from public.tracking_bosta_due(50) where order_id between 923900 and 923999;
  -- 0279: a return from bosta_fees_from() on is due too (its fees); one before it is not
  if due is distinct from array[923901, 923902, 923903]::bigint[] then raise exception 'case due failed: %', due; end if;
  -- the net deposit
  j := public.tracking_bosta_money(923901, 1550, 122.5);
  if (j->>'net')::numeric <> 1427.5 then raise exception 'case net failed: %', j; end if;
  select * into m from public.acc_account_moves where id = (j->>'move')::bigint;
  if m.account <> 'حساب بوسطة' or m.direction <> 'deposit' or m.amount <> 1427.5 or m.voided_at is not null then raise exception 'case the move failed: %', row_to_json(m); end if;
  if m.note like '%0100%' or m.note not like '%IB-923901%' then raise exception 'case the note failed: %', m.note; end if;
  select count(*) into n from public.order_tracking_money where order_id = 923901 and company = 'bosta' and collected = 1550 and cost = 122.5 and expense_id is null;
  if n <> 1 then raise exception 'case the money row failed'; end if;
  -- once
  j := public.tracking_bosta_money(923901, 1550, 122.5);
  if j->>'skipped' <> 'recorded' then raise exception 'case once failed: %', j; end if;
  -- a prepaid order: the fees come out of the account
  j := public.tracking_bosta_money(923902, 0, 110.82);
  select * into m from public.acc_account_moves where id = (j->>'move')::bigint;
  if m.direction <> 'withdraw' or m.amount <> 110.82 then raise exception 'case prepaid failed: %', row_to_json(m); end if;
  -- a return and an old delivery are skipped; a manual company's too
  -- 0279: a return = Bosta's fees out of the account, the collection never counted
  j := public.tracking_bosta_money(923903, 500, 90);
  select * into m from public.acc_account_moves where id = (j->>'move')::bigint;
  if m.direction <> 'withdraw' or m.amount <> 90 or m.note not like '%مرتجع%IB-923903%' then raise exception 'case a return failed: %', row_to_json(m); end if;
  if (select collected from public.order_tracking_money where order_id = 923903) <> 0 then raise exception 'case a return collected failed'; end if;
  if public.tracking_bosta_money(923905, 500, 90)->>'skipped' <> 'before' then raise exception 'case a return before the fees day failed'; end if;
  if public.tracking_bosta_money(923904, 500, 90)->>'skipped' <> 'before' then raise exception 'case before the start day failed'; end if;
  begin perform public.tracking_bosta_money(923901, -1, 10); raise exception 'case a negative cod failed';
  exception when invalid_parameter_value then null; end;
  if exists (select 1 from public.tracking_bosta_due(50) where order_id between 923900 and 923999) then raise exception 'case nothing left due failed'; end if;
  if (select count(*) from public.acc_expenses where details like '%IB-92390%') <> 0 then raise exception 'case no expense failed'; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_bosta_money: ok'; end $$;
rollback;
