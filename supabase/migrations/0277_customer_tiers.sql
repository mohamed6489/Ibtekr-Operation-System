-- 0277 — شرايح قيمة الأوردر: رسالة لكل شريحة في «أوردر جديد» (صفوت 20 ديسمبر — «انا عايز التحكم في تنبيه الاوردرات الجديدة بناء علي
-- قيمة الاوردر … المستخدم يقدر يضيف قيم مختلفة برسايل مختلفة»؛ docs/superpowers/plans/2026-12-20-order-value-tiers.md):
--   * notif_rules.customer_tiers — [{ "to": 500, "tpl": "…" }, { "to": null, "tpl": "…" }]: الشريحة بتوصل لـ `to` (مش داخلة فيها)
--     واللي بعدها بتبدأ من عنده، وآخر واحدة `to: null` = «فيما فوق»؛ `tpl` فاضية = «رسالة العميل» نفسها (customer_tpl)
--   * notif_customer_tiers_ok() = IBNotifCatalog.tiersError بنفس الحدود (2–10 شرايح، الرقم 1..10,000,000 تصاعدي، الرسالة ≤ 600 من غير < >)
--   * المحفوظ على الطريقة القديمة (customer_min + customer_tpl_low، 0263) بيتحوّل مرة واحدة لشريحتين — والعمودين بيفضلوا
--   * الحارس بيشتغل على العمود الجديد كمان، و notif_rule_save بياخده (من بتاعة 0263)
-- بيعتمد على 0263. Re-runnable.

alter table public.notif_rules add column if not exists customer_tiers jsonb;

-- the tiers' shape: null or an array of 2..10 { to, tpl } — chained, the last with no top
create or replace function public.notif_customer_tiers_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare n int; i int; v_to numeric; v_prev numeric := 0; v_tpl text; e jsonb;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'array' then return false; end if;
  n := jsonb_array_length(p);
  if n < 2 or n > 10 then return false; end if;
  for i in 0 .. n - 1 loop
    e := p -> i;
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if (e ->> 'to') is null or e ->> 'to' = '' then
      if i < n - 1 then return false; end if;                       -- only the last one is «فيما فوق»
    else
      if i = n - 1 then return false; end if;                       -- the last one takes no top
      if jsonb_typeof(e -> 'to') <> 'number' then return false; end if;
      v_to := (e ->> 'to')::numeric;
      if v_to < 1 or v_to > 10000000 or v_to <= v_prev then return false; end if;
      v_prev := v_to;
    end if;
    v_tpl := e ->> 'tpl';
    if v_tpl is not null and (char_length(v_tpl) > 600 or v_tpl ~ '[<>]') then return false; end if;
    if (select count(*) from jsonb_object_keys(e) k where k not in ('to', 'tpl')) > 0 then return false; end if;
  end loop;
  return true;
end $$;
revoke execute on function public.notif_customer_tiers_ok(jsonb) from public, anon;
grant execute on function public.notif_customer_tiers_ok(jsonb) to authenticated, service_role;

do $$ begin
  alter table public.notif_rules add constraint notif_rules_customer_tiers check (public.notif_customer_tiers_ok(customer_tiers));
exception when duplicate_object then null; end $$;

-- the saved limit becomes two tiers once (the old columns stay as they are)
update public.notif_rules
   set customer_tiers = jsonb_build_array(
         jsonb_build_object('to', customer_min, 'tpl', coalesce(customer_tpl_low, '')),
         jsonb_build_object('to', null, 'tpl', ''))
 where customer_tiers is null and customer_min is not null and customer_min >= 1 and customer_min <= 10000000
   and element = 'customers' and type = 'order_status' and state = 'new';

drop trigger if exists notif_rules_guard on public.notif_rules;
create trigger notif_rules_guard before insert or update of section_id, roles, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, channels, template, active, mode, conds, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, customer_tiers
  on public.notif_rules for each row execute function public.notif_rules_guard();

-- the rule's save: 0263's + the tiers
create or replace function public.notif_rule_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_roles text[] := array(select jsonb_array_elements_text(coalesce(p -> 'roles', '[]'::jsonb)));
  v_channels text[] := array(select jsonb_array_elements_text(coalesce(p -> 'channels', '["bell"]'::jsonb)));
  v_days int[] := array(select (jsonb_array_elements_text(coalesce(p -> 'days', '[]'::jsonb)))::int);
  v_conds jsonb := case when jsonb_typeof(p -> 'conds') = 'array' then p -> 'conds' else '[]'::jsonb end;
  v_tiers jsonb := case when jsonb_typeof(p -> 'customer_tiers') = 'array' and jsonb_array_length(p -> 'customer_tiers') > 0 then p -> 'customer_tiers' else null end;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_id is null then
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, customer_tiers, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce(nullif(p ->> 'audience', ''), 'all'),
      coalesce((p ->> 'makers')::boolean, false), nullif(btrim(coalesce(p ->> 'maker_tpl', '')), ''), nullif(btrim(coalesce(p ->> 'customer_tpl', '')), ''),
      (nullif(p ->> 'customer_min', ''))::numeric, nullif(btrim(coalesce(p ->> 'customer_tpl_low', '')), ''), v_tiers,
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
      customer_tiers = case when p ? 'customer_tiers' then v_tiers else customer_tiers end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;
