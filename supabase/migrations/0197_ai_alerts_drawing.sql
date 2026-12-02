-- 0197 — «الذكاء الاصطناعي» in the notifications on Safwat's drawing (1 Dec — «ضيف الذكاء الاصطناعي كعنصر في التنبيهات بالتقسيمة المرفوعة
-- و وزع تنبيهات المعلومات على مساعدين الذكاء الاصطناعي بحسب دور كل واحد فيهم … و كل تنبيهات التحديث تبقى عند المدير العام يعني تيجي من
-- خلاله»; docs/superpowers/plans/2026-12-02-ai-alerts.md):
--   * the element's own division is «معلومات» (each state the alert of one assistant: the designer's trends · the media buyer's
--     campaigns, competitors' ads and pixel · the developer's faults, WordPress, API, storage and speed) and «تحديث» (a rule, a
--     skill or an assistant added, edited or deleted — the general manager's). The rules saved on the first division move to the
--     new ids — an id the catalogue no longer has reads nothing:
--       ai.designer.trends, ai.buyer.trends → ai.info.trends        ai.buyer.<campaigns|pixel> → ai.info.<campaigns|pixel>
--       ai.dev.<wp|api|speed>               → ai.info.<wp|api|speed>
--       faults.fault.<any>                  → ai.info.faults        storage.space.<any>        → ai.info.storage
--     («الأعطال» and «مساحة التخزين» were elements of their own — 0173; they are the developer's «معلومات» now.) The alerts of a moved
--     rule take its new kind first, so the tidy trigger (0164) keeps them in the bell.
--   * a rule that still carries the old default name takes the drawing's word (a name the admin wrote is left as he wrote it).
--   * the assistants' alerts live under «مساعدين الذكاء الاصطناعي» only (0167): the two rules 0173 put under «السيستم» go to the
--     developer's sub-section «البرمجة» (else a sub-section of their old name there), and the two sub-sections it made for them go
--     when nothing is left in them.
--   * the new alerts: the nine «تحديث» ones under «المدير العام» (the admin's team) and «إعلانات المنافسين» under the media buyer's
--     «الإعلانات» — each only where no rule of that state exists yet. The engine writes the general manager's notes of a change
--     itself (notify — _shared/ai-changes.js, a snapshot in sync_state «ai_snapshot»); nothing here reads the activity log.
-- By names, so a section the admin renamed or deleted is left as he made it. Re-runnable.

-- the moved id (= IBNotifCatalog.moved — the saved smart actions and reports take the same ids in the page)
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
    else array[e, t, s] end
$$;
revoke execute on function public.notif_rule_moved(text, text, text) from public, anon;
grant execute on function public.notif_rule_moved(text, text, text) to authenticated, service_role;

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
      select id into s_new from public.notif_sections where parent_id = m_ai and name = 'البرمجة';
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
    if s_buy is null then select id into s_buy from public.notif_sections where parent_id = m_ai and name = 'الإعلانات'; end if;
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

select public.notif_rules_move();
select public.notif_ai_home();
