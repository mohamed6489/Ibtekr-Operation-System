-- 0185: «صلاحية الطلبات الذكية» — who works with an assistant (Safwat 30 Nov: «اكد علي ان اللي يقدر يعمل و يشتغل علي الحاجات بتاعت
-- ال ai دي كلها مستوى مدير الدور و الدور يبقي مناسب للطلب و ادمن» · «يضيف ف الاعدادات حاجة اسمها صلاحية الطلبات الذكية اقدر احدد مين
-- الادوار اللي تقدر تشتغل ف الاكشن ده و المستوى … و الذكاء الاصطناعي ميشتغلش مع كل الناس»; his answers: the assistants of «الذكاء
-- الاصطناعي» and their «إجراءات ذكية» · each assistant on its own · from day one its team's manager and the admin only;
-- docs/superpowers/plans/2026-11-30-ai-access.md).
-- * ai_agents.access: { "<role id>": ["manager" | "employee" | "viewer", …] } — the roles and the levels that work with the assistant.
--   null = the default: the team it answers to (ai_agents.role — a team's name, read through ticket_label_canon, 0128) at «مدير» only;
--   {} = nobody but the admin. The admin is always in.
-- * ai_agent_access_ok(agent): the member's main role at his level (profiles.level, 0096) — or one of his extra roles at «موظف», the
--   way has_perm reads them — is in the assistant's access.
-- * ai_agent_can (0120) = not archived and (the admin, or the page permission it carries and ai_agent_access_ok): every place that
--   asks it follows at once — the chats and their turns (RLS), «طلبات جاهزة» (0171), the bell's notes (0124), the system's own answer
--   and the facts (0150), «تقديم طلب» (ticket_request_create) and ai-content agent / buyer / trends / competitor_brief and ai-images
--   agent_image (the member's own client); ai_agents_list() lists the same, and gives the admin each one's access (the default spelt out).
-- * ai_agent_access_set(agent, access): the admin; null = back to the default. activity_log ai.agent.access with role ids only.
-- The header assistant and «المعلم الذكي» are not in the registry: they stay open to every member (Safwat's answer).
-- Re-runnable. Depends on 0096, 0120, 0128.

alter table public.ai_agents add column if not exists access jsonb;
alter table public.ai_agents drop constraint if exists ai_agents_access_check;
alter table public.ai_agents add constraint ai_agents_access_check check (access is null or jsonb_typeof(access) = 'object');

-- the access in force: the admin's, or the default — the team the assistant answers to, at «مدير» (no team, or «الإدارة» = the admin only)
create or replace function public.ai_agent_access_of(p_access jsonb, p_team text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p_access is not null then p_access
    else coalesce((select jsonb_build_object(r.id, jsonb_build_array('manager')) from public.roles r
                    where p_team is not null and r.name = public.ticket_label_canon(p_team) and not coalesce(r.hidden, false) and r.id <> 'admin'
                    order by r.sort, r.id limit 1), '{}'::jsonb) end
$$;

-- the member's main role at his level, or an extra role at «موظف» (0096 — the way has_perm reads them), is in the assistant's access
create or replace function public.ai_agent_access_ok(p_agent text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.ai_agents a
      join public.profiles p on p.id = auth.uid() and p.status = 'active'
      cross join lateral (select public.ai_agent_access_of(a.access, a.role) as acc) x
     where a.id = p_agent
       and (coalesce((x.acc -> p.role_id) ? coalesce(p.level, 'employee'), false)
         or exists (select 1 from unnest(coalesce(p.extra_roles, '{}'::text[])) e(rid)
                      join public.roles r on r.id = e.rid and not coalesce(r.hidden, false) and r.id <> 'admin'
                     where coalesce((x.acc -> e.rid) ? 'employee', false)))
  )
$$;

-- who works with an assistant: the admin, or the page permission it carries and its access (above)
create or replace function public.ai_agent_can(p_agent text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ai_agents a
                  where a.id = p_agent and a.archived_at is null
                    and (public.is_admin() or (public.has_perm(a.perm) <> 'N' and public.ai_agent_access_ok(a.id))))
$$;

-- the assistants a member works with (the admin all, the archived too) — and, for the admin, each one's access in force, whether it
-- is the admin's own (access_custom) and what its default is (access_default — its team at «مدير»)
create or replace function public.ai_agents_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'icon', a.icon, 'perm', a.perm, 'sees', to_jsonb(a.sees), 'role', a.role, 'about', a.about,
    'intro', a.intro, 'instructions', case when public.is_admin() then a.instructions else '' end, 'suggestions', a.suggestions, 'builtin', a.builtin, 'sort', a.sort,
    'archived', a.archived_at is not null,
    'access', case when public.is_admin() then public.ai_agent_access_of(a.access, a.role) end,
    'access_custom', case when public.is_admin() then a.access is not null end,
    'access_default', case when public.is_admin() then public.ai_agent_access_of(null, a.role) end) order by a.sort, a.created_at), '[]'::jsonb)
  from public.ai_agents a
  where (a.archived_at is null and (public.is_admin() or (public.has_perm(a.perm) <> 'N' and public.ai_agent_access_ok(a.id))))
     or (a.archived_at is not null and public.is_admin())
$$;

-- p_access: { "<role id>": ["manager" | "employee" | "viewer", …] } — a role that is not hidden and not the admin's (the admin is always
-- in), the three levels only; a role with no level is dropped; {} = the admin only; null = back to the default. Returns the access in force.
create or replace function public.ai_agent_access_set(p_agent text, p_access jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_out jsonb := '{}'::jsonb; v_lv jsonb; k text; v jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if not exists (select 1 from public.ai_agents where id = p_agent) then raise exception 'agent not found' using errcode = 'P0002'; end if;
  if p_access is not null then
    if jsonb_typeof(p_access) <> 'object' then raise exception 'invalid: access' using errcode = '22023'; end if;
    for k, v in select e.key, e.value from jsonb_each(p_access) e loop
      if not exists (select 1 from public.roles r where r.id = k and not coalesce(r.hidden, false) and r.id <> 'admin') then
        raise exception 'invalid: role' using errcode = '22023';
      end if;
      if jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) x
                                                where jsonb_typeof(x) <> 'string' or (x #>> '{}') not in ('manager', 'employee', 'viewer')) then
        raise exception 'invalid: level' using errcode = '22023';
      end if;
      select jsonb_agg(l order by array_position(array['manager', 'employee', 'viewer'], l)) into v_lv
        from (select distinct x #>> '{}' as l from jsonb_array_elements(v) x) q;
      if v_lv is not null then v_out := v_out || jsonb_build_object(k, v_lv); end if;
    end loop;
  end if;
  update public.ai_agents set access = case when p_access is null then null else v_out end, updated_at = now() where id = p_agent;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'ai.agent.access', 'ai_agents', p_agent,
            jsonb_build_object('default', p_access is null, 'roles', case when p_access is null then null
              else (select coalesce(jsonb_agg(r order by r), '[]'::jsonb) from jsonb_object_keys(v_out) r) end));
  return (select public.ai_agent_access_of(a.access, a.role) from public.ai_agents a where a.id = p_agent);
end
$$;

revoke execute on function public.ai_agent_access_of(jsonb, text), public.ai_agent_access_ok(text), public.ai_agent_can(text),
  public.ai_agents_list(), public.ai_agent_access_set(text, jsonb) from public, anon;
grant execute on function public.ai_agent_access_of(jsonb, text), public.ai_agent_access_ok(text), public.ai_agent_can(text),
  public.ai_agents_list(), public.ai_agent_access_set(text, jsonb) to authenticated, service_role;
