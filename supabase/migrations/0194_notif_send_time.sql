-- 0194_notif_send_time.sql — the alert's send time: «لحظي» or «في ميعاد» (Safwat 1 Dec [#13, #14] —
-- docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3).
--   · notif_rules.instant: true = «لحظي» — the engine runs the rule on every tick and the alert is written the tick the thing happens,
--     at any hour; false = «في ميعاد» at `at` ('HH:MM' — typed in the form as the hour 1–12, the minute 00–59 and ص / م).
--     Every rule saved before this keeps its time and is «في ميعاد» (the column's default) — nothing of it changes.
--   · a report with a fixed time is never «لحظي»: a rule in «تقرير» mode, a summary of the day («التقارير اليومية», «الحسابات ›
--     الحركة المالية»), an assistant's «ملخص الفريق اليومي» — the catalogue's `timed` states (tests/domain/notif-catalog.test.mjs
--     compares the two lists).
--   · the repeat: the list as it was, or «كل N دقيقة» ('<N>m') — never under 15 minutes nor over 30 days. The form has no such choice
--     yet; the rule is here and in the catalogue all the same.

alter table public.notif_rules add column if not exists instant boolean not null default false;

create or replace function public.notif_repeat_ok(p text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p in ('once', '24h', '48h', 'weekly', 'monthly', 'days')
    or (p ~ '^[1-9][0-9]{0,4}m$' and left(p, -1)::int between 15 and 43200), false)
$$;
revoke execute on function public.notif_repeat_ok(text) from public, anon;
grant execute on function public.notif_repeat_ok(text) to authenticated, service_role;

create or replace function public.notif_state_timed(p_element text, p_type text, p_state text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce((p_element = 'daily' and p_type = 'summary' and p_state = 'day')
    or (p_element = 'accounts' and p_type = 'summary' and p_state = 'day')
    or (p_element = 'ai' and p_state = 'summary'), false)
$$;
revoke execute on function public.notif_state_timed(text, text, text) from public, anon;
grant execute on function public.notif_state_timed(text, text, text) to authenticated, service_role;

create or replace function public.notif_rule_timed(p_element text, p_type text, p_state text, p_mode text, p_conds jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_mode, 'single') = 'report'
    or public.notif_state_timed(p_element, p_type, p_state)
    or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_conds) = 'array' then p_conds else '[]'::jsonb end) c
               where public.notif_state_timed(c ->> 'element', c ->> 'type', c ->> 'state'))
$$;
revoke execute on function public.notif_rule_timed(text, text, text, text, jsonb) from public, anon;
grant execute on function public.notif_rule_timed(text, text, text, text, jsonb) to authenticated, service_role;

do $$ begin
  alter table public.notif_rules drop constraint if exists notif_rules_repeat_check;
  alter table public.notif_rules drop constraint if exists notif_rules_repeat;
  alter table public.notif_rules add constraint notif_rules_repeat check (public.notif_repeat_ok(repeat));
  alter table public.notif_rules drop constraint if exists notif_rules_instant;
  alter table public.notif_rules add constraint notif_rules_instant check (not instant or not public.notif_rule_timed(element, type, state, mode, conds));
end $$;

-- the rule's save with `instant` (0186's, one more key): a rule saved without it is «في ميعاد» when new and keeps what it had when edited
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
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce((select max(sort) + 1 from public.notif_rules where section_id = (p ->> 'section_id')::uuid), 0))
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
      icon_img = case when p ? 'icon_img' then nullif(p ->> 'icon_img', '') else icon_img end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;
