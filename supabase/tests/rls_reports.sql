-- Tests for 0195_reports (Safwat 1 Dec [#17] — docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4): who sees a report and
-- who writes it. One transaction, rolled back; NOTICE 'rls_reports: ok' only if every case passed. Live-safe: made-up members, rows
-- rolled back.
-- * the admin: «الشركة كلها» · «فريق معين» (any role) · «ليا بس»; edits and deletes any report
-- * a role's manager: «فريقي» (his role) · «ليا بس» — never the company, never another role
-- * an employee: «ليا بس» only
-- * the others who see a shared report read it and cannot edit or delete it; nobody writes the table directly
-- * the shapes (spec, send, the customers' filters) are checked; a segment takes the same filters

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000195a1', 'rp-adm.dev@ibtekr.local', '010000195a1'),
  ('00000000-0000-4000-8000-0000000195a2', 'rp-mgr.dev@ibtekr.local', '010000195a2'),
  ('00000000-0000-4000-8000-0000000195a3', 'rp-ops.dev@ibtekr.local', '010000195a3'),
  ('00000000-0000-4000-8000-0000000195a4', 'rp-cs.dev@ibtekr.local', '010000195a4'),
  ('00000000-0000-4000-8000-0000000195a5', 'rp-ext.dev@ibtekr.local', '010000195a5'),
  ('00000000-0000-4000-8000-0000000195a6', 'rp-off.dev@ibtekr.local', '010000195a6');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms, extra_roles, level) values
  ('00000000-0000-4000-8000-0000000195a1', 'أدمن التقارير', 'rp-adm.dev@ibtekr.local', '010000195a1', 'admin', 'active', '{}', '{}', 'employee'),
  ('00000000-0000-4000-8000-0000000195a2', 'مدير العمليات', 'rp-mgr.dev@ibtekr.local', '010000195a2', 'ops', 'active', '{}', '{}', 'manager'),
  ('00000000-0000-4000-8000-0000000195a3', 'موظف عمليات', 'rp-ops.dev@ibtekr.local', '010000195a3', 'ops', 'active', '{}', '{}', 'employee'),
  ('00000000-0000-4000-8000-0000000195a4', 'خدمة عملاء', 'rp-cs.dev@ibtekr.local', '010000195a4', 'cs', 'active', '{}', '{}', 'employee'),
  ('00000000-0000-4000-8000-0000000195a5', 'إضافي عمليات', 'rp-ext.dev@ibtekr.local', '010000195a5', 'cs', 'active', '{}', '{ops}', 'employee'),
  ('00000000-0000-4000-8000-0000000195a6', 'موقوف', 'rp-off.dev@ibtekr.local', '010000195a6', 'ops', 'suspended', '{}', '{}', 'employee');
delete from public.reports;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;
create temp table rp_ids (k text primary key, id uuid);
grant all on rp_ids to authenticated;
create or replace function pg_temp.rp(p_name text, p_scope text, p_role text default null, p_more jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('name', p_name, 'scope', p_scope, 'role', p_role, 'shape', 'table', 'home', 'reports:orders',
    'spec', jsonb_build_object('parts', jsonb_build_array(jsonb_build_object('element', 'orders', 'type', 'delay', 'states', jsonb_build_array('late'), 'items', '[]'::jsonb)))) || p_more
$$;

-- ---------------------------------------------------------------- the admin: the company, any role, himself; the shapes are checked
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a1');
do $$ begin
  insert into rp_ids values ('company', public.report_save(pg_temp.rp('أوردرات متأخرة', 'company')));
  insert into rp_ids values ('cs', public.report_save(pg_temp.rp('لخدمة العملاء', 'role', 'cs')));
  insert into rp_ids values ('adm_me', public.report_save(pg_temp.rp('بتاعي', 'me')));
  begin perform public.report_save(pg_temp.rp('<b>', 'me')); raise exception 'case a name with <> is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'role', 'no_such_role')); raise exception 'case an unknown role is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"shape":"pie"}')); raise exception 'case an unknown shape is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"home":"Reports Orders"}')); raise exception 'case a wrong home is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"spec":{"parts":[]}}')); raise exception 'case a report with no part is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"spec":{"parts":[{"element":"orders","type":"delay","states":[]}]}}')); raise exception 'case a part with no state is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"spec":{"parts":[{"element":"customers","type":"list","states":["all"],"filters":{"moods":["زعلان"]}}]}}'));
    raise exception 'case an unknown mood is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"send":{"at":"25:00","repeat":"daily","period":"yesterday"}}')); raise exception 'case a wrong time is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"send":{"at":"09:00","repeat":"hourly","period":"yesterday"}}')); raise exception 'case an unknown repeat is refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'me', null, '{"send":{"at":"09:00","repeat":"weekly","days":[],"period":"lastWeek"}}')); raise exception 'case a weekly report with no day is refused failed'; exception when invalid_parameter_value then null; end;
  -- the customers' element with every filter, sent every week
  insert into rp_ids values ('cust', public.report_save(pg_temp.rp('عملاء مهمين', 'me', null,
    '{"shape":"number","home":"reports:cs","send":{"at":"09:05","repeat":"weekly","days":[1,4],"period":"lastWeek"},"spec":{"parts":[{"element":"customers","type":"list","states":["all"],"items":[],"filters":{"moods":["سعيد"],"stars":["4","5"],"stages":["VIP","عميل متكرر"],"orders":["2",""],"chans":["whatsapp","site"],"total":["5000"]}}]}}')));
  if (select send ->> 'at' from public.reports where id = (select id from rp_ids where k = 'cust')) <> '09:05' then raise exception 'case the send time is kept failed'; end if;
end $$;
reset role;

-- ---------------------------------------------------------------- the role's manager: his team and himself — never the company, never another role
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a2');
do $$ declare n int; begin
  insert into rp_ids values ('ops', public.report_save(pg_temp.rp('لفريق العمليات', 'role', 'ops')));
  insert into rp_ids values ('mgr_me', public.report_save(pg_temp.rp('للمدير بس', 'me')));
  begin perform public.report_save(pg_temp.rp('x', 'company')); raise exception 'case a manager gives no company report failed'; exception when insufficient_privilege then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'role', 'cs')); raise exception 'case a manager gives no other role failed'; exception when insufficient_privilege then null; end;
  -- he sees the company's, his team's and his own — not the cs one, not the admin's own
  select count(*) into n from public.reports;
  if n <> 3 then raise exception 'case a manager sees company + his role + his own (3) failed: %', n; end if;
  -- the company report is not his to edit or delete
  begin perform public.report_save(pg_temp.rp('x', 'company') || jsonb_build_object('id', (select id from rp_ids where k = 'company'))); raise exception 'case a manager edits no company report failed'; exception when no_data_found then null; end;
  begin perform public.report_delete((select id from rp_ids where k = 'company')); raise exception 'case a manager deletes no company report failed'; exception when no_data_found then null; end;
  if (select can_edit from public.reports_list() where id = (select id from rp_ids where k = 'company')) then raise exception 'case can_edit is false on the company report failed'; end if;
  if not (select can_edit from public.reports_list() where id = (select id from rp_ids where k = 'ops')) then raise exception 'case can_edit is true on his own report failed'; end if;
  -- his own: he edits it, and may not widen it to the company
  perform public.report_save(pg_temp.rp('لفريق العمليات — اتعدّل', 'role', 'ops') || jsonb_build_object('id', (select id from rp_ids where k = 'ops')));
  begin perform public.report_save(pg_temp.rp('x', 'company') || jsonb_build_object('id', (select id from rp_ids where k = 'ops'))); raise exception 'case a manager widens nothing to the company failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------------------------------------------------------------- an employee: «ليا بس» only; reads what is shared with him; writes nothing else
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a3');
do $$ declare n int; begin
  insert into rp_ids values ('ops_me', public.report_save(pg_temp.rp('بتاع الموظف', 'me')));
  begin perform public.report_save(pg_temp.rp('x', 'company')); raise exception 'case an employee gives no company report failed'; exception when insufficient_privilege then null; end;
  begin perform public.report_save(pg_temp.rp('x', 'role', 'ops')); raise exception 'case an employee gives no role report failed'; exception when insufficient_privilege then null; end;
  select count(*) into n from public.reports;
  if n <> 3 then raise exception 'case an ops employee sees company + ops + his own (3) failed: %', n; end if;
  if exists (select 1 from public.reports where id in (select id from rp_ids where k in ('mgr_me', 'adm_me', 'cs', 'cust'))) then raise exception 'case another member''s own report is not read failed'; end if;
  if (select count(*) from public.reports_list() where mine) <> 3 then raise exception 'case the three are his by default failed'; end if;
  if (select owner_name from public.reports_list() where id = (select id from rp_ids where k = 'ops')) <> 'مدير العمليات' then raise exception 'case the maker''s name is told failed'; end if;
  begin perform public.report_save(pg_temp.rp('x', 'role', 'ops') || jsonb_build_object('id', (select id from rp_ids where k = 'ops'))); raise exception 'case an employee edits no team report failed'; exception when no_data_found then null; end;
  begin perform public.report_delete((select id from rp_ids where k = 'ops')); raise exception 'case an employee deletes no team report failed'; exception when no_data_found then null; end;
  begin perform public.report_delete((select id from rp_ids where k = 'mgr_me')); raise exception 'case an unseen report is not deleted failed'; exception when no_data_found then null; end;
  begin insert into public.reports (name, spec, home) values ('x', '{"parts":[{"element":"orders","type":"delay","states":["late"]}]}', 'reports:orders'); raise exception 'case no direct insert failed'; exception when insufficient_privilege then null; end;
  begin update public.reports set name = 'y'; raise exception 'case no direct update failed'; exception when insufficient_privilege then null; end;
  begin delete from public.reports where true; raise exception 'case no direct delete failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- a member with the role as an extra one reads its reports; a cs member reads the cs one and not the ops one
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a5');
do $$ begin
  if not exists (select 1 from public.reports where id = (select id from rp_ids where k = 'ops')) then raise exception 'case an extra role reads the team report failed'; end if;
  if not exists (select 1 from public.reports where id = (select id from rp_ids where k = 'cs')) then raise exception 'case the main role reads its report failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a4');
do $$ declare n int; begin
  select count(*) into n from public.reports;
  if n <> 2 then raise exception 'case a cs member sees company + cs (2) failed: %', n; end if;
end $$;
reset role;

-- a suspended member reads and writes nothing
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a6');
do $$ begin
  if exists (select 1 from public.reports) then raise exception 'case a suspended member reads nothing failed'; end if;
  begin perform public.report_save(pg_temp.rp('x', 'me')); raise exception 'case a suspended member saves nothing failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------------------------------------------------------------- the admin reads every report and edits or deletes any of them
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a1');
do $$ declare n int; v uuid; begin
  select count(*) into n from public.reports;
  if n <> 7 then raise exception 'case the admin reads every report (7) failed: %', n; end if;
  -- another member's own report is not his by default (it is there to manage)
  if (select mine from public.reports_list() where id = (select id from rp_ids where k = 'ops_me')) then raise exception 'case another member''s own report is not the admin''s by default failed'; end if;
  v := (select id from rp_ids where k = 'ops_me');
  perform public.report_save(pg_temp.rp('بتاع الموظف — الأدمن عدّله', 'me') || jsonb_build_object('id', v));
  if (select created_by from public.reports where id = v) <> '00000000-0000-4000-8000-0000000195a3' then raise exception 'case an edit keeps the maker failed'; end if;
  -- a new send time starts the report's sending again
  update public.reports set last_sent = now() where id = (select id from rp_ids where k = 'cust');
exception when insufficient_privilege then null; -- the admin too writes the table through the functions only
end $$;
reset role;
update public.reports set last_sent = now() where id = (select id from rp_ids where k = 'cust');
-- what two reports sent to the bell (notify's rows): a deleted report takes its own with it
insert into public.alerts (kind, title, user_id, entity_id) values
  ('report:smart', 'تقرير هيتمسح', '00000000-0000-4000-8000-0000000195a1', 'smart:' || (select id from rp_ids where k = 'mgr_me')::text || ':2026-12-01T09:00'),
  ('report:smart', 'تقرير فاضل', '00000000-0000-4000-8000-0000000195a1', 'smart:' || (select id from rp_ids where k = 'cust')::text || ':2026-12-01T09:00');
select pg_temp.as_member('00000000-0000-4000-8000-0000000195a1');
do $$ declare v uuid := (select id from rp_ids where k = 'cust'); begin
  perform public.report_save(pg_temp.rp('عملاء مهمين', 'me', null, '{"shape":"number","home":"reports:cs","send":{"at":"10:30","repeat":"daily","period":"yesterday"}}') || jsonb_build_object('id', v));
  if (select last_sent from public.reports where id = v) is not null then raise exception 'case a new send time clears last_sent failed'; end if;
  perform public.report_delete((select id from rp_ids where k = 'mgr_me'));
  if exists (select 1 from public.reports where id = (select id from rp_ids where k = 'mgr_me')) then raise exception 'case the admin deletes any report failed'; end if;
  if exists (select 1 from public.alerts where kind = 'report:smart' and title = 'تقرير هيتمسح') then raise exception 'case a deleted report takes its bell rows failed'; end if;
  if not exists (select 1 from public.alerts where kind = 'report:smart' and title = 'تقرير فاضل') then raise exception 'case another report''s bell rows stay failed'; end if;
  if (select count(*) from public.activity_log where action in ('report.add', 'report.save', 'report.delete') and entity = 'report') < 9 then raise exception 'case every write is in the activity log failed'; end if;
  if exists (select 1 from public.activity_log where action like 'report.%' and (new_value::text like '%أوردرات%' or old_value::text like '%أوردرات%')) then raise exception 'case no name in the activity log failed'; end if;
end $$;
reset role;

-- ---------------------------------------------------------------- a segment's conditions = the same filters
do $$ begin
  if not public.cs_filters_ok('{"moods":["سعيد","متضايق"],"stars":["5"],"stages":["VIP"],"orders":["",""],"chans":["site"],"total":["1000.50"]}') then raise exception 'case the filters'' shape is accepted failed'; end if;
  if public.cs_filters_ok('{"orders":["2"]}') then raise exception 'case orders needs both ends failed'; end if;
  if public.cs_filters_ok('{"orders":["-1","5"]}') then raise exception 'case a negative count is refused failed'; end if;
  if public.cs_filters_ok('{"total":["100","200"]}') then raise exception 'case one total only failed'; end if;
  if public.cs_filters_ok('{"phone":["010"]}') then raise exception 'case an unknown filter is refused failed'; end if;
  if public.cs_filters_ok('{"chans":["telegram"]}') then raise exception 'case an unknown channel is refused failed'; end if;
  insert into public.cs_segments (name, filters) values ('شريحة 0195', '{"stages":["VIP"],"orders":["3","10"],"total":["5000"]}');
  begin insert into public.cs_segments (name, filters) values ('شريحة 0195 ب', '{"stages":["عميل دهبي"]}'); raise exception 'case a segment with an unknown stage is refused failed'; exception when check_violation then null; end;
  if (select filters from public.cs_segments where name = 'شريحة 0195') ->> 'total' is null then raise exception 'case the segment keeps its filters failed'; end if;
end $$;

-- a member's reports go with him (a set-up row — the engine and the functions alone write the table)
insert into public.reports (name, spec, home, created_by) values ('تقرير عضو هيتمسح', '{"parts":[{"element":"orders","type":"delay","states":["late"]}]}', 'reports:orders', '00000000-0000-4000-8000-0000000195a6');
delete from public.profiles where id = '00000000-0000-4000-8000-0000000195a6';
do $$ begin
  if exists (select 1 from public.reports where name = 'تقرير عضو هيتمسح') then raise exception 'case a member''s reports go with him failed'; end if;
end $$;

do $$ begin raise notice 'rls_reports: ok'; end $$;
rollback;
