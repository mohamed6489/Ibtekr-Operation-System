-- Tests for 0279 (Safwat 21 Dec — «حساب بوسطة» follows Bosta's wallet): bosta_pickup_fee — server only, once a pickup, the fee from
-- settings «bosta».pickup_fee (70 when not set), nothing before bosta_fees_from(); the table read with accounts.view only; the wipe map;
-- bosta_cashout_info's amount = the whole account through the day before − the transfers before (a correction by hand counts).
-- One transaction, rolled back; NOTICE 'rls_bosta_fees: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000279a01', 'fee-acc.dev@ibtekr.local', '0100279a01'),
  ('00000000-0000-4000-8000-000000279a02', 'fee-none.dev@ibtekr.local', '0100279a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000279a01', 'حسابات', 'fee-acc.dev@ibtekr.local', '0100279a01', 'accounts', 'active', '{"accounts.view":"F"}'),
  ('00000000-0000-4000-8000-000000279a02', 'من غير حسابات', 'fee-none.dev@ibtekr.local', '0100279a02', 'viewer', 'active', '{"accounts.view":"N"}');

do $$ begin
  if (select count(*) from public.data_wipe_map() where section = 'accounts' and tbl = 'bosta_pickup_fees') <> 1 then raise exception 'case wipe map failed'; end if;
end $$;

-- a member calls nothing
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000279a01","role":"authenticated"}';
do $$ begin
  begin perform public.bosta_pickup_fee('pk1', (now() at time zone 'Africa/Cairo')::date); raise exception 'case a member records failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare j jsonb; m record; d date := greatest((now() at time zone 'Africa/Cairo')::date, (public.bosta_fees_from() at time zone 'Africa/Cairo')::date);
begin
  if public.bosta_pickup_fee('pkOld', (public.bosta_fees_from() at time zone 'Africa/Cairo')::date - 1)->>'skipped' <> 'before' then raise exception 'case before failed'; end if;
  begin perform public.bosta_pickup_fee('bad id!', d); raise exception 'case a bad id failed';
  exception when invalid_parameter_value then null; end;
  j := public.bosta_pickup_fee('pk1', d);
  select * into m from public.acc_account_moves where id = (j->>'move')::bigint;
  if m.account <> 'حساب بوسطة' or m.direction <> 'withdraw' or m.amount <> 70 then raise exception 'case the default fee failed: %', row_to_json(m); end if;
  if public.bosta_pickup_fee('pk1', d)->>'skipped' <> 'recorded' then raise exception 'case once failed'; end if;
end $$;
reset role;
-- the fee from the settings
insert into public.settings (section, data) values ('bosta', '{"pickup_fee":"55"}')
  on conflict (section) do update set data = public.settings.data || '{"pickup_fee":"55"}';
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare j jsonb; d date := greatest((now() at time zone 'Africa/Cairo')::date, (public.bosta_fees_from() at time zone 'Africa/Cairo')::date);
begin
  j := public.bosta_pickup_fee('pk2', d);
  if (j->>'amount')::numeric <> 55 then raise exception 'case the settings fee failed: %', j; end if;
end $$;
reset role;

-- the table: accounts.view only
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000279a02","role":"authenticated"}';
do $$ begin if exists (select 1 from public.bosta_pickup_fees) then raise exception 'case no accounts reads failed'; end if; end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000279a01","role":"authenticated"}';
do $$ begin if (select count(*) from public.bosta_pickup_fees where pickup_id in ('pk1', 'pk2')) <> 2 then raise exception 'case accounts reads failed'; end if; end $$;
reset role;

-- the transfer's amount: everything in «حساب بوسطة» through the day before (a correction by hand too), minus the transfers before
delete from public.bosta_cashouts where true;
update public.acc_account_moves set voided_at = now() where account = 'حساب بوسطة' and voided_at is null;
insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, dup_ok) values
  ('حساب بوسطة', '2026-02-02', 'deposit', 1000, 'تصحيح بالإيد', 'other', 'تصحيح', true),
  ('حساب بوسطة', '2026-02-03', 'withdraw', 70, 'رسوم بيك أب', 'other', 'بوسطة', true),
  ('حساب بوسطة', '2026-02-05', 'deposit', 500, 'بعد اليوم', 'other', 'بوسطة', true);
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare j jsonb;
begin
  j := public.bosta_cashout_info('2026-02-04');
  if (j->>'amount')::numeric <> 930 or (j->>'shipments')::int <> 0 then raise exception 'case the amount failed: %', j; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_bosta_fees: ok'; end $$;
rollback;
