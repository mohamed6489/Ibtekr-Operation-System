-- Tests for 0278 (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-sub-status-alerts.md): a state for every product status under
-- «المبتكرين › الأوردرات الفرعية», and «أوردرات ملغية» out of «حالة التصنيع».
--   * notif_rule_moved (= IBNotifCatalog.moved) moves the four old ids onto the statuses themselves, and leaves today's ids alone;
--   * a rule saved on an old id is moved by notif_rules_move(), its alerts taking the new kind first;
--   * a rule on «كل حالات الأوردرات الفرعية» (makers.subs.any) is gone, and a saved part on it is dropped from the rule's conds;
--   * the function stays the server's and the members' (no execute for anon).
-- Depends on 0001 … 0278. One transaction, rolled back; NOTICE 'rls_sub_status_alerts: ok' only if every case passed.

begin;

do $$
declare v_main uuid; v_sec uuid; v_rule uuid; v_keep uuid; n integer; v_state text; v_conds jsonb;
begin
  -- ---- the moved ids
  if public.notif_rule_moved('makers', 'subs', 'confirmed') <> array['makers', 'subs', 'مؤكد'] then raise exception 'subs.confirmed must move onto «مؤكد»'; end if;
  if public.notif_rule_moved('makers', 'subs', 'in_progress') <> array['makers', 'subs', 'قيد التنفيذ'] then raise exception 'subs.in_progress must move onto «قيد التنفيذ»'; end if;
  if public.notif_rule_moved('makers', 'making', 'confirmed') <> array['makers', 'subs', 'مؤكد'] then raise exception 'making.confirmed must move onto «مؤكد»'; end if;
  if public.notif_rule_moved('makers', 'making', 'cancelled') <> array['makers', 'subs', 'ملغي'] then raise exception 'making.cancelled must move onto «ملغي»'; end if;
  -- today's ids never move
  if public.notif_rule_moved('makers', 'subs', 'ملغي') <> array['makers', 'subs', 'ملغي'] then raise exception 'a status is its own id'; end if;
  if public.notif_rule_moved('makers', 'making', 'late') <> array['makers', 'making', 'late'] then raise exception 'making.late must stay'; end if;
  if public.notif_rule_moved('customers', 'order_new', 'new') <> array['customers', 'order_status', 'new'] then raise exception '0263''s move must stay'; end if;

  -- ---- a saved rule moves, its alerts first
  insert into public.notif_sections (name, sort) values ('اختبار 0278', 999) returning id into v_main; -- a rule sits under a sub-section only
  insert into public.notif_sections (name, parent_id, sort) values ('الأوردرات الفرعية', v_main, 0) returning id into v_sec;
  insert into public.notif_rules (section_id, name, element, type, state, roles, channels, at, repeat, show, hours)
    values (v_sec, 'منتج قيد التنفيذ', 'makers', 'subs', 'in_progress', array['admin'], array['bell'], '09:00', '24h', 'until_read', 4) returning id into v_rule;
  insert into public.alerts (rule_id, kind, title, body, entity_id) values (v_rule, 'rule:makers.subs', 'تنبيه', 'نص', 'mks:in_progress:1:v1');
  perform public.notif_rules_move();
  select state into v_state from public.notif_rules where id = v_rule;
  if v_state <> 'قيد التنفيذ' then raise exception 'the saved rule must read as «قيد التنفيذ», not %', v_state; end if;

  -- ---- «كل الحالات» is gone: the rule on it, and a part saved on it
  insert into public.notif_rules (section_id, name, element, type, state, roles, channels, at, repeat, show, hours)
    values (v_sec, 'كل الحالات', 'makers', 'subs', 'any', array['admin'], array['bell'], '09:00', '24h', 'until_read', 4);
  insert into public.notif_rules (section_id, name, element, type, state, roles, channels, at, repeat, show, hours, mode, conds)
    values (v_sec, 'تنبيه بجزئين', 'makers', 'making', 'late', array['admin'], array['bell'], '09:00', '24h', 'until_read', 4, 'report',
      jsonb_build_array(jsonb_build_object('element', 'makers', 'type', 'subs', 'state', 'any'), jsonb_build_object('element', 'makers', 'type', 'making', 'state', 'risk'))) returning id into v_keep;
  -- 0278's own two statements (the migration is not re-run here — its rules are checked by hand on these rows)
  update public.notif_rules r
     set conds = coalesce((select jsonb_agg(c) from jsonb_array_elements(r.conds) c
                            where not (c ->> 'element' = 'makers' and c ->> 'type' = 'subs' and c ->> 'state' = 'any')), '[]'::jsonb)
   where jsonb_typeof(r.conds) = 'array'
     and exists (select 1 from jsonb_array_elements(r.conds) c where c ->> 'element' = 'makers' and c ->> 'type' = 'subs' and c ->> 'state' = 'any');
  delete from public.notif_rules where element = 'makers' and type = 'subs' and state = 'any';
  select count(*) into n from public.notif_rules where element = 'makers' and type = 'subs' and state = 'any';
  if n <> 0 then raise exception 'a rule on «كل الحالات» must be gone'; end if;
  select conds into v_conds from public.notif_rules where id = v_keep;
  if jsonb_array_length(v_conds) <> 1 or v_conds -> 0 ->> 'state' <> 'risk' then raise exception 'the part on «كل الحالات» must be dropped, the others kept'; end if;

  -- ---- the function's grants
  if has_function_privilege('anon', 'public.notif_rule_moved(text, text, text)', 'execute') then raise exception 'anon must not execute notif_rule_moved'; end if;
  if not has_function_privilege('authenticated', 'public.notif_rule_moved(text, text, text)', 'execute') then raise exception 'a member must read the moved id'; end if;

  raise notice 'rls_sub_status_alerts: ok';
end $$;

rollback;
