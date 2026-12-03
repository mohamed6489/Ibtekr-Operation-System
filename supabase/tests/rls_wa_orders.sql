-- Tests for 0180_wa_orders («واتساب الأوردرات» — docs/superpowers/plans/2026-11-30-wa-orders.md): the orders' number (wa3) as a QR
-- customers' channel with its bridge state and down_since, a conversation on it, no campaign on it, the auto-reply settings' daily cap
-- of wa3, and the template + rule «رسالة الأوردر الجديد» seeded off. Runs in one transaction and rolls back; prints NOTICE
-- 'rls_wa_orders: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000003a1', 'waorders-cs.dev@ibtekr.local', '01000003a1');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.id = '00000000-0000-4000-8000-0000000003a1';
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000003a1', 'خدمة', 'waorders-cs.dev@ibtekr.local', '010000003a1', 'cs', 'active', '{}');
insert into public.cs_customers (id, phone, name, created_from) values ('00000000-0000-4000-8000-0000000003b1', '01033334444', 'نهى', 'manual');

do $$
declare t record; r record;
begin
  -- the channel and its bridge state
  if not exists (select 1 from public.cs_channels where id = 'wa3' and kind = 'qr' and audience = 'customers' and cap_per_day = 100 and status = 'disconnected') then
    raise exception 'case the orders'' number is a QR customers'' channel, 100 a day, unlinked failed';
  end if;
  if not exists (select 1 from public.cs_wa_state where channel = 'wa3' and status = 'offline' and down_since is null and logout_at is null) then
    raise exception 'case the orders'' number has its bridge state, never down yet failed';
  end if;
  -- a conversation on it (the engine / the bridge make them)
  insert into public.cs_conversations (seg, platform, channel, customer_id, external_id, status)
  values ('customers', 'whatsapp', 'wa3', '00000000-0000-4000-8000-0000000003b1', '01033334444', 'مستنية العميل');
  -- never a campaign on it
  begin
    insert into public.cs_campaigns (name, channel, body, status) values ('حملة على رقم الأوردرات', 'wa3', 'x', 'مسودة');
    raise exception 'case no campaign on the orders'' number failed';
  exception when check_violation then null;
  end;
  -- an unknown channel is still refused (0214: the WhatsApp numbers by their shape wa1 … wa99 — wa100 is none)
  begin
    insert into public.cs_conversations (seg, platform, channel, external_id, status) values ('customers', 'whatsapp', 'wa100', '010', 'جديدة');
    raise exception 'case an unknown channel refused failed';
  exception when check_violation then null;
  end;
  -- the template and the rule, the rule off
  select * into t from public.cs_templates where name = 'رسالة الأوردر الجديد';
  if t.id is null or t.channels <> 'واتساب الأوردرات' or t.lib <> 'customers' or not t.active or t.wa_template is not null or position('{المنتجات}' in t.body) = 0 then
    raise exception 'case the order''s template on «واتساب الأوردرات» with {المنتجات} failed';
  end if;
  select * into r from public.cs_auto_rules where name = 'رسالة الأوردر الجديد';
  if r.id is null or r.enabled or r.event <> 'status' or r.event_to <> 'جاري التنفيذ' or not r.once or r.template_id <> t.id or r.action <> 'send' then
    raise exception 'case the order''s rule (status جاري التنفيذ, once, off) failed';
  end if;
end $$;

-- the auto-reply settings carry the orders' number's daily cap (a member with cs.view reads them)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000003a1","role":"authenticated"}', true);
do $$ begin
  if (public.cs_auto_settings() -> 'daily' ->> 'wa3')::int <> 100 then raise exception 'case the daily cap of wa3 is 100 by default failed'; end if;
  if (public.cs_auto_settings() -> 'daily' ->> 'wa1')::int <> 250 then raise exception 'case the WhatsApp 1 cap stays failed'; end if;
  begin
    perform count(*) from public.cs_wa_state;
    raise exception 'case a member reads no bridge state failed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$ begin raise notice 'rls_wa_orders: ok'; end $$;
rollback;
