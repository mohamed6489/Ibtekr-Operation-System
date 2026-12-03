-- 0212 — an alert's send time as one list of three, its repeat under it, and the recipients' level (Safwat 3 Dec —
-- docs/superpowers/plans/2026-12-03-alert-timing.md: «خلي وقت الارسال دروب داون من ٣ اختيارات لحظي او ميعاد محدد او ميعاد و يوم محدد …
-- من يوم ١ لغاية يوم ٢٩ … وشيل من تنبيه التقييم الشهري "قبلها بكام يوم" … بعد ماختار الادوار … المستوي مدير او موظف او الكل و حاليا حطها
-- الكل لكل التنبيهات»). The time keeps its columns: «لحظي» = instant, «ميعاد محدد» = at with its repeat, «ميعاد ويوم محدد» = at with
-- repeat 'days' and its days. Here:
--   * notif_rules.audience — 'all' (every member of the roles, the default: every rule saved so far) · 'manager' · 'employee'
--     (IBNotifCatalog.reaches — the engine's recipients and the bell's sections; notif_rule_reaches the same on the server);
--     notif_rule_save takes it, and a narrower level takes the alerts of the members it no longer reaches out of the bell at once
--     (0164's tidy);
--   * the days of the month 1–29 (in every month), and «لحظي» has none;
--   * «التقييم الشهري» (team.status.eval_due) has no «قبلها بكام يوم» any more: a rule on it that is not on days of the month yet is
--     «ميعاد ويوم محدد» on day 30 − its days before (the live «جه وقت التقييم» — monthly at 9:00 and 2 days before — day 28 at 9:00), and
--     its number goes;
--   * a monthly rule on a date that comes near («due») that never wrote an alert is looked at again from now (`last_run` cleared): the
--     engine ran it on the 1st of the month, when nothing was due, and counted the month as done (notify now counts a due rule as run
--     only when it finds something). Re-runnable.

alter table public.notif_rules add column if not exists audience text not null default 'all';
do $$ begin
  alter table public.notif_rules add constraint notif_rules_audience check (audience in ('all', 'manager', 'employee'));
exception when duplicate_object then null; end $$;

-- the days of the month: 1 … 29 (no rule is on days on the live project)
alter table public.notif_rules drop constraint if exists notif_rules_days_check;
alter table public.notif_rules add constraint notif_rules_days_check check (days <@ array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29]);
-- «لحظي» = as it happens: no days of the month
do $$ begin
  alter table public.notif_rules add constraint notif_rules_instant_days check (not (instant and repeat = 'days'));
exception when duplicate_object then null; end $$;

-- the time and the recipients' level touch the row's `updated_at` too (the engine reads «since» from it for a rule that never ran)
drop trigger if exists notif_rules_guard on public.notif_rules;
create trigger notif_rules_guard before insert or update of section_id, roles, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, channels, template, active, mode, conds, audience
  on public.notif_rules for each row execute function public.notif_rules_guard();

-- does a rule reach a member: one of its roles at the level it asks for — IBNotifCatalog.reaches on the server («الكل» every member of
-- the roles; «مدير» the main role's managers; «موظف» the main role's employees and whoever has the role as an extra one; «الإدارة»
-- always when it is among the roles)
create or replace function public.notif_rule_reaches(p_roles text[], p_audience text, p_role text, p_level text, p_extra text[]) returns boolean
language sql immutable set search_path = public as $$
  select case
    when p_role = 'admin' and p_role = any (coalesce(p_roles, '{}')) then true
    when coalesce(p_audience, 'all') = 'manager' then p_role = any (coalesce(p_roles, '{}')) and p_level = 'manager'
    when coalesce(p_audience, 'all') = 'employee' then (p_role = any (coalesce(p_roles, '{}')) and coalesce(p_level, 'employee') not in ('manager', 'viewer'))
      or coalesce(p_extra, '{}') && coalesce(p_roles, '{}')
    else p_role = any (coalesce(p_roles, '{}')) or coalesce(p_extra, '{}') && coalesce(p_roles, '{}')
  end
$$;
revoke execute on function public.notif_rule_reaches(text[], text, text, text, text[]) from public, anon;
grant execute on function public.notif_rule_reaches(text[], text, text, text, text[]) to authenticated, service_role;

-- the bell follows a saved level at once (0164's tidy): an alert of a member the rule no longer reaches — none of its roles, or not at its
-- level («الإدارة» always when it is among the roles; IBNotifCatalog.reaches) — leaves the bell now (hide_at, never deleted)
create or replace function public.notif_rule_tidy() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kinds text[];
begin
  if tg_op = 'DELETE' then
    update public.alerts set hide_at = now() where rule_id = old.id and (hide_at is null or hide_at > now());
    return old;
  end if;
  if new.active is false then
    update public.alerts set hide_at = now() where rule_id = new.id and (hide_at is null or hide_at > now());
    return new;
  end if;
  -- the kind of each part: index 0 the rule's own element, then its extra ones in order
  v_kinds := array['rule:' || new.element || '.' || new.type]
    || coalesce((select array_agg('rule:' || (c ->> 'element') || '.' || (c ->> 'type') order by o)
                 from jsonb_array_elements(case when jsonb_typeof(new.conds) = 'array' then new.conds else '[]'::jsonb end) with ordinality as x(c, o)), '{}'::text[]);
  update public.alerts a set hide_at = now()
  where a.rule_id = new.id and (a.hide_at is null or a.hide_at > now())
    and (
      -- «تقرير» writes one report alert; «فردي» never does
      (coalesce(new.mode, 'single') = 'report') <> (a.kind = 'rule:report')
      or (a.kind <> 'rule:report' and a.kind is distinct from v_kinds[1 + (case when a.entity_id ~ '^x[0-9]\|' then substr(a.entity_id, 2, 1)::int else 0 end)])
      or (a.user_id is not null and not exists (select 1 from public.profiles p where p.id = a.user_id and p.status = 'active'
            and public.notif_rule_reaches(new.roles, new.audience, p.role_id, p.level, p.extra_roles)))
    );
  -- a rule moved to another sub-section takes its alerts with it
  if new.section_id is distinct from old.section_id then
    update public.alerts set section_id = new.section_id where rule_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.notif_rule_tidy() from public, anon;
drop trigger if exists notif_rules_tidy on public.notif_rules;
create trigger notif_rules_tidy after update on public.notif_rules
  for each row when (old.element is distinct from new.element or old.type is distinct from new.type or old.conds is distinct from new.conds
    or old.mode is distinct from new.mode or old.active is distinct from new.active or old.roles is distinct from new.roles or old.section_id is distinct from new.section_id
    or old.audience is distinct from new.audience)
  execute function public.notif_rule_tidy();

create or replace function public.notif_rule_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_roles text[] := array(select jsonb_array_elements_text(coalesce(p -> 'roles', '[]'::jsonb)));
  v_channels text[] := array(select jsonb_array_elements_text(coalesce(p -> 'channels', '["bell"]'::jsonb)));
  v_days int[] := array(select (jsonb_array_elements_text(coalesce(p -> 'days', '[]'::jsonb)))::int);
  v_conds jsonb := case when jsonb_typeof(p -> 'conds') = 'array' then p -> 'conds' else '[]'::jsonb end;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_id is null then
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, audience, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce(nullif(p ->> 'audience', ''), 'all'),
      coalesce((select max(sort) + 1 from public.notif_rules where section_id = (p ->> 'section_id')::uuid), 0))
    returning id into v_id;
  else
    update public.notif_rules set section_id = (p ->> 'section_id')::uuid, name = btrim(p ->> 'name'), element = p ->> 'element', type = p ->> 'type', state = p ->> 'state',
      sub = nullif(p ->> 'sub', ''), param = (p ->> 'param')::numeric, at = coalesce(p ->> 'at', at),
      instant = case when p ? 'instant' then coalesce((p ->> 'instant')::boolean, false) else instant end,
      repeat = coalesce(p ->> 'repeat', repeat), days = v_days,
      show = coalesce(p ->> 'show', show), hours = coalesce((p ->> 'hours')::int, hours), roles = v_roles, channels = v_channels,
      template = nullif(btrim(coalesce(p ->> 'template', '')), ''), active = coalesce((p ->> 'active')::boolean, active),
      mode = coalesce(p ->> 'mode', mode), conds = case when p ? 'conds' then v_conds else conds end,
      level = case when p ? 'level' then nullif(p ->> 'level', '') else level end,
      icon = case when p ? 'icon' then nullif(p ->> 'icon', '') else icon end,
      icon_img = case when p ? 'icon_img' then nullif(p ->> 'icon_img', '') else icon_img end,
      audience = case when p ? 'audience' then coalesce(nullif(p ->> 'audience', ''), 'all') else audience end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;

-- «التقييم الشهري» without «قبلها بكام يوم»: a rule not on days of the month yet → «ميعاد ويوم محدد» on day 30 − its days before
-- (2 when it had none), at its own time; its number goes. notif_eval_days() → how many rules it turned (0 the second time)
create or replace function public.notif_eval_days() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; k int;
begin
  update public.notif_rules
     set repeat = 'days', days = array[greatest(1, least(29, 30 - coalesce(round(param)::int, 2)))], instant = false, param = null, last_run = null
   where element = 'team' and type = 'status' and state = 'eval_due' and repeat <> 'days';
  get diagnostics k = row_count; n := n + k;
  update public.notif_rules set param = null where element = 'team' and type = 'status' and state = 'eval_due' and param is not null;
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke execute on function public.notif_eval_days() from public, anon, authenticated;
grant execute on function public.notif_eval_days() to service_role;
select public.notif_eval_days();

-- a monthly «due» rule that never wrote an alert this month or the last: looked at again from now (the engine counted the 1st as its run)
update public.notif_rules r set last_run = null
 where r.repeat = 'monthly'
   and (r.element, r.type, r.state) in (('accounts', 'payroll', 'due'), ('accounts', 'subs', 'due'), ('accounts', 'makers', 'close_due'))
   and r.last_run is not null
   and not exists (select 1 from public.alerts a where a.rule_id = r.id and a.at >= now() - interval '31 days');
