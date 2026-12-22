-- Tests for 0180_wa_orders («واتساب الأوردرات») as 0215 left it (Safwat 5 Dec — «شيل رقم الاوردرات»;
-- docs/superpowers/plans/2026-12-05-wa-three-kinds.md decision 2): the orders' number (wa3) is gone — no channel row, no bridge state, no
-- daily cap in the auto-reply's defaults; its template and rule «رسالة الأوردر الجديد» went with the old auto-reply in 0222 (Safwat 6 Dec,
-- docs/superpowers/plans/2026-12-06-autoreply-live.md decision 4: «امسحهم» — the new order's message is the alerts' «العملاء» since 0217).
-- A conversation still needs a channel id of the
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
  -- never a campaign from it by itself (0285: the campaigns go out on a customers' number the admin gave the job — the scheduling asks for
  -- it; a WhatsApp number is told by its shape, and a channel that is none of ours is still refused)
  if exists (select 1 from public.cs_channels where id = 'wa3' and campaigns) then raise exception 'case no campaign on the orders'' number failed'; end if;
  begin
    insert into public.cs_campaigns (name, channel, body, status) values ('حملة على قناة مش عندنا', 'wa100', 'x', 'مسودة');
    raise exception 'case a campaign on an unknown channel failed';
  exception when check_violation then null;
  end;
  -- an unknown channel is still refused (0214: the WhatsApp numbers by their shape wa1 … wa99 — wa100 is none)
  begin
    insert into public.cs_conversations (seg, platform, channel, external_id, status) values ('customers', 'whatsapp', 'wa100', '010', 'جديدة');
    raise exception 'case an unknown channel refused failed';
  exception when check_violation then null;
  end;
  -- the old auto-reply's template and rule went in 0222 (decision 4 — every old rule and template)
  select * into t from public.cs_templates where name = 'رسالة الأوردر الجديد';
  if t.id is not null then raise exception 'case the order''s template went in 0222 failed'; end if;
  select * into r from public.cs_auto_rules where name = 'رسالة الأوردر الجديد';
  if r.id is not null then raise exception 'case the order''s rule went in 0222 failed'; end if;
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
