-- 0283 — التنبيه بيتبعت من أنهي رقم واتساب، والرقم بيشتغل في إيه (صفوت 22 ديسمبر — «إختيار الرقم اللي ابعت منوا التنبيه من خطوط
-- الواتساب اللي علي السيستم … و للفريق خط الفريق» و«رقم الواتساب اللي يتضاف اقدر احدد اذا كان تنبيهات او رد الي او الاتنين سوا»؛
-- docs/superpowers/plans/2026-12-22-alert-wa-number.md):
--   * notif_rules.wa_number — رقم واتساب (wa1 … wa99) أو فاضي = «تلقائي» زي دلوقتي؛ المحرّك بيبعت منه لو من نوع المستلم ومربوط،
--     وإلا بيكمّل على رقم تاني **من نفس النوع** (قرار 3)، وعمره ما يطلع من نوع تاني
--   * cs_channels.uses — «alerts» / «auto» / «both» (الافتراضي): الرقم اللي «تنبيهات بس» الرد الآلي مابيردّش منه، واللي «رد آلي بس»
--     التنبيهات مابتطلعش منه؛ cs_wa_number_add / cs_wa_number_set بياخدوه (الأدمن)
--   * الحارس بياخد العمودين، و notif_rule_save بتحفظ wa_number (من بتاعة 0277)
-- بيعتمد على 0215 و0277. Re-runnable.

-- ---------------------------------------------------------------- الرقم بيشتغل في إيه
alter table public.cs_channels add column if not exists uses text not null default 'both';
do $$ begin
  alter table public.cs_channels add constraint cs_channels_uses_check check (uses in ('alerts', 'auto', 'both'));
exception when duplicate_object then null; end $$;

-- a number's kind, name and job (0215's + p_uses — null keeps it as it is)
drop function if exists public.cs_wa_number_add(text, text);
create or replace function public.cs_wa_number_add(p_audience text, p_name text default null, p_uses text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_n int; v_id text; v_name text := nullif(btrim(coalesce(p_name, '')), ''); v_uses text := coalesce(nullif(btrim(coalesce(p_uses, '')), ''), 'both');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_audience is null or p_audience not in ('customers', 'vendors', 'team') then raise exception 'invalid: audience' using errcode = '22023'; end if;
  if v_uses not in ('alerts', 'auto', 'both') then raise exception 'invalid: uses' using errcode = '22023'; end if;
  if not public.cs_wa_name_ok(v_name) then raise exception 'invalid: name' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('cs_wa_number_add'));
  select greatest(coalesce(max(substr(id, 3)::int), 3), 3) + 1 into v_n from public.cs_channels where id ~ '^wa[1-9][0-9]?$';
  if v_n > 99 then raise exception 'invalid: too many' using errcode = '22023'; end if;
  v_id := 'wa' || v_n;
  insert into public.cs_channels (id, name, audience, kind, status, cap_per_day, uses, meta)
    values (v_id, coalesce(v_name, public.cs_wa_default_name(v_id, p_audience)), p_audience, 'meta', 'disconnected', case p_audience when 'vendors' then 150 else 250 end, v_uses, '{}');
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', v_id, to_jsonb('add · ' || p_audience || ' · ' || v_uses));
  return v_id;
end $$;
revoke execute on function public.cs_wa_number_add(text, text, text) from public, anon;
grant execute on function public.cs_wa_number_add(text, text, text) to authenticated, service_role;

-- the job of a number that is already there (the kind and the name stay 0215's road — cs_wa_number_set)
create or replace function public.cs_wa_number_uses_set(p_channel text, p_uses text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_uses is null or p_uses not in ('alerts', 'auto', 'both') then raise exception 'invalid: uses' using errcode = '22023'; end if;
  update public.cs_channels set uses = p_uses, updated_at = now() where id = p_channel and id ~ '^wa[1-9][0-9]?$';
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', p_channel, to_jsonb('uses · ' || p_uses));
end $$;
revoke execute on function public.cs_wa_number_uses_set(text, text) from public, anon;
grant execute on function public.cs_wa_number_uses_set(text, text) to authenticated, service_role;

-- ---------------------------------------------------------------- التنبيه بيتبعت من أنهي رقم
alter table public.notif_rules add column if not exists wa_number text;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_wa_number_check check (wa_number is null or wa_number ~ '^wa[1-9][0-9]?$');
exception when duplicate_object then null; end $$;

drop trigger if exists notif_rules_guard on public.notif_rules;
create trigger notif_rules_guard before insert or update of section_id, roles, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, channels, template, active, mode, conds, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, customer_tiers, wa_number
  on public.notif_rules for each row execute function public.notif_rules_guard();

-- the rule's save: 0277's + the number
create or replace function public.notif_rule_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_roles text[] := array(select jsonb_array_elements_text(coalesce(p -> 'roles', '[]'::jsonb)));
  v_channels text[] := array(select jsonb_array_elements_text(coalesce(p -> 'channels', '["bell"]'::jsonb)));
  v_days int[] := array(select (jsonb_array_elements_text(coalesce(p -> 'days', '[]'::jsonb)))::int);
  v_conds jsonb := case when jsonb_typeof(p -> 'conds') = 'array' then p -> 'conds' else '[]'::jsonb end;
  v_tiers jsonb := case when jsonb_typeof(p -> 'customer_tiers') = 'array' and jsonb_array_length(p -> 'customer_tiers') > 0 then p -> 'customer_tiers' else null end;
  v_wa text := nullif(btrim(coalesce(p ->> 'wa_number', '')), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_id is null then
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, customer_tiers, wa_number, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce(nullif(p ->> 'audience', ''), 'all'),
      coalesce((p ->> 'makers')::boolean, false), nullif(btrim(coalesce(p ->> 'maker_tpl', '')), ''), nullif(btrim(coalesce(p ->> 'customer_tpl', '')), ''),
      (nullif(p ->> 'customer_min', ''))::numeric, nullif(btrim(coalesce(p ->> 'customer_tpl_low', '')), ''), v_tiers, v_wa,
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
      audience = case when p ? 'audience' then coalesce(nullif(p ->> 'audience', ''), 'all') else audience end,
      makers = case when p ? 'makers' then coalesce((p ->> 'makers')::boolean, false) else makers end,
      maker_tpl = case when p ? 'maker_tpl' then nullif(btrim(coalesce(p ->> 'maker_tpl', '')), '') else maker_tpl end,
      customer_tpl = case when p ? 'customer_tpl' then nullif(btrim(coalesce(p ->> 'customer_tpl', '')), '') else customer_tpl end,
      customer_min = case when p ? 'customer_min' then (nullif(p ->> 'customer_min', ''))::numeric else customer_min end,
      customer_tpl_low = case when p ? 'customer_tpl_low' then nullif(btrim(coalesce(p ->> 'customer_tpl_low', '')), '') else customer_tpl_low end,
      customer_tiers = case when p ? 'customer_tiers' then v_tiers else customer_tiers end,
      wa_number = case when p ? 'wa_number' then v_wa else wa_number end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;
