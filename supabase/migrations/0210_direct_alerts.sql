-- 0210 — the alerts written straight by the system take their rule (Safwat 2 Dec — «تتبعهم» … «1 ضيفهم للكتالوج»;
-- docs/superpowers/plans/2026-12-02-direct-alerts.md):
--   since 0167 the bell shows an alert only under a working rule of «الإعدادات › التنبيهات»; a few writers still put their alert in
--   with no rule (rule_id null) — the database's perm_change_alert (0056), the HR functions (0069–0074, 0089, 0096, 0155), the media
--   buyer's stop and daily report (mkt-ads) and the automatic pull from the warehouse (woo-write) — so nobody saw them.
--   * alerts_rule_of(kind, entity_id) = the catalogue's state of such an alert (element · type · state), null for one that stays
--     out: a request's or an overtime's own alert (hr.request / hr.overtime — «طلبات الفريق» alerts them already);
--   * a BEFORE INSERT trigger on alerts gives a rule-less alert of a known kind the first working rule of its state (rule_id and
--     section_id) — none = it stays as it was (out of the bell, as before). The writer still picks who gets it (role_id / user_id);
--   * the default rules, each only where no rule of that state exists yet: «الفريق › الصلاحيات» (تغيير صلاحيات — admin),
--     «العمليات والشحن › سحب تلقائي» (سحب تلقائي من المخزن — admin, ops), «الميديا باير الذكي» (إيقاف حملة تلقائي — admin,
--     media_buyer, ops) and a new main section «إشعاراتي» (ملاحظة من المدير · إجراء على تقييمي · تغيير الحساب البنكي — every role:
--     each member gets his own only, the writer addresses them to him).
-- By names, so a section the admin renamed is left as he made it. Nothing is deleted; the alerts already written stay as they are.
-- Re-runnable.

create or replace function public.alerts_rule_of(p_kind text, p_entity_id text) returns text[]
language sql immutable set search_path = public as $$
  select case
    when p_kind = 'settings.perm' then array['team', 'update', 'perms']
    when p_kind = 'inventory' then array['products', 'update', 'pulled']
    when p_kind = 'marketing' and coalesce(p_entity_id, '') like 'report:%' then array['ai', 'info', 'campaigns']
    when p_kind = 'marketing' then array['ai', 'info', 'auto_stop']
    when p_kind = 'hr.note' then array['mine', 'personal', 'note']
    when p_kind = 'hr.eval.action' then array['mine', 'personal', 'eval']
    when p_kind = 'hr.bank' then array['mine', 'personal', 'bank']
    else null end
$$;
revoke execute on function public.alerts_rule_of(text, text) from public, anon;
grant execute on function public.alerts_rule_of(text, text) to authenticated, service_role;

create or replace function public.alerts_rule_pick() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text[]; r record;
begin
  if new.rule_id is not null then return new; end if;
  k := public.alerts_rule_of(new.kind, new.entity_id);
  if k is null then return new; end if;
  select u.id, u.section_id into r from public.notif_rules u
    where u.element = k[1] and u.type = k[2] and u.state = k[3] and u.active order by u.sort, u.created_at limit 1;
  if r.id is not null then new.rule_id := r.id; new.section_id := r.section_id; end if;
  return new;
end $$;
revoke execute on function public.alerts_rule_pick() from public, anon, authenticated;
drop trigger if exists alerts_rule_pick on public.alerts;
create trigger alerts_rule_pick before insert on public.alerts for each row execute function public.alerts_rule_pick();

-- the default rules → how many sections / rules it added
create or replace function public.notif_direct_rules() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; m uuid; s uuid; x record; all_roles text[];
begin
  all_roles := array(select id from public.roles where coalesce(hidden, false) = false order by id limit 30);
  for x in select * from (values
      ('الفريق', 'الصلاحيات', 'team', 'update', 'perms', 'تغيير صلاحيات', array['admin']),
      ('العمليات والشحن', 'سحب تلقائي', 'products', 'update', 'pulled', 'سحب تلقائي من المخزن', array['admin', 'ops']),
      ('مساعدين الذكاء الاصطناعي', 'الميديا باير الذكي', 'ai', 'info', 'auto_stop', 'إيقاف حملة تلقائي', array['admin', 'media_buyer', 'ops']),
      ('إشعاراتي', 'إشعاراتي', 'mine', 'personal', 'note', 'ملاحظة من المدير', null),
      ('إشعاراتي', 'إشعاراتي', 'mine', 'personal', 'eval', 'إجراء على تقييمي', null),
      ('إشعاراتي', 'إشعاراتي', 'mine', 'personal', 'bank', 'تغيير الحساب البنكي', null)) v(main, sub, el, ty, st, name, roles) loop
    if exists (select 1 from public.notif_rules u where u.element = x.el and u.type = x.ty and u.state = x.st) then continue; end if;
    select id into m from public.notif_sections where parent_id is null and name = x.main;
    if m is null then
      insert into public.notif_sections (parent_id, name, sort) values (null, x.main, coalesce((select max(sort) + 1 from public.notif_sections where parent_id is null), 0)) returning id into m;
      n := n + 1;
    end if;
    select id into s from public.notif_sections where parent_id = m and name = x.sub;
    if s is null then
      insert into public.notif_sections (parent_id, name, sort) values (m, x.sub, coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m), 0)) returning id into s;
      n := n + 1;
    end if;
    insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, sort, created_by)
      values (s, x.name, x.el, x.ty, x.st, '00:00', '24h', 'until_read', 6,
        case when x.roles is null then all_roles else array(select id from public.roles where id = any(x.roles) order by id) end,
        coalesce((select max(sort) + 1 from public.notif_rules where section_id = s), 0), null);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.notif_direct_rules() from public, anon, authenticated;
grant execute on function public.notif_direct_rules() to service_role;

select public.notif_direct_rules();
