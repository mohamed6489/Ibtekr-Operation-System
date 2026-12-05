-- Tests for 0214 (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-wa-numbers.md): WhatsApp numbers on Meta, any count:
--   * the channel ids by their shape (wa1 … wa99) on cs_channels / cs_conversations / cs_oauth_states;
--   * a makers' conversation with no maker only as a number's thread (external_id), never with a customer;
--   * cs_secret_name_ok / cs_secret_get: meta_wa_<channel>, a paused number reads as none, an unknown name is refused;
--   * cs_wa_number_add / _set / _remove — the admin's only: the next id, the role's default name, the old conversations moving with the
--     role (the maker / customer by the number, a new customer when none, a hand-made one kept), the orders' number gone (0215), a
--     linked or used number never removed; each write in activity_log.
-- Depends on 0001 … 0215. One transaction, rolled back; NOTICE 'rls_wa_numbers: ok' only if every case passed. Live-safe: made-up
-- members, makers, customers, conversations and numbers.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000214a01', 'wan-adm.dev@ibtekr.local', '0100214a01'),
  ('00000000-0000-4000-8000-000000214a02', 'wan-mem.dev@ibtekr.local', '0100214a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000214a01', 'أدمن الأرقام', 'wan-adm.dev@ibtekr.local', '0100214a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000214a02', 'عضو الأرقام', 'wan-mem.dev@ibtekr.local', '0100214a02', 'cs', 'active');
insert into public.vendors (id, woo_vendor_id, name, status, raw, phone) values
  ('00000000-0000-4000-8000-000000214b01', 921401, 'مبتكر الأرقام 0214', 'active', '{}', '01099214001');
insert into public.cs_customers (id, phone, name, created_from) values
  ('00000000-0000-4000-8000-000000214c01', '01099214002', 'عميل الأرقام', 'manual'),
  ('00000000-0000-4000-8000-000000214c02', '01099214009', 'عميل من غير مبتكر', 'manual');

do $$
declare n int;
begin
  -- the shapes
  insert into public.cs_channels (id, name, audience, kind) values ('wa98', 'رقم تجربة', 'customers', 'meta');
  begin insert into public.cs_channels (id, name, audience, kind) values ('wa100', 'x', 'customers', 'meta'); raise exception 'case wa100 refused failed';
  exception when check_violation then null; end;
  begin insert into public.cs_channels (id, name, audience, kind) values ('whatsapp', 'x', 'customers', 'meta'); raise exception 'case a bad channel id refused failed';
  exception when check_violation then null; end;
  begin insert into public.cs_conversations (seg, platform, channel, external_id) values ('customers', 'whatsapp', 'wa0', '01099214777'); raise exception 'case wa0 refused failed';
  exception when check_violation then null; end;
  insert into public.cs_oauth_states (state, verifier, channel, created_by, created_at) values ('wa_test_0214_' || repeat('x', 30), repeat('v', 43), 'wa98', '00000000-0000-4000-8000-000000214a01', now());
  -- the makers' thread by its number (decision 3)
  insert into public.cs_conversations (seg, platform, channel, external_id, status) values ('vendors', 'whatsapp', 'wa98', '01099214555', 'جديدة');
  begin insert into public.cs_conversations (seg, platform, channel, status) values ('vendors', 'whatsapp', 'wa98', 'جديدة'); raise exception 'case a makers conversation with neither a maker nor a number refused failed';
  exception when check_violation then null; end;
  begin insert into public.cs_conversations (seg, platform, channel, customer_id, external_id, status) values ('vendors', 'whatsapp', 'wa98', '00000000-0000-4000-8000-000000214c01', '01099214556', 'جديدة'); raise exception 'case a makers conversation with a customer refused failed';
  exception when check_violation then null; end;
  delete from public.cs_conversations where channel = 'wa98';
  delete from public.cs_channels where id = 'wa98';
  -- the secrets' names
  if not public.cs_secret_name_ok('meta_wa_wa4') or not public.cs_secret_name_ok('meta_wa') or not public.cs_secret_name_ok('meta_pages') then raise exception 'case the secret names failed'; end if;
  if public.cs_secret_name_ok('meta_wa_wa1') or public.cs_secret_name_ok('meta_wa_x') or public.cs_secret_name_ok(null) then raise exception 'case a bad secret name passed'; end if;
  select count(*) into n from public.cs_channels where id ~ '^wa[1-9][0-9]?$';
  perform set_config('t214.n0', n::text, true);
end $$;

-- ---- the server: a paused number reads as no secret, an unknown name is refused
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
begin
  insert into public.settings as s (section, data) values ('integrations', jsonb_build_object('paused', jsonb_build_object('wa97', (now() + interval '1 day')::text)))
    on conflict (section) do update set data = coalesce(s.data, '{}') || jsonb_build_object('paused', coalesce(s.data -> 'paused', '{}') || jsonb_build_object('wa97', (now() + interval '1 day')::text));
  if public.cs_secret_get('meta_wa_wa97') is not null then raise exception 'case a paused number reads as none failed'; end if;
  begin perform public.cs_secret_get('meta_wa_nope'); raise exception 'case an unknown secret name refused failed';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

-- ---- a member: no secret, no number
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000214a02","role":"authenticated","aal":"aal2"}';
do $$
begin
  begin perform public.cs_secret_get('meta_wa'); raise exception 'case a member reads a secret failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_wa_number_add('customers', null); raise exception 'case a member adds a number failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_wa_number_set('wa1', 'vendors', null); raise exception 'case a member sets a role failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ---- the admin
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000214a01","role":"authenticated","aal":"aal2"}';
do $$
declare id1 text; id2 text; want text; res jsonb; c1 uuid; c2 uuid; c3 uuid; n int;
begin
  select 'wa' || (greatest(coalesce(max(substr(id, 3)::int), 3), 3) + 1) into want from public.cs_channels where id ~ '^wa[1-9][0-9]?$';
  id1 := public.cs_wa_number_add('customers', null);
  if id1 is distinct from want then raise exception 'case the next id failed: % / %', id1, want; end if;
  if (select name from public.cs_channels where id = id1) is distinct from public.cs_wa_default_name(id1, 'customers')
     or (select kind from public.cs_channels where id = id1) <> 'meta' or (select status from public.cs_channels where id = id1) <> 'disconnected'
     or (select cap_per_day from public.cs_channels where id = id1) <> 250 then raise exception 'case the added number failed'; end if;
  id2 := public.cs_wa_number_add('vendors', 'رقم الشحن');
  if (select name from public.cs_channels where id = id2) <> 'رقم الشحن' or (select audience from public.cs_channels where id = id2) <> 'vendors' then raise exception 'case a named makers number failed'; end if;
  begin perform public.cs_wa_number_add('nobody', null); raise exception 'case a bad audience refused failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_wa_number_add('customers', '<b>'); raise exception 'case a bad name refused failed';
  exception when invalid_parameter_value then null; end;
  perform set_config('t214.id1', id1, true); perform set_config('t214.id2', id2, true);
end $$;

-- conversations on the first number (as the server would make them)
reset role;
do $$
declare id1 text := current_setting('t214.id1');
begin
  insert into public.cs_conversations (id, seg, platform, channel, customer_id, external_id, status) values
    ('00000000-0000-4000-8000-000000214d01', 'customers', 'whatsapp', id1, '00000000-0000-4000-8000-000000214c01', '01099214001', 'جديدة'),  -- the maker's phone
    ('00000000-0000-4000-8000-000000214d02', 'customers', 'whatsapp', id1, '00000000-0000-4000-8000-000000214c01', '01099214002', 'جديدة'),  -- nobody's maker
    ('00000000-0000-4000-8000-000000214d03', 'customers', 'whatsapp', id1, '00000000-0000-4000-8000-000000214c02', null, 'جديدة');         -- by hand, no maker
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000214a01","role":"authenticated","aal":"aal2"}';
do $$
declare id1 text := current_setting('t214.id1'); id2 text := current_setting('t214.id2'); res jsonb; c uuid;
begin
  -- to the makers: the maker by the number, the number's own thread, the hand-made one kept
  res := public.cs_wa_number_set(id1, 'vendors', null);
  if (res ->> 'moved')::int <> 2 or (res ->> 'kept')::int <> 1 or (res ->> 'matched')::int <> 1 then raise exception 'case the move to the makers counted wrong: %', res; end if;
  if (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d01') <> 'vendors'
     or (select vendor_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d01') is distinct from '00000000-0000-4000-8000-000000214b01'
     or (select customer_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d01') is not null then raise exception 'case the maker by the number failed'; end if;
  if (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d02') <> 'vendors'
     or (select vendor_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d02') is not null then raise exception 'case the number''s own thread failed'; end if;
  if (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d03') <> 'customers' then raise exception 'case the hand-made conversation kept failed'; end if;
  if (select name from public.cs_channels where id = id1) is distinct from public.cs_wa_default_name(id1, 'vendors') or (select audience from public.cs_channels where id = id1) <> 'vendors' then raise exception 'case the default name follows the role failed'; end if;
  -- back to the customers: the customer by the number, a new one for the unknown number
  res := public.cs_wa_number_set(id1, 'customers', null);
  if (res ->> 'moved')::int <> 2 then raise exception 'case the move back counted wrong: %', res; end if;
  if (select customer_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d02') is distinct from '00000000-0000-4000-8000-000000214c01' then raise exception 'case the customer by the number failed'; end if;
  select customer_id into c from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d01';
  if c is null or c = '00000000-0000-4000-8000-000000214c01' then raise exception 'case a new customer for the number failed'; end if;
  if (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d01') <> 'customers' or (select vendor_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000214d01') is not null then raise exception 'case the move back failed'; end if;
  -- the admin's own name stays with a role change; the orders' number is gone (0215 — Safwat 5 Dec «شيل رقم الاوردرات»)
  perform public.cs_wa_number_set(id2, 'customers', null);
  if (select name from public.cs_channels where id = id2) <> 'رقم الشحن' then raise exception 'case a name of his own stays failed'; end if;
  begin perform public.cs_wa_number_set('wa3', 'vendors', null); raise exception 'case the orders number is gone failed';
  exception when no_data_found then null; end;
  begin perform public.cs_wa_number_set('messenger', 'vendors', null); raise exception 'case a non-WhatsApp channel refused failed';
  exception when no_data_found then null; end;
  -- remove: the fixed ones, a used one, a linked one never; a fresh one goes
  begin perform public.cs_wa_number_remove('wa2'); raise exception 'case a fixed number refused failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_wa_number_remove(id1); raise exception 'case a number with conversations refused failed';
  exception when foreign_key_violation then null; end;
  perform public.cs_wa_number_remove(id2);
  if exists (select 1 from public.cs_channels where id = id2) then raise exception 'case a fresh number removed failed'; end if;
end $$;

reset role;
do $$
begin
  if (select count(*) from public.activity_log where action = 'cs.channel.number' and entity_id in (current_setting('t214.id1'), current_setting('t214.id2'))) < 6 then raise exception 'case the log failed'; end if;
  -- the new customer the move back made for the maker's number (the phone and the source are the server's columns)
  if not exists (select 1 from public.cs_conversations v join public.cs_customers cu on cu.id = v.customer_id
                 where v.id = '00000000-0000-4000-8000-000000214d01' and cu.phone = '01099214001' and cu.created_from = 'channel' and cu.name = 'عميل واتساب')
    then raise exception 'case the new customer''s phone and source failed'; end if;
  -- a linked number is never removed (status set as cs-whatsapp would)
  update public.cs_channels set status = 'connected', meta = '{"phone_id":"1234567"}' where id = current_setting('t214.id1');
  delete from public.cs_conversations where channel = current_setting('t214.id1');
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000214a01","role":"authenticated","aal":"aal2"}';
do $$
begin
  begin perform public.cs_wa_number_remove(current_setting('t214.id1')); raise exception 'case a linked number refused failed';
  exception when invalid_parameter_value then null; end;
end $$;

do $$ begin raise notice 'rls_wa_numbers: ok'; end $$;
rollback;
