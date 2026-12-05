-- 0217 — «العملاء» في التنبيهات (Safwat 3 Dec — docs/superpowers/plans/2026-12-05-customer-alerts.md: «كمان عايز اضيف العملاء كعنصر في
-- التنبيهات و يبقا نوع التنبيه "حالة الاوردر الرئيسي و حالة الاوردر الفرعي" … بحيث المستخدم يقدر يحدد تنبيهات تتبعت للعميل مباشرة و الرسالة
-- بتوصل للعميل علي حسب القنوات الارسال اللي المستخدم مختارها و معلومات العميل متاح لو عامل حساب تجيلو علي الايميل»). A rule on the element
-- «العملاء» sends the order's own customer his message — on WhatsApp from a customers' number, by e-mail when the order came from an account on
-- the site — and never the bell. Here:
--   * notif_rules.customer_tpl — his message (his variables only — IBNotifCatalog.customerText; ≤ 600, no < >), null = the default one
--   * the recipients: a role at least, or the alert's own maker, or the element «العملاء» (its rules have no role — the customer is all)
--   * notif_ext_out.order_id — the customers' messages (the order they are about); vendor_id is no longer required: one of the two, always
--   * notif_ext_out.result 'opted_out' — the customer blocked, merged or with the automatic messages off (cs_customers.auto_consent), as
--     the auto-reply decides (cs-auto.js decide)
--   * the guard's trigger touches updated_at on customer_tpl too; notif_rule_save takes it (from 0213's)
-- Nothing runs by itself: no rule is made here. Re-runnable.

alter table public.notif_rules add column if not exists customer_tpl text;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_customer_tpl check (customer_tpl is null or (char_length(customer_tpl) <= 600 and customer_tpl !~ '[<>]'));
exception when duplicate_object then null; end $$;
-- the recipients: a role at least, or the alert's own maker (0213), or the order's own customer (the element «العملاء»)
alter table public.notif_rules drop constraint if exists notif_rules_recipients;
alter table public.notif_rules add constraint notif_rules_recipients check (cardinality(roles) >= 1 or makers or element = 'customers');

drop trigger if exists notif_rules_guard on public.notif_rules;
create trigger notif_rules_guard before insert or update of section_id, roles, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, channels, template, active, mode, conds, audience, makers, maker_tpl, customer_tpl
  on public.notif_rules for each row execute function public.notif_rules_guard();

-- the outbox (0213): a customer's message is about an order — its own column; one of the maker and the order, always
alter table public.notif_ext_out alter column vendor_id drop not null;
alter table public.notif_ext_out add column if not exists order_id bigint references public.orders on delete cascade;
do $$ begin
  alter table public.notif_ext_out add constraint notif_ext_out_party check (num_nonnulls(vendor_id, order_id) = 1);
exception when duplicate_object then null; end $$;
alter table public.notif_ext_out drop constraint if exists notif_ext_out_result_check;
alter table public.notif_ext_out add constraint notif_ext_out_result_check
  check (result is null or result in ('queued', 'sent', 'failed', 'no_contact', 'not_linked', 'off', 'stale', 'opted_out'));
create index if not exists notif_ext_out_order on public.notif_ext_out (order_id, at desc) where order_id is not null;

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
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, audience, makers, maker_tpl, customer_tpl, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce(nullif(p ->> 'audience', ''), 'all'),
      coalesce((p ->> 'makers')::boolean, false), nullif(btrim(coalesce(p ->> 'maker_tpl', '')), ''), nullif(btrim(coalesce(p ->> 'customer_tpl', '')), ''),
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
      customer_tpl = case when p ? 'customer_tpl' then nullif(btrim(coalesce(p ->> 'customer_tpl', '')), '') else customer_tpl end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;
