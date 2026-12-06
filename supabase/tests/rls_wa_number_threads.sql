-- Tests for 0227_wa_number_threads (Safwat 6 Dec «كل رقم واتس بالمحادثات اللي فيه فقط هي اللي تظهر», then «انا عايزهم يتمسحو مش
-- يختفو» — docs/superpowers/plans/2026-12-06-wa-number-threads.md): a WhatsApp thread belongs to the phone it was made on, not to
-- the slot, and another phone on the slot deletes the first phone's threads.
--   * the stamp: a thread on a WhatsApp slot takes the linked phone's digits at insert, whatever the insert says; a thread of
--     another platform takes none; one opened while no phone is linked takes the next phone that links;
--   * unlinking alone deletes nothing; the same phone linked again deletes nothing — written the bridge's way («010…»), Meta's
--     («+20 10…») or with 0020: one phone, one stamp;
--   * another phone linked on the slot: the first phone's threads and their messages are gone — the other slot's threads, the other
--     platforms' and a thread opened while the slot was unlinked stay; one activity row says the slot and how many, nothing else;
--   * the first phone linked again starts empty (nothing was kept), and the second phone's threads go the same way;
--   * the first version's parking is gone: no `parked` column, no channel with «:»;
--   * a member changes no thread's number, and a thread he opens by hand is the linked phone's.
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
  ('00000000-0000-4000-8000-000000227c04', 'customers', 'whatsapp', 'wa82', null, 'جديدة', null, 0, '999', '2026-12-02 09:00+00', '2026-12-02 09:00+00');
insert into public.cs_messages (id, conversation_id, kind, text) values
  ('00000000-0000-4000-8000-000000227e01', '00000000-0000-4000-8000-000000227c01', 'in', 'رسالة على الرقم الأول'),
  ('00000000-0000-4000-8000-000000227e02', '00000000-0000-4000-8000-000000227c01', 'note', 'ملاحظة على الرقم الأول'),
  ('00000000-0000-4000-8000-000000227e03', '00000000-0000-4000-8000-000000227c03', 'in', 'رسالة ماسنجر');

do $$
declare n int; r record; t0 timestamptz; w text;
begin
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c01') is distinct from '01000227001' then raise exception 'case the stamp at insert failed'; end if;
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c03') is not null then raise exception 'case no stamp off WhatsApp failed'; end if;
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c04') is not null then raise exception 'case no stamp while unlinked failed'; end if;

  -- a slot with no phone gets one: the thread opened meanwhile is that phone's, and its own time is not touched
  select updated_at into t0 from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c04';
  update public.cs_channels set status = 'connected', number = '201000227009' where id = 'wa82';
  select channel, wa_number, updated_at into r from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c04';
  if r.channel <> 'wa82' or r.wa_number is distinct from '01000227009' then raise exception 'case the first phone takes the waiting thread failed: % %', r.channel, r.wa_number; end if;
  if r.updated_at <> t0 then raise exception 'case the stamp is not activity failed: %', r.updated_at; end if;

  -- ---- unlinking alone, and the same phone again (written another way): nothing goes
  update public.cs_channels set status = 'disconnected', number = null where id = 'wa81';
  if (select count(*) from public.cs_conversations where channel = 'wa81') <> 2 then raise exception 'case unlinking deletes nothing failed'; end if;
  update public.cs_channels set status = 'connected', number = '201000227001' where id = 'wa81';
  update public.cs_channels set number = '+20 (100) 022-7001' where id = 'wa81';
  update public.cs_channels set number = '01000227001' where id = 'wa81'; -- the bridge's way of the same phone (QR after Meta)
  update public.cs_channels set number = '00201000227001' where id = 'wa81';
  if (select count(*) from public.cs_conversations where channel = 'wa81') <> 2 then raise exception 'case the same phone again failed'; end if;
  if (select count(*) from public.activity_log where action = 'cs.channel.number' and entity_id = 'wa81') <> 0 then raise exception 'case nothing logged when nothing goes failed'; end if;

  -- a thread opened while the slot is unlinked: whoever links next, it is theirs
  update public.cs_channels set number = null where id = 'wa81';
  insert into public.cs_conversations (id, seg, platform, channel, external_id, status) values
    ('00000000-0000-4000-8000-000000227c07', 'vendors', 'whatsapp', 'wa81', '201099227007', 'جديدة');

  -- ---- another phone: the first phone's threads are gone, their messages too
  update public.cs_channels set number = '+20 100 022 7002' where id = 'wa81';
  select count(*) into n from public.cs_conversations where id in ('00000000-0000-4000-8000-000000227c01', '00000000-0000-4000-8000-000000227c02');
  if n <> 0 then raise exception 'case the first phone''s threads go failed: %', n; end if;
  if (select count(*) from public.cs_messages where id in ('00000000-0000-4000-8000-000000227e01', '00000000-0000-4000-8000-000000227e02')) <> 0 then raise exception 'case their messages go failed'; end if;
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c07') is distinct from '01000227002' then raise exception 'case the thread opened while unlinked stays failed'; end if;
  if (select count(*) from public.cs_conversations where channel = 'wa81') <> 1 then raise exception 'case the slot holds the new phone''s only failed'; end if;
  -- the other slot, the other platforms: untouched
  if (select count(*) from public.cs_conversations where id in ('00000000-0000-4000-8000-000000227c03', '00000000-0000-4000-8000-000000227c04')) <> 2 then raise exception 'case the other threads stay failed'; end if;
  if (select count(*) from public.cs_messages where id = '00000000-0000-4000-8000-000000227e03') <> 1 then raise exception 'case the other messages stay failed'; end if;
  -- one row: the slot and how many — no number in it
  select count(*), max(new_value #>> '{}') into n, w from public.activity_log where action = 'cs.channel.number' and entity_id = 'wa81';
  if n <> 1 or w <> 'cleared 2' then raise exception 'case the log row failed: % %', n, w; end if;

  -- the same person writes to the new phone: a new thread, the new phone's
  insert into public.cs_conversations (id, seg, platform, channel, external_id, status) values
    ('00000000-0000-4000-8000-000000227c05', 'vendors', 'whatsapp', 'wa81', '201099227001', 'جديدة');
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c05') is distinct from '01000227002' then raise exception 'case the new phone stamps its thread failed'; end if;

  -- ---- the first phone again: it starts empty, and the second phone's threads go the same way
  update public.cs_channels set number = '201000227001' where id = 'wa81';
  if (select count(*) from public.cs_conversations where channel like 'wa81%') <> 0 then raise exception 'case the first phone starts empty failed'; end if;
  if (select count(*) from public.activity_log where action = 'cs.channel.number' and entity_id = 'wa81') <> 2 then raise exception 'case the second clearing logged failed'; end if;

  -- ---- the first version's parking is gone
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cs_conversations' and column_name = 'parked') then
    raise exception 'case no parked column failed';
  end if;
  begin
    insert into public.cs_conversations (seg, platform, channel, status) values ('vendors', 'whatsapp', 'wa81:201000227002', 'جديدة');
    raise exception 'case no channel with a colon failed';
  exception when check_violation then null; end;

  -- for the member's cases: one thread of the linked phone
  insert into public.cs_conversations (id, seg, platform, channel, external_id, status) values
    ('00000000-0000-4000-8000-000000227c08', 'vendors', 'whatsapp', 'wa81', '201099227008', 'جديدة');
end $$;

-- ---- a member: reads the slot's threads, changes no number, and his own thread is the linked phone's
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000227a02","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c08') <> 1 then raise exception 'case a member reads the slot''s thread failed'; end if;
  begin
    update public.cs_conversations set wa_number = '201000227002' where id = '00000000-0000-4000-8000-000000227c08';
    raise exception 'case a member changes no number failed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.cs_wa_threads_follow('wa81', '201000227002');
    raise exception 'case a member runs no clearing failed';
  exception when insufficient_privilege then null; end;
  insert into public.cs_conversations (id, seg, platform, channel, vendor_id, status, wa_number) values
    ('00000000-0000-4000-8000-000000227c06', 'vendors', 'whatsapp', 'wa81', '00000000-0000-4000-8000-000000227b01', 'جديدة', '111');
end $$;
reset role;
do $$
begin
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c06') is distinct from '01000227001' then raise exception 'case a member''s thread takes the linked phone failed'; end if;
  if (select wa_number from public.cs_conversations where id = '00000000-0000-4000-8000-000000227c08') is distinct from '01000227001' then raise exception 'case the number stayed failed'; end if;
end $$;

do $$ begin raise notice 'rls_wa_number_threads: ok'; end $$;
rollback;
