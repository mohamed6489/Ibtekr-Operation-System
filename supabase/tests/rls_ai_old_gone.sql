-- Tests for 0211 (Safwat 3 Dec «امسحها» — the assistants' alerts his drawings do not hold come out; docs/superpowers/plans/2026-12-02-ai-alerts-2.md
-- decision 5):
--   * after the migration: no rule on an old type (each built-in assistant's own, the designer's «بناء حملة», «باقي المساعدين» — by its
--     moved ids) and no extra element on one; no «باقي المساعدين» sub-section; the general manager's «تحديث» and the designer's
--     «آخر التريندات» stay; nothing left for notif_ai_old_gone() to do;
--   * notif_ai_old_gone() on rules saved the old way: the old-type rules are deleted and their alerts leave the bell (hidden, never
--     deleted), another rule's alert stays; an extra element on an old type leaves its rule and the rest stays; a rule on an id that
--     moved (the designer's trends) stays; a sub-section left empty goes, one with another rule stays, a main section never; nothing the
--     second time; members cannot run it.
-- Depends on 0001 … 0211. One transaction, rolled back; NOTICE 'rls_ai_old_gone: ok' only if every case passed. Live-safe: made-up rows.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000211a01', 'og-adm.dev@ibtekr.local', '0100211a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000211a01', 'أدمن التنبيهات القديمة', 'og-adm.dev@ibtekr.local', '0100211a01', 'admin', 'active');

-- ---- after the migration
do $$
declare old text[] := array['designer', 'manager', 'stock', 'cs', 'makers', 'accountant', 'hr', 'content', 'any']; m_ai uuid;
begin
  if exists (select 1 from public.notif_rules r
              where (public.notif_rule_moved(r.element, r.type, r.state))[1] = 'ai' and (public.notif_rule_moved(r.element, r.type, r.state))[2] = any (old))
    then raise exception 'case no rule on an old type failed'; end if;
  if exists (select 1 from public.notif_rules r, jsonb_array_elements(case when jsonb_typeof(r.conds) = 'array' then r.conds else '[]'::jsonb end) c
              where (public.notif_rule_moved(c ->> 'element', c ->> 'type', c ->> 'state'))[1] = 'ai'
                and (public.notif_rule_moved(c ->> 'element', c ->> 'type', c ->> 'state'))[2] = any (old))
    then raise exception 'case no extra element on an old type failed'; end if;
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  if exists (select 1 from public.notif_sections where parent_id = m_ai and name = 'باقي المساعدين') then raise exception 'case «باقي المساعدين» gone failed'; end if;
  if not exists (select 1 from public.notif_rules r join public.notif_sections s on s.id = r.section_id where s.parent_id = m_ai and r.element = 'ai' and r.type = 'update')
    then raise exception 'case the general manager''s «تحديث» stays failed'; end if;
  if not exists (select 1 from public.notif_rules r join public.notif_sections s on s.id = r.section_id where s.parent_id = m_ai and r.element = 'ai' and r.type = 'info' and r.state = 'trends')
    then raise exception 'case the designer''s trends stay failed'; end if;
  if public.notif_ai_old_gone() <> 0 then raise exception 'case nothing left to do failed'; end if;
end $$;

-- ---- rules saved the old way
do $$
declare m_ai uuid; m_other uuid; s_old uuid; s_mix uuid; s_any uuid; r_old uuid; r_mix_old uuid; r_mix_new uuid; r_moved uuid; r_cond uuid;
  adm uuid := '00000000-0000-4000-8000-000000211a01'; n int;
begin
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  select id into m_other from public.notif_sections where parent_id is null and name <> 'مساعدين الذكاء الاصطناعي' order by sort limit 1;
  insert into public.notif_sections (name, parent_id) values ('قسم قديم', m_ai) returning id into s_old;
  insert into public.notif_sections (name, parent_id) values ('قسم مختلط', m_ai) returning id into s_mix;
  insert into public.notif_sections (name, parent_id) values ('قسم تاني', m_other) returning id into s_any;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s_old, 'ملخص الفريق اليومي', 'ai', 'stock', 'summary', '{admin}') returning id into r_old;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s_mix, 'قواعد المساعد', 'ai', 'cs', 'rules', '{admin}') returning id into r_mix_old;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s_mix, 'مشاكل API', 'ai', 'info', 'api', '{admin}') returning id into r_mix_new;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s_mix, 'آخر التريندات', 'ai', 'designer', 'trends', '{admin}') returning id into r_moved;
  insert into public.notif_rules (section_id, name, element, type, state, roles, conds) values (s_any, 'أوردر متأخر', 'orders', 'delay', 'late', '{admin}',
    '[{"element":"ai","type":"any","state":"notes","sub":null,"param":null},{"element":"orders","type":"update","state":"new","sub":null,"param":null},{"element":"ai","type":"designer","state":"campaign","sub":null,"param":null}]'::jsonb)
    returning id into r_cond;
  insert into public.alerts (at, kind, title, user_id, entity_id, rule_id, section_id) values
    (now(), 'rule:ai.stock', 'ملخص', adm, 'og:1', r_old, s_old),
    (now(), 'rule:ai.info', 'API', adm, 'og:2', r_mix_new, s_mix);

  n := public.notif_ai_old_gone();
  -- two rules deleted, one rule's two old extra elements out (one row), one sub-section left empty gone
  if n <> 4 then raise exception 'case what it did (%) failed', n; end if;
  if exists (select 1 from public.notif_rules where id in (r_old, r_mix_old)) then raise exception 'case the old rules deleted failed'; end if;
  if not exists (select 1 from public.notif_rules where id = r_mix_new) or not exists (select 1 from public.notif_rules where id = r_moved)
    then raise exception 'case today''s rule and one on an id that moved stay failed'; end if;
  if (select conds from public.notif_rules where id = r_cond) <> '[{"element":"orders","type":"update","state":"new","sub":null,"param":null}]'::jsonb
    then raise exception 'case the old extra elements out, the rest stays failed'; end if;
  if not exists (select 1 from public.alerts where entity_id = 'og:1' and user_id = adm) then raise exception 'case the old rule''s alert is never deleted failed'; end if;
  if (select hide_at from public.alerts where entity_id = 'og:1' and user_id = adm) is null then raise exception 'case the old rule''s alert left the bell failed'; end if;
  if (select hide_at from public.alerts where entity_id = 'og:2' and user_id = adm) is not null then raise exception 'case another rule''s alert stays failed'; end if;
  if exists (select 1 from public.notif_sections where id = s_old) then raise exception 'case the empty sub-section went failed'; end if;
  if not exists (select 1 from public.notif_sections where id = s_mix) or not exists (select 1 from public.notif_sections where id = s_any)
    then raise exception 'case the other sub-sections stay failed'; end if;
  if not exists (select 1 from public.notif_sections where id = m_ai) then raise exception 'case the main section stays failed'; end if;
  if public.notif_ai_old_gone() <> 0 then raise exception 'case the second run failed'; end if;
end $$;

-- ---- a member (the admin too) cannot run it
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000211a01","role":"authenticated"}';
do $$ begin
  begin perform public.notif_ai_old_gone(); raise exception 'case a member runs it failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_ai_old_gone: ok'; end $$;
rollback;
