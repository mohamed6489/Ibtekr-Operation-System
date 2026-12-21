-- Tests for 0204 (Safwat 2 Dec — «المبتكرين › الأوردرات الفرعية», and «أوردرات مؤكدة جديدة» out of «حالة التصنيع»):
--   * notif_rule_moved = IBNotifCatalog.moved: makers.making.confirmed → makers.subs.«مؤكد» (0278 — the state is the product's status
--     itself; every move before it stays);
--   * a rule saved on the old id moves with its alerts (their kind first — the tidy trigger keeps them in the bell); the old default
--     name takes the new word, an admin's own name stays; the other «حالة التصنيع» states stay; nothing changes the second time.
-- Depends on 0001 … 0204. One transaction, rolled back; NOTICE 'rls_maker_subs: ok' only if every case passed.
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000202a01', 'ms-adm.dev@ibtekr.local', '0100202a01');
insert into public.profiles (id, name, email, phone, role_id, status) values ('00000000-0000-4000-8000-000000202a01', 'أدمن المبتكرين', 'ms-adm.dev@ibtekr.local', '0100202a01', 'admin', 'active');
do $$
declare m uuid; s uuid; r1 uuid; r2 uuid; r3 uuid; adm uuid := '00000000-0000-4000-8000-000000202a01';
begin
  if public.notif_rule_moved('makers', 'making', 'confirmed') <> array['makers', 'subs', 'مؤكد'] then raise exception 'case moved confirmed failed'; end if;
  if public.notif_rule_moved('makers', 'making', 'late') <> array['makers', 'making', 'late'] then raise exception 'case late stays failed'; end if;
  if public.notif_rule_moved('ai', 'buyer', 'post') <> array['ai', 'update', 'post_publish'] or public.notif_rule_moved('faults', 'fault', 'x') <> array['ai', 'info', 'faults']
    then raise exception 'case the moves before stay failed'; end if;
  insert into public.notif_sections (name) values ('متابعة تجريبية') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('مؤكد', m) returning id into s;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s, 'أوردرات مؤكدة جديدة', 'makers', 'making', 'confirmed', '{admin}') returning id into r1;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s, 'أوردر مؤكد جديد للمبتكر', 'makers', 'making', 'confirmed', '{admin}') returning id into r2;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s, 'متأخر', 'makers', 'making', 'late', '{admin}') returning id into r3;
  insert into public.alerts (at, kind, title, user_id, entity_id, rule_id, section_id) values (now(), 'rule:makers.making', 'مؤكد', adm, 'mk:confirmed:1:x', r2, s);
  if public.notif_rules_move() <> 2 then raise exception 'case two rules moved failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r2) <> array['makers', 'subs', 'مؤكد'] then raise exception 'case the rule moved failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r3) <> array['makers', 'making', 'late'] then raise exception 'case late stays failed'; end if;
  if (select kind from public.alerts where rule_id = r2) <> 'rule:makers.subs' or exists (select 1 from public.alerts where rule_id = r2 and hide_at is not null) then raise exception 'case the alert followed failed'; end if;
  -- the migration's rename, run again here on the rules just moved
  update public.notif_rules u set name = 'مؤكد جديد' where u.element = 'makers' and u.type = 'subs' and u.state = 'مؤكد' and u.name = 'أوردرات مؤكدة جديدة'
    and not exists (select 1 from public.notif_rules o where o.section_id = u.section_id and o.name = 'مؤكد جديد');
  if (select name from public.notif_rules where id = r1) <> 'مؤكد جديد' or (select name from public.notif_rules where id = r2) <> 'أوردر مؤكد جديد للمبتكر' then raise exception 'case the names failed'; end if;
  if public.notif_rules_move() <> 0 then raise exception 'case the second run failed'; end if;
  if exists (select 1 from public.notif_rules where element = 'makers' and type = 'making' and state = 'confirmed') then raise exception 'case no rule on the old id failed'; end if;
  raise notice 'rls_maker_subs: ok';
end $$;
rollback;
