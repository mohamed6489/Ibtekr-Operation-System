-- Tests for 0210 (Safwat 2 Dec — the alerts the system writes straight, with no rule, take their rule from the catalogue):
--   * alerts_rule_of maps each known kind to its state; a request's / an overtime's own alert stays out;
--   * the default rules are there (team.update.perms · products.update.pulled · ai.info.auto_stop · mine.personal.*), the section
--     «إشعاراتي» for every role; a second run adds nothing;
--   * an alert inserted with no rule takes the first working rule of its state (rule_id + section_id); one of a kind with no rule,
--     or a rule switched off, stays rule-less; one with a rule keeps it; the member cannot run the seed.
-- Depends on 0001 … 0210. One transaction, rolled back; NOTICE 'rls_direct_alerts: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000205a01', 'da-adm.dev@ibtekr.local', '0100205a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000205a01', 'أدمن التنبيهات', 'da-adm.dev@ibtekr.local', '0100205a01', 'admin', 'active');

do $$
declare r uuid; s uuid; a bigint; got record;
begin
  if public.alerts_rule_of('settings.perm', null) <> array['team', 'update', 'perms'] then raise exception 'case perm map failed'; end if;
  if public.alerts_rule_of('inventory', null) <> array['products', 'update', 'pulled'] then raise exception 'case pull map failed'; end if;
  if public.alerts_rule_of('marketing', 'report:2026-12-01') <> array['ai', 'info', 'campaigns'] then raise exception 'case report map failed'; end if;
  if public.alerts_rule_of('marketing', null) <> array['ai', 'info', 'auto_stop'] then raise exception 'case stop map failed'; end if;
  if public.alerts_rule_of('hr.note', null) <> array['mine', 'personal', 'note'] or public.alerts_rule_of('hr.eval.action', null) <> array['mine', 'personal', 'eval']
     or public.alerts_rule_of('hr.bank', null) <> array['mine', 'personal', 'bank'] then raise exception 'case personal maps failed'; end if;
  if public.alerts_rule_of('hr.request', null) is not null or public.alerts_rule_of('hr.overtime', null) is not null then raise exception 'case requests stay out failed'; end if;
  -- the default rules
  if (select count(*) from public.notif_rules where (element, type, state) in (('team', 'update', 'perms'), ('products', 'update', 'pulled'), ('ai', 'info', 'auto_stop'),
      ('mine', 'personal', 'note'), ('mine', 'personal', 'eval'), ('mine', 'personal', 'bank'))) <> 6 then raise exception 'case the six rules failed'; end if;
  select id into s from public.notif_sections where parent_id is null and name = 'إشعاراتي';
  if s is null then raise exception 'case «إشعاراتي» main failed'; end if;
  if exists (select 1 from public.notif_rules u join public.notif_sections d on d.id = u.section_id where d.parent_id = s and u.element = 'mine'
      and cardinality(u.roles) < (select least(30, count(*)) from public.roles where not hidden)) then raise exception 'case «إشعاراتي» for every role failed'; end if;
  if public.notif_direct_rules() <> 0 then raise exception 'case the second run failed'; end if;
  -- an alert with no rule takes its state's rule
  select id, section_id into r, s from public.notif_rules where element = 'team' and type = 'update' and state = 'perms';
  insert into public.alerts (kind, title, role_id, entity, entity_id) values ('settings.perm', 'اتغيّرت صلاحيات دور', 'admin', 'settings-team', 'x') returning id into a;
  select rule_id, section_id into got from public.alerts where id = a;
  if got.rule_id is distinct from r or got.section_id is distinct from s then raise exception 'case the perm alert takes its rule failed'; end if;
  insert into public.alerts (kind, title, user_id, entity) values ('hr.note', 'ملاحظة', '00000000-0000-4000-8000-000000205a01', 'profile') returning id into a;
  if (select rule_id from public.alerts where id = a) is distinct from (select id from public.notif_rules where element = 'mine' and state = 'note') then raise exception 'case the personal note failed'; end if;
  -- a request's own alert stays rule-less; a rule switched off gives nothing; a rule given is kept
  insert into public.alerts (kind, title, role_id) values ('hr.request', 'طلب', 'admin') returning id into a;
  if (select rule_id from public.alerts where id = a) is not null then raise exception 'case the request stays out failed'; end if;
  update public.notif_rules set active = false where element = 'products' and state = 'pulled';
  insert into public.alerts (kind, title, role_id) values ('inventory', 'اتحجزت قطعة', 'admin') returning id into a;
  if (select rule_id from public.alerts where id = a) is not null then raise exception 'case a rule switched off failed'; end if;
  insert into public.alerts (kind, title, role_id, rule_id) values ('settings.perm', 'x', 'admin', (select id from public.notif_rules where element = 'mine' and state = 'bank')) returning id into a;
  if (select rule_id from public.alerts where id = a) is distinct from (select id from public.notif_rules where element = 'mine' and state = 'bank') then raise exception 'case a given rule kept failed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000205a01","role":"authenticated"}';
do $$ begin
  begin perform public.notif_direct_rules(); raise exception 'case a member runs the seed failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_direct_alerts: ok'; end $$;
rollback;
