-- 0289 — «طلب جديد من البوابة»: an alert for the team that decides a maker's portal request (maker portal v2 phase 3 —
-- docs/superpowers/plans/2026-12-23-maker-portal-v2.md; owner decision 3: «متابعة المبتكرين» at manager level by default).
-- One rule: makers › طلبات البوابة › طلب جديد من البوابة — instant, on the bell, for «متابعة الموردين» at «مدير» (the default approvers
-- of 0287), under «طلبات البوابة» in «المبتكرين». The engine's source is notify/rules.ts `makers.portal` (the kind only — a bank
-- request's note never reaches alerts.meta). Re-runnable: the rule once (an admin's own rule on the same state is left alone).
do $$
declare m uuid; s uuid;
begin
  if not exists (select 1 from public.notif_sections) then return; end if;
  if exists (select 1 from public.notif_rules where element = 'makers' and type = 'portal' and state = 'new') then return; end if;
  select id into m from public.notif_sections where parent_id is null and name = 'المبتكرين';
  if m is null then
    insert into public.notif_sections (name, icon, sort)
      values ('المبتكرين', 'store', coalesce((select max(sort) + 1 from public.notif_sections where parent_id is null), 0)) returning id into m;
  end if;
  select id into s from public.notif_sections where parent_id = m and name = 'طلبات البوابة';
  if s is null then
    insert into public.notif_sections (parent_id, name, sort)
      values (m, 'طلبات البوابة', coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m), 0)) returning id into s;
  end if;
  insert into public.notif_rules (section_id, name, element, type, state, param, at, repeat, show, hours, roles, channels, active,
    instant, audience, sort, created_by)
  values (s, 'طلب جديد من بوابة المبتكر', 'makers', 'portal', 'new', null, '09:00', '24h', 'until_read', 2,
    array(select r from unnest(array['vendors_followup']) r where exists (select 1 from public.roles x where x.id = r)), '{bell}', true,
    true, 'manager', coalesce((select max(sort) + 1 from public.notif_rules where section_id = s), 0), null);
end $$;
