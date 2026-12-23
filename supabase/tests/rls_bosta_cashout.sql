-- Tests for 0240 + 0267 (by period — daily or weekly, the carry, the opening transfer). Tests for 0240 (the shipping plan task 6 — Safwat 7 / 12 Dec, decision 13): Bosta's Wednesday transfer — the week's net is the Bosta
-- money moves dated Wednesday–Tuesday before it (a voided one left out); «حولت» = one transfer «حساب بوسطة» → the account, once a week,
-- accounts.add = F; the alert's rule exists for the accounts team. Depends on 0001 … 0240. One transaction, rolled back; NOTICE
-- 'rls_bosta_cashout: ok' only if every case passed. Live-safe: a made-up member and orders, a past week, rolled back.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000240a01', 'cash-acc.dev@ibtekr.local', '0100240a01'),
  ('00000000-0000-4000-8000-000000240a02', 'cash-view.dev@ibtekr.local', '0100240a02'),
  ('00000000-0000-4000-8000-000000240a03', 'cash-none.dev@ibtekr.local', '0100240a03'),
  ('00000000-0000-4000-8000-000000240a04', 'cash-admin.dev@ibtekr.local', '0100240a04');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000240a01', 'حسابات بوسطة', 'cash-acc.dev@ibtekr.local', '0100240a01', 'accounts', 'active', '{"accounts.view":"F","accounts.add":"F"}'),
  ('00000000-0000-4000-8000-000000240a02', 'مشاهد حسابات', 'cash-view.dev@ibtekr.local', '0100240a02', 'viewer', 'active', '{"accounts.view":"F","accounts.add":"N"}'),
  ('00000000-0000-4000-8000-000000240a03', 'من غير حسابات', 'cash-none.dev@ibtekr.local', '0100240a03', 'viewer', 'active', '{"accounts.view":"N","accounts.add":"N"}'),
  ('00000000-0000-4000-8000-000000240a04', 'أدمن بوسطة', 'cash-admin.dev@ibtekr.local', '0100240a04', 'admin', 'active', '{}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (924001, '924001', 'عميل 1', '01000240001', 'مكتمل', 'completed', 'cod', 1000, 0, now()),
  (924002, '924002', 'عميل 2', '01000240002', 'مكتمل', 'completed', 'cod', 500, 0, now()),
  (924003, '924003', 'عميل 3', '01000240003', 'مكتمل', 'completed', 'cod', 700, 0, now());
-- a week far back: Wednesday 2026-01-07 → the shipments of 2025-12-31 … 2026-01-06
insert into public.acc_account_moves (id, account, on_date, direction, amount, note, beneficiary_kind, beneficiary, dup_ok) overriding system value values
  (924001, 'حساب بوسطة', '2025-12-31', 'deposit', 900, 'صافي شحنة', 'other', 'بوسطة', true),
  (924002, 'حساب بوسطة', '2026-01-06', 'deposit', 400, 'صافي شحنة', 'other', 'بوسطة', true),
  (924003, 'حساب بوسطة', '2026-01-07', 'deposit', 600, 'صافي شحنة — الأسبوع الجاي', 'other', 'بوسطة', true);
insert into public.order_tracking (order_id, company, delivery_id, stage, started_at, finished_at) values
  (924001, 'bosta', 'dC240a', 'delivered', '2025-12-28', '2025-12-31 10:00+02'),
  (924002, 'bosta', 'dC240b', 'delivered', '2026-01-02', '2026-01-06 10:00+02'),
  (924003, 'bosta', 'dC240c', 'delivered', '2026-01-03', '2026-01-07 10:00+02')
on conflict (order_id) where vendor_id is null do update set company = excluded.company, stage = excluded.stage, started_at = excluded.started_at, finished_at = excluded.finished_at;
insert into public.order_tracking_money (order_id, started_at, company, collected, cost, bearer, account, move_id) values
  (924001, '2025-12-28', 'bosta', 1000, 100, 'ibtekr', 'حساب بوسطة', 924001),
  (924002, '2026-01-02', 'bosta', 500, 100, 'ibtekr', 'حساب بوسطة', 924002),
  (924003, '2026-01-03', 'bosta', 700, 100, 'ibtekr', 'حساب بوسطة', 924003);

do $$ begin
  if public.bosta_cashout_week('2026-01-07') <> '2026-01-07' or public.bosta_cashout_week('2026-01-13') <> '2026-01-07' then raise exception 'case week failed'; end if;
  if (select count(*) from public.data_wipe_map() where section = 'accounts' and tbl = 'bosta_cashouts') <> 1 then raise exception 'case wipe map failed'; end if;
  if exists (select 1 from public.notif_sections) and not exists (select 1 from public.notif_rules where element = 'accounts' and type = 'bosta' and state = 'cashout') then
    raise exception 'case the rule failed'; end if;
end $$;

-- no token at all: refused (fail closed); the server key reads
do $$ begin
  begin perform public.bosta_cashout_info('2026-01-07'); raise exception 'case no token reads failed';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"role":"service_role"}';
do $$ begin if (public.bosta_cashout_info('2026-01-07')->>'shipments')::int <> 2 then raise exception 'case the server reads failed'; end if; end $$;

set local role authenticated;
-- a member with no accounts reads nothing
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000240a03","role":"authenticated"}';
do $$ begin
  begin perform public.bosta_cashout_info('2026-01-07'); raise exception 'case no accounts reads failed';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.bosta_cashouts) then raise exception 'case no accounts sees the table failed'; end if;
end $$;
-- the viewer reads the week, can't record it
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000240a02","role":"authenticated"}';
do $$
declare j jsonb;
begin
  j := public.bosta_cashout_info('2026-01-07');
  if (j->>'amount')::numeric <> 1300 or (j->>'shipments')::int <> 2 or j->>'from' <> '2025-12-31' or j->>'to' <> '2026-01-06' then raise exception 'case info failed: %', j; end if;
  begin perform public.bosta_cashout_set('2026-01-07', 1300, 'حساب البنك'); raise exception 'case a viewer records failed';
  exception when insufficient_privilege then null; end;
  -- 0267: any day (a daily transfer): Thursday 2026-01-08 covers everything through the Wednesday
  if (public.bosta_cashout_info('2026-01-08')->>'shipments')::int <> 3 then raise exception 'case a daily day failed'; end if;
end $$;

-- the accounts member records it once
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000240a01","role":"authenticated"}';
do $$
declare j jsonb; m record; p record;
begin
  begin perform public.bosta_cashout_set('2026-01-07', 1300, 'حساب بوسطة'); raise exception 'case to Bosta itself failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.bosta_cashout_set('2026-01-07', 1300, 'حساب مش موجود'); raise exception 'case an unknown account failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.bosta_cashout_set('2026-01-07', 0, 'حساب البنك'); raise exception 'case a zero amount failed';
  exception when invalid_parameter_value then null; end;
  j := public.bosta_cashout_set('2026-01-07', 1250, 'حساب البنك');
  select * into m from public.acc_account_moves where id = (j->>'move')::bigint;
  if m.account <> 'حساب بوسطة' or m.direction <> 'withdraw' or m.amount <> 1250 or m.beneficiary_kind <> 'account' or m.beneficiary <> 'حساب البنك' then raise exception 'case the move failed: %', row_to_json(m); end if;
  select * into p from public.acc_account_moves where id = m.pair_id;
  if p.account <> 'حساب البنك' or p.direction <> 'deposit' or p.amount <> 1250 then raise exception 'case the other side failed: %', row_to_json(p); end if;
  if (select expected from public.bosta_cashouts where week = '2026-01-07') <> 1300 then raise exception 'case expected failed'; end if;
  begin perform public.bosta_cashout_set('2026-01-07', 1250, 'حساب البنك'); raise exception 'case twice failed';
  exception when unique_violation then null; end;
  if public.bosta_cashout_info('2026-01-07')->'recorded' is null then raise exception 'case recorded failed'; end if;
  begin perform public.bosta_cashout_set((now() at time zone 'Africa/Cairo')::date + 14 - ((extract(isodow from now() at time zone 'Africa/Cairo')::int - 3 + 7) % 7), 10, 'حساب البنك');
    raise exception 'case a future week failed';
  exception when invalid_parameter_value then null; end;
  -- 0267 (decision 2 + 6): the next day starts after the recorded period; the 50 left behind comes with it
  j := public.bosta_cashout_info('2026-01-09');
  if j->>'from' <> '2026-01-07' or j->>'to' <> '2026-01-08' or (j->>'net')::numeric <> 600 or (j->>'carry')::numeric <> 50 or (j->>'amount')::numeric <> 650 or (j->>'shipments')::int <> 1 then
    raise exception 'case the next period failed: %', j; end if;
  -- a switch from weekly to daily mid-week: the Wednesday after (2026-01-14) still starts after the last transfer — nothing twice
  j := public.bosta_cashout_set('2026-01-09', 650, 'حساب البنك');
  j := public.bosta_cashout_info('2026-01-14');
  -- 0279: the account is what counts — 1900 in, 1250 + 650 sent = nothing left (the old carry counted the 50 again after it was paid)
  if j->>'from' <> '2026-01-09' or (j->>'shipments')::int <> 0 or (j->>'carry')::numeric <> 0 or (j->>'amount')::numeric <> 0 then raise exception 'case after a daily one failed: %', j; end if;
  -- an older day after a later one is refused
  begin perform public.bosta_cashout_set('2026-01-08', 10, 'حساب البنك'); raise exception 'case an older day failed';
  exception when invalid_parameter_value then null; end;
  -- the opening transfer: the admin's only
  begin perform public.bosta_cashout_open('حساب البنك'); raise exception 'case a member opens failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- the opening transfer (decision 5) — once, when no transfer is recorded, the whole balance
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000240a04","role":"authenticated","aal":"aal2"}';
do $$ begin
  begin perform public.bosta_cashout_open('حساب البنك'); raise exception 'case opening twice failed';
  exception when unique_violation then null; end;
end $$;
reset role;
delete from public.bosta_cashouts where true;
insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, dup_ok) values
  ('حساب بوسطة', (now() at time zone 'Africa/Cairo')::date, 'deposit', 777, 'رصيد قبل الافتتاحي', 'other', 'بوسطة', true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000240a04","role":"authenticated","aal":"aal2"}';
do $$
declare j jsonb; b numeric; c record;
begin
  j := public.bosta_cashout_open('حساب البنك');
  select round(coalesce(sum(case when direction = 'deposit' then amount else -amount end), 0), 2) into b from public.acc_account_moves where account = 'حساب بوسطة' and voided_at is null;
  if b <> 0 then raise exception 'case the opening empties the balance failed: %', b; end if;
  select * into c from public.bosta_cashouts where week = (j->>'week')::date;
  if c.amount <> c.expected or c.period_to <> (now() at time zone 'Africa/Cairo')::date then raise exception 'case the opening row failed'; end if;
  if (public.bosta_cashout_info(((now() at time zone 'Africa/Cairo')::date + 1))->>'from')::date <> (now() at time zone 'Africa/Cairo')::date + 1 then raise exception 'case after the opening failed'; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_bosta_cashout: ok'; end $$;
rollback;
