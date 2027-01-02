-- Tests for 0435 (AM-006 — «خدمة العملاء تقرا نص المحادثة»; Safwat 30 Dec 2026: «خدمة العملاء تقرا نص المحادثة → أيوه»):
--   * `messages` is a kind the registry takes — the check on ai_agents.sees and ai_agent_save — and the customer service row has it;
--   * no other assistant got it, and it is on that row once (running the file again adds nothing);
--   * the full list is the one the packages after this one add to (D18: the list grows, never shrinks), and a kind nobody knows is refused;
--   * anon never calls ai_agent_save; a member is refused inside it; the admin saves a new assistant with `messages`.
-- Depends on 0001 … 0435. One transaction, rolled back. Live-safe.
begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000435a1', 'ms-adm.dev@ibtekr.local', '01000435a01'),
  ('00000000-0000-4000-8000-0000000435a2', 'ms-acc.dev@ibtekr.local', '01000435a02');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'ms-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000435a1', 'أدمن المساعدين', 'ms-adm.dev@ibtekr.local', '01000435a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-0000000435a2', 'خدمة العملاء', 'ms-acc.dev@ibtekr.local', '01000435a02', 'cs', 'active');

do $$
declare l text; v text;
begin
  -- the customer service row reads the conversations, and it is the only one
  if not exists (select 1 from public.ai_agents where id = 'cs' and 'messages' = any(sees)) then raise exception 'case cs reads the conversations failed'; end if;
  if exists (select 1 from public.ai_agents where id <> 'cs' and 'messages' = any(sees)) then raise exception 'case another assistant got it failed'; end if;
  if (select count(*) from public.ai_agents a, unnest(a.sees) s where a.id = 'cs' and s = 'messages') <> 1 then raise exception 'case messages twice on the row failed'; end if;
  -- the full list: the one every file that redefines the check or ai_agent_save writes (AM-004 · AM-010 · AM-011 · AM-012 add theirs to it)
  l := (select pg_get_constraintdef(oid) from pg_constraint where conname = 'ai_agents_sees_check');
  if l is null then raise exception 'case the check is there failed'; end if;
  if l not like '%''messages''%' or l not like '%''buyers''%' or l not like '%''returns''%' or l not like '%''pnl''%' or l not like '%''review''%' or l not like '%''plan''%'
    then raise exception 'case the full list failed: %', l; end if;
  -- a kind nobody knows: the check refuses it, so no file can slip a new one in unnoticed
  begin
    update public.ai_agents set sees = sees || array['salaries']::text[] where id = 'cs';
    raise exception 'case an unknown kind failed';
  exception when check_violation then null; end;
  -- a member never calls it; anon never does
  if has_function_privilege('anon', 'public.ai_agent_save(jsonb)', 'execute') then raise exception 'case anon never saves failed'; end if;
  if not has_function_privilege('authenticated', 'public.ai_agent_save(jsonb)', 'execute') then raise exception 'case the member calls it failed'; end if;
end $$;

-- a member: refused inside the function (admin only) — the grant is the call, is_admin is the door
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000435a2","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin perform public.ai_agent_save('{"name":"مساعد المحادثات"}'); raise exception 'case a member never adds failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- the admin: a new assistant may be given `messages`, a kind nobody knows is refused
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000435a1","role":"authenticated"}', true);
do $$ declare v text; begin
  v := public.ai_agent_save('{"name":"مساعد المحادثات","perm":"cs.view","sees":["messages"]}');
  if v !~ '^c_[0-9a-f]{10}$' then raise exception 'case a new one with messages failed: %', v; end if;
  if not exists (select 1 from public.ai_agents where id = v and sees = array['messages']::text[]) then raise exception 'case the kind was not stored failed'; end if;
  begin perform public.ai_agent_save('{"name":"مساعد تاني","perm":"cs.view","sees":["salaries"]}'); raise exception 'case an unknown kind in the save failed';
  exception when invalid_parameter_value then null; end;
  -- the list grows, never shrinks: a row that had another kind keeps it when this file runs again
  perform public.ai_agent_save('{"id":"cs","sees":["customers","tickets","messages"]}');
end $$;

-- run again: `messages` stays on the cs row once, and the new assistant keeps it
create temp table ms_before as select md5(string_agg(id || '|' || sees::text, ',' order by id)) h from public.ai_agents;
\i supabase/migrations/0435_ai_cs_reads_messages.sql
do $$
begin
  if (select md5(string_agg(id || '|' || sees::text, ',' order by id)) from public.ai_agents) is distinct from (select h from ms_before) then raise exception 'case run again failed'; end if;
  if (select count(*) from public.ai_agents a, unnest(a.sees) s where s = 'messages') <> 2 then raise exception 'case the two rows with messages failed'; end if;
end $$;

rollback;
