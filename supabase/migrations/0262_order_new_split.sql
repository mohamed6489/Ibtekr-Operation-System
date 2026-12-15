-- 0262 — «أوردر جديد» جوه «حالة الأوردر الرئيسي» ورسالتين بحد قيمة (صفوت 15 ديسمبر — «عايز نوع التنبيه تشيل اورد جديد منه و يبقي نوع
-- التنبيه اوردر رئيسي و الوضع يبقي اوردر جديد و عايز يبقي في exception في وضع الاوردر الجديد بس ان يبقي بعديها لو قيمة الاوردر اعلي او
-- تساوي 2000 رسالة و اقل من 2000 رسالة تانية»؛ docs/superpowers/plans/2026-12-15-order-new-split.md):
--   * the element «العملاء»'s type «أوردر جديد» (customers.order_new.new) is the first state of «حالة الأوردر الرئيسي»
--     (customers.order_status.new) — notif_rule_moved (= IBNotifCatalog.moved) and 0179's notif_rules_move move a rule saved on it,
--     its alerts' kind first; its messages already sent keep their entity ids (cus:o:<order>:new — the engine writes the same)
--   * notif_rules.customer_min — the value limit in ج.م (the order's products, no shipping): that much or more = customer_tpl, under it =
--     customer_tpl_low (null = customer_tpl); null = one message. On «أوردر جديد» only (IBNotifCatalog.customerSplit)
--   * the guard's trigger fires on the two as well; notif_rule_save takes them (from 0217's)
-- Depends on 0217 and 0218 (their notif_rule_save / notif_rule_moved are the newest). Re-runnable.

alter table public.notif_rules add column if not exists customer_min numeric;
alter table public.notif_rules add column if not exists customer_tpl_low text;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_customer_min check (customer_min is null or (customer_min >= 1 and customer_min <= 10000000));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_customer_tpl_low check (customer_tpl_low is null or (char_length(customer_tpl_low) <= 600 and customer_tpl_low !~ '[<>]'));
exception when duplicate_object then null; end $$;

drop trigger if exists notif_rules_guard on public.notif_rules;
create trigger notif_rules_guard before insert or update of section_id, roles, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, channels, template, active, mode, conds, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low
  on public.notif_rules for each row execute function public.notif_rules_guard();

-- the moved id (= IBNotifCatalog.moved): 0218's + «أوردر جديد» into «حالة الأوردر الرئيسي»
create or replace function public.notif_rule_moved(e text, t text, s text) returns text[]
language sql immutable set search_path = public as $$
  select case
    when e = 'tickets' and t = 'type' then array['tickets', 'update', s]
    when e = 'tickets' and t in ('leave', 'advance', 'rest', 'special', 'ot') and s = 'new' then array['tickets', 'kind', t]
    when e = 'tickets' and t in ('customer', 'vendor', 'leave', 'advance', 'rest', 'special', 'ot') then array['tickets', 'update', s]
    when e = 'team' and t = 'update' and s in ('req_leave', 'req_advance', 'req_rest', 'req_special', 'req_ot') then array['tickets', 'kind', substr(s, 5)]
    when e = 'ai' and t in ('designer', 'buyer') and s = 'trends' then array['ai', 'info', 'trends']
    when e = 'ai' and t = 'buyer' and s in ('campaigns', 'pixel') then array['ai', 'info', s]
    when e = 'ai' and t = 'dev' and s in ('wp', 'api', 'speed') then array['ai', 'info', s]
    when e = 'faults' and t = 'fault' then array['ai', 'info', 'faults']
    when e = 'storage' and t = 'space' then array['ai', 'info', 'storage']
    when e = 'ai' and t = 'buyer' and s = 'post' then array['ai', 'update', 'post_publish']
    when e = 'makers' and t = 'making' and s = 'confirmed' then array['makers', 'subs', 'confirmed']
    when e = 'products' and t = 'returns' and s = 'wait' then array['products', 'update', 'wait']
    when e = 'customers' and t = 'order_new' then array['customers', 'order_status', 'new']
    else array[e, t, s] end
$$;
revoke execute on function public.notif_rule_moved(text, text, text) from public, anon;
grant execute on function public.notif_rule_moved(text, text, text) to authenticated, service_role;

select public.notif_rules_move();

-- the rule's save: 0217's + the value limit and the second message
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
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce(nullif(p ->> 'audience', ''), 'all'),
      coalesce((p ->> 'makers')::boolean, false), nullif(btrim(coalesce(p ->> 'maker_tpl', '')), ''), nullif(btrim(coalesce(p ->> 'customer_tpl', '')), ''),
      (nullif(p ->> 'customer_min', ''))::numeric, nullif(btrim(coalesce(p ->> 'customer_tpl_low', '')), ''),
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
      customer_tpl_low = case when p ? 'customer_tpl_low' then nullif(btrim(coalesce(p ->> 'customer_tpl_low', '')), '') else customer_tpl_low end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;
