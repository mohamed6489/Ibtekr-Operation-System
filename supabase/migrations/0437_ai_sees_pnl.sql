-- 0437_ai_sees_pnl: «المحاسب الذكي» بيقرا قائمة الأرباح والخسارة والمراجعة (Safwat 30 Dec — «عايزه محاسب بجد … يتابع كل حاجة
-- ويراجعها»; docs/superpowers/plans/2026-12-30-accountant-pnl.md). Uses 0120 (ai_agents, ai_agent_save) and 0436 (the two reads).
--
-- Decision 1 — two new kinds of data: `pnl` (accounts_pnl — the period's statement, the losing makers and products, the campaigns, and
--   what is not recorded) and `review` (accounts_review — the checks). Both are money, so both are SENSITIVE in the share card
--   (assistants-engine.md: any new kind with money goes into SENSITIVE) and both are read with the member's own client, so
--   accounts.view decides — the same as `sales` and `expenses`.
-- Decision 2 — the accountant's row carries them, and only it (v3 #3: added to whatever kinds it already has, never a fixed list): a builtin keeps its `sees` from this file (ai_agent_save never writes a
--   builtin's permission or its kinds — 0120). A custom assistant may take them when the admin ticks them (the list below).
-- Decision 3 — nothing else changes: no new table, no column, no policy. Re-runnable (drop constraint if exists, create or replace,
--   an update by id).
-- The cost: the accountant's chat reads both on every message — the statement is one statement over 30 days and the review is six
-- counts; no cron and nothing stored (the light rule).

-- ---------------------------------------------------------------- the check: the kinds a row may carry

alter table public.ai_agents drop constraint if exists ai_agents_sees_check;
alter table public.ai_agents add constraint ai_agents_sees_check
  check (sees <@ array['orders','vendors','customers','tickets','tasks','expenses','sales','inventory','hr','messages','pnl','review','plan','returns','buyers']::text[]); -- AM-004 v3 #2: the whole list, the same one in ai_agent_save below

-- ---------------------------------------------------------------- the writer: the same list

create or replace function public.ai_agent_save(p jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id text; v_cur public.ai_agents; v_new boolean; v_name text; v_icon text; v_perm text; v_sees text[]; v_role text; v_about text; v_intro text; v_instr text;
  v_s jsonb := '[]'::jsonb; x jsonb; t text;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid: body' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_object_keys(p) k where k not in ('id', 'name', 'icon', 'perm', 'sees', 'role', 'about', 'intro', 'instructions', 'suggestions')) then raise exception 'invalid: key' using errcode = '22023'; end if;
  v_id := nullif(btrim(coalesce(p ->> 'id', '')), '');
  v_new := v_id is null;
  if not v_new then
    select * into v_cur from public.ai_agents where id = v_id;
    if not found then raise exception 'agent not found' using errcode = 'P0002'; end if;
  end if;
  v_name := btrim(coalesce(p ->> 'name', v_cur.name, ''));
  if char_length(v_name) < 2 or char_length(v_name) > 40 or v_name ~ '[<>]' then raise exception 'invalid: name' using errcode = '22023'; end if;
  v_icon := coalesce(nullif(btrim(coalesce(p ->> 'icon', '')), ''), v_cur.icon, 'sparkle');
  if v_icon !~ '^[A-Za-z]{2,20}$' then raise exception 'invalid: icon' using errcode = '22023'; end if;
  if not v_new and v_cur.builtin then v_perm := v_cur.perm; v_sees := v_cur.sees;
  else
    v_perm := coalesce(nullif(p ->> 'perm', ''), v_cur.perm);
    if v_perm is null or v_perm not in ('marketing.view', 'inventory.view', 'cs.view', 'vendors.view', 'accounts.view', 'hr.view', 'orders.view', 'products.view', 'tickets.view', 'reports.view') then raise exception 'invalid: perm' using errcode = '22023'; end if;
    if p ? 'sees' then
      if jsonb_typeof(p -> 'sees') <> 'array' then raise exception 'invalid: sees' using errcode = '22023'; end if;
      select coalesce(array_agg(distinct v), '{}') into v_sees from jsonb_array_elements_text(p -> 'sees') v;
      if not (v_sees <@ array['orders','vendors','customers','tickets','tasks','expenses','sales','inventory','hr','messages','pnl','review','plan','returns','buyers']::text[]) then raise exception 'invalid: sees' using errcode = '22023'; end if;
    else v_sees := coalesce(v_cur.sees, '{}'); end if;
  end if;
  v_role := case when p ? 'role' then nullif(btrim(coalesce(p ->> 'role', '')), '') else v_cur.role end;
  if v_role is not null and (char_length(v_role) < 2 or char_length(v_role) > 60 or v_role ~ '[<>]') then raise exception 'invalid: role' using errcode = '22023'; end if;
  v_about := btrim(coalesce(p ->> 'about', v_cur.about, ''));
  if char_length(v_about) > 300 or v_about ~ '[<>]' then raise exception 'invalid: about' using errcode = '22023'; end if;
  v_intro := btrim(coalesce(p ->> 'intro', v_cur.intro, ''));
  if char_length(v_intro) > 600 or v_intro ~ '[<>]' then raise exception 'invalid: intro' using errcode = '22023'; end if;
  v_instr := btrim(coalesce(p ->> 'instructions', v_cur.instructions, ''));
  if char_length(v_instr) > 4000 or v_instr ~ '[<>]' then raise exception 'invalid: instructions' using errcode = '22023'; end if;
  if p ? 'suggestions' then
    if jsonb_typeof(p -> 'suggestions') <> 'array' or jsonb_array_length(p -> 'suggestions') > 8 then raise exception 'invalid: suggestions' using errcode = '22023'; end if;
    for x in select * from jsonb_array_elements(p -> 'suggestions') loop
      t := btrim(coalesce(x #>> '{}', ''));
      if jsonb_typeof(x) <> 'string' or t = '' or char_length(t) > 80 or t ~ '[<>]' then raise exception 'invalid: suggestions' using errcode = '22023'; end if;
      v_s := v_s || to_jsonb(t);
    end loop;
  else v_s := coalesce(v_cur.suggestions, '[]'::jsonb); end if;
  if v_new then
    if (select count(*) from public.ai_agents where not builtin and archived_at is null) >= 30 then raise exception 'invalid: count' using errcode = '22023'; end if;
    v_id := 'c_' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
    insert into public.ai_agents (id, name, icon, perm, sees, role, about, intro, instructions, suggestions, builtin, sort)
      values (v_id, v_name, v_icon, v_perm, v_sees, v_role, v_about, v_intro, v_instr, v_s, false, coalesce((select max(sort) from public.ai_agents), 0) + 10);
  else
    update public.ai_agents set name = v_name, icon = v_icon, perm = v_perm, sees = v_sees, role = v_role, about = v_about, intro = v_intro,
      instructions = v_instr, suggestions = v_s, updated_at = now() where id = v_id;
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), case when v_new then 'ai.agent.add' else 'ai.agent.save' end, 'ai_agents', v_id, jsonb_build_object('keys', (select jsonb_agg(k order by k) from jsonb_object_keys(p) k where k <> 'id')));
  return v_id;
end
$$;
revoke execute on function public.ai_agent_save(jsonb) from public, anon;
grant execute on function public.ai_agent_save(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- the accountant reads them

update public.ai_agents
   set sees = (select array_agg(distinct x) from unnest(sees || array['pnl', 'review']::text[]) x), -- v3 #3: added to what it has, nothing taken away
       about = 'المصروفات والمبيعات وحصة إبتكر، وقائمة أرباح وخسارة على الأوردر والمنتج، ومراجعة اللي ناقص — بأرقامك الحقيقية',
       updated_at = now()
 where id = 'accountant' and builtin;
