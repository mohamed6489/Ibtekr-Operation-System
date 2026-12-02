-- 0198 (Safwat 2 Dec — «شيل تقييم العملاء من التقارير و التنبيهات»): the rules saved on «الرسايل › تقييم العملاء» go, and the bell's rows
-- they wrote leave the bell (hidden — 0164); a rule that carries it as an extra element loses that element only; the rest is untouched.
-- One transaction, rolled back; NOTICE 'rls_reports_catalogue: ok' only if every case passed. Live-safe: made-up sections, rules and
-- bell rows — all rolled back (on live the migration's own delete runs inside the transaction too, and is rolled back with it).
begin;
do $$
declare v_sub uuid; v_main uuid; r1 uuid; r2 uuid; r3 uuid; v_user uuid;
begin
  select id into v_user from public.profiles order by created_at limit 1;
  insert into public.notif_sections (name, sort) values ('اختبار 0198', 990) returning id into v_main;
  insert into public.notif_sections (parent_id, name, sort) values (v_main, 'فرعي 0198', 0) returning id into v_sub;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'تقييم عميل واطي', 'messages', 'ratings', 'low', array['admin']) returning id into r1;
  insert into public.notif_rules (section_id, name, element, type, state, roles, conds, mode)
    values (v_sub, 'رسايل + تقييم', 'messages', 'customers', 'new', array['admin'], '[{"element":"messages","type":"ratings","state":"low"},{"element":"messages","type":"comments","state":"new"}]'::jsonb, 'report') returning id into r2;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'تعليقات جديدة', 'messages', 'comments', 'new', array['admin']) returning id into r3;
  insert into public.alerts (user_id, kind, title, entity, entity_id, rule_id) values (v_user, 'rule', 'تقييم واطي', 'orders', 'rt:o:1', r1), (v_user, 'rule', 'تعليق جديد', 'cs', 'c:1', r3);

  -- the migration's two statements, as they are in 0198
  delete from public.notif_rules where element = 'messages' and type = 'ratings';
  update public.notif_rules r
     set conds = coalesce((select jsonb_agg(x) from jsonb_array_elements(r.conds) x where not (x ->> 'element' = 'messages' and x ->> 'type' = 'ratings')), '[]'::jsonb)
   where jsonb_typeof(r.conds) = 'array'
     and exists (select 1 from jsonb_array_elements(r.conds) x where x ->> 'element' = 'messages' and x ->> 'type' = 'ratings');

  if exists (select 1 from public.notif_rules where id = r1) then raise exception '0198: the rating rule is still there'; end if;
  if exists (select 1 from public.alerts where entity_id = 'rt:o:1' and (hide_at is null or hide_at > now())) then raise exception '0198: the rating rule''s bell row still shows'; end if;
  if (select jsonb_array_length(conds) from public.notif_rules where id = r2) <> 1 or (select conds -> 0 ->> 'type' from public.notif_rules where id = r2) <> 'comments' then raise exception '0198: the extra element was not taken out alone'; end if;
  if not exists (select 1 from public.notif_rules where id = r3) or not exists (select 1 from public.alerts where entity_id = 'c:1' and rule_id = r3 and hide_at is null) then raise exception '0198: another rule or its bell row was touched'; end if;
  if exists (select 1 from public.notif_rules where element = 'messages' and type = 'ratings') then raise exception '0198: a rating rule is left'; end if;
end $$;

-- the live runner (tools/rls-live.sh) counts a file as passed by this notice
do $$ begin raise notice 'rls_reports_catalogue: ok'; end $$;
rollback;
