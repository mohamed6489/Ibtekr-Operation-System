-- Tests for 0312_ai_agent_number (the assistants' money and period numbers, counted on demand — Instinct's packages 4–5, 27 Dec).
-- Depends on 0001 … 0312. One transaction, rolled back; NOTICE 'rls_ai_agent_number: ok' only if every case passed.
-- Live-safe: made-up members and expense rows on a day far ahead (2099), so no real row is in the period.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000312a1', 'num-full.dev@ibtekr.local', '01000003121'),
  ('00000000-0000-4000-8000-0000000312a2', 'num-part.dev@ibtekr.local', '01000003122'),
  ('00000000-0000-4000-8000-0000000312a3', 'num-none.dev@ibtekr.local', '01000003123');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000312a1', 'حسابات كاملة', 'num-full.dev@ibtekr.local', '01000003121', 'accounts', 'active', '{"accounts.view":"F","sensitive.commission":"F"}'),
  ('00000000-0000-4000-8000-0000000312a2', 'حسابات جزئي', 'num-part.dev@ibtekr.local', '01000003122', 'accounts', 'active',
   '{"accounts.view":"P","sensitive.commission":"N","orders.view":"P","marketing.view":"P"}'),
  ('00000000-0000-4000-8000-0000000312a3', 'من غير حسابات', 'num-none.dev@ibtekr.local', '01000003123', 'viewer', 'active',
   '{"accounts.view":"N","orders.view":"N","marketing.view":"N","sensitive.commission":"N"}');

-- 1000 salaries + 300 expenses − 50 deposit; a voided 999 and a recovered 777 stay out
insert into public.acc_expenses (on_date, direction, category, amount, details, dup_ok) values
  ('2099-01-10', 'withdraw', 'المرتبات', 1000, 'num 0312', true),
  ('2099-01-10', 'withdraw', 'المصروفات', 300, 'num 0312', true),
  ('2099-01-11', 'deposit', 'المصروفات', 50, 'num 0312', true),
  ('2099-01-11', 'withdraw', 'المصروفات', 999, 'num 0312 voided', true),
  ('2099-01-12', 'withdraw', 'المصروفات', 777, 'num 0312 recovered', true);
update public.acc_expenses set voided_at = now() where details = 'num 0312 voided';
update public.acc_expenses set recovered_at = now() where details = 'num 0312 recovered';

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000312a1');
do $$
begin
  if public.ai_agent_number('expenses', '2099-01-01', '2099-01-31') <> 1250 then raise exception 'full: expenses are not 1000 + 300 − 50'; end if;
  if public.ai_agent_number('net', '2099-01-01', '2099-01-31') <> -1250 then raise exception 'full: the net is not the share − the expenses'; end if;
  begin perform public.ai_agent_number('nothing', '2099-01-01', '2099-01-31'); raise exception 'an unknown metric was counted';
  exception when invalid_parameter_value then null; end;
  begin perform public.ai_agent_number('expenses', '2099-02-01', '2099-01-01'); raise exception 'a backward range was counted';
  exception when invalid_parameter_value then null; end;
  -- the helper is the function's own, never a member's
  begin perform public.ai_agent_expenses('2099-01-01', '2099-01-31'); raise exception 'a member called ai_agent_expenses';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select pg_temp.as_member('00000000-0000-4000-8000-0000000312a2');
do $$
begin
  -- accounts.view P never sees «المرتبات»
  if public.ai_agent_number('expenses', '2099-01-01', '2099-01-31') <> 250 then raise exception 'partial: the salaries were counted'; end if;
  -- the net is the share in disguise: no commission, no net
  begin perform public.ai_agent_number('net', '2099-01-01', '2099-01-31'); raise exception 'partial: the net was told without the commission';
  exception when insufficient_privilege then null; end;
  -- company-wide totals need the page in full
  begin perform public.ai_agent_number('orders_cancelled', '2099-01-01', '2099-01-31'); raise exception 'orders.view P read the company total';
  exception when insufficient_privilege then null; end;
  begin perform public.ai_agent_number('ads_spend', '2099-01-01', '2099-01-31'); raise exception 'marketing.view P read the ads spend';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select pg_temp.as_member('00000000-0000-4000-8000-0000000312a3');
do $$
declare m text;
begin
  foreach m in array array['sales', 'share', 'expenses', 'net', 'ads_spend', 'orders_cancelled'] loop
    begin perform public.ai_agent_number(m, '2099-01-01', '2099-01-31'); raise exception 'a member without the page read %', m;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;

do $$ begin raise notice 'rls_ai_agent_number: ok'; end $$;
rollback;
