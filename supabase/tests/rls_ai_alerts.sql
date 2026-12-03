-- Tests for 0197 (Safwat 1 Dec — «الذكاء الاصطناعي» in the notifications on his drawing: «معلومات» by each assistant's role, «تحديث»
-- through the general manager):
--   * notif_rule_moved = IBNotifCatalog.moved (the first division's ids, the faults and the storage, on the drawing — 0179's too);
--   * the seeded rules after the migration: no rule on an old id, the faults and the storage under the developer's «البرمجة» (the two
--     sub-sections of «السيستم» gone), the nine «تحديث» rules under «المدير العام» for the admin's team, «إعلانات المنافسين» under the
--     media buyer's;
--   * notif_rules_move + notif_ai_home on rules saved the old way: the ids move, the alerts take the new kind and follow the rule to
--     its sub-section, a default name takes the drawing's word and the admin's own name stays, an old type his drawing does not hold
--     stays where it is (0211 deletes those — rls_ai_old_gone.sql); nothing changes the second time; members cannot run either.
-- Depends on 0001 … 0202 (0202: the media buyer's «نشر بوست» is the manager's «تحديث › نشر بوست», three post rules more, and the
-- sub-sections on the assistants' names — rls_ai_alerts_posts.sql). One transaction, rolled back; NOTICE 'rls_ai_alerts: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000197a01', 'aa-adm.dev@ibtekr.local', '0100197a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000197a01', 'أدمن التنبيهات', 'aa-adm.dev@ibtekr.local', '0100197a01', 'admin', 'active');

do $$ begin
  if public.notif_rule_moved('ai', 'designer', 'trends') <> array['ai', 'info', 'trends'] then raise exception 'case moved designer.trends failed'; end if;
  if public.notif_rule_moved('ai', 'buyer', 'trends') <> array['ai', 'info', 'trends'] then raise exception 'case moved buyer.trends failed'; end if;
  if public.notif_rule_moved('ai', 'buyer', 'campaigns') <> array['ai', 'info', 'campaigns'] then raise exception 'case moved buyer.campaigns failed'; end if;
  if public.notif_rule_moved('ai', 'buyer', 'pixel') <> array['ai', 'info', 'pixel'] then raise exception 'case moved buyer.pixel failed'; end if;
  if public.notif_rule_moved('ai', 'dev', 'wp') <> array['ai', 'info', 'wp'] or public.notif_rule_moved('ai', 'dev', 'api') <> array['ai', 'info', 'api']
     or public.notif_rule_moved('ai', 'dev', 'speed') <> array['ai', 'info', 'speed'] then raise exception 'case moved dev.* failed'; end if;
  if public.notif_rule_moved('faults', 'fault', 'found') <> array['ai', 'info', 'faults'] then raise exception 'case moved faults failed'; end if;
  if public.notif_rule_moved('storage', 'space', 'full') <> array['ai', 'info', 'storage'] then raise exception 'case moved storage failed'; end if;
  -- what his drawing does not hold stays, and so does what already moved
  if public.notif_rule_moved('ai', 'buyer', 'post') <> array['ai', 'update', 'post_publish'] then raise exception 'case buyer.post moved (0202) failed'; end if;
  if public.notif_rule_moved('ai', 'designer', 'campaign') <> array['ai', 'designer', 'campaign'] then raise exception 'case designer.campaign stays failed'; end if;
  if public.notif_rule_moved('ai', 'stock', 'summary') <> array['ai', 'stock', 'summary'] then raise exception 'case an assistant''s own type stays failed'; end if;
  if public.notif_rule_moved('ai', 'info', 'trends') <> array['ai', 'info', 'trends'] then raise exception 'case a new id stays failed'; end if;
  if public.notif_rule_moved('system', 'links', 'down') <> array['system', 'links', 'down'] then raise exception 'case another element stays failed'; end if;
  -- 0179's moves still hold
  if public.notif_rule_moved('tickets', 'leave', 'new') <> array['tickets', 'kind', 'leave'] then raise exception 'case 0179 moves failed'; end if;
end $$;

-- ---- the seeded rules after the migration
do $$
declare m_ai uuid; s_dev uuid; s_mgr uuid; s_buy uuid;
begin
  if exists (select 1 from public.notif_rules where element in ('faults', 'storage') or (element = 'ai' and type = 'dev')
             or (element = 'ai' and type in ('buyer', 'designer') and state in ('trends', 'campaigns', 'pixel'))) then raise exception 'case no rule on an old id failed'; end if;
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  if m_ai is null then raise exception 'case the assistants'' section failed'; end if;
  select id into s_dev from public.notif_sections where parent_id = m_ai and name in ('البرمجة', 'المبرمج الذكي');
  select id into s_mgr from public.notif_sections where parent_id = m_ai and name = 'المدير العام';
  select id into s_buy from public.notif_sections where parent_id = m_ai and name in ('الإعلانات', 'الميديا باير الذكي');
  if (select count(*) from public.notif_rules where section_id = s_dev and element = 'ai' and type = 'info' and state in ('faults', 'storage', 'wp', 'api', 'speed')) <> 5
    then raise exception 'case the developer''s five failed'; end if;
  if (select name from public.notif_rules where section_id = s_dev and state = 'faults') <> 'أعطال النظام' or (select name from public.notif_rules where section_id = s_dev and state = 'storage') <> 'مساحة التخزين'
     or (select name from public.notif_rules where section_id = s_dev and state = 'speed') <> 'كفاءة النظام' then raise exception 'case the drawing''s words failed'; end if;
  if (select param from public.notif_rules where section_id = s_dev and state = 'storage') <> 80 or (select show from public.notif_rules where section_id = s_dev and state = 'faults') <> 'fixed'
    then raise exception 'case the moved rules keep their settings failed'; end if;
  if exists (select 1 from public.notif_sections d join public.notif_sections m on m.id = d.parent_id where m.parent_id is null and m.name = 'السيستم' and d.name in ('الأعطال', 'مساحة التخزين'))
    then raise exception 'case the emptied sub-sections went failed'; end if;
  if not exists (select 1 from public.notif_sections d join public.notif_sections m on m.id = d.parent_id join public.notif_rules u on u.section_id = d.id
                 where m.name = 'السيستم' and u.element = 'system' and u.type = 'links') then raise exception 'case the links rule stays under the system failed'; end if;
  if (select count(*) from public.notif_rules where section_id = s_mgr and element = 'ai' and type = 'update') <> 12 then raise exception 'case the twelve update rules (0202) failed'; end if;
  if (select array_agg(state order by sort) from public.notif_rules where section_id = s_mgr and type = 'update')
     <> array['rule_add', 'rule_delete', 'rule_edit', 'skill_add', 'skill_delete', 'skill_edit', 'agent_add', 'agent_edit', 'agent_delete', 'post_publish', 'post_edit', 'post_delete'] then raise exception 'case the drawings'' order failed'; end if;
  if exists (select 1 from public.notif_rules where section_id = s_mgr and type = 'update' and (roles <> array['admin'] or show <> 'until_read' or hours <> 2 or not active or channels <> array['bell']))
    then raise exception 'case the update rules'' settings failed'; end if;
  if (select roles from public.notif_rules where section_id = s_buy and state = 'rival_ads') <> array['admin', 'media_buyer'] then raise exception 'case the competitors'' ads rule failed'; end if;
  if (select name from public.notif_rules where section_id = s_buy and state = 'campaigns') <> 'أداء الحملات الإعلانية' then raise exception 'case the campaigns'' word failed'; end if;
  -- the first division's alerts his drawing does not hold are gone (Safwat 3 Dec «امسحها» — 0211)
  if exists (select 1 from public.notif_rules where element = 'ai' and type = 'designer' and state = 'campaign') or exists (select 1 from public.notif_rules where element = 'ai' and type = 'stock' and state = 'summary')
     or exists (select 1 from public.notif_rules where element = 'ai' and type = 'any' and state = 'notes') then raise exception 'case 0211 the old types gone failed'; end if;
end $$;

-- a member cannot run it
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000197a01","role":"authenticated"}';
do $$ begin
  begin perform public.notif_ai_home(); raise exception 'case a member runs the move failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- rules saved the old way
do $$
declare m_ai uuid; s_dev uuid; m uuid; s uuid; s_own uuid; r1 uuid; r2 uuid; r3 uuid; r4 uuid; r5 uuid; adm uuid := '00000000-0000-4000-8000-000000197a01'; n int;
begin
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  select id into s_dev from public.notif_sections where parent_id = m_ai and name in ('البرمجة', 'المبرمج الذكي');
  insert into public.notif_sections (name) values ('قسم قديم') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('أعطالي', m) returning id into s;
  insert into public.notif_sections (name, parent_id) values ('مساعد خاص', m_ai) returning id into s_own;
  insert into public.notif_rules (section_id, name, element, type, state, roles, show, hours) values (s, 'وجود عطل', 'faults', 'fault', 'found', '{admin}', 'fixed', 72) returning id into r1;
  insert into public.notif_rules (section_id, name, element, type, state, param, roles, conds) values (s, 'اسم كتبه الأدمن', 'storage', 'space', 'full', 90, '{admin}',
    '[{"element":"ai","type":"dev","state":"wp","sub":null,"param":null},{"element":"orders","type":"delay","state":"late","sub":null,"param":null}]'::jsonb) returning id into r2;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s_own, 'آخر التريندات', 'ai', 'buyer', 'trends', '{admin}') returning id into r3;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s_own, 'نشر بوست', 'ai', 'buyer', 'post', '{admin}') returning id into r4;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s, 'ربط', 'system', 'links', 'down', '{admin}') returning id into r5;
  insert into public.alerts (at, kind, title, user_id, entity_id, rule_id, section_id) values
    (now(), 'rule:faults.fault', 'عطل', adm, 'fault:sync:1', r1, s),
    (now(), 'rule:storage.space', 'تخزين', adm, 'storage:db', r2, s),
    (now(), 'rule:ai.dev', 'ووردبريس', adm, 'x1|note:7', r2, s),
    (now(), 'rule:orders.delay', 'أوردر', adm, 'x2|o:5', r2, s),
    (now(), 'rule:ai.buyer', 'تريند', adm, 'tr:1', r3, s_own),
    (now(), 'rule:ai.buyer', 'بوست', adm, 'post:1', r4, s_own);

  if public.notif_rules_move() <> 4 then raise exception 'case four rules moved failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r1) <> array['ai', 'info', 'faults'] then raise exception 'case the faults rule moved failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r2) <> array['ai', 'info', 'storage'] or (select param from public.notif_rules where id = r2) <> 90
    then raise exception 'case the storage rule moved with its limit failed'; end if;
  if (select conds -> 0 ->> 'type' from public.notif_rules where id = r2) <> 'info' or (select conds -> 0 ->> 'state' from public.notif_rules where id = r2) <> 'wp'
     or (select conds -> 1 ->> 'element' from public.notif_rules where id = r2) <> 'orders' then raise exception 'case its extra elements failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r3) <> array['ai', 'info', 'trends'] then raise exception 'case the buyer''s trends moved failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r4) <> array['ai', 'update', 'post_publish'] then raise exception 'case the old post rule moved (0202) failed'; end if;
  -- the alerts took the new kind and the tidy trigger kept them in the bell
  if (select kind from public.alerts where entity_id = 'fault:sync:1' and rule_id = r1) <> 'rule:ai.info' or (select kind from public.alerts where entity_id = 'storage:db' and rule_id = r2) <> 'rule:ai.info'
     or (select kind from public.alerts where entity_id = 'x1|note:7') <> 'rule:ai.info' or (select kind from public.alerts where entity_id = 'tr:1' and rule_id = r3) <> 'rule:ai.info'
    then raise exception 'case the alerts took the new kind failed'; end if;
  if (select kind from public.alerts where entity_id = 'x2|o:5') <> 'rule:orders.delay' or (select kind from public.alerts where entity_id = 'post:1' and rule_id = r4) <> 'rule:ai.update'
    then raise exception 'case the other alerts keep their kind failed'; end if;
  if exists (select 1 from public.alerts where rule_id in (r1, r2, r3, r4) and hide_at is not null) then raise exception 'case no alert left the bell failed'; end if;

  n := public.notif_ai_home();
  -- the default name took the drawing's word (1) + the two rules went home (2); the admin's own name, and a rule already at home, stay
  if n <> 3 then raise exception 'case what the home run did (%) failed', n; end if;
  if (select name from public.notif_rules where id = r1) <> 'أعطال النظام' or (select name from public.notif_rules where id = r2) <> 'اسم كتبه الأدمن' then raise exception 'case the names failed'; end if;
  if (select section_id from public.notif_rules where id = r1) <> s_dev or (select section_id from public.notif_rules where id = r2) <> s_dev then raise exception 'case the developer''s rules went home failed'; end if;
  if (select section_id from public.notif_rules where id = r3) <> s_own or (select section_id from public.notif_rules where id = r4) <> s_own then raise exception 'case a rule at home stays failed'; end if;
  if (select section_id from public.notif_rules where id = r5) <> s then raise exception 'case another element stays failed'; end if;
  if (select count(*) from public.alerts where rule_id in (r1, r2) and section_id = s_dev) <> 4 then raise exception 'case the alerts followed their rule failed'; end if;
  if exists (select 1 from public.alerts where rule_id in (r1, r2) and hide_at is not null) then raise exception 'case the alerts stay in the bell failed'; end if;
  -- the admin's own sub-section is never deleted (not one of 0173's), and nothing is added twice
  if not exists (select 1 from public.notif_sections where id = s) then raise exception 'case his sub-section stays failed'; end if;
  if (select count(*) from public.notif_rules where element = 'ai' and type = 'update') <> 13 or (select count(*) from public.notif_rules where element = 'ai' and state = 'rival_ads') <> 1
    then raise exception 'case nothing seeded twice failed'; end if;
  if public.notif_rules_move() <> 0 or public.notif_ai_home() <> 0 then raise exception 'case the second run failed'; end if;

  -- a deleted «تحديث» rule is not brought back while another of its state exists elsewhere, and is when none does
  update public.notif_rules set section_id = s_own where element = 'ai' and type = 'update' and state = 'rule_add';
  if public.notif_ai_home() <> 0 then raise exception 'case a rule moved by the admin is left failed'; end if;
  delete from public.notif_rules where element = 'ai' and type = 'update' and state = 'agent_delete';
  n := public.notif_ai_home();
  if n <> 1 or (select count(*) from public.notif_rules where element = 'ai' and type = 'update' and state = 'agent_delete') <> 1 then raise exception 'case a missing one is added (%) failed', n; end if;
end $$;

do $$ begin raise notice 'rls_ai_alerts: ok'; end $$;
rollback;
