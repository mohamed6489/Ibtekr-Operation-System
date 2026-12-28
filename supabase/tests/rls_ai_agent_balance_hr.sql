-- Tests for 0313_ai_agent_balance (an account's balance) and 0314_ai_agent_hr (the six HR numbers) — Instinct's packages 6–7, 27 Dec.
-- Depends on 0001 … 0314. One transaction, rolled back; NOTICE 'rls_ai_agent_balance_hr: ok' only if every case passed.
-- Live-safe: made-up members; the balance is read as a difference across days far ahead (2099), the HR counts as «at least».

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000313a1', 'bal-full.dev@ibtekr.local', '01000003131'),
  ('00000000-0000-4000-8000-0000000313a2', 'bal-none.dev@ibtekr.local', '01000003132'),
  ('00000000-0000-4000-8000-0000000313a3', 'hr-other.dev@ibtekr.local', '01000003133');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000313a1', 'رصيد كامل', 'bal-full.dev@ibtekr.local', '01000003131', 'accounts', 'active',
   '{"accounts.view":"F","hr.view":"F","sensitive.salaries":"F"}'),
  ('00000000-0000-4000-8000-0000000313a2', 'من غير حسابات', 'bal-none.dev@ibtekr.local', '01000003132', 'viewer', 'active',
   '{"accounts.view":"N","hr.view":"N","sensitive.salaries":"N"}'),
  ('00000000-0000-4000-8000-0000000313a3', 'عضو تاني', 'hr-other.dev@ibtekr.local', '01000003133', 'viewer', 'active', '{}');

-- the bank: +1000 −300 on 2099-01-10, a voided 999 out; the wallet +40
insert into public.acc_account_moves (account, on_date, direction, amount, note, dup_ok) values
  ('حساب البنك', '2099-01-10', 'deposit', 1000, 'bal 0313', true),
  ('حساب البنك', '2099-01-10', 'withdraw', 300, 'bal 0313', true),
  ('حساب البنك', '2099-01-10', 'deposit', 999, 'bal 0313 voided', true),
  ('محفظة إلكترونية', '2099-01-10', 'deposit', 40, 'bal 0313', true);
update public.acc_account_moves set voided_at = now() where note = 'bal 0313 voided';

-- today: the two made-up members clocked in, one still in
insert into public.hr_attendance (member_id, day, in_at, out_at) values
  ('00000000-0000-4000-8000-0000000313a2', public.hr_today(), now() - interval '3 hours', null),
  ('00000000-0000-4000-8000-0000000313a3', public.hr_today(), now() - interval '4 hours', now() - interval '1 hour');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000313a1');
do $$
declare r jsonb;
begin
  -- 0313: the balance is what stands up to the day — the difference across the day of the moves is theirs alone
  if public.ai_agent_number('bank_balance', null, '2099-01-31', null, 'حساب البنك') - public.ai_agent_number('bank_balance', null, '2099-01-09', null, 'حساب البنك') <> 700
    then raise exception 'the bank balance is not 1000 − 300 (the voided one out)'; end if;
  if public.ai_agent_number('bank_balance', null, '2099-01-31', null, 'محفظة إلكترونية') - public.ai_agent_number('bank_balance', null, '2099-01-09', null, 'محفظة إلكترونية') <> 40
    then raise exception 'the wallet is not its own'; end if;
  begin perform public.ai_agent_number('bank_balance', null, '2099-01-31', null, 'حساب مش موجود'); raise exception 'an unknown account was read';
  exception when invalid_parameter_value then null; end;
  -- the four arguments of 0312 still answer (the client's older calls)
  perform public.ai_agent_number('expenses', '2099-01-01', '2099-01-31');
  -- 0314: hr.view F sees both made-up members on duty, the payroll and another member's leave
  r := public.ai_agent_hr('on_duty');
  if (r->>'count')::int < 2 or not (r->'names') ? 'من غير حسابات' or not (r->'names') ? 'عضو تاني' then raise exception 'hr.view F: on duty is not both: %', r; end if;
  if (r->>'in')::int < 1 then raise exception 'the one still in is not counted'; end if;
  perform public.ai_agent_hr('payroll');
  perform public.ai_agent_hr('leave_left', '00000000-0000-4000-8000-0000000313a3');
  perform public.ai_agent_hr('ot_hours'); perform public.ai_agent_hr('top_score'); perform public.ai_agent_hr('missing_out');
  begin perform public.ai_agent_hr('nothing'); raise exception 'an unknown HR metric was read';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

select pg_temp.as_member('00000000-0000-4000-8000-0000000313a2');
do $$
declare r jsonb;
begin
  begin perform public.ai_agent_number('bank_balance', null, '2099-01-31', null, 'حساب البنك'); raise exception 'a member without accounts read a balance';
  exception when insufficient_privilege then null; end;
  -- hr.view N: his own row only — never the company's count, never another member's name
  r := public.ai_agent_hr('on_duty');
  if (r->>'count')::int <> 1 or (r->'names') ? 'عضو تاني' then raise exception 'hr.view N saw more than himself: %', r; end if;
  begin perform public.ai_agent_hr('payroll'); raise exception 'the payroll was read without sensitive.salaries';
  exception when insufficient_privilege then null; end;
  begin perform public.ai_agent_hr('leave_left', '00000000-0000-4000-8000-0000000313a3'); raise exception 'another member''s leave was read';
  exception when insufficient_privilege then null; end;
  perform public.ai_agent_hr('leave_left'); -- his own always
end $$;
reset role;

do $$ begin raise notice 'rls_ai_agent_balance_hr: ok'; end $$;
rollback;
