-- Tests for 0274 (Safwat 20 Dec — the opening Bosta transfer with the amount typed): bosta_balance() for accounts.view ≠ N only;
-- bosta_cashout_open(account, amount) — more than the balance refused, a part recorded with expected = the balance so the rest is
-- carried into the next transfer, null = the whole balance. One transaction, rolled back; NOTICE 'rls_bosta_open_amount: ok' only if
-- every case passed. Live-safe: made-up members, rolled back.

begin;
delete from public.bosta_cashouts where true;
insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000274a01', 'open-admin.dev@ibtekr.local', '0100274a01'),
  ('00000000-0000-4000-8000-000000274a02', 'open-none.dev@ibtekr.local', '0100274a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000274a01', 'أدمن الافتتاحي', 'open-admin.dev@ibtekr.local', '0100274a01', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000274a02', 'من غير حسابات', 'open-none.dev@ibtekr.local', '0100274a02', 'viewer', 'active', '{"accounts.view":"N"}');
-- whatever «حساب بوسطة» held before, zeroed, then 1000
insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, dup_ok)
select 'حساب بوسطة', (now() at time zone 'Africa/Cairo')::date, case when b > 0 then 'withdraw' else 'deposit' end, abs(b), 'تصفير للاختبار', 'other', 'بوسطة', true
  from (select coalesce(sum(case when direction = 'deposit' then amount else -amount end), 0) as b from public.acc_account_moves
         where account = 'حساب بوسطة' and voided_at is null) s where b <> 0;
insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, dup_ok) values
  ('حساب بوسطة', (now() at time zone 'Africa/Cairo')::date, 'deposit', 1000, 'رصيد قبل الافتتاحي', 'other', 'بوسطة', true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000274a02","role":"authenticated","aal":"aal2"}';
do $$ begin
  begin perform public.bosta_balance(); raise exception 'case balance without accounts.view failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000274a01","role":"authenticated","aal":"aal2"}';
do $$
declare j jsonb; c record; t date := (now() at time zone 'Africa/Cairo')::date;
begin
  if public.bosta_balance() <> 1000 then raise exception 'case the balance failed: %', public.bosta_balance(); end if;
  begin perform public.bosta_cashout_open('حساب البنك', 1000.01); raise exception 'case more than the balance failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.bosta_cashout_open('حساب البنك', 0); raise exception 'case zero failed';
  exception when invalid_parameter_value then null; end;
  j := public.bosta_cashout_open('حساب البنك', 600);
  if (j->>'amount')::numeric <> 600 or (j->>'left')::numeric <> 400 then raise exception 'case the part failed: %', j; end if;
  if public.bosta_balance() <> 400 then raise exception 'case the balance after failed'; end if;
  select * into c from public.bosta_cashouts where week = t;
  if c.amount <> 600 or c.expected <> 1000 then raise exception 'case the row failed'; end if;
  -- the 400 left behind comes with the next transfer
  if (public.bosta_cashout_info(t + 1)->>'carry')::numeric <> 400 then raise exception 'case the carry failed: %', public.bosta_cashout_info(t + 1); end if;
  begin perform public.bosta_cashout_open('حساب البنك'); raise exception 'case opening twice failed';
  exception when unique_violation then null; end;
end $$;
reset role;

-- null = the whole balance
delete from public.bosta_cashouts where true;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000274a01","role":"authenticated","aal":"aal2"}';
do $$
declare j jsonb;
begin
  j := public.bosta_cashout_open('حساب البنك');
  if (j->>'amount')::numeric <> 400 or public.bosta_balance() <> 0 then raise exception 'case the whole failed: %', j; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_bosta_open_amount: ok'; end $$;
rollback;
