-- 0186 — an alert's own uploaded icon (Safwat 30 Nov — «ضيف امكانية اني اقدر ارفع ايقونة من عندي», under «أيقونة التنبيه» in the alert's
-- «قالب الرسالة»; docs/superpowers/plans/2026-11-29-alerts-reports.md decision 7).
-- * notif_rules.icon_img: a small picture the admin uploads — drawn in the browser to 64×64 (PNG, else WebP / JPEG) and kept on the rule
--   as a data: URI of 20 000 characters at most, like the browser's icon (brand.favicon): no bucket and no link, the bell shows it as it
--   is (the CSP takes img-src data:). No SVG (it can carry script). It is the alert's mark before the kit icon (`icon`, 0179); null = as
--   before. notif_rule_save keeps it like the icon: a key left out keeps the saved one, '' clears it, anything else is refused (22023).
-- * Members read it with the rule (notif_rules select, 0157 — the whole table is granted); the admin alone writes (notif_rule_save).
-- Re-runnable. Depends on 0157, 0162, 0165, 0179.

alter table public.notif_rules add column if not exists icon_img text;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_icon_img
    check (icon_img is null or (length(icon_img) <= 20000 and icon_img ~ '^data:image/(png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$'));
exception when duplicate_object then null; end $$;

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
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce((select max(sort) + 1 from public.notif_rules where section_id = (p ->> 'section_id')::uuid), 0))
    returning id into v_id;
  else
    update public.notif_rules set section_id = (p ->> 'section_id')::uuid, name = btrim(p ->> 'name'), element = p ->> 'element', type = p ->> 'type', state = p ->> 'state',
      sub = nullif(p ->> 'sub', ''), param = (p ->> 'param')::numeric, at = coalesce(p ->> 'at', at), repeat = coalesce(p ->> 'repeat', repeat), days = v_days,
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
