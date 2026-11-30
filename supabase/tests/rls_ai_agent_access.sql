-- Tests for 0185_ai_agent_access («صلاحية الطلبات الذكية» — Safwat 30 Nov): an assistant works with the admin and with the roles × levels
-- of its access — by default its team at «مدير» only; the page permission it carries still applies; an extra role counts at «موظف»;
-- the admin sets it (null = the default again); the chats, the system's own answer and the notes follow. Depends on 0001 … 0185.
-- One transaction, rolled back; NOTICE 'rls_ai_agent_access: ok' only if every case passed. Live-safe: made-up members, a made-up hidden
-- role and assistant; the built-ins' access is changed inside the transaction only.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000185a01', 'aa-adm.dev@ibtekr.local', '0100185a01'),
  ('00000000-0000-4000-8000-000000185a02', 'aa-accm.dev@ibtekr.local', '0100185a02'),
  ('00000000-0000-4000-8000-000000185a03', 'aa-acce.dev@ibtekr.local', '0100185a03'),
  ('00000000-0000-4000-8000-000000185a04', 'aa-opsm.dev@ibtekr.local', '0100185a04'),
  ('00000000-0000-4000-8000-000000185a05', 'aa-opse.dev@ibtekr.local', '0100185a05'),
  ('00000000-0000-4000-8000-000000185a06', 'aa-cs-x.dev@ibtekr.local', '0100185a06'),
  ('00000000-0000-4000-8000-000000185a07', 'aa-opsv.dev@ibtekr.local', '0100185a07'),
  ('00000000-0000-4000-8000-000000185a08', 'aa-nope.dev@ibtekr.local', '0100185a08'),
  ('00000000-0000-4000-8000-000000185a09', 'aa-off.dev@ibtekr.local', '0100185a09');
insert into public.profiles (id, name, email, phone, role_id, status, level, extra_roles, custom_perms) values
  ('00000000-0000-4000-8000-000000185a01', 'أدمن الصلاحية', 'aa-adm.dev@ibtekr.local', '0100185a01', 'admin', 'active', 'employee', '{}', '{}'),
  ('00000000-0000-4000-8000-000000185a02', 'مدير الحسابات', 'aa-accm.dev@ibtekr.local', '0100185a02', 'accounts', 'active', 'manager', '{}', '{}'),
  ('00000000-0000-4000-8000-000000185a03', 'موظف الحسابات', 'aa-acce.dev@ibtekr.local', '0100185a03', 'accounts', 'active', 'employee', '{}', '{}'),
  ('00000000-0000-4000-8000-000000185a04', 'مدير العمليات', 'aa-opsm.dev@ibtekr.local', '0100185a04', 'ops', 'active', 'manager', '{}', '{}'),
  ('00000000-0000-4000-8000-000000185a05', 'موظف العمليات', 'aa-opse.dev@ibtekr.local', '0100185a05', 'ops', 'active', 'employee', '{}', '{}'),
  ('00000000-0000-4000-8000-000000185a06', 'خدمة عملاء وعمليات', 'aa-cs-x.dev@ibtekr.local', '0100185a06', 'cs', 'active', 'manager', '{ops}', '{"accounts.view":"P"}'),
  ('00000000-0000-4000-8000-000000185a07', 'مشاهد العمليات', 'aa-opsv.dev@ibtekr.local', '0100185a07', 'ops', 'active', 'viewer', '{}', '{}'),
  ('00000000-0000-4000-8000-000000185a08', 'مدير حسابات من غير صفحة', 'aa-nope.dev@ibtekr.local', '0100185a08', 'accounts', 'active', 'manager', '{}', '{"accounts.view":"N"}'),
  ('00000000-0000-4000-8000-000000185a09', 'مدير حسابات موقوف', 'aa-off.dev@ibtekr.local', '0100185a09', 'accounts', 'suspended', 'manager', '{}', '{}');
insert into public.roles (id, name, description, is_system, permissions, sort, hidden) values ('t185_hidden', 'دور مخفي 0185', '', false, '{}', 990, true);
-- the built-ins start on the default here, whatever the live project holds
update public.ai_agents set access = null where builtin;
-- the accountant's chat of the accounts employee (made by the server), for «a chat follows its assistant»
insert into public.mkt_agent_chats (id, member_id, agent, title) values
  ('00000000-0000-4000-8000-000000185c01', '00000000-0000-4000-8000-000000185a03', 'accountant', 'مصروفات');
insert into public.mkt_agent_messages (chat_id, role, text) values ('00000000-0000-4000-8000-000000185c01', 'user', 'صرفنا كام؟');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;
create temp table aa_ids (k text primary key, v text);
grant all on aa_ids to authenticated;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ai_agents' and column_name = 'access') then
    raise exception 'case the column failed'; end if;
  begin update public.ai_agents set access = '["x"]' where id = 'accountant'; raise exception 'case access is an object failed'; exception when check_violation then null; end;
  if has_function_privilege('anon', 'public.ai_agent_access_set(text, jsonb)', 'execute') or has_function_privilege('anon', 'public.ai_agent_access_ok(text)', 'execute')
    or has_function_privilege('anon', 'public.ai_agent_access_of(jsonb, text)', 'execute') or has_function_privilege('anon', 'public.ai_agent_can(text)', 'execute')
    or has_function_privilege('anon', 'public.ai_agents_list()', 'execute') or not has_function_privilege('authenticated', 'public.ai_agent_access_set(text, jsonb)', 'execute') then
    raise exception 'case closed to anon, open to members failed'; end if;
  -- the default: the team the assistant answers to (its current name, or an old fixed one), at «مدير»; «الإدارة» / no team = the admin only
  if public.ai_agent_access_of(null, 'الحسابات') <> '{"accounts": ["manager"]}'::jsonb then raise exception 'case the default is the team''s manager failed'; end if;
  if public.ai_agent_access_of(null, 'اللوجستيك والشحن') <> '{"ops": ["manager"]}'::jsonb then raise exception 'case an old team name is read failed'; end if;
  if public.ai_agent_access_of(null, (select name from public.roles where id = 'admin')) <> '{}'::jsonb or public.ai_agent_access_of(null, null) <> '{}'::jsonb
    or public.ai_agent_access_of(null, 'فريق مش موجود') <> '{}'::jsonb then raise exception 'case no team = the admin only failed'; end if;
  if public.ai_agent_access_of('{"cs": ["employee"]}', 'الحسابات') <> '{"cs": ["employee"]}'::jsonb then raise exception 'case the admin''s access wins failed'; end if;
end $$;

-- ================================================================ the default (nothing set): the team's manager and the admin
select pg_temp.as_member('00000000-0000-4000-8000-000000185a02');
do $$ begin
  if not public.ai_agent_can('accountant') then raise exception 'case the team''s manager works with its assistant failed'; end if;
  if public.ai_agent_can('stock') or public.ai_agent_can('manager') then raise exception 'case another team''s assistant is closed failed'; end if;
  if (select string_agg(x ->> 'id', ',') from jsonb_array_elements(public.ai_agents_list()) x) <> 'accountant' then raise exception 'case the list = what one works with failed: %', public.ai_agents_list(); end if;
  if exists (select 1 from jsonb_array_elements(public.ai_agents_list()) x where x ? 'access' and x -> 'access' <> 'null'::jsonb) then raise exception 'case the access is the admin''s to read failed'; end if;
  begin perform public.ai_agent_access_set('accountant', '{"accounts": ["employee"]}'); raise exception 'case a member never sets the access failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a03');
do $$ begin
  if public.ai_agent_can('accountant') or jsonb_array_length(public.ai_agents_list()) <> 0 then raise exception 'case the team''s employee is closed by default failed'; end if;
  -- his old chat with it follows: not seen, its turns not read, never deleted, no system turn
  if exists (select 1 from public.mkt_agent_chats) or exists (select 1 from public.mkt_agent_messages) then raise exception 'case the chats follow the assistant failed'; end if;
  begin perform public.mkt_agent_chat_delete('00000000-0000-4000-8000-000000185c01'); raise exception 'case a closed assistant''s chat is not deleted failed';
  exception when no_data_found then null; end;
  begin perform public.mkt_agent_system_turn('accountant', null, 'سؤال', 'رد'); raise exception 'case no system turn on a closed assistant failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a04');
do $$ begin
  -- ops' manager reads the accounts in part, but the accountant is the accounts team's
  if public.ai_agent_can('accountant') then raise exception 'case another team''s manager is closed failed'; end if;
  if not public.ai_agent_can('stock') then raise exception 'case ops'' manager works with «التشغيل الذكي» failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a08');
do $$ begin
  if public.ai_agent_can('accountant') then raise exception 'case the page permission still applies failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a09');
do $$ begin
  if public.ai_agent_can('accountant') then raise exception 'case a stopped member works with nothing failed'; end if;
end $$;
reset role;

-- ================================================================ the admin: everything, and sets the access
select pg_temp.as_member('00000000-0000-4000-8000-000000185a01');
do $$ declare r jsonb; begin
  if not public.ai_agent_can('accountant') or not public.ai_agent_can('manager') then raise exception 'case the admin works with all failed'; end if;
  if (select x -> 'access' from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'accountant') <> '{"accounts": ["manager"]}'::jsonb
    or (select (x ->> 'access_custom')::boolean from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'accountant') then
    raise exception 'case the admin reads the default spelt out failed'; end if;
  if (select x -> 'access' from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'manager') <> '{}'::jsonb then
    raise exception 'case «الإدارة»''s assistant = the admin only failed'; end if;
  -- the checks
  begin perform public.ai_agent_access_set('robot', '{}'); raise exception 'case an unknown assistant failed'; exception when no_data_found then null; end;
  begin perform public.ai_agent_access_set('accountant', '["accounts"]'); raise exception 'case an object failed'; exception when invalid_parameter_value then null; end;
  begin perform public.ai_agent_access_set('accountant', '{"no_role": ["manager"]}'); raise exception 'case a known role failed'; exception when invalid_parameter_value then null; end;
  begin perform public.ai_agent_access_set('accountant', '{"admin": ["manager"]}'); raise exception 'case the admin''s role is always in failed'; exception when invalid_parameter_value then null; end;
  begin perform public.ai_agent_access_set('accountant', '{"t185_hidden": ["manager"]}'); raise exception 'case a hidden role failed'; exception when invalid_parameter_value then null; end;
  begin perform public.ai_agent_access_set('accountant', '{"accounts": ["boss"]}'); raise exception 'case the three levels failed'; exception when invalid_parameter_value then null; end;
  begin perform public.ai_agent_access_set('accountant', '{"accounts": "manager"}'); raise exception 'case a list of levels failed'; exception when invalid_parameter_value then null; end;
  begin perform public.ai_agent_access_set('accountant', '{"accounts": [1]}'); raise exception 'case a level is a word failed'; exception when invalid_parameter_value then null; end;
  -- cleaned: each level once, in the order مدير · موظف · مشاهد; a role with none dropped
  r := public.ai_agent_access_set('accountant', '{"accounts": ["employee", "manager", "employee"], "ops": ["viewer", "employee"], "cs": []}');
  if r <> '{"accounts": ["manager", "employee"], "ops": ["employee", "viewer"]}'::jsonb or (select x -> 'access' from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'accountant') <> r then
    raise exception 'case the access cleaned and kept failed: %', r; end if;
  if not (select (x ->> 'access_custom')::boolean from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'accountant') then raise exception 'case marked the admin''s own failed'; end if;
  if (select new_value from public.activity_log where action = 'ai.agent.access' and entity_id = 'accountant' order by id desc limit 1) <> '{"default": false, "roles": ["accounts", "ops"]}'::jsonb then
    raise exception 'case logged with the role ids only failed'; end if;
end $$;
reset role;

-- ================================================================ the admin's access in force
select pg_temp.as_member('00000000-0000-4000-8000-000000185a03');
do $$ begin
  if not public.ai_agent_can('accountant') then raise exception 'case the employee now works with it failed'; end if;
  if (select count(*) from public.mkt_agent_messages) <> 1 then raise exception 'case his chat is back failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a05');
do $$ begin
  if not public.ai_agent_can('accountant') then raise exception 'case ops'' employee by the access failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a04');
do $$ begin
  if public.ai_agent_can('accountant') then raise exception 'case ops'' manager is not in «employee, viewer» failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a07');
do $$ begin
  if not public.ai_agent_can('accountant') then raise exception 'case a viewer by the access failed'; end if;
end $$;
reset role;
-- an extra role counts at «موظف»: cs' manager with ops as an extra role (and the accounts page in part)
select pg_temp.as_member('00000000-0000-4000-8000-000000185a06');
do $$ begin
  if not public.ai_agent_can('accountant') then raise exception 'case an extra role at «موظف» failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a01');
do $$ begin perform public.ai_agent_access_set('accountant', '{"ops": ["manager"]}'); end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a06');
do $$ begin
  if public.ai_agent_can('accountant') then raise exception 'case an extra role is never «مدير» failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a02');
do $$ begin
  if public.ai_agent_can('accountant') then raise exception 'case the admin''s access replaces the default failed'; end if;
end $$;
reset role;

-- ================================================================ {} = the admin only; null = the default again; an assistant of an old team name
select pg_temp.as_member('00000000-0000-4000-8000-000000185a01');
do $$ declare v text; begin
  perform public.ai_agent_access_set('accountant', '{}');
  if (select x -> 'access' from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'accountant') <> '{}'::jsonb or not (select (x ->> 'access_custom')::boolean from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'accountant') then raise exception 'case {} kept failed'; end if;
  if public.ai_agent_access_set('accountant', null) <> '{"accounts": ["manager"]}'::jsonb then raise exception 'case null = the default again failed'; end if;
  if (select (x ->> 'access_custom')::boolean from jsonb_array_elements(public.ai_agents_list()) x where x ->> 'id' = 'accountant') then raise exception 'case back on the default failed'; end if; -- a statement of its own: a stable read sees the write before it
  if (select new_value from public.activity_log where action = 'ai.agent.access' and entity_id = 'accountant' order by id desc limit 1) <> '{"default": true, "roles": null}'::jsonb then
    raise exception 'case the reset logged failed'; end if;
  v := public.ai_agent_save('{"name":"مساعد الشحنات","perm":"orders.view","role":"اللوجستيك والشحن"}');
  insert into aa_ids values ('new', v);
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a02');
do $$ begin
  if public.ai_agent_can((select v from aa_ids where k = 'new')) then raise exception 'case {} then the default — accounts'' manager not on ops'' new one failed'; end if;
  if not public.ai_agent_can('accountant') then raise exception 'case the default back for the team''s manager failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a04');
do $$ begin
  if not public.ai_agent_can((select v from aa_ids where k = 'new')) then raise exception 'case a new one answers to its team (an old name) at «مدير» failed'; end if;
end $$;
reset role;
select pg_temp.as_member('00000000-0000-4000-8000-000000185a05');
do $$ begin
  if public.ai_agent_can((select v from aa_ids where k = 'new')) then raise exception 'case its team''s employee is closed by default failed'; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_ai_agent_access: ok'; end $$;
rollback;
