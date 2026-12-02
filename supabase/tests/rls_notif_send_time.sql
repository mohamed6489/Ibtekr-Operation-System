-- Tests for 0194 (Safwat 1 Dec [#13, #14] — the alert's send time: «لحظي» or «في ميعاد»):
--   * a rule saved the old way (no `instant` in the payload — every rule saved before 0194) is «في ميعاد» with the time it was given:
--     nothing of it is lost; an edit that leaves the key out keeps what the rule had;
--   * «لحظي» is saved and read back; a wrong time is refused (22023);
--   * a report with a fixed time is never «لحظي»: «تقرير» mode, the day's summary («التقارير اليومية», «الحركة المالية»), an
--     assistant's daily summary — as the rule's own element or as an extra one (conds);
--   * the repeat: the list, or «كل N دقيقة» from 15 minutes — 10 minutes is refused, 15 is saved;
--   * a member cannot save a rule (42501).
-- Depends on 0001 … 0194. One transaction, rolled back; NOTICE 'rls_notif_send_time: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000194a01', 'st-adm.dev@ibtekr.local', '0100194a01'),
  ('00000000-0000-4000-8000-000000194a02', 'st-ops.dev@ibtekr.local', '0100194a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000194a01', 'أدمن الميعاد', 'st-adm.dev@ibtekr.local', '0100194a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000194a02', 'عمليات الميعاد', 'st-ops.dev@ibtekr.local', '0100194a02', 'ops', 'active');

do $$
declare m uuid;
begin
  insert into public.notif_sections (name) values ('قسم الميعاد') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('فرعي الميعاد', m);
  -- a rule as the table held it before 0194 (written straight, as the old migrations seeded them): its time stays, it is «في ميعاد»
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, roles)
  values ((select id from public.notif_sections where name = 'فرعي الميعاد'), 'قاعدة قديمة', 'orders', 'confirm', 'غير مؤكد', '21:30', 'weekly', '{admin}');
  if (select instant from public.notif_rules where name = 'قاعدة قديمة') is not false or (select at from public.notif_rules where name = 'قاعدة قديمة') <> '21:30' then
    raise exception 'case an old rule keeps its time and is «في ميعاد» failed'; end if;
end $$;

-- the pure checks
do $$
begin
  if not (public.notif_repeat_ok('once') and public.notif_repeat_ok('24h') and public.notif_repeat_ok('48h') and public.notif_repeat_ok('weekly') and public.notif_repeat_ok('monthly') and public.notif_repeat_ok('days')) then
    raise exception 'case the list''s repeats failed'; end if;
  if not (public.notif_repeat_ok('15m') and public.notif_repeat_ok('90m') and public.notif_repeat_ok('43200m')) then raise exception 'case «كل N دقيقة» from 15 minutes failed'; end if;
  if public.notif_repeat_ok('14m') or public.notif_repeat_ok('1m') or public.notif_repeat_ok('0m') or public.notif_repeat_ok('43201m') or public.notif_repeat_ok('015m')
     or public.notif_repeat_ok('15') or public.notif_repeat_ok('hourly') or public.notif_repeat_ok('') or public.notif_repeat_ok(null) then
    raise exception 'case a repeat under 15 minutes / no repeat refused failed'; end if;
  if not (public.notif_state_timed('daily', 'summary', 'day') and public.notif_state_timed('accounts', 'summary', 'day') and public.notif_state_timed('ai', 'cs', 'summary') and public.notif_state_timed('ai', 'manager', 'summary')) then
    raise exception 'case the fixed-time summaries failed'; end if;
  if public.notif_state_timed('orders', 'update', 'new') or public.notif_state_timed('ai', 'cs', 'late') or public.notif_state_timed('accounts', 'expenses', 'withdraw') or public.notif_state_timed(null, null, null) then
    raise exception 'case an alert is no fixed-time report failed'; end if;
  if not public.notif_rule_timed('orders', 'update', 'new', 'report', '[]'::jsonb) or public.notif_rule_timed('orders', 'update', 'new', 'single', '[]'::jsonb)
     or not public.notif_rule_timed('orders', 'update', 'new', 'single', '[{"element":"daily","type":"summary","state":"day"}]'::jsonb)
     or public.notif_rule_timed('orders', 'update', 'new', null, null) then
    raise exception 'case the rule as a whole (mode, its extra elements) failed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000194a01","role":"authenticated"}';
do $$
declare s uuid; r uuid; base jsonb; x record;
begin
  s := (select id from public.notif_sections where name = 'فرعي الميعاد' limit 1);
  base := jsonb_build_object('section_id', s, 'name', 'أوردر جديد', 'element', 'orders', 'type', 'update', 'state', 'new', 'roles', '["admin"]'::jsonb);
  -- the old payload: no `instant` — «في ميعاد» at the time given
  r := public.notif_rule_save(base || jsonb_build_object('at', '09:05'));
  select instant, at, repeat into x from public.notif_rules where id = r;
  if x.instant is not false or x.at <> '09:05' or x.repeat <> '24h' then raise exception 'case a save without the key is «في ميعاد» failed'; end if;
  -- «لحظي»
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'instant', true, 'at', '09:05'));
  if (select instant from public.notif_rules where id = r) is not true or (select at from public.notif_rules where id = r) <> '09:05' then raise exception 'case «لحظي» saved (its time kept) failed'; end if;
  -- an edit that leaves the key out keeps it
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'name', 'أوردر جديد 2'));
  if (select instant from public.notif_rules where id = r) is not true then raise exception 'case a key left out keeps «لحظي» failed'; end if;
  -- back to «في ميعاد» at a typed time: 12:00 ص = 00:00, 12:30 م = 12:30
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'instant', false, 'at', '00:00'));
  if (select instant from public.notif_rules where id = r) is not false or (select at from public.notif_rules where id = r) <> '00:00' then raise exception 'case back to «في ميعاد» failed'; end if;
  -- a wrong time is refused
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'at', '24:00')); raise exception 'case hour 24 refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'at', '9:60')); raise exception 'case minute 60 refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'at', '9:00 ص')); raise exception 'case the shown form is not the stored one failed'; exception when invalid_parameter_value then null; end;
  -- the repeat's floor
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'repeat', '10m')); raise exception 'case a repeat of 10 minutes refused failed'; exception when invalid_parameter_value then null; end;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'repeat', '15m'));
  if (select repeat from public.notif_rules where id = r) <> '15m' then raise exception 'case a repeat of 15 minutes saved failed'; end if;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'repeat', 'weekly'));
  -- a fixed-time report is never «لحظي»
  begin perform public.notif_rule_save(base || jsonb_build_object('instant', true, 'mode', 'report')); raise exception 'case «تقرير» + «لحظي» refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('element', 'daily', 'type', 'summary', 'state', 'day', 'instant', true)); raise exception 'case the daily summary + «لحظي» refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('element', 'accounts', 'type', 'summary', 'state', 'day', 'instant', true)); raise exception 'case the money summary + «لحظي» refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('element', 'ai', 'type', 'cs', 'state', 'summary', 'instant', true)); raise exception 'case an assistant''s daily summary + «لحظي» refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('instant', true, 'conds', '[{"element":"daily","type":"summary","state":"day"}]'::jsonb)); raise exception 'case a summary as an extra element + «لحظي» refused failed'; exception when invalid_parameter_value then null; end;
  -- … and each of them saves «في ميعاد»
  perform public.notif_rule_save(base || jsonb_build_object('element', 'daily', 'type', 'summary', 'state', 'day', 'name', 'ملخص اليوم', 'at', '08:30'));
  perform public.notif_rule_save(base || jsonb_build_object('mode', 'report', 'name', 'تقرير الصبح', 'at', '10:00'));
  if (select count(*) from public.notif_rules where section_id = s and not instant) <> 4 then raise exception 'case the reports save «في ميعاد» failed'; end if;
end $$;

-- a member reads the rule with its send time and cannot save one
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000194a02","role":"authenticated"}';
do $$
begin
  if (select count(*) from public.notif_rules where name = 'قاعدة قديمة' and instant = false and at = '21:30') <> 1 then raise exception 'case a member reads the send time failed'; end if;
  begin perform public.notif_rule_save('{"name":"x","instant":true}'::jsonb); raise exception 'case a member saves no rule failed'; exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_notif_send_time: ok'; end $$;
rollback;
