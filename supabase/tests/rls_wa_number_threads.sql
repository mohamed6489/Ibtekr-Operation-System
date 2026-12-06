-- Tests for 0227_wa_number_threads (Safwat 6 Dec «كل رقم واتس بالمحادثات اللي فيه فقط هي اللي تظهر» —
-- docs/superpowers/plans/2026-12-06-wa-number-threads.md): a WhatsApp thread belongs to the phone it was made on, not to the slot.
--   * the stamp: a thread on a WhatsApp slot takes the linked phone's digits at insert, whatever the insert says; a thread of
--     another platform takes none; one opened while no phone is linked takes the next phone that links;
--   * another phone linked on the slot: the first phone's threads leave it — closed, their state kept, found by no lookup by the
--     slot, so the same person's next message opens a new thread of the new phone; their own time is not touched;
--   * unlinking alone moves nothing; the same phone linked again moves nothing;
--   * the first phone linked again: its threads come back as they were and the other phone's leave;
--   * a thread that cannot move (its person has one of the same number on the slot) stays, and the link does not fail;
--   * no member — the admin too — reads a parked thread or its messages, writes a message to it, opens a thread on a parked
--     channel or changes a thread's number; a number with parked threads only is not removed.
-- Depends on 0001 … 0227. One transaction, rolled back; NOTICE 'rls_wa_number_threads: ok' only if every case passed. Live-safe:
-- made-up rows on made-up slots (wa81 / wa82).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000227a01', 'nth-adm.dev@ibtekr.local', '0100227a01'),
  ('00000000-0000-4000-8000-000000227a02', 'nth-cs.dev@ibtekr.local', '0100227a02');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000227a01', 'أدمن أرقام الواتساب', 'nth-adm.dev@ibtekr.local', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000227a02', 'خدمة عملاء الأرقام', 'nth-cs.dev@ibtekr.local', 'cs', 'active', '{}');
insert into public.vendors (id, woo_vendor_id, name, status, raw, phone) values
  ('00000000-0000-4000-8000-000000227b01', 9922701, 'مبتكر أرقام الواتساب تجربة', 'active', '{}', '+20 109 922 7701');
insert into public.cs_channels (id, name, audience, kind, status, number) values
  ('wa81', 'رقم مبتكرين تجربة', 'vendors', 'qr', 'connected', '+20 100 022 7001'),
  ('wa82', 'رقم عملاء تجربة', 'customers', 'qr', 'disconnected', null);

-- ---- the stamp
insert into public.cs_conversations (id, seg, platform, channel, external_id, status, waiting_since, unread, wa_number, created_at, updated_at) values
  ('00000000-0000-4000-8000-000000227c01', 'vendors', 'whatsapp', 'wa81', '201099227001', 'مستنية ردنا', '2026-12-01 10:00+00', 2, '999', '2026-12-01 10:00+00', '2026-12-01 10:00+00'),
  ('00000000-0000-4000-8000-000000227c02', 'vendors', 'whatsapp', 'wa81', '201099227002', 'اتحلت', null, 0, null, '2026-12-01 11:00+00', '2026-12-01 11:00+00'),
  ('00000000-0000-4000-8000-000000227c03', 'customers', 'messenger', 'messenger', 'psid-227', 'جديدة', null, 0, '999', now(), now()),
  ('00000000-0000-4000-8000-000000227c04', 'customers', 'whatsapp', 'wa82', null, 'جديدة', null, 0, '999', now(), now());
insert into public.cs_messages (id, conversation_id, kind, text) values
  ('00000000-0000-4000-8000-000000227e01', '00000000-0000-4000-8000-000000227c01', 'in', 'رسالة على الرقم الأول');

do $$
declare n int; r record; u0 int; t0 timestamptz;
begin
  -- (the incoming message above counted as unread: what the thread shows before it moves)
  select unread, updated_at into u0, t0 from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c01';
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c01') is distinct from '201000227001' then raise exception 'case the stamp at insert failed'; end if;
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c03') is not null then raise exception 'case no stamp off WhatsApp failed'; end if;
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c04') is not null then raise exception 'case no stamp while unlinked failed'; end if;

  -- a slot with no phone gets one: the thread opened meanwhile is that phone's
  update public.cs_channels set status = 'connected', number = '201000227009' where id = 'wa82';
  select channel, wa_number into r from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c04';
  if r.channel <> 'wa82' or r.wa_number is distinct from '201000227009' then raise exception 'case the first phone takes the waiting thread failed: % %', r.channel, r.wa_number; end if;

  -- ---- unlinking alone, and the same phone again: nothing moves
  update public.cs_channels set status = 'disconnected', number = null where id = 'wa81';
  if (select count(*) from public.cs_conversations where channel = 'wa81') <> 2 then raise exception 'case unlinking moves nothing failed'; end if;
  update public.cs_channels set status = 'connected', number = '201000227001' where id = 'wa81';
  if (select count(*) from public.cs_conversations where channel = 'wa81' and parked is null) <> 2 then raise exception 'case the same phone again failed'; end if;

  -- ---- another phone: the first phone's threads leave the slot
  update public.cs_channels set number = null where id = 'wa81';
  update public.cs_channels set number = '+20 100 022 7002' where id = 'wa81';
  select channel, status, waiting_since, unread, parked, updated_at, closed_at into r from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c01';
  if r.channel <> 'wa81:201000227001' or r.status <> 'اتحلت' or r.waiting_since is not null or r.unread <> 0 then raise exception 'case parked failed: % %', r.channel, r.status; end if;
  if r.parked ->> 'status' <> 'مستنية ردنا' or (r.parked ->> 'unread')::int <> u0 or r.parked ->> 'waiting_since' is null then raise exception 'case the kept state failed: %', r.parked; end if;
  if r.updated_at <> t0 then raise exception 'case a move is not activity failed: %', r.updated_at; end if;
  if (select count(*) from public.cs_conversations where channel = 'wa81') <> 0 then raise exception 'case nothing of the first phone on the slot failed'; end if;
  if (select count(*) from public.cs_conversations where channel = 'wa81' and external_id = '201099227001') <> 0 then raise exception 'case the slot lookup misses a parked thread failed'; end if;

  -- the same person writes to the new phone: a new thread, the new phone's
  insert into public.cs_conversations (id, seg, platform, channel, external_id, status) values
    ('00000000-0000-4000-8000-000000227c05', 'vendors', 'whatsapp', 'wa81', '201099227001', 'جديدة');
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c05') is distinct from '201000227002' then raise exception 'case the new phone stamps its thread failed'; end if;

  -- ---- the first phone again: its threads back as they were, the other phone's away
  update public.cs_channels set number = '201000227001' where id = 'wa81';
  select channel, status, waiting_since, unread, parked into r from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c01';
  if r.channel <> 'wa81' or r.status <> 'مستنية ردنا' or r.waiting_since is distinct from '2026-12-01 10:00+00'::timestamptz or r.unread <> u0 or r.parked is not null then
    raise exception 'case back as it was failed: % % % %', r.channel, r.status, r.waiting_since, r.unread;
  end if;
  if (select status from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c02') <> 'اتحلت' then raise exception 'case a closed thread comes back closed failed'; end if;
  if (select channel from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c05') <> 'wa81:201000227002' then raise exception 'case the other phone leaves failed'; end if;

  -- ---- a thread that cannot move stays, and the link goes on
  -- (the second phone's parked thread of this person, and — made by hand here — a live one of the same number and person)
  update public.cs_conversations set wa_number = '201000227002' where id = '00000000-0000-4000-8000-000000227c01';
  update public.cs_channels set number = '201000227002' where id = 'wa81';
  select count(*) into n from public.cs_conversations where channel = 'wa81' and external_id = '201099227001';
  if n <> 1 then raise exception 'case one thread of a person on the slot failed: %', n; end if;
  if (select channel from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c05') <> 'wa81:201000227002' then raise exception 'case the twin stays parked failed'; end if;
  if (select number from public.cs_channels where id = 'wa81') <> '201000227002' then raise exception 'case the link went on failed'; end if;
  -- back to a plain state for the members' cases: c01 and c02 of the first phone parked, c05 of the second on the slot
  update public.cs_conversations set wa_number = '201000227001', channel = 'wa81:201000227001', parked = '{"status":"مستنية ردنا"}', status = 'اتحلت'
    where id = '00000000-0000-4000-8000-000000227c01';
  update public.cs_conversations set channel = 'wa81', parked = null, status = 'جديدة' where id = '00000000-0000-4000-8000-000000227c05';
  if (select channel from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c02') <> 'wa81:201000227001' then raise exception 'case the closed one parked failed'; end if;
end $$;

-- ---- a member sees the slot's own threads only
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000227a02","role":"authenticated"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.cs_conversations where id in ('00000000-0000-4000-8000-000000227c01', '00000000-0000-4000-8000-000000227c02');
  if n <> 0 then raise exception 'case a member reads no parked thread failed: %', n; end if;
  if (select count(*) from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c05') <> 1 then raise exception 'case a member reads the slot''s thread failed'; end if;
  if (select count(*) from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000227c01') <> 0 then raise exception 'case no parked message failed'; end if;
  if public.cs_conv_visible('00000000-0000-4000-8000-000000227c01') then raise exception 'case a parked thread is not visible failed'; end if;
  begin
    insert into public.cs_messages (conversation_id, kind, text, delivery) values ('00000000-0000-4000-8000-000000227c01', 'out', 'رد على رقم قديم', 'queued');
    raise exception 'case no reply into a parked thread failed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.cs_conversations (seg, platform, channel, status) values ('vendors', 'whatsapp', 'wa81:201000227001', 'جديدة');
    raise exception 'case no thread on a parked channel failed';
  exception when insufficient_privilege then null; end;
  begin
    update public.cs_conversations set wa_number = '201000227001' where id = '00000000-0000-4000-8000-000000227c05';
    raise exception 'case a member changes no number failed';
  exception when insufficient_privilege then null; end;
  -- a thread a member opens by hand is the linked phone's, whatever he sends
  insert into public.cs_conversations (id, seg, platform, channel, vendor_id, status, wa_number, parked) values
    ('00000000-0000-4000-8000-000000227c06', 'vendors', 'whatsapp', 'wa81', '00000000-0000-4000-8000-000000227b01', 'جديدة', '111', '{"status":"x"}');
end $$;
reset role;
do $$
declare r record;
begin
  select wa_number, parked into r from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c06';
  if r.wa_number is distinct from '201000227002' or r.parked is not null then raise exception 'case a member''s thread takes the linked phone failed: % %', r.wa_number, r.parked; end if;
end $$;

-- ---- the admin too; and a number with parked threads only stays
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000227a01","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.cs_conversations where channel like 'wa81:%') <> 0 then raise exception 'case the admin reads no parked thread failed'; end if;
end $$;
reset role;
delete from public.cs_messages where conversation_id in ('00000000-0000-4000-8000-000000227c05', '00000000-0000-4000-8000-000000227c06');
delete from public.cs_conversations where id in ('00000000-0000-4000-8000-000000227c05', '00000000-0000-4000-8000-000000227c06');
update public.cs_channels set status = 'disconnected', number = null where id = 'wa81';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000227a01","role":"authenticated"}', true);
do $$
begin
  begin
    perform public.cs_wa_number_remove('wa81');
    raise exception 'case a number with parked threads stays failed';
  exception when foreign_key_violation then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_wa_number_threads: ok'; end $$;
rollback;
