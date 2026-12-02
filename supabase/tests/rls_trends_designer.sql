-- Tests for 0200_trends_designer_only (Safwat 2 Dec — «خليه عند الديزاينر»): «آخر التريندات» is the designer's alert alone.
--   * after the migration no rule on the trends serves the media buyer's team, and the designer's rule is still there;
--   * the migration's statements on rules saved the ways they could be: the media buyer's own rule goes (with or without the
--     admin's role, and one still on the first division's id) and its bell rows leave the bell; a rule that serves other teams too
--     keeps them and loses his role alone; the designer's rule, the media buyer's other alerts and a rule that only carries the
--     trends as an extra element are untouched; nothing changes the second time.
-- Depends on 0001 … 0200. One transaction, rolled back; NOTICE 'rls_trends_designer: ok' only if every case passed.
-- Live-safe: made-up sections, rules and bell rows — all rolled back (the statements run inside the transaction and go with it).

begin;

-- ---- the state the migration left
do $$
begin
  if exists (select 1 from public.notif_rules where element = 'ai' and state = 'trends' and type in ('info', 'buyer', 'designer') and 'media_buyer' = any (roles))
    then raise exception 'case no trends rule for the media buyer after the migration failed'; end if;
  if exists (select 1 from public.notif_rules where element = 'ai' and type = 'buyer' and state = 'trends')
    then raise exception 'case no rule on the old buyer id failed'; end if;
  -- where the alerts were seeded (the sections are the admin's — a database without them has nothing to keep)
  if exists (select 1 from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي')
     and not exists (select 1 from public.notif_rules where element = 'ai' and type = 'info' and state = 'trends' and 'designer' = any (roles))
    then raise exception 'case the designer''s rule stays failed'; end if;
end $$;

-- ---- the statements on rules saved the ways they could be
do $$
declare v_main uuid; v_sub uuid; v_user uuid; r_buy uuid; r_buy1 uuid; r_old uuid; r_mix uuid; r_des uuid; r_camp uuid; r_cond uuid; n_before int; n_after int;
begin
  select id into v_user from public.profiles order by created_at limit 1;
  insert into public.notif_sections (name, sort) values ('اختبار 0200', 991) returning id into v_main;
  insert into public.notif_sections (parent_id, name, sort) values (v_main, 'فرعي 0200', 0) returning id into v_sub;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'تريندات الميديا باير', 'ai', 'info', 'trends', array['admin', 'media_buyer']) returning id into r_buy;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'تريندات الميديا باير لوحده', 'ai', 'info', 'trends', array['media_buyer']) returning id into r_buy1;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'تريندات بالاسم القديم', 'ai', 'buyer', 'trends', array['admin']) returning id into r_old;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'تريندات لفريقين', 'ai', 'info', 'trends', array['admin', 'designer', 'media_buyer']) returning id into r_mix;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'تريندات الديزاينر', 'ai', 'info', 'trends', array['admin', 'designer']) returning id into r_des;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (v_sub, 'حملات الميديا باير', 'ai', 'info', 'campaigns', array['admin', 'media_buyer']) returning id into r_camp;
  insert into public.notif_rules (section_id, name, element, type, state, roles, conds, mode)
    values (v_sub, 'حملات + تريندات', 'ai', 'info', 'pixel', array['admin', 'media_buyer'], '[{"element":"ai","type":"info","state":"trends"}]'::jsonb, 'report') returning id into r_cond;
  if v_user is not null then
    insert into public.alerts (user_id, kind, title, entity, entity_id, rule_id) values (v_user, 'rule', 'تريندات جديدة', 'ai-designer', 'tr:t200a', r_buy), (v_user, 'rule', 'تريندات جديدة', 'ai-designer', 'tr:t200b', r_des);
  end if;

  -- the migration's three statements, as they are in 0200
  delete from public.notif_rules
   where element = 'ai' and type = 'buyer' and state = 'trends';
  delete from public.notif_rules
   where element = 'ai' and type = 'info' and state = 'trends'
     and 'media_buyer' = any (roles)
     and roles <@ array['admin', 'media_buyer']::text[];
  update public.notif_rules
     set roles = array_remove(roles, 'media_buyer')
   where element = 'ai' and type in ('info', 'designer') and state = 'trends'
     and 'media_buyer' = any (roles);

  if exists (select 1 from public.notif_rules where id in (r_buy, r_buy1)) then raise exception 'case the media buyer''s own rule goes failed'; end if;
  if exists (select 1 from public.notif_rules where id = r_old) then raise exception 'case a rule on the old buyer id goes failed'; end if;
  if (select roles from public.notif_rules where id = r_mix) <> array['admin', 'designer'] then raise exception 'case a shared rule loses his role alone failed'; end if;
  if (select roles from public.notif_rules where id = r_des) <> array['admin', 'designer'] then raise exception 'case the designer''s rule is untouched failed'; end if;
  if (select roles from public.notif_rules where id = r_camp) <> array['admin', 'media_buyer'] then raise exception 'case the media buyer''s other alerts stay failed'; end if;
  if (select roles from public.notif_rules where id = r_cond) <> array['admin', 'media_buyer'] or (select jsonb_array_length(conds) from public.notif_rules where id = r_cond) <> 1
    then raise exception 'case a rule that only carries the trends as an extra element is untouched failed'; end if;
  if v_user is not null then
    if exists (select 1 from public.alerts where entity_id = 'tr:t200a' and (hide_at is null or hide_at > now())) then raise exception 'case the deleted rule''s bell row leaves the bell failed'; end if;
    if not exists (select 1 from public.alerts where entity_id = 'tr:t200b' and rule_id = r_des and hide_at is null) then raise exception 'case the designer''s bell row stays failed'; end if;
  end if;

  -- nothing changes the second time
  select count(*) into n_before from public.notif_rules;
  delete from public.notif_rules where element = 'ai' and type = 'buyer' and state = 'trends';
  delete from public.notif_rules where element = 'ai' and type = 'info' and state = 'trends' and 'media_buyer' = any (roles) and roles <@ array['admin', 'media_buyer']::text[];
  update public.notif_rules set roles = array_remove(roles, 'media_buyer') where element = 'ai' and type in ('info', 'designer') and state = 'trends' and 'media_buyer' = any (roles);
  select count(*) into n_after from public.notif_rules;
  if n_before <> n_after then raise exception 'case nothing changes the second time failed'; end if;
end $$;

do $$ begin raise notice 'rls_trends_designer: ok'; end $$;
rollback;
