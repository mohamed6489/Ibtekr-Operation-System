-- Tests for 0215 (Safwat 5 Dec — docs/superpowers/plans/2026-12-05-wa-three-kinds.md): WhatsApp numbers of three kinds.
--   * a number's kind customers · vendors · team, and a conversation's seg «team» — its party a member (or the number), never a customer
--     or a maker; a member on no other side;
--   * the team's conversations and their messages are the admin's only (a member with cs.view F reads none, opens none);
--   * a thread opened by hand sits on a number of its own kind only (cs_conv_channel_ok);
--   * cs_wa_number_add / cs_wa_number_set take «team»: the default name «واتساب N · الفريق», the old conversations move with the kind (the
--     member by the number, else the number's own thread; a hand-made one with no match kept) and back (the customer by the number).
-- Depends on 0001 … 0215. One transaction, rolled back; NOTICE 'rls_wa_team: ok' only if every case passed. Live-safe: made-up members,
-- customers, numbers and conversations.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000215a01', 'wat-adm.dev@ibtekr.local', '0100215a01'),
  ('00000000-0000-4000-8000-000000215a02', 'wat-cs.dev@ibtekr.local', '0100215a02'),
  ('00000000-0000-4000-8000-000000215a03', 'wat-mem.dev@ibtekr.local', '0100215a03');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000215a01', 'أدمن الفريق', 'wat-adm.dev@ibtekr.local', '01099215001', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000215a02', 'خدمة عملاء الفريق', 'wat-cs.dev@ibtekr.local', '01099215002', 'cs', 'active'),
  ('00000000-0000-4000-8000-000000215a03', 'عضو بالرقم', 'wat-mem.dev@ibtekr.local', '01099215003', 'ops', 'active');
insert into public.cs_customers (id, phone, name, created_from) values
  ('00000000-0000-4000-8000-000000215c01', '01099215009', 'عميل الفريق', 'manual');
insert into public.vendors (id, woo_vendor_id, name, status, raw) values
  ('00000000-0000-4000-8000-000000215b01', 9921501, 'مبتكر الفريق تجربة', 'active', '{}');

do $$
begin
  -- the kinds
  insert into public.cs_channels (id, name, audience, kind) values ('wa97', 'رقم فريق تجربة', 'team', 'meta');
  begin insert into public.cs_channels (id, name, audience, kind) values ('wa96', 'x', 'staff', 'meta'); raise exception 'case an unknown kind refused failed';
  exception when check_violation then null; end;
  -- the team's threads: a member, or the number alone — never a customer or a maker; a member on no other side
  insert into public.cs_conversations (id, seg, platform, channel, member_id, external_id, status) values
    ('00000000-0000-4000-8000-000000215d01', 'team', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215a03', '01099215003', 'مستنية ردنا'),
    ('00000000-0000-4000-8000-000000215d02', 'team', 'whatsapp', 'wa97', null, '01099215777', 'جديدة');
  insert into public.cs_messages (conversation_id, kind, text, author, delivery, meta, created_at) values
    ('00000000-0000-4000-8000-000000215d01', 'auto', 'طلب سلفة مستني قرارك', null, 'queued', '{"auto": true, "team": true}', now());
  begin insert into public.cs_conversations (seg, platform, channel, customer_id, external_id, status) values ('team', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215c01', '01099215009', 'جديدة'); raise exception 'case a team thread with a customer refused failed';
  exception when check_violation then null; end;
  begin insert into public.cs_conversations (seg, platform, channel, customer_id, member_id, status) values ('customers', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215c01', '00000000-0000-4000-8000-000000215a03', 'جديدة'); raise exception 'case a member on a customers thread refused failed';
  exception when check_violation then null; end;
  begin insert into public.cs_conversations (seg, platform, channel, member_id, external_id, status) values ('vendors', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215a03', '01099215888', 'جديدة'); raise exception 'case a member on a makers thread refused failed';
  exception when check_violation then null; end;
  -- a customers' thread on a number that turns the team's below
  insert into public.cs_channels (id, name, audience, kind) values ('wa95', public.cs_wa_default_name('wa95', 'customers'), 'customers', 'meta');
  insert into public.cs_conversations (id, seg, platform, channel, customer_id, external_id, status) values
    ('00000000-0000-4000-8000-000000215d11', 'customers', 'whatsapp', 'wa95', null, '01099215003', 'جديدة'),   -- the member's number
    ('00000000-0000-4000-8000-000000215d12', 'customers', 'whatsapp', 'wa95', null, '01099215666', 'جديدة'),   -- nobody's number
    ('00000000-0000-4000-8000-000000215d13', 'customers', 'whatsapp', 'wa95', '00000000-0000-4000-8000-000000215c01', null, 'جديدة'); -- by hand, no member
end $$;

-- ---- a member with cs.view F (customer service): none of the team's threads, never one opened
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000215a02","role":"authenticated"}', true);
do $$
begin
  if public.has_perm('cs.view') <> 'F' then raise exception 'case the setup: cs.view F failed'; end if;
  if exists (select 1 from public.cs_conversations where seg = 'team') then raise exception 'case a member reads no team thread failed'; end if;
  if exists (select 1 from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000215d01') then raise exception 'case a member reads no team message failed'; end if;
  if public.cs_conv_visible('00000000-0000-4000-8000-000000215d01') then raise exception 'case a team thread is not visible to him failed'; end if;
  if not exists (select 1 from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d11') then raise exception 'case he still reads the customers'' threads failed'; end if;
  begin
    insert into public.cs_conversations (seg, platform, channel, member_id, status) values ('team', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215a03', 'جديدة');
    raise exception 'case a member opens no team thread failed';
  exception when insufficient_privilege then null;
  end;
  -- a thread by hand sits on a number of its own kind only (the security review): never a customers' thread on the team's number,
  -- nor on the makers' number, nor a makers' thread on the customers' one; a customers' thread on a customers' number as before
  begin
    insert into public.cs_conversations (seg, platform, channel, customer_id, status) values ('customers', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215c01', 'جديدة');
    raise exception 'case a customers thread on the team''s number refused failed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.cs_conversations (seg, platform, channel, customer_id, status) values ('customers', 'whatsapp', 'wa2', '00000000-0000-4000-8000-000000215c01', 'جديدة');
    raise exception 'case a customers thread on the makers'' number refused failed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.cs_conversations (seg, platform, channel, vendor_id, status) values ('vendors', 'whatsapp', 'wa1', '00000000-0000-4000-8000-000000215b01', 'جديدة');
    raise exception 'case a makers thread on the customers'' number refused failed';
  exception when insufficient_privilege then null;
  end;
  insert into public.cs_conversations (seg, platform, channel, customer_id, status) values ('customers', 'whatsapp', 'wa1', '00000000-0000-4000-8000-000000215c01', 'جديدة');
  update public.cs_conversations set status = 'اتحلت' where id = '00000000-0000-4000-8000-000000215d01';
  if found then raise exception 'case a member changes no team thread failed'; end if;
  begin perform public.cs_wa_number_add('team', null); raise exception 'case a member adds no number failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- the admin: the team's threads and messages, a thread opened by hand; the numbers of three kinds
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000215a01","role":"authenticated"}', true);
do $$
declare id1 text; res jsonb;
begin
  if (select count(*) from public.cs_conversations where seg = 'team' and channel = 'wa97') <> 2 then raise exception 'case the admin reads the team''s threads failed'; end if;
  if not exists (select 1 from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000215d01') then raise exception 'case the admin reads a team message failed'; end if;
  insert into public.cs_conversations (seg, platform, channel, member_id, status) values ('team', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215a02', 'جديدة');
  begin -- the admin too: the team's number takes the team's threads only
    insert into public.cs_conversations (seg, platform, channel, customer_id, status) values ('customers', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000215c01', 'جديدة');
    raise exception 'case the admin opens no customers thread on the team''s number failed';
  exception when insufficient_privilege then null;
  end;
  -- add: the team's default name and cap
  id1 := public.cs_wa_number_add('team', null);
  if (select name from public.cs_channels where id = id1) <> public.cs_wa_default_name(id1, 'team') or public.cs_wa_default_name(id1, 'team') not like '% · الفريق'
     or (select audience from public.cs_channels where id = id1) <> 'team' or (select cap_per_day from public.cs_channels where id = id1) <> 250 then raise exception 'case a team number added failed'; end if;
  begin perform public.cs_wa_number_add('staff', null); raise exception 'case an unknown kind refused failed';
  exception when invalid_parameter_value then null; end;
  -- a customers' number turns the team's: the member by the number, the number's own thread, a hand-made one kept
  res := public.cs_wa_number_set('wa95', 'team', null);
  if (res ->> 'moved')::int <> 2 or (res ->> 'kept')::int <> 1 or (res ->> 'matched')::int <> 1 then raise exception 'case the move to the team counted wrong: %', res; end if;
  if (select member_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d11') is distinct from '00000000-0000-4000-8000-000000215a03'
     or (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d11') <> 'team' then raise exception 'case the member by the number failed'; end if;
  if (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d12') <> 'team'
     or (select member_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d12') is not null then raise exception 'case the number''s own thread failed'; end if;
  if (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d13') <> 'customers' then raise exception 'case the hand-made thread kept failed'; end if;
  if (select name from public.cs_channels where id = 'wa95') <> public.cs_wa_default_name('wa95', 'team') then raise exception 'case the default name follows the kind failed'; end if;
  -- and back to the customers: the customer by the number (a new one for each number)
  res := public.cs_wa_number_set('wa95', 'customers', null);
  if (res ->> 'moved')::int <> 2 then raise exception 'case the move back counted wrong: %', res; end if;
  if (select seg from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d11') <> 'customers'
     or (select member_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d11') is not null
     or (select customer_id from public.cs_conversations where id = '00000000-0000-4000-8000-000000215d11') is null then raise exception 'case the move back failed'; end if;
end $$;
reset role;

do $$
begin
  if (select count(*) from public.activity_log where action = 'cs.channel.number' and entity_id = 'wa95') < 2 then raise exception 'case the log failed'; end if;
end $$;

do $$ begin raise notice 'rls_wa_team: ok'; end $$;
rollback;
