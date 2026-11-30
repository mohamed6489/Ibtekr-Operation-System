-- 0180 — «واتساب الأوردرات» (wa3): docs/superpowers/plans/2026-11-30-wa-orders.md (Safwat 30 Nov — «عايزها من غير قالب ميتا»).
-- A separate number linked by QR to the wa-bridge (like WhatsApp Web) that sends the new orders' messages as free text, with no Meta
-- template and no 24-hour window (decision 1). WhatsApp 1 on Meta's Cloud API is untouched.
--   * the channel (customers, QR, 100 a day) and its bridge state; no campaigns on it: cs_campaigns' channel check stays as it is
--   * cs_wa_state.down_since (decision 5): when a linked QR number left «connected» — cs-wa sets it, the faults alert reads it;
--     logout_at: when the admin asked cs-wa to unlink it («فصل الرقم») — an outage it starts is no fault. Both the server's only (the
--     table is service_role's; never read from activity_log, which a member writes)
--   * the auto-reply settings' daily cap of wa3 (decision 2) and the template + rule «رسالة الأوردر الجديد», the rule off: Safwat
--     turns it on (with «الإرسال التلقائي») once the number is linked

alter table public.cs_conversations drop constraint if exists cs_conversations_channel_check;
alter table public.cs_conversations add constraint cs_conversations_channel_check
  check (channel in ('wa1', 'wa2', 'wa3', 'messenger', 'instagram', 'tiktok', 'facebook'));
alter table public.cs_channels drop constraint if exists cs_channels_id_check;
alter table public.cs_channels add constraint cs_channels_id_check check (id in ('wa1', 'wa2', 'wa3', 'messenger', 'instagram', 'tiktok'));
alter table public.cs_wa_state drop constraint if exists cs_wa_state_channel_check;
alter table public.cs_wa_state add constraint cs_wa_state_channel_check check (channel in ('wa1', 'wa2', 'wa3'));

insert into public.cs_channels (id, name, audience, kind, cap_per_day) values ('wa3', 'واتساب الأوردرات', 'customers', 'qr', 100)
on conflict (id) do nothing;
insert into public.cs_wa_state (channel) values ('wa3') on conflict (channel) do nothing;
alter table public.cs_wa_state add column if not exists down_since timestamptz;
alter table public.cs_wa_state add column if not exists logout_at timestamptz;

-- the defaults of settings «cs».auto (0058) + the daily cap of the orders' number
create or replace function public.cs_auto_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.has_perm('cs.view'), 'N') = 'N' then
    raise exception 'cs.view is needed' using errcode = '42501';
  end if;
  return jsonb_build_object('live', false, 'hours', jsonb_build_object('from', 9, 'to', 22), 'delayMin', 20, 'delayMax', 60,
                            'daily', jsonb_build_object('wa1', 250, 'wa2', 150, 'wa3', 100), 'afterHoursText', 'شكرًا لرسالتك 🙏 مواعيد الرد من 9 ص لـ 10 م — هنرد عليك أول ما نفتح.',
                            'cart', jsonb_build_object('afterMin', 60))
         || coalesce((select case when jsonb_typeof(s.data -> 'auto') = 'object' then s.data -> 'auto' else '{}'::jsonb end
                        from public.settings s where s.section = 'cs'), '{}'::jsonb);
end $$;
revoke execute on function public.cs_auto_settings() from public, anon;
grant execute on function public.cs_auto_settings() to authenticated, service_role;

-- the order's message (decision 2): a template on «واتساب الأوردرات» and its rule, off — once each, whatever the reruns
do $$
declare
  tpl uuid;
begin
  select id into tpl from public.cs_templates where name = 'رسالة الأوردر الجديد' limit 1;
  if tpl is null then
    insert into public.cs_templates (lib, name, cat, tone, body, trig_kind, trig_on, trig_when, channels, active, created_by)
    values ('customers', 'رسالة الأوردر الجديد', 'حالة الأوردر', 'brand',
            E'أهلاً {اسم_العميل} 👋\nاستلمنا أوردرك رقم {رقم_الأوردر} 🎉\n\n{المنتجات}\n\nالإجمالي: {الإجمالي}\nهنكلمك قريب نأكد معاك الأوردر، ولو عندك أي سؤال رد علينا هنا 🙏',
            'auto', array['جاري التنفيذ'], 'فورًا', 'واتساب الأوردرات', true, null)
    returning id into tpl;
  end if;
  if not exists (select 1 from public.cs_auto_rules where name = 'رسالة الأوردر الجديد') then
    insert into public.cs_auto_rules (name, event, event_to, conds, action, template_id, delay_min, once, enabled, created_by)
    values ('رسالة الأوردر الجديد', 'status', 'جاري التنفيذ', '[]'::jsonb, 'send', tpl, 0, true, false, null);
  end if;
end $$;
