-- Tests for 0212 (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-alert-timing.md): an alert's send time as one list, its repeat under
-- it, and the recipients' level:
--   * notif_rules.audience defaults to 'all' (every rule saved before it) and holds 'all' / 'manager' / 'employee' only;
--   * notif_rule_save takes it (an update without the key keeps it, '' = 'all') and refuses another one; the days of the month 1–29,
--     day 30 refused; «لحظي» with days refused; a member (not the admin) cannot save;
--   * notif_eval_days(): a monthly evaluation rule («قبلها بكام يوم» N) turns «ميعاد ويوم محدد» on day 30 − N at its own time and
--     loses the number, one without a number day 28, another element's rule is left; nothing the second time; members cannot run it;
--   * notif_rule_reaches = IBNotifCatalog.reaches; a rule turned «مدير» takes its alerts of the role's employees out of the bell at once
--     (the manager's and the admin's stay), back to «الكل» writes nothing back (the next tick does).
-- Depends on 0001 … 0212. One transaction, rolled back; NOTICE 'rls_alert_timing: ok' only if every case passed. Live-safe: made-up
-- members, sections and rules.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000212a01', 'at-adm.dev@ibtekr.local', '0100212a01'),
  ('00000000-0000-4000-8000-000000212a02', 'at-mem.dev@ibtekr.local', '0100212a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000212a01', 'أدمن المواعيد', 'at-adm.dev@ibtekr.local', '0100212a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000212a02', 'عضو المواعيد', 'at-mem.dev@ibtekr.local', '0100212a02', 'ops', 'active');

do $$
declare m uuid; s uuid;
begin
  -- the column and its default
  if (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'notif_rules' and column_name = 'audience') is distinct from '''all''::text'
    then raise exception 'case audience defaults to all failed'; end if;
  insert into public.notif_sections (name) values ('قسم المواعيد 0212') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('فرعي المواعيد', m) returning id into s;
  perform set_config('t212.sec', s::text, true);
  -- straight into the table: day 30 and «لحظي» with days are refused, so is a level not in the list
  begin
    insert into public.notif_rules (section_id, name, element, type, state, at, repeat, days, show, hours, roles) values (s, 'يوم 30', 'orders', 'update', 'new', '09:00', 'days', '{30}', 'until_read', 2, '{admin}');
    raise exception 'case day 30 refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.notif_rules (section_id, name, element, type, state, at, instant, repeat, days, show, hours, roles) values (s, 'لحظي بأيام', 'orders', 'update', 'new', '09:00', true, 'days', '{5}', 'until_read', 2, '{admin}');
    raise exception 'case instant with days refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, audience) values (s, 'مستوى غلط', 'orders', 'update', 'new', '09:00', '24h', 'until_read', 2, '{admin}', 'boss');
    raise exception 'case a level not in the list refused failed';
  exception when check_violation then null; end;
end $$;

-- ---- the admin saves
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000212a01","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid := current_setting('t212.sec')::uuid; r uuid;
  base jsonb;
begin
  base := jsonb_build_object('section_id', s, 'name', 'تنبيه المديرين', 'element', 'orders', 'type', 'update', 'state', 'new', 'at', '09:00',
    'repeat', 'days', 'days', '[1, 15, 29]'::jsonb, 'show', 'until_read', 'hours', 2, 'roles', '["ops"]'::jsonb);
  r := public.notif_rule_save(base || jsonb_build_object('audience', 'manager'));
  perform set_config('t212.rule', r::text, true);
  -- an update without the key keeps the level
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'name', 'تنبيه المديرين 2'));
  begin perform public.notif_rule_save(base || jsonb_build_object('audience', 'boss')); raise exception 'case save refuses a level not in the list failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('days', '[1, 30]'::jsonb)); raise exception 'case save refuses day 30 failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('instant', true)); raise exception 'case save refuses «لحظي» with days failed';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$
declare r uuid := current_setting('t212.rule')::uuid;
begin
  if (select audience from public.notif_rules where id = r) is distinct from 'manager' then raise exception 'case the level is saved and kept failed'; end if;
  if (select days from public.notif_rules where id = r) is distinct from array[1, 15, 29] then raise exception 'case the days 1–29 saved failed'; end if;
  if (select name from public.notif_rules where id = r) is distinct from 'تنبيه المديرين 2' then raise exception 'case the update saved failed'; end if;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000212a01","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid := current_setting('t212.sec')::uuid; r uuid := current_setting('t212.rule')::uuid;
begin
  -- '' = everyone
  perform public.notif_rule_save(jsonb_build_object('id', r, 'section_id', s, 'name', 'تنبيه الكل', 'element', 'orders', 'type', 'update', 'state', 'new', 'at', '09:00',
    'repeat', '24h', 'show', 'until_read', 'hours', 2, 'roles', '["ops"]'::jsonb, 'audience', ''));
end $$;
reset role;
do $$ begin
  if (select audience from public.notif_rules where id = current_setting('t212.rule')::uuid) is distinct from 'all' then raise exception 'case an empty level is everyone failed'; end if;
end $$;

-- ---- a member (not the admin) cannot save
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000212a02","role":"authenticated","aal":"aal2"}';
do $$ begin
  begin
    perform public.notif_rule_save(jsonb_build_object('section_id', current_setting('t212.sec')::uuid, 'name', 'عضو', 'element', 'orders', 'type', 'update', 'state', 'new', 'at', '09:00',
      'repeat', '24h', 'show', 'until_read', 'hours', 2, 'roles', '["ops"]'::jsonb));
    raise exception 'case a member saves failed';
  exception when insufficient_privilege then null; end;
  begin perform public.notif_eval_days(); raise exception 'case a member runs notif_eval_days failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- «التقييم الشهري» without «قبلها بكام يوم»
do $$
declare s uuid := current_setting('t212.sec')::uuid; e1 uuid; e2 uuid; o uuid; n int;
begin
  insert into public.notif_rules (section_id, name, element, type, state, param, at, repeat, show, hours, roles) values
    (s, 'تقييم قبلها بتلات أيام', 'team', 'status', 'eval_due', 3, '10:30', 'monthly', 'until_read', 2, '{admin}') returning id into e1;
  insert into public.notif_rules (section_id, name, element, type, state, param, at, repeat, show, hours, roles) values
    (s, 'تقييم من غير رقم', 'team', 'status', 'eval_due', null, '09:00', '24h', 'until_read', 2, '{admin}') returning id into e2;
  insert into public.notif_rules (section_id, name, element, type, state, param, at, repeat, show, hours, roles) values
    (s, 'مرتبات قبلها بتلات أيام', 'accounts', 'payroll', 'due', 3, '09:00', 'monthly', 'until_read', 2, '{admin}') returning id into o;
  n := public.notif_eval_days();
  if n < 2 then raise exception 'case what it did (%) failed', n; end if;
  if (select (repeat, days, param, at, instant) from public.notif_rules where id = e1) is distinct from ('days'::text, array[27], null::numeric, '10:30'::text, false)
    then raise exception 'case a monthly evaluation N days before is day 30 − N at its time failed'; end if;
  if (select (repeat, days, param) from public.notif_rules where id = e2) is distinct from ('days'::text, array[28], null::numeric)
    then raise exception 'case an evaluation without a number is day 28 failed'; end if;
  if (select (repeat, param) from public.notif_rules where id = o) is distinct from ('monthly'::text, 3::numeric)
    then raise exception 'case another element''s rule is left failed'; end if;
  if public.notif_eval_days() <> 0 then raise exception 'case the second run failed'; end if;
end $$;

-- ---- the level on the server: notif_rule_reaches, and the bell's tidy when a rule's level narrows
do $$
declare s uuid := current_setting('t212.sec')::uuid; r uuid;
  boss uuid := '00000000-0000-4000-8000-000000212a03'; emp uuid := '00000000-0000-4000-8000-000000212a04'; ext uuid := '00000000-0000-4000-8000-000000212a05';
  adm uuid := '00000000-0000-4000-8000-000000212a01';
begin
  -- the truth table (IBNotifCatalog.reaches)
  if not public.notif_rule_reaches('{admin,ops}', 'manager', 'admin', 'employee', '{}') then raise exception 'case the admin always failed'; end if;
  if public.notif_rule_reaches('{ops}', 'manager', 'admin', 'manager', '{}') then raise exception 'case the admin only when among the roles failed'; end if;
  if not public.notif_rule_reaches('{ops}', 'manager', 'ops', 'manager', '{}') then raise exception 'case a manager on manager failed'; end if;
  if public.notif_rule_reaches('{ops}', 'manager', 'ops', 'employee', '{}') then raise exception 'case an employee on manager failed'; end if;
  if public.notif_rule_reaches('{ops}', 'manager', 'cs', 'manager', '{ops}') then raise exception 'case an extra role on manager failed'; end if;
  if not public.notif_rule_reaches('{ops}', 'employee', 'ops', null, '{}') then raise exception 'case no level = employee failed'; end if;
  if public.notif_rule_reaches('{ops}', 'employee', 'ops', 'viewer', '{}') then raise exception 'case a viewer on employee failed'; end if;
  if not public.notif_rule_reaches('{ops}', 'employee', 'cs', 'manager', '{ops}') then raise exception 'case an extra role counts employee failed'; end if;
  if not public.notif_rule_reaches('{ops}', 'all', 'ops', 'viewer', '{}') or not public.notif_rule_reaches('{ops}', null, 'cs', 'manager', '{ops}') then raise exception 'case all = every member of the roles failed'; end if;
  if public.notif_rule_reaches('{ops}', 'all', 'cs', 'manager', '{}') then raise exception 'case not in the roles failed'; end if;
  -- the bell's tidy
  insert into auth.users (id, email, phone) values (boss, 'at-boss.dev@ibtekr.local', '0100212a03'), (emp, 'at-emp.dev@ibtekr.local', '0100212a04'), (ext, 'at-ext.dev@ibtekr.local', '0100212a05');
  insert into public.profiles (id, name, email, phone, role_id, status) values (boss, 'مدير', 'at-boss.dev@ibtekr.local', '0100212a03', 'ops', 'active'),
    (emp, 'موظف', 'at-emp.dev@ibtekr.local', '0100212a04', 'ops', 'active'), (ext, 'إضافي', 'at-ext.dev@ibtekr.local', '0100212a05', 'cs', 'active');
  update public.profiles set level = 'manager' where id = boss;
  update public.profiles set extra_roles = '{ops}' where id = ext;
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles) values (s, 'تنبيه الكل', 'orders', 'confirm', 'غير مؤكد', '09:00', '24h', 'until_state', 0, '{admin,ops}') returning id into r;
  insert into public.alerts (kind, title, user_id, entity_id, rule_id, section_id) values
    ('rule:orders.confirm', 'x', adm, 'o:1', r, s), ('rule:orders.confirm', 'x', boss, 'o:1', r, s), ('rule:orders.confirm', 'x', emp, 'o:1', r, s), ('rule:orders.confirm', 'x', ext, 'o:1', r, s);
  update public.notif_rules set audience = 'manager' where id = r;
  if (select array_agg(user_id order by user_id) from public.alerts where rule_id = r and hide_at is null) is distinct from array[adm, boss] then raise exception 'case manager hides the employees'' alerts failed'; end if;
  update public.notif_rules set audience = 'employee' where id = r;
  if (select array_agg(user_id order by user_id) from public.alerts where rule_id = r and hide_at is null) is distinct from array[adm] then raise exception 'case employee hides the manager''s alert (the admin stays) failed'; end if;
  update public.notif_rules set audience = 'all' where id = r;
  if (select count(*) from public.alerts where rule_id = r and hide_at is null) <> 1 then raise exception 'case back to all writes nothing back failed'; end if;
end $$;

do $$ begin raise notice 'rls_alert_timing: ok'; end $$;
rollback;
