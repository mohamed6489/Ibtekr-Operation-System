-- Tests for 0179 (Safwat 29 Nov — his second drawing of «أعضاء الفريق» / «طلبات الفريق», and the alert's own icon):
--   * notif_rule_moved = IBNotifCatalog.moved (the first drawing's ids on the second);
--   * notif_rules_move moves a saved rule and its extra elements, its alerts take the new kind first (the tidy trigger of 0164 keeps
--     them in the bell), the old «sub» goes; nothing moves the second time; members cannot run it;
--   * notif_rules.icon: saved and read back, a key left out keeps it, '' clears it, a name that is not an icon's is refused.
-- Depends on 0001 … 0179. One transaction, rolled back; NOTICE 'rls_notif_drawing: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000179a01', 'nd-adm.dev@ibtekr.local', '0100179a01'),
  ('00000000-0000-4000-8000-000000179a02', 'nd-ops.dev@ibtekr.local', '0100179a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000179a01', 'أدمن الرسمة', 'nd-adm.dev@ibtekr.local', '0100179a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000179a02', 'عمليات الرسمة', 'nd-ops.dev@ibtekr.local', '0100179a02', 'ops', 'active');

do $$ begin
  if public.notif_rule_moved('tickets', 'type', 'late') <> array['tickets', 'update', 'late'] then raise exception 'case moved type.late failed'; end if;
  if public.notif_rule_moved('tickets', 'leave', 'new') <> array['tickets', 'kind', 'leave'] then raise exception 'case moved leave.new failed'; end if;
  if public.notif_rule_moved('tickets', 'ot', 'late') <> array['tickets', 'update', 'late'] then raise exception 'case moved ot.late failed'; end if;
  if public.notif_rule_moved('tickets', 'customer', 'new') <> array['tickets', 'update', 'new'] then raise exception 'case moved customer.new failed'; end if;
  if public.notif_rule_moved('team', 'update', 'req_advance') <> array['tickets', 'kind', 'advance'] then raise exception 'case moved req_advance failed'; end if;
  if public.notif_rule_moved('team', 'update', 'clock_in') <> array['team', 'update', 'clock_in'] then raise exception 'case clock_in stays failed'; end if;
  if public.notif_rule_moved('orders', 'delay', 'late') <> array['orders', 'delay', 'late'] then raise exception 'case another element stays failed'; end if;
end $$;

-- a member cannot run the move
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000179a01","role":"authenticated"}';
do $$ begin
  begin perform public.notif_rules_move(); raise exception 'case a member runs the move failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$
declare m uuid; s uuid; r1 uuid; r2 uuid; r3 uuid; adm uuid := '00000000-0000-4000-8000-000000179a01';
begin
  insert into public.notif_sections (name) values ('قسم الرسمة') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('فرعي', m) returning id into s;
  -- saved on the first drawing: «طلبات الفريق › كل الطلبات › طلبات متأخرة» + an extra element «أعضاء الفريق › تحديث › طلب سلفة»
  insert into public.notif_rules (section_id, name, element, type, state, roles, conds)
    values (s, 'متأخرة', 'tickets', 'type', 'late', '{admin}', '[{"element":"team","type":"update","state":"req_advance","sub":null,"param":null}]'::jsonb) returning id into r1;
  insert into public.notif_rules (section_id, name, element, type, state, sub, roles) values (s, 'إجازات', 'tickets', 'leave', 'new', 'x', '{admin}') returning id into r2;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s, 'حضور', 'team', 'update', 'clock_in', '{admin}') returning id into r3;
  insert into public.alerts (at, kind, title, user_id, entity_id, rule_id, section_id) values
    (now(), 'rule:tickets.type', 'TKT-0001', adm, 'tl:1', r1, s),
    (now(), 'rule:team.update', 'سلفة', adm, 'x1|rq:5', r1, s),
    (now(), 'rule:tickets.leave', 'TKT-0002', adm, 't:2', r2, s),
    (now(), 'rule:team.update', 'حضور', adm, 'clock_in:9', r3, s);

  if public.notif_rules_move() <> 2 then raise exception 'case two rules moved failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r1) <> array['tickets', 'update', 'late'] then raise exception 'case the rule moved failed'; end if;
  if (select conds -> 0 ->> 'type' from public.notif_rules where id = r1) <> 'kind' or (select conds -> 0 ->> 'state' from public.notif_rules where id = r1) <> 'advance'
    then raise exception 'case its extra element moved failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r2) <> array['tickets', 'kind', 'leave'] then raise exception 'case a kind moved failed'; end if;
  if (select sub from public.notif_rules where id = r2) is not null then raise exception 'case the old sub goes failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r3) <> array['team', 'update', 'clock_in'] then raise exception 'case the attendance stays failed'; end if;
  -- the alerts follow their part, and the tidy trigger kept them in the bell
  if (select kind from public.alerts where entity_id = 'tl:1') <> 'rule:tickets.update' then raise exception 'case the alert took the new kind failed'; end if;
  if (select kind from public.alerts where entity_id = 'x1|rq:5') <> 'rule:tickets.kind' then raise exception 'case the extra part''s alert took its kind failed'; end if;
  if (select kind from public.alerts where entity_id = 't:2') <> 'rule:tickets.kind' then raise exception 'case the kind''s alert failed'; end if;
  if exists (select 1 from public.alerts where rule_id in (r1, r2, r3) and hide_at is not null and hide_at <= now()) then raise exception 'case the moved alerts stay in the bell failed'; end if;
  if (select kind from public.alerts where entity_id = 'clock_in:9') <> 'rule:team.update' then raise exception 'case an alert that did not move stays failed'; end if;
  if public.notif_rules_move() <> 0 then raise exception 'case nothing moves the second time failed'; end if;
end $$;

-- the alert's own icon
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000179a01","role":"authenticated"}';
do $$
declare s uuid; r uuid; base jsonb;
begin
  s := (select id from public.notif_sections where name = 'فرعي' limit 1);
  base := jsonb_build_object('section_id', s, 'name', 'أوردر غير مؤكد', 'element', 'orders', 'type', 'confirm', 'state', 'غير مؤكد', 'roles', '["admin"]'::jsonb);
  r := public.notif_rule_save(base || '{"icon":"truck"}'::jsonb);
  if (select icon from public.notif_rules where id = r) <> 'truck' then raise exception 'case the icon saved failed'; end if;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'name', 'أوردر غير مؤكد 2'));
  if (select icon from public.notif_rules where id = r) <> 'truck' then raise exception 'case a key left out keeps it failed'; end if;
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon', '<svg>')); raise exception 'case a bad icon refused failed'; exception when invalid_parameter_value then null; end;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon', ''));
  if (select icon from public.notif_rules where id = r) is not null then raise exception 'case '''' clears it failed'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000179a02","role":"authenticated"}';
do $$ begin
  begin perform public.notif_rule_save('{"name":"x","icon":"bell"}'::jsonb); raise exception 'case a non-admin saves nothing failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_notif_drawing: ok'; end $$;

rollback;
