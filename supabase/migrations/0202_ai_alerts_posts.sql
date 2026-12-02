-- 0202 — «الذكاء الاصطناعي» in the notifications on Safwat's second drawing (2 Dec — «عدل تنبيهات مساعدين الذكاء الاصطناعي بناء علي
-- التنبيهات الجديدة بحيث المعلومات تتوزع علي المساعدين كل واحد بحسب دورو و المدير يبقا عندوا كل اوضاع التحديثات و بناء عليه غير قسم
-- مساعدين الذكاء الاصطناعي في بوب اب التنبيهات بحيث تمشي مع تقسيمة الذكاء الاصطناعي الجديدة»; docs/superpowers/plans/2026-12-02-ai-alerts-2.md):
--   * «معلومات» gets «أداء المنشورات (السوشيال ميديا)» (the media buyer's — the page's posts and their numbers), and «تحديث» gets «نشر
--     بوست» · «تعديل بوست» · «حذف بوست» (the general manager's, like every «تحديث»). The media buyer's old «نشر بوست» (ai.buyer.post) is
--     the manager's «تحديث › نشر بوست» now: its saved rule moves to the new id (and its alerts take the new kind first — 0179's
--     notif_rules_move), goes to the manager's sub-section and is the admin's (the manager's team) — every «تحديث» is there.
--   * the new alerts, each only where no rule of that state exists yet: the three post ones under «المدير العام» for the admin, and
--     «أداء المنشورات» under the media buyer's sub-section for the admin and «ميديا باير».
--   * the sub-sections of «مساعدين الذكاء الاصطناعي» are the assistants themselves: each one still on its first (team) name takes its
--     assistant's name (ai_agents.name — «الإعلانات» → «الميديا باير الذكي» …) when no sub-section has that name yet, and they are put
--     in the order of the «الذكاء الاصطناعي» page (ai_agents.sort), «باقي المساعدين» last; a sub-section the admin made himself stays
--     where it is, after them.
--   * 0197's notif_ai_home finds the developer's and the media buyer's sub-sections by either name (their first one or their assistant's).
-- By names, so a section the admin renamed or deleted is left as he made it. Nothing is deleted. Re-runnable.

-- the moved id (= IBNotifCatalog.moved — the saved smart actions and reports take the same ids in the page): 0197's + the post
create or replace function public.notif_rule_moved(e text, t text, s text) returns text[]
language sql immutable set search_path = public as $$
  select case
    when e = 'tickets' and t = 'type' then array['tickets', 'update', s]
    when e = 'tickets' and t in ('leave', 'advance', 'rest', 'special', 'ot') and s = 'new' then array['tickets', 'kind', t]
    when e = 'tickets' and t in ('customer', 'vendor', 'leave', 'advance', 'rest', 'special', 'ot') then array['tickets', 'update', s]
    when e = 'team' and t = 'update' and s in ('req_leave', 'req_advance', 'req_rest', 'req_special', 'req_ot') then array['tickets', 'kind', substr(s, 5)]
    when e = 'ai' and t in ('designer', 'buyer') and s = 'trends' then array['ai', 'info', 'trends']
    when e = 'ai' and t = 'buyer' and s in ('campaigns', 'pixel') then array['ai', 'info', s]
    when e = 'ai' and t = 'dev' and s in ('wp', 'api', 'speed') then array['ai', 'info', s]
    when e = 'faults' and t = 'fault' then array['ai', 'info', 'faults']
    when e = 'storage' and t = 'space' then array['ai', 'info', 'storage']
    when e = 'ai' and t = 'buyer' and s = 'post' then array['ai', 'update', 'post_publish']
    else array[e, t, s] end
$$;
revoke execute on function public.notif_rule_moved(text, text, text) from public, anon;
grant execute on function public.notif_rule_moved(text, text, text) to authenticated, service_role;

-- 0197's notif_ai_home, the developer's and the media buyer's sub-sections found by their first name or their assistant's (renamed below):
-- the assistants' alerts at home, and the drawing's new ones. → how many rules it moved, renamed or added
create or replace function public.notif_ai_home() returns int
language plpgsql security definer set search_path = public as $$
declare
  m_ai uuid; s_new uuid; s_mgr uuid; s_buy uuid; r record; x record; n int := 0; k int;
begin
  -- the default names of the first division, on the drawing's words
  for x in select * from (values ('faults', 'وجود عطل', 'أعطال النظام'), ('storage', 'التخزين امتلأ', 'مساحة التخزين'), ('speed', 'كفاءة أداء النظام', 'كفاءة النظام'),
      ('campaigns', 'أداء الحملات', 'أداء الحملات الإعلانية')) v(state, was, now_name) loop
    update public.notif_rules u set name = x.now_name where u.element = 'ai' and u.type = 'info' and u.state = x.state and u.name = x.was
      and not exists (select 1 from public.notif_rules o where o.section_id = u.section_id and o.name = x.now_name);
    get diagnostics k = row_count; n := n + k;
  end loop;
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  if m_ai is null then return n; end if;
  -- an assistants' rule sitting elsewhere: the developer's to «البرمجة», another one to a sub-section of its old name (0167's rule)
  for r in select u.id, u.type, u.state, s.name as sub_name from public.notif_rules u join public.notif_sections s on s.id = u.section_id
      where u.element = 'ai' and s.parent_id is distinct from m_ai order by s.sort, u.sort loop
    s_new := null;
    if r.type = 'info' and r.state in ('faults', 'storage', 'wp', 'api', 'speed') then
      select id into s_new from public.notif_sections where parent_id = m_ai and name in ('البرمجة', 'المبرمج الذكي') order by sort limit 1;
    end if;
    if s_new is null then
      select id into s_new from public.notif_sections where parent_id = m_ai and name = r.sub_name;
      if s_new is null then
        insert into public.notif_sections (parent_id, name, sort) values (m_ai, r.sub_name, coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m_ai), 0)) returning id into s_new;
      end if;
    end if;
    update public.notif_rules set section_id = s_new, sort = coalesce((select max(sort) + 1 from public.notif_rules where section_id = s_new), 0) where id = r.id; -- notif_rules_tidy takes its alerts along
    n := n + 1;
  end loop;
  -- the two sub-sections 0173 made under «السيستم» for the faults and the storage: gone once nothing is left in them
  delete from public.notif_sections d where d.name in ('الأعطال', 'مساحة التخزين')
    and exists (select 1 from public.notif_sections m where m.id = d.parent_id and m.parent_id is null and m.name = 'السيستم')
    and not exists (select 1 from public.notif_rules u where u.section_id = d.id);
  -- «تحديث»: the general manager's sub-section (the one his rules are in, else by its name, else made)
  select u.section_id into s_mgr from public.notif_rules u join public.notif_sections s on s.id = u.section_id
    where u.element = 'ai' and u.type = 'manager' and s.parent_id = m_ai order by u.sort limit 1;
  if s_mgr is null then select id into s_mgr from public.notif_sections where parent_id = m_ai and name = 'المدير العام'; end if;
  if s_mgr is null then
    insert into public.notif_sections (parent_id, name, sort) values (m_ai, 'المدير العام', coalesce((select min(sort) - 1 from public.notif_sections where parent_id = m_ai), 0)) returning id into s_mgr;
  end if;
  for x in select * from (values ('rule_add', 'إضافة قاعدة', 1), ('rule_delete', 'حذف قاعدة', 2), ('rule_edit', 'تعديل قاعدة', 3), ('skill_add', 'إضافة سكيل', 4), ('skill_delete', 'حذف سكيل', 5),
      ('skill_edit', 'تعديل سكيل', 6), ('agent_add', 'إضافة مساعد', 7), ('agent_edit', 'تعديل مساعد', 8), ('agent_delete', 'حذف مساعد', 9)) v(state, name, o) order by o loop
    if not exists (select 1 from public.notif_rules u where u.element = 'ai' and u.type = 'update' and u.state = x.state)
       and not exists (select 1 from public.notif_rules u where u.section_id = s_mgr and u.name = x.name) then
      insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, sort, created_by)
        values (s_mgr, x.name, 'ai', 'update', x.state, '00:00', '24h', 'until_read', 2, array(select id from public.roles where id = 'admin'),
          coalesce((select max(sort) + 1 from public.notif_rules where section_id = s_mgr), 0), null);
      n := n + 1;
    end if;
  end loop;
  -- «إعلانات المنافسين»: the media buyer's sub-section (the one his «معلومات» are in, else «الإعلانات», else made)
  if not exists (select 1 from public.notif_rules u where u.element = 'ai' and u.type = 'info' and u.state = 'rival_ads') then
    select u.section_id into s_buy from public.notif_rules u join public.notif_sections s on s.id = u.section_id
      where u.element = 'ai' and u.type = 'info' and u.state in ('campaigns', 'pixel') and s.parent_id = m_ai order by u.sort limit 1;
    if s_buy is null then select id into s_buy from public.notif_sections where parent_id = m_ai and name in ('الإعلانات', 'الميديا باير الذكي') order by sort limit 1; end if;
    if s_buy is null then
      insert into public.notif_sections (parent_id, name, sort) values (m_ai, 'الإعلانات', coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m_ai), 0)) returning id into s_buy;
    end if;
    if not exists (select 1 from public.notif_rules u where u.section_id = s_buy and u.name = 'إعلانات المنافسين') then
      insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, sort, created_by)
        values (s_buy, 'إعلانات المنافسين', 'ai', 'info', 'rival_ads', '00:00', '24h', 'until_read', 2, array(select id from public.roles where id in ('admin', 'media_buyer') order by id),
          coalesce((select max(sort) + 1 from public.notif_rules where section_id = s_buy), 0), null);
      n := n + 1;
    end if;
  end if;
  return n;
end $$;
revoke execute on function public.notif_ai_home() from public, anon, authenticated;
grant execute on function public.notif_ai_home() to service_role;

-- the posts' alerts at home and the sub-sections on the assistants. → how many rules / sub-sections it moved, renamed or added
create or replace function public.notif_ai_posts() returns int
language plpgsql security definer set search_path = public as $$
declare
  m_ai uuid; s_mgr uuid; s_buy uuid; x record; n int := 0; k int; i int := 0;
begin
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  if m_ai is null then return n; end if;
  -- the general manager's sub-section (the one his «تحديث» rules are in, else by its name, else made)
  select u.section_id into s_mgr from public.notif_rules u join public.notif_sections s on s.id = u.section_id
    where u.element = 'ai' and (u.type = 'manager' or (u.type = 'update' and u.state not like 'post\_%')) and s.parent_id = m_ai
    order by (u.type = 'update') desc, u.sort limit 1; -- not the old «نشر بوست» (still where the media buyer had it)
  if s_mgr is null then select id into s_mgr from public.notif_sections where parent_id = m_ai and name = 'المدير العام'; end if;
  if s_mgr is null then
    insert into public.notif_sections (parent_id, name, sort) values (m_ai, 'المدير العام', coalesce((select min(sort) - 1 from public.notif_sections where parent_id = m_ai), 0)) returning id into s_mgr;
  end if;
  -- the old «نشر بوست» (moved to update.post_publish by notif_rules_move): to the manager, for the admin — on the old default name only
  -- its section and roles change (a rule the admin set up himself keeps his roles)
  update public.notif_rules u set section_id = s_mgr, roles = array(select id from public.roles where id = 'admin'),
      sort = coalesce((select max(sort) + 1 from public.notif_rules where section_id = s_mgr), 0)
    where u.element = 'ai' and u.type = 'update' and u.state = 'post_publish' and u.section_id <> s_mgr and u.name = 'نشر بوست'
      and not exists (select 1 from public.notif_rules o where o.section_id = s_mgr and o.name = 'نشر بوست'); -- notif_rules_tidy takes its alerts along
  get diagnostics k = row_count; n := n + k;
  for x in select * from (values ('post_publish', 'نشر بوست', 1), ('post_edit', 'تعديل بوست', 2), ('post_delete', 'حذف بوست', 3)) v(state, name, o) order by o loop
    if not exists (select 1 from public.notif_rules u where u.element = 'ai' and u.type = 'update' and u.state = x.state)
       and not exists (select 1 from public.notif_rules u where u.section_id = s_mgr and u.name = x.name) then
      insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, sort, created_by)
        values (s_mgr, x.name, 'ai', 'update', x.state, '00:00', '24h', 'until_read', 2, array(select id from public.roles where id = 'admin'),
          coalesce((select max(sort) + 1 from public.notif_rules where section_id = s_mgr), 0), null);
      n := n + 1;
    end if;
  end loop;
  -- «أداء المنشورات (السوشيال ميديا)»: the media buyer's sub-section (the one his «معلومات» are in, else «الإعلانات», else made)
  if not exists (select 1 from public.notif_rules u where u.element = 'ai' and u.type = 'info' and u.state = 'posts') then
    select u.section_id into s_buy from public.notif_rules u join public.notif_sections s on s.id = u.section_id
      where u.element = 'ai' and u.type = 'info' and u.state in ('campaigns', 'pixel', 'rival_ads') and s.parent_id = m_ai order by u.sort limit 1;
    if s_buy is null then select id into s_buy from public.notif_sections where parent_id = m_ai and name in ('الإعلانات', 'الميديا باير الذكي') order by sort limit 1; end if;
    if s_buy is null then
      insert into public.notif_sections (parent_id, name, sort) values (m_ai, 'الإعلانات', coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m_ai), 0)) returning id into s_buy;
    end if;
    if not exists (select 1 from public.notif_rules u where u.section_id = s_buy and u.name = 'أداء المنشورات (السوشيال ميديا)') then
      insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, sort, created_by)
        values (s_buy, 'أداء المنشورات (السوشيال ميديا)', 'ai', 'info', 'posts', '10:00', '24h', 'until_read', 6,
          array(select id from public.roles where id in ('admin', 'media_buyer') order by id),
          coalesce((select max(sort) + 1 from public.notif_rules where section_id = s_buy), 0), null);
      n := n + 1;
    end if;
  end if;
  -- the sub-sections on the assistants: the first (team) names → the assistant's name, when that name is free
  for x in select v.was, a.name as now_name from (values ('المدير العام', 'manager'), ('الإعلانات', 'buyer'), ('التصميم', 'designer'), ('البرمجة', 'dev'),
      ('التشغيل', 'stock'), ('خدمة العملاء', 'cs'), ('خدمة المبتكرين', 'makers'), ('المحاسب', 'accountant'), ('الموارد البشرية', 'hr'), ('المحتوى', 'content')) v(was, agent)
      join public.ai_agents a on a.id = v.agent and a.archived_at is null loop
    update public.notif_sections d set name = x.now_name where d.parent_id = m_ai and d.name = x.was and x.now_name <> x.was
      and not exists (select 1 from public.notif_sections o where o.parent_id = m_ai and o.name = x.now_name);
    get diagnostics k = row_count; n := n + k;
  end loop;
  -- …and in the page's order (ai_agents.sort), «باقي المساعدين» last, any sub-section the admin made after the assistants'
  for x in select d.id from public.notif_sections d left join public.ai_agents a on a.name = d.name and a.archived_at is null
      where d.parent_id = m_ai order by (d.name = 'باقي المساعدين'), (a.id is null), a.sort, d.sort, d.name loop
    update public.notif_sections set sort = i where id = x.id and sort is distinct from i; i := i + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.notif_ai_posts() from public, anon, authenticated;
grant execute on function public.notif_ai_posts() to service_role;

select public.notif_rules_move();
select public.notif_ai_posts();
