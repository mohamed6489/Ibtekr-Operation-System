-- Tests for 0180_wa_orders («واتساب الأوردرات») as 0215 left it (Safwat 5 Dec — «شيل رقم الاوردرات»;
-- docs/superpowers/plans/2026-12-05-wa-three-kinds.md decision 2): the orders' number (wa3) is gone — no channel row, no bridge state, no
-- daily cap in the auto-reply's defaults — while its template and rule «رسالة الأوردر الجديد» stay as the auto-reply has them (that page
-- decides: the template's «واتساب الأوردرات» has no number now, so it sends nothing). A conversation still needs a channel id of the
-- WhatsApp shape, and no campaign goes on wa3. Runs in one transaction and rolls back; prints NOTICE 'rls_wa_orders: ok' only if every
-- case passed. Live-safe (the template / rule's on-off is the admin's — never asserted).

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000003a1', 'waorders-cs.dev@ibtekr.local', '01000003a1');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.id = '00000000-0000-4000-8000-0000000003a1';
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000003a1', 'خدمة', 'waorders-cs.dev@ibtekr.local', '010000003a1', 'cs', 'active', '{}');

do $$
declare t record; r record;
begin
  -- the orders' number is gone (it had no thread and no campaign — 0215 keeps it as a customers' number only when it had)
  if exists (select 1 from public.cs_channels where id = 'wa3' and (name = 'واتساب الأوردرات' or audience <> 'customers')) then
    raise exception 'case the orders'' number is gone (or a plain customers'' number) failed';
  end if;
  if exists (select 1 from public.cs_channels where id = 'wa3') <> exists (select 1 from public.cs_conversations where channel = 'wa3') then
    raise exception 'case the orders'' number stays only with its threads failed';
  end if;
  if not exists (select 1 from public.cs_channels where id = 'wa3') and exists (select 1 from public.cs_wa_state where channel = 'wa3') then
    raise exception 'case its bridge state went with it failed';
  end if;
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
  -- the auto-reply's template and rule stay as the auto-reply page has them (untouched by 0215)
  select * into t from public.cs_templates where name = 'رسالة الأوردر الجديد';
  if t.id is null or t.channels <> 'واتساب الأوردرات' or t.lib <> 'customers' or position('{المنتجات}' in t.body) = 0 then
    raise exception 'case the order''s template stays failed';
  end if;
  select * into r from public.cs_auto_rules where name = 'رسالة الأوردر الجديد';
  if r.id is null or r.event <> 'status' or r.event_to <> 'جاري التنفيذ' or not r.once or r.template_id <> t.id or r.action <> 'send' then
    raise exception 'case the order''s rule stays failed';
  end if;
end $$;

-- the auto-reply settings' defaults: WhatsApp 1 and 2's caps, none for the orders' number (a member with cs.view reads them)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000003a1","role":"authenticated"}', true);
do $$ begin
  if (public.cs_auto_settings() -> 'daily' ->> 'wa1')::int <> 250 then raise exception 'case the WhatsApp 1 cap stays failed'; end if;
  if (public.cs_auto_settings() -> 'daily') ? 'wa3' and not exists (select 1 from public.cs_channels where id = 'wa3') then raise exception 'case no cap for the orders'' number failed'; end if;
  begin
    perform count(*) from public.cs_wa_state;
    raise exception 'case a member reads no bridge state failed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$ begin raise notice 'rls_wa_orders: ok'; end $$;
rollback;
