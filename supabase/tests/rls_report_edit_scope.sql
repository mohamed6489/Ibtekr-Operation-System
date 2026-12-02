-- Tests for 0203_report_edit_scope (docs/superpowers/plans/2026-12-02-report-edit-scope.md): a shared report is its maker's to
-- change only while he may still give that «مين يشوفه». One transaction, rolled back; NOTICE 'rls_report_edit_scope: ok' only if
-- every case passed. Live-safe: made-up members and roles, rows rolled back.
-- * an employee's own report the admin shared with the company (or with a team he does not manage): he reads it like the others —
--   no edit (not its name, its parts, its time), no narrowing it back, no delete; the admin manages it
-- * the admin gives it back («ليا بس») and it is its maker's again
-- * a team's report: its maker edits it while he manages the team (a «مدير» of the role, or the role's set manager) — not after
-- * a report of a team that is hidden: the admin alone (he gives it another «مين يشوفه» or deletes it)
-- * what 0195 held stays: a new «مين يشوفه» is checked against whoever saves; a member never edits another's; the admin any

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000202a1', 're-adm.dev@ibtekr.local', '010000202a1'),
  ('00000000-0000-4000-8000-0000000202a2', 're-mgr.dev@ibtekr.local', '010000202a2'),
  ('00000000-0000-4000-8000-0000000202a3', 're-emp.dev@ibtekr.local', '010000202a3'),
  ('00000000-0000-4000-8000-0000000202a4', 're-set.dev@ibtekr.local', '010000202a4'),
  ('00000000-0000-4000-8000-0000000202a5', 're-oth.dev@ibtekr.local', '010000202a5');
insert into public.roles (id, name, description, is_system, permissions, sort) values
  ('t202_team', 'فريق 0202', '', false, '{}', 991), ('t202_gone', 'فريق هيتخفى 0202', '', false, '{}', 992);
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms, extra_roles, level) values
  ('00000000-0000-4000-8000-0000000202a1', 'أدمن 0202', 're-adm.dev@ibtekr.local', '010000202a1', 'admin', 'active', '{}', '{}', 'employee'),
  ('00000000-0000-4000-8000-0000000202a2', 'مدير الفريق', 're-mgr.dev@ibtekr.local', '010000202a2', 't202_team', 'active', '{}', '{}', 'manager'),
  ('00000000-0000-4000-8000-0000000202a3', 'موظف الفريق', 're-emp.dev@ibtekr.local', '010000202a3', 't202_team', 'active', '{}', '{}', 'employee'),
  ('00000000-0000-4000-8000-0000000202a4', 'مدير متحدد', 're-set.dev@ibtekr.local', '010000202a4', 'viewer', 'active', '{}', '{}', 'employee'),
  ('00000000-0000-4000-8000-0000000202a5', 'موظف تاني', 're-oth.dev@ibtekr.local', '010000202a5', 't202_team', 'active', '{}', '{}', 'employee');
delete from public.reports;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;
create temp table re_ids (k text primary key, id uuid);
grant all on re_ids to authenticated;
create or replace function pg_temp.rid(p_k text) returns uuid language sql as $$ select id from re_ids where k = p_k $$;
create or replace function pg_temp.rp(p_name text, p_scope text, p_role text default null, p_more jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('name', p_name, 'scope', p_scope, 'role', p_role, 'shape', 'table', 'home', 'reports:orders',
    'spec', jsonb_build_object('parts', jsonb_build_array(jsonb_build_object('element', 'orders', 'type', 'delay', 'states', jsonb_build_array('late'), 'items', '[]'::jsonb)))) || p_more
$$;
-- what a refused write says: 'none' (it went through) | 'notfound' (P0002 — not his to change) | 'scope' (42501) | 'invalid' (22023)
create or replace function pg_temp.save_says(p jsonb) returns text language plpgsql as $$
begin perform public.report_save(p); return 'none';
exception when no_data_found then return 'notfound'; when insufficient_privilege then return 'scope'; when invalid_parameter_value then return 'invalid'; end $$;
create or replace function pg_temp.delete_says(p_id uuid) returns text language plpgsql as $$
begin perform public.report_delete(p_id); return 'none';
exception when no_data_found then return 'notfound'; when insufficient_privilege then return 'scope'; end $$;
create or replace function pg_temp.may(p_k text) returns boolean language sql as $$ select can_edit from public.reports_list() where id = pg_temp.rid(p_k) $$;

-- ---------------------------------------------------------------- the employee makes his own; the manager his team's
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a3');
do $$ begin
  insert into re_ids values ('emp', public.report_save(pg_temp.rp('بتاع الموظف', 'me', null, '{"send":{"at":"09:00","repeat":"daily","period":"yesterday"}}')));
  insert into re_ids values ('emp_team', public.report_save(pg_temp.rp('بتاع الموظف التاني', 'me')));
  if not pg_temp.may('emp') then raise exception 'case his own report is his to edit failed'; end if;
  perform public.report_save(pg_temp.rp('بتاع الموظف — عدّله', 'me', null, '{"send":{"at":"09:00","repeat":"daily","period":"yesterday"}}') || jsonb_build_object('id', pg_temp.rid('emp')));
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a2');
do $$ begin
  insert into re_ids values ('team', public.report_save(pg_temp.rp('لفريقي', 'role', 't202_team')));
  insert into re_ids values ('mgr', public.report_save(pg_temp.rp('للمدير بس', 'me')));
  if not pg_temp.may('team') then raise exception 'case a manager''s team report is his to edit failed'; end if;
end $$;
reset role;

-- ---------------------------------------------------------------- the admin shares the employee's report with the company, another with his team
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a1');
do $$ begin
  perform public.report_save(pg_temp.rp('للشركة كلها', 'company', null, '{"send":{"at":"09:00","repeat":"daily","period":"yesterday"}}') || jsonb_build_object('id', pg_temp.rid('emp')));
  perform public.report_save(pg_temp.rp('لفريق الموظف', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('emp_team')));
  perform public.report_save(pg_temp.rp('للشركة من المدير', 'company') || jsonb_build_object('id', pg_temp.rid('mgr')));
  if (select created_by from public.reports where id = pg_temp.rid('emp')) <> '00000000-0000-4000-8000-0000000202a3' then raise exception 'case a shared report keeps its maker failed'; end if;
end $$;
reset role;

-- the employee: it is still his to read (and in his pages), never his to change — not kept as it is, not narrowed back, not deleted
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a3');
do $$ declare v text; begin
  if not exists (select 1 from public.reports_list() where id = pg_temp.rid('emp') and mine) then raise exception 'case the maker still reads his shared report failed'; end if;
  if pg_temp.may('emp') then raise exception 'case can_edit is false on a report shared beyond his right (the company) failed'; end if;
  if pg_temp.may('emp_team') then raise exception 'case can_edit is false on a report shared beyond his right (a team he does not manage) failed'; end if;
  v := pg_temp.save_says(pg_temp.rp('إعلان لكل الشركة', 'company', null, '{"send":{"at":"09:00","repeat":"daily","period":"yesterday"}}') || jsonb_build_object('id', pg_temp.rid('emp')));
  if v <> 'notfound' then raise exception 'case an employee edits no company report — its name (kept «مين يشوفه») failed: %', v; end if;
  v := pg_temp.save_says(pg_temp.rp('للشركة كلها', 'company', null, '{"send":{"at":"07:15","repeat":"daily","period":"today"}}') || jsonb_build_object('id', pg_temp.rid('emp')));
  if v <> 'notfound' then raise exception 'case an employee edits no company report — its time failed: %', v; end if;
  v := pg_temp.save_says(pg_temp.rp('للشركة كلها', 'me') || jsonb_build_object('id', pg_temp.rid('emp')));
  if v <> 'notfound' then raise exception 'case an employee takes no company report back failed: %', v; end if;
  v := pg_temp.delete_says(pg_temp.rid('emp'));
  if v <> 'notfound' then raise exception 'case an employee deletes no company report failed: %', v; end if;
  v := pg_temp.save_says(pg_temp.rp('اتغيّر', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('emp_team')));
  if v <> 'notfound' then raise exception 'case an employee edits no team report (his own, shared by the admin) failed: %', v; end if;
  v := pg_temp.delete_says(pg_temp.rid('emp_team'));
  if v <> 'notfound' then raise exception 'case an employee deletes no team report (his own, shared by the admin) failed: %', v; end if;
end $$;
reset role;
do $$ begin
  if (select name || '|' || scope || '|' || (send ->> 'at') from public.reports where id = pg_temp.rid('emp')) <> 'للشركة كلها|company|09:00' then raise exception 'case the company report is as the admin left it failed'; end if;
  if (select name || '|' || scope || '|' || role_id from public.reports where id = pg_temp.rid('emp_team')) <> 'لفريق الموظف|role|t202_team' then raise exception 'case the team report is as the admin left it failed'; end if;
end $$;

-- the team's manager: the employee's report shared with his team is not his either (its maker and the admin — 0195), and his own
-- report shared with the company is beyond him too
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a2');
do $$ declare v text; begin
  if pg_temp.may('emp_team') then raise exception 'case a manager edits no report another member made failed'; end if;
  v := pg_temp.save_says(pg_temp.rp('اتغيّر', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('emp_team')));
  if v <> 'notfound' then raise exception 'case a manager saves no report another member made failed: %', v; end if;
  if pg_temp.may('mgr') then raise exception 'case can_edit is false on a manager''s report shared with the company failed'; end if;
  v := pg_temp.save_says(pg_temp.rp('للمدير بس', 'me') || jsonb_build_object('id', pg_temp.rid('mgr')));
  if v <> 'notfound' then raise exception 'case a manager takes no company report back failed: %', v; end if;
  v := pg_temp.delete_says(pg_temp.rid('mgr'));
  if v <> 'notfound' then raise exception 'case a manager deletes no company report failed: %', v; end if;
end $$;
reset role;

-- the admin gives the manager's report to his own team: that he may give — it is his again; and gives the employee's back to him
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a1');
do $$ begin
  perform public.report_save(pg_temp.rp('لفريق المدير', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('mgr')));
  perform public.report_save(pg_temp.rp('رجع لصاحبه', 'me') || jsonb_build_object('id', pg_temp.rid('emp')));
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a2');
do $$ declare v text; begin
  if not pg_temp.may('mgr') then raise exception 'case a report shared with the team he manages is its maker''s to edit failed'; end if;
  perform public.report_save(pg_temp.rp('لفريق المدير — عدّله', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('mgr')));
  -- a new «مين يشوفه» is checked against whoever saves it (0195): himself, his team — never the company, never another team
  perform public.report_save(pg_temp.rp('للمدير بس', 'me') || jsonb_build_object('id', pg_temp.rid('mgr')));
  perform public.report_save(pg_temp.rp('لفريق المدير', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('mgr')));
  v := pg_temp.save_says(pg_temp.rp('x', 'company') || jsonb_build_object('id', pg_temp.rid('mgr')));
  if v <> 'scope' then raise exception 'case a manager widens nothing to the company failed: %', v; end if;
  v := pg_temp.save_says(pg_temp.rp('x', 'role', 't202_gone') || jsonb_build_object('id', pg_temp.rid('mgr')));
  if v <> 'scope' then raise exception 'case a manager gives no other team failed: %', v; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a3');
do $$ begin
  if not pg_temp.may('emp') then raise exception 'case a report given back is its maker''s again failed'; end if;
  perform public.report_save(pg_temp.rp('رجع واتعدّل', 'me') || jsonb_build_object('id', pg_temp.rid('emp')));
  if (select name from public.reports where id = pg_temp.rid('emp')) <> 'رجع واتعدّل' then raise exception 'case the maker edits it again failed'; end if;
end $$;
reset role;

-- ---------------------------------------------------------------- a team's report after its maker stops managing the team
update public.profiles set level = 'employee' where id = '00000000-0000-4000-8000-0000000202a2';
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a2');
do $$ declare v text; begin
  if pg_temp.may('team') then raise exception 'case can_edit is false once he manages the team no more failed'; end if;
  v := pg_temp.save_says(pg_temp.rp('لسه بعدّل', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('team')));
  if v <> 'notfound' then raise exception 'case a former manager edits no team report failed: %', v; end if;
  v := pg_temp.save_says(pg_temp.rp('لفريقي', 'me') || jsonb_build_object('id', pg_temp.rid('team')));
  if v <> 'notfound' then raise exception 'case a former manager takes no team report back failed: %', v; end if;
  v := pg_temp.delete_says(pg_temp.rid('team'));
  if v <> 'notfound' then raise exception 'case a former manager deletes no team report failed: %', v; end if;
  if not exists (select 1 from public.reports where id = pg_temp.rid('team') and name = 'لفريقي') then raise exception 'case the team report is as it was failed'; end if;
end $$;
reset role;
-- the role's set manager (roles.manager_id) is a manager of it too — while he is
update public.profiles set level = 'manager' where id = '00000000-0000-4000-8000-0000000202a2';
update public.roles set manager_id = '00000000-0000-4000-8000-0000000202a4' where id = 't202_team';
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a4');
do $$ begin
  insert into re_ids values ('set', public.report_save(pg_temp.rp('من المدير المتحدد', 'role', 't202_team')));
  if not pg_temp.may('set') then raise exception 'case the role''s set manager edits his team report failed'; end if;
  perform public.report_save(pg_temp.rp('من المدير المتحدد — عدّله', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('set')));
end $$;
reset role;
update public.roles set manager_id = null where id = 't202_team';
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a4');
do $$ declare v text; begin
  -- he made it, so he still reads it — it is no longer his to change
  if pg_temp.may('set') then raise exception 'case can_edit is false once he is the role''s manager no more failed'; end if;
  v := pg_temp.delete_says(pg_temp.rid('set'));
  if v <> 'notfound' then raise exception 'case a former set manager deletes no team report failed: %', v; end if;
end $$;
reset role;
-- a member who made nothing of it: never (0195)
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a5');
do $$ declare v text; begin
  if pg_temp.may('team') then raise exception 'case another member edits no team report failed'; end if;
  v := pg_temp.delete_says(pg_temp.rid('team'));
  if v <> 'notfound' then raise exception 'case another member deletes no team report failed: %', v; end if;
end $$;
reset role;

-- ---------------------------------------------------------------- a report of a team that is hidden: the admin alone
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a1');
do $$ begin
  insert into re_ids values ('gone', public.report_save(pg_temp.rp('لفريق هيتخفى', 'role', 't202_gone')));
end $$;
reset role;
update public.reports set created_by = '00000000-0000-4000-8000-0000000202a2' where id = pg_temp.rid('gone');
update public.profiles set role_id = 't202_gone' where id = '00000000-0000-4000-8000-0000000202a2'; -- a new role starts as «موظف» (0096)
update public.profiles set level = 'manager' where id = '00000000-0000-4000-8000-0000000202a2';
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a2');
do $$ begin
  if not pg_temp.may('gone') then raise exception 'case the team''s manager edits its report while the team is there failed'; end if;
end $$;
reset role;
update public.roles set hidden = true where id = 't202_gone';
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a2');
do $$ declare v text; begin
  if pg_temp.may('gone') then raise exception 'case can_edit is false on a hidden team''s report failed'; end if;
  v := pg_temp.delete_says(pg_temp.rid('gone'));
  if v <> 'notfound' then raise exception 'case a hidden team''s report is not its maker''s to delete failed: %', v; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-0000000202a1');
do $$ declare v text; begin
  -- the admin manages every report: kept on a hidden team it is refused by its shape, with another «مين يشوفه» it is saved
  if not pg_temp.may('gone') or not pg_temp.may('team') or not pg_temp.may('set') or not pg_temp.may('emp_team') then raise exception 'case the admin edits any report failed'; end if;
  v := pg_temp.save_says(pg_temp.rp('لفريق هيتخفى', 'role', 't202_gone') || jsonb_build_object('id', pg_temp.rid('gone')));
  if v <> 'invalid' then raise exception 'case a hidden team is no «مين يشوفه» to keep failed: %', v; end if;
  perform public.report_save(pg_temp.rp('اتنقل للشركة', 'company') || jsonb_build_object('id', pg_temp.rid('gone')));
  perform public.report_save(pg_temp.rp('لفريقي — الأدمن عدّله', 'role', 't202_team') || jsonb_build_object('id', pg_temp.rid('team')));
  perform public.report_delete(pg_temp.rid('set'));
  perform public.report_delete(pg_temp.rid('emp_team'));
  if exists (select 1 from public.reports where id in (pg_temp.rid('set'), pg_temp.rid('emp_team'))) then raise exception 'case the admin deletes any report failed'; end if;
end $$;
reset role;

-- ---------------------------------------------------------------- the functions: the one rule, kept from anon; the old one-argument check is gone
do $$ begin
  if to_regprocedure('public.report_can_edit(uuid)') is not null then raise exception 'case the maker-only check (0195) is dropped failed'; end if;
  if to_regprocedure('public.report_can_edit(uuid, text, text)') is null then raise exception 'case the new check exists failed'; end if;
  if has_function_privilege('anon', 'public.report_can_edit(uuid, text, text)', 'execute') then raise exception 'case anon runs no report_can_edit failed'; end if;
  if has_function_privilege('anon', 'public.report_save(jsonb)', 'execute') or has_function_privilege('anon', 'public.report_delete(uuid)', 'execute')
     or has_function_privilege('anon', 'public.reports_list()', 'execute') then raise exception 'case anon runs none of the reports'' functions failed'; end if;
  if not has_function_privilege('authenticated', 'public.report_save(jsonb)', 'execute') or not has_function_privilege('authenticated', 'public.reports_list()', 'execute')
     or not has_function_privilege('authenticated', 'public.report_delete(uuid)', 'execute') then raise exception 'case the members still run them failed'; end if;
end $$;

do $$ begin raise notice 'rls_report_edit_scope: ok'; end $$;
rollback;
