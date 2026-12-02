-- Tests for 0196_payroll_edit (Safwat 1 Dec [comment 1] — «تعديل الأرقام» in the salaries table): a number set by hand is its cell's
-- value for that month and the net is the cells' own sum; the bonus is in the net in the quarter's last month only; «عام» writes the
-- member's file for the numbers that have a field there (the salary and the fixed allowances) and the others stay the month's; a
-- cell goes back to the computation; a salary already transferred is never edited (the function and the table's own trigger); only
-- sensitive.salaries edits and reads; every edit is logged with the old and the new value and its actor, and nobody forges that row.
-- Depends on 0001 … 0196. One transaction, rolled back; NOTICE 'rls_payroll_edit: ok' only if every case passed.
-- Live-safe: made-up members, rows and settings — all rolled back.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000196a01', 'ped-adm.dev@ibtekr.local', '0100196a01'),
  ('00000000-0000-4000-8000-000000196a02', 'ped-one.dev@ibtekr.local', '0100196a02'),
  ('00000000-0000-4000-8000-000000196a03', 'ped-two.dev@ibtekr.local', '0100196a03'),
  ('00000000-0000-4000-8000-000000196a04', 'ped-ops.dev@ibtekr.local', '0100196a04'),
  ('00000000-0000-4000-8000-000000196a05', 'ped-hrv.dev@ibtekr.local', '0100196a05');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'ped-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000196a01', 'أدمن الأرقام', 'ped-adm.dev@ibtekr.local', '0100196a01', 'admin', 'active', null),
  ('00000000-0000-4000-8000-000000196a02', 'عضو بحجز', 'ped-one.dev@ibtekr.local', '0100196a02', 'cs', 'active', null),
  ('00000000-0000-4000-8000-000000196a03', 'عضو من غير حجز', 'ped-two.dev@ibtekr.local', '0100196a03', 'cs', 'active', null),
  ('00000000-0000-4000-8000-000000196a04', 'عضو العمليات', 'ped-ops.dev@ibtekr.local', '0100196a04', 'ops', 'active', null),
  -- reads the settings and all of HR, never the salaries
  ('00000000-0000-4000-8000-000000196a05', 'مشاهد الموارد', 'ped-hrv.dev@ibtekr.local', '0100196a05', 'viewer', 'active', '{"settings.view":"F","hr.view":"F","sensitive.salaries":"N"}');
insert into public.hr_pay (member_id, salary, holdback, allowances) values
  ('00000000-0000-4000-8000-000000196a02', 10000, 2000, 500), ('00000000-0000-4000-8000-000000196a03', 8000, 0, 0);
insert into public.hr_members (member_id, leave_days, hire_date) values
  ('00000000-0000-4000-8000-000000196a02', 21, '2025-01-01'), ('00000000-0000-4000-8000-000000196a03', 21, '2025-01-01');
insert into public.settings (section, data) values ('hr', '{}') on conflict (section) do nothing;
update public.settings set data = data - 'evalRules' where section = 'hr'; -- the default items and point

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;
-- a member's line of a month, as the page reads it
create or replace function pg_temp.line(p_month date, p_member text) returns record language sql as $$
  select c from public.hr_payroll_calc(p_month) c where c.member_id = p_member::uuid
$$;

-- ================================================================ who may call what
do $$ begin
  if has_function_privilege('authenticated', 'public.hr_payroll_edits_guard()', 'EXECUTE') or has_function_privilege('anon', 'public.hr_payroll_edits_guard()', 'EXECUTE') then raise exception 'case the guard only runs as the trigger failed'; end if;
  if has_function_privilege('authenticated', 'public.hr_payroll_edit_of(uuid, date, text)', 'EXECUTE') or has_function_privilege('authenticated', 'public.hr_month_bonus(uuid, date)', 'EXECUTE') then raise exception 'case the helpers are the server''s failed'; end if;
  if has_function_privilege('anon', 'public.hr_payroll_edit(date, uuid, jsonb, text)', 'EXECUTE') or has_function_privilege('anon', 'public.hr_payroll_marks(date)', 'EXECUTE') then raise exception 'case anon has nothing failed'; end if;
  if not has_function_privilege('authenticated', 'public.hr_payroll_edit(date, uuid, jsonb, text)', 'EXECUTE') or not has_function_privilege('authenticated', 'public.hr_payroll_marks(date)', 'EXECUTE') then raise exception 'case members call the two functions failed'; end if;
  if has_table_privilege('authenticated', 'public.hr_payroll_edits', 'INSERT') or has_table_privilege('authenticated', 'public.hr_payroll_edits', 'UPDATE') or has_table_privilege('authenticated', 'public.hr_payroll_edits', 'DELETE')
     or has_table_privilege('anon', 'public.hr_payroll_edits', 'SELECT') then raise exception 'case the edits are written by the function only failed'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.hr_payroll_edits'::regclass) then raise exception 'case RLS on the edits failed'; end if;
  if not exists (select 1 from public.data_wipe_map() m where m.section = 'hr' and m.tbl = 'hr_payroll_edits') then raise exception 'case the wipe map holds the edits failed'; end if;
  -- the tables 0191 / 0192 added stay on the map (their own migrations are older than this one)
  if (select count(*) from public.data_wipe_map() m where m.tbl in ('hr_ot_adjust', 'hr_payroll_lines')) <> 2 then raise exception 'case the map kept its HR tables failed'; end if;
end $$;

-- ================================================================ a member without sensitive.salaries: nothing
select pg_temp.as_member('00000000-0000-4000-8000-000000196a04');
do $$
begin
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": 300}'::jsonb, 'month'); raise exception 'case only sensitive.salaries edits failed';
  exception when insufficient_privilege then null; end;
  begin perform public.hr_payroll_marks('2026-02-01'); raise exception 'case only sensitive.salaries reads the marks failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ the admin edits a month
select pg_temp.as_member('00000000-0000-4000-8000-000000196a01');
do $$
declare c record; r jsonb; m record; v_msg text; v_n int;
begin
  -- the computation before any edit: 10000 − 2000 held + 500 allowances
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.paid <> 8000 or c.salary <> 10000 or c.holdback <> 2000 or c.allowances <> 500 or c.ot_pay <> 0 or c.deductions <> 0 or c.advance <> 0 or c.quarter_bonus <> 0 or c.net <> 8500 then raise exception 'case the computed line failed (%)', c; end if;
  select * into m from public.hr_payroll_marks('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if m.bonus <> 0 or m.bonus_by <> 'none' or m.edited <> '{}' then raise exception 'case the marks before any edit failed (%)', m; end if;

  -- four numbers for the month: each is its cell's value, the net is the cells' sum — the bonus is out of it (February)
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": 300, "deductions": 150, "advance": 100, "bonus": 900}'::jsonb, 'month');
  if jsonb_array_length(r) <> 4 or exists (select 1 from jsonb_array_elements(r) e where e ->> 'scope' <> 'month') then raise exception 'case four month edits failed (%)', r; end if;
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.ot_pay <> 300 or c.rest_pay <> 0 or c.deductions <> 150 or c.unpaid_cut <> 0 or c.advance <> 100 or c.quarter_bonus <> 0 or c.net <> 8550 then raise exception 'case the edited cells and the net failed (%)', c; end if;
  select * into m from public.hr_payroll_marks('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if m.bonus <> 900 or m.bonus_by <> 'hand' or not (m.edited @> array['bonus', 'overtime', 'deductions', 'advance']) or 'salary' = any (m.edited) or 'extras' = any (m.edited) then raise exception 'case the marks after the edits failed (%)', m; end if;
  -- the other member's line is untouched
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a03';
  if c.paid <> 8000 or c.net <> 8000 or c.ot_pay <> 0 then raise exception 'case another member''s line failed (%)', c; end if;

  -- the same numbers again: nothing changed, nothing written, nothing logged
  select count(*) into v_n from public.hr_payroll_edits;
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": 300, "deductions": 150, "advance": 100, "bonus": 900, "salary": 8000, "extras": 500}'::jsonb, 'general');
  if r <> '[]'::jsonb or (select count(*) from public.hr_payroll_edits) <> v_n or (select count(*) from public.activity_log where action = 'hr.payroll.edit') <> 1 then raise exception 'case an unchanged save writes nothing failed (%)', r; end if;

  -- a cell back to the computation
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": null, "extras": null}'::jsonb, 'month');
  if jsonb_array_length(r) <> 1 or r -> 0 ->> 'field' <> 'overtime' or r -> 0 ->> 'scope' <> 'reset' then raise exception 'case a reset touches the edited cell only failed (%)', r; end if;
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.ot_pay <> 0 or c.net <> 8250 then raise exception 'case the cell is back on the computation failed (%)', c; end if;
  select * into m from public.hr_payroll_marks('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if 'overtime' = any (m.edited) then raise exception 'case the reset cell is no longer marked failed (%)', m; end if;

  -- the bad inputs
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": -1}'::jsonb, 'month'); raise exception 'case a negative number failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"net": 5}'::jsonb, 'month'); raise exception 'case an unknown number failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": "300"}'::jsonb, 'month'); raise exception 'case a text is not a number failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": 5}'::jsonb, 'forever'); raise exception 'case an unknown scope failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a04', '{"overtime": 5}'::jsonb, 'month'); raise exception 'case a member with no salary has no line failed';
  exception when no_data_found then null; end;
end $$;

-- ================================================================ «عام»: the member's file for the numbers that have a field there
do $$
declare c record; r jsonb; m record;
begin
  -- the salary: the cell is what is paid of it, the file keeps the bonus held back on top
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"salary": 9000}'::jsonb, 'general');
  if jsonb_array_length(r) <> 1 or r -> 0 ->> 'scope' <> 'general' or (r -> 0 ->> 'old')::numeric <> 8000 or (r -> 0 ->> 'new')::numeric <> 9000 then raise exception 'case a general salary edit failed (%)', r; end if;
  if (select salary from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 11000 or (select holdback from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 2000 then raise exception 'case the file''s salary failed'; end if;
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.paid <> 9000 or c.salary <> 11000 then raise exception 'case the month follows the file failed (%)', c; end if;
  select * into c from public.hr_payroll_calc('2026-01-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.paid <> 9000 then raise exception 'case another open month follows the file failed (%)', c; end if;
  select * into m from public.hr_payroll_marks('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if 'salary' = any (m.edited) then raise exception 'case a general edit is no month override failed (%)', m; end if;

  -- the same number for this month only: the file stays
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"salary": 8500}'::jsonb, 'month');
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.paid <> 8500 or c.salary <> 10500 or (select salary from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 11000 then raise exception 'case a month salary edit leaves the file failed (%)', c; end if;
  select * into c from public.hr_payroll_calc('2026-01-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.paid <> 9000 then raise exception 'case the other month keeps the file''s salary failed (%)', c; end if;
  -- a general edit after a month one: the file changes and the month is back on it
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"salary": 9200}'::jsonb, 'general');
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.paid <> 9200 or (select salary from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 11200 then raise exception 'case a general edit over a month one failed (%)', c; end if;

  -- the additions: the cell = the fixed allowances + the month's own additions (a bonus line of 200 here)
  insert into public.hr_adjustments (member_id, month, amount, label) values ('00000000-0000-4000-8000-000000196a02', '2026-02-01', 200, 'بدل انتقالات');
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.allowances <> 700 then raise exception 'case the additions with a bonus line failed (%)', c; end if;
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"extras": 1000}'::jsonb, 'general');
  if (select allowances from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 800 then raise exception 'case the file takes the number less the month''s own additions failed'; end if;
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.allowances + c.leave_pay <> 1000 then raise exception 'case the month shows the number asked for failed (%)', c; end if;
  select * into c from public.hr_payroll_calc('2026-01-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.allowances <> 800 then raise exception 'case the other month takes the file''s allowances failed (%)', c; end if;
  -- a number under the month's own additions: the file goes to 0 and this month's cell is set to it
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"extras": 100}'::jsonb, 'general');
  if (select allowances from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 0 then raise exception 'case the file''s allowances never go under 0 failed'; end if;
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.allowances + c.leave_pay <> 100 then raise exception 'case the month still shows the number asked for failed (%)', c; end if;
  -- … and a general edit over that month one reads the month's real additions again (200), not the edited cell
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"extras": 650}'::jsonb, 'general');
  if (select allowances from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 450 then raise exception 'case a general edit over an edited cell failed'; end if;
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.allowances + c.leave_pay <> 650 then raise exception 'case the cell after it failed (%)', c; end if;

  -- «عام» with numbers that have no field in the file: those are the month's
  r := public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"advance": 50, "salary": 9300, "bonus": 950}'::jsonb, 'general');
  if (select e ->> 'scope' from jsonb_array_elements(r) e where e ->> 'field' = 'salary') <> 'general' or (select e ->> 'scope' from jsonb_array_elements(r) e where e ->> 'field' = 'advance') <> 'month'
     or (select e ->> 'scope' from jsonb_array_elements(r) e where e ->> 'field' = 'bonus') <> 'month' then raise exception 'case general reaches the file''s numbers only failed (%)', r; end if;
  select * into c from public.hr_payroll_calc('2026-01-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.advance <> 0 or c.paid <> 9300 then raise exception 'case the month-only numbers stay in their month failed (%)', c; end if;
  -- the month's net now: 9300 + 0 overtime + 650 − 150 − 50 (the bonus of 950 is not in it)
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.net <> 9750 or c.quarter_bonus <> 0 then raise exception 'case the net leaves the bonus out failed (%)', c; end if;
end $$;

-- ================================================================ the bonus: in the net in the quarter's last month only
do $$
declare c record; r jsonb; m record; e jsonb;
begin
  -- January by its evaluation: no attendance (0) · communication 5 · performance 5 → 3.75 → 75% of the 2000 held
  e := public.hr_evaluate('00000000-0000-4000-8000-000000196a02', '2026-01-01', '{"comm":5,"perf":5}'::jsonb, null);
  if (e ->> 'pct')::numeric <> 75 then raise exception 'case the evaluation''s %% failed (%)', e; end if;
  select * into m from public.hr_payroll_marks('2026-01-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if m.bonus <> 1500 or m.bonus_by <> 'eval' then raise exception 'case a month''s bonus by its evaluation failed (%)', m; end if;
  select * into c from public.hr_payroll_calc('2026-01-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.quarter_bonus <> 0 or c.net <> c.paid + c.allowances then raise exception 'case January''s net has no bonus failed (%)', c; end if;
  select * into m from public.hr_payroll_marks('2026-01-01') x where x.member_id = '00000000-0000-4000-8000-000000196a03';
  if m.bonus <> 0 or m.bonus_by <> 'none' then raise exception 'case a member not evaluated failed (%)', m; end if;

  -- March pays the quarter: January by its evaluation (1500) + February set by hand (950) + March (nothing yet)
  select * into c from public.hr_payroll_calc('2026-03-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.quarter_bonus <> 2450 or c.net <> c.paid + c.allowances + 2450 or c.missing_scores <> 1 then raise exception 'case the quarter''s bonus in its last month failed (%)', c; end if;
  -- the payout month's own number is the whole payout
  r := public.hr_payroll_edit('2026-03-01', '00000000-0000-4000-8000-000000196a02', '{"bonus": 3000}'::jsonb, 'month');
  if (r -> 0 ->> 'old')::numeric <> 2450 or (r -> 0 ->> 'new')::numeric <> 3000 then raise exception 'case the payout''s old and new value failed (%)', r; end if;
  select * into c from public.hr_payroll_calc('2026-03-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.quarter_bonus <> 3000 or c.net <> c.paid + c.allowances + 3000 then raise exception 'case the payout set by hand failed (%)', c; end if;
  r := public.hr_payroll_edit('2026-03-01', '00000000-0000-4000-8000-000000196a02', '{"bonus": null}'::jsonb, 'month');
  select * into c from public.hr_payroll_calc('2026-03-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  if c.quarter_bonus <> 2450 then raise exception 'case the payout back on the computation failed (%)', c; end if;
  -- June · September · December pay too; the months between never do
  if exists (select 1 from generate_series(1, 12) g(n) cross join lateral public.hr_payroll_calc(make_date(2025, g.n, 1)) x
             where x.member_id = '00000000-0000-4000-8000-000000196a02' and g.n % 3 <> 0 and x.quarter_bonus <> 0) then raise exception 'case a month inside the quarter pays no bonus failed'; end if;
end $$;

-- ================================================================ the log: old and new value, the actor; read by sensitive.salaries only
do $$
declare l record;
begin
  select * into l from public.activity_log where action = 'hr.payroll.edit' order by id limit 1;
  if l.actor <> '00000000-0000-4000-8000-000000196a01' or l.entity <> 'hr_pay' or l.entity_id <> '00000000-0000-4000-8000-000000196a02' then raise exception 'case the log''s actor and member failed (%)', l; end if;
  if (l.new_value #>> '{}') not like '2026-02 · %' or (l.new_value #>> '{}') not like '%الأوفر تايم: 0.00 ← 300.00%' or (l.new_value #>> '{}') not like '%البونص: 0.00 ← 900.00%' then raise exception 'case the log''s old and new values failed (%)', l.new_value; end if;
  if (l.old_value -> 'old' ->> 'advance')::numeric <> 0 or (l.old_value -> 'new' ->> 'advance')::numeric <> 100 or l.old_value ->> 'month' <> '2026-02' then raise exception 'case the log keeps the numbers as data failed (%)', l.old_value; end if;
  if not exists (select 1 from public.activity_log where action = 'hr.payroll.edit' and (new_value #>> '{}') like '%المرتب (عام): 8000.00 ← 9000.00%') then raise exception 'case a general edit says so in the log failed'; end if;
  if not exists (select 1 from public.activity_log where action = 'hr.payroll.edit' and (new_value #>> '{}') like '%الأوفر تايم: 300.00 ← المحسوب%') then raise exception 'case a reset is logged failed'; end if;
  -- nobody writes that row himself — not even the admin (log_activity is the caller's own insert)
  begin perform public.log_activity('hr.payroll.edit', 'hr_pay', '00000000-0000-4000-8000-000000196a02', null, to_jsonb('2026-02 · مزوّر'::text)); raise exception 'case a forged log row is refused failed';
  exception when insufficient_privilege then null; end;
end $$;
-- a member who reads the settings and all of HR, without the salaries: the other HR rows, never these
select pg_temp.as_member('00000000-0000-4000-8000-000000196a05');
do $$
begin
  if not exists (select 1 from public.activity_log where action = 'hr.evaluate') then raise exception 'case the HR reader reads the other HR rows failed'; end if;
  if exists (select 1 from public.activity_log where action = 'hr.payroll.edit') then raise exception 'case the edits'' log is the salaries'' only failed'; end if;
  if exists (select 1 from public.hr_payroll_edits) then raise exception 'case the edits are the salaries'' only failed'; end if;
end $$;

-- ================================================================ a salary already transferred: no edit at all
select pg_temp.as_member('00000000-0000-4000-8000-000000196a01');
do $$
declare c record; v_msg text; v_net numeric;
begin
  select net into v_net from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a02';
  perform public.hr_pay_member('2026-02-01', '00000000-0000-4000-8000-000000196a02', 'حساب البنك');
  -- he was paid on the edited numbers
  if (select net from public.hr_payroll_lines where month = '2026-02-01' and member_id = '00000000-0000-4000-8000-000000196a02') <> v_net or v_net <> 9750 then raise exception 'case the pay took the edited line failed (%)', v_net; end if;
  if (select amount from public.hr_payroll_paid where month = '2026-02-01' and member_id = '00000000-0000-4000-8000-000000196a02') <> 9750 then raise exception 'case the amount paid failed'; end if;
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": 10}'::jsonb, 'month'); raise exception 'case an edit after the transfer is refused failed';
  exception when invalid_parameter_value then get stacked diagnostics v_msg = message_text; if v_msg <> 'member paid' then raise exception 'case the refusal says member paid failed: %', v_msg; end if; end;
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"salary": 1}'::jsonb, 'general'); raise exception 'case a general edit after the transfer is refused failed';
  exception when invalid_parameter_value then get stacked diagnostics v_msg = message_text; if v_msg <> 'member paid' then raise exception 'case the general refusal says member paid failed: %', v_msg; end if; end;
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a02', '{"bonus": null}'::jsonb, 'month'); raise exception 'case a reset after the transfer is refused failed';
  exception when invalid_parameter_value then null; end;
  if (select salary from public.hr_pay where member_id = '00000000-0000-4000-8000-000000196a02') <> 11300 then raise exception 'case the refused edit wrote nothing to the file failed'; end if;
  -- the member not paid yet is still edited in that month; the paid one in another month
  perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a03', '{"deductions": 70}'::jsonb, 'month');
  perform public.hr_payroll_edit('2026-01-01', '00000000-0000-4000-8000-000000196a02', '{"overtime": 40}'::jsonb, 'month');
  select * into c from public.hr_payroll_calc('2026-02-01') x where x.member_id = '00000000-0000-4000-8000-000000196a03';
  if c.deductions <> 70 or c.net <> 7930 then raise exception 'case the member not paid yet failed (%)', c; end if;
end $$;
-- the rule is the table's own too: whoever writes a row for a paid salary is refused (here the table's owner, past RLS)
reset role;
do $$
declare v_msg text;
begin
  begin insert into public.hr_payroll_edits (month, member_id, field, value, scope) values ('2026-02-01', '00000000-0000-4000-8000-000000196a02', 'overtime', 10, 'month'); raise exception 'case the table refuses a paid salary failed';
  exception when invalid_parameter_value then get stacked diagnostics v_msg = message_text; if v_msg <> 'member paid' then raise exception 'case the table says member paid failed: %', v_msg; end if; end;
  -- … and an edit is never rewritten, whoever does it — but its author's column may be emptied (a member leaving the team: team_wipe)
  begin update public.hr_payroll_edits set value = 1 where true; raise exception 'case an edit is never rewritten failed';
  exception when insufficient_privilege then null; end;
  begin update public.hr_payroll_edits set created_by = '00000000-0000-4000-8000-000000196a04' where true; raise exception 'case an edit''s author is never changed failed';
  exception when insufficient_privilege then null; end;
  update public.hr_payroll_edits set created_by = null where month = '2026-01-01';
  if exists (select 1 from public.hr_payroll_edits where month = '2026-01-01' and created_by is not null) or not exists (select 1 from public.hr_payroll_edits where month = '2026-01-01') then raise exception 'case the author''s column empties and the row stays failed'; end if;
  -- an approved sheet holds its lines' snapshot: nothing goes on it
  insert into public.hr_payroll (month, status) values ('2025-11-01', 'معتمد');
end $$;
select pg_temp.as_member('00000000-0000-4000-8000-000000196a01');
do $$
declare v_msg text; c record;
begin
  begin perform public.hr_payroll_edit('2025-11-01', '00000000-0000-4000-8000-000000196a03', '{"overtime": 10}'::jsonb, 'month'); raise exception 'case an approved sheet is refused failed';
  exception when invalid_parameter_value then get stacked diagnostics v_msg = message_text; if v_msg <> 'sheet locked' then raise exception 'case the approved sheet says sheet locked failed: %', v_msg; end if; end;
  -- the whole month transferred: everyone on it is closed
  perform public.hr_payroll_transfer('2026-02-01', 'حساب البنك');
  begin perform public.hr_payroll_edit('2026-02-01', '00000000-0000-4000-8000-000000196a03', '{"overtime": 10}'::jsonb, 'month'); raise exception 'case a transferred month is refused failed';
  exception when invalid_parameter_value then get stacked diagnostics v_msg = message_text; if v_msg <> 'member paid' then raise exception 'case the transferred month says member paid failed: %', v_msg; end if; end;
  -- his line was snapshotted with his edit
  if (select deductions from public.hr_payroll_lines where month = '2026-02-01' and member_id = '00000000-0000-4000-8000-000000196a03') <> 70 then raise exception 'case the transfer took the edited line failed'; end if;
  raise notice 'rls_payroll_edit: ok';
end $$;

rollback;
