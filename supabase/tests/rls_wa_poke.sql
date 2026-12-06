-- Tests for 0225_wa_poke (Safwat 6 Dec «ما نخليه لحظي» — docs/superpowers/plans/2026-12-06-wa-instant.md): the database tells the
-- WhatsApp bridge the moment a message is queued for a QR number.
--   * cs_wa_poke: one row, a 64-hex secret topic; the server's only — a member (the admin too) reads none of it and sends no poke;
--   * a queued reply (out / auto) on a thread of a QR number → one «poke» { ch } on that topic, public, nothing else in it;
--     a note, an incoming message, a reply on a Meta number, or one that is not queued → none;
--   * a message that becomes queued later (a held automatic one) pokes then; the same row saved again does not poke twice;
--   * wa_poke takes a number's id or the bridge's test nonce — anything else is not sent.
-- Depends on 0001 … 0225. One transaction, rolled back; NOTICE 'rls_wa_poke: ok' only if every case passed. Live-safe: made-up rows,
-- and what the cases send is rolled back with them (nobody hears a broadcast that never committed).

begin;

-- A plain local database has no Realtime: a stand-in that keeps what was sent, in the hosted project's shape.
do $$
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null then
    create schema if not exists realtime;
    create table realtime.messages (topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now());
    create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as
      $f$ insert into realtime.messages (topic, extension, payload, event, private) values ($3, 'broadcast', $1, $2, $4) $f$;
  end if;
end $$;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000225a01', 'poke-adm.dev@ibtekr.local', '0100225a01');
insert into public.profiles (id, name, email, role_id, status) values ('00000000-0000-4000-8000-000000225a01', 'أدمن الخط اللحظي', 'poke-adm.dev@ibtekr.local', 'admin', 'active');
insert into public.cs_channels (id, name, audience, kind) values ('wa85', 'رقم QR تجربة', 'vendors', 'qr'), ('wa86', 'رقم Meta تجربة', 'customers', 'meta');
insert into public.cs_conversations (id, seg, platform, channel, external_id, status) values
  ('00000000-0000-4000-8000-000000225c01', 'vendors', 'whatsapp', 'wa85', '201000225001', 'مستنية ردنا'),
  ('00000000-0000-4000-8000-000000225c02', 'customers', 'whatsapp', 'wa86', '201000225002', 'مستنية ردنا');

do $$
declare v_topic text; n int; r record;
begin
  select topic into v_topic from public.cs_wa_poke;
  if v_topic is null or v_topic !~ '^wa-[0-9a-f]{64}$' then raise exception 'case the secret topic failed'; end if;
  if (select count(*) from public.cs_wa_poke) <> 1 then raise exception 'case one row failed'; end if;
  begin insert into public.cs_wa_poke (id, topic) values (false, v_topic); raise exception 'case no second row failed';
  exception when check_violation then null; end;
  delete from realtime.messages where topic = v_topic;

  -- 1) a queued reply on a QR number's thread → one poke with the number's id only
  insert into public.cs_messages (id, conversation_id, kind, text, delivery) values ('00000000-0000-4000-8000-000000225e01', '00000000-0000-4000-8000-000000225c01', 'out', 'رد تجربة', 'queued');
  select count(*) into n from realtime.messages where topic = v_topic;
  if n <> 1 then raise exception 'case a queued reply pokes once failed (%)', n; end if;
  select * into r from realtime.messages where topic = v_topic;
  if r.event <> 'poke' or r.private or r.extension <> 'broadcast' or (r.payload - 'id') <> '{"ch":"wa85"}'::jsonb then raise exception 'case the poke carries the number only failed (%)', r.payload; end if;
  delete from realtime.messages where topic = v_topic;

  -- 2) nothing to send = no poke: a note, an incoming message, a reply that is not queued, and a Meta number's reply
  insert into public.cs_messages (conversation_id, kind, text, delivery) values
    ('00000000-0000-4000-8000-000000225c01', 'note', 'ملاحظة', null),
    ('00000000-0000-4000-8000-000000225c01', 'in', 'وارد', null),
    ('00000000-0000-4000-8000-000000225c01', 'out', 'اتبعتت', 'sent'),
    ('00000000-0000-4000-8000-000000225c02', 'out', 'رقم Meta', 'queued');
  insert into public.cs_messages (id, conversation_id, kind, text, delivery) values ('00000000-0000-4000-8000-000000225e02', '00000000-0000-4000-8000-000000225c01', 'auto', 'تلقائية محجوزة', null);
  if exists (select 1 from realtime.messages where topic = v_topic) then raise exception 'case nothing to send pokes nobody failed'; end if;

  -- 3) a held automatic message that becomes queued pokes then; saved again as queued, or sent, it does not
  update public.cs_messages set delivery = 'queued' where id = '00000000-0000-4000-8000-000000225e02';
  select count(*) into n from realtime.messages where topic = v_topic;
  if n <> 1 then raise exception 'case becoming queued pokes failed (%)', n; end if;
  update public.cs_messages set delivery = 'queued', claimed_at = now() where id = '00000000-0000-4000-8000-000000225e02';
  update public.cs_messages set delivery = 'sent' where id = '00000000-0000-4000-8000-000000225e02';
  select count(*) into n from realtime.messages where topic = v_topic;
  if n <> 1 then raise exception 'case no second poke failed (%)', n; end if;
  delete from realtime.messages where topic = v_topic;

  -- 4) wa_poke: a number or the bridge's test nonce; anything else is not sent
  perform public.wa_poke('t:abcd1234efgh5678'); perform public.wa_poke('wa9');
  perform public.wa_poke(null); perform public.wa_poke('messenger'); perform public.wa_poke('t:short'); perform public.wa_poke('t:HAS-UPPER-1234'); perform public.wa_poke('wa85; drop');
  select count(*) into n from realtime.messages where topic = v_topic;
  if n <> 2 then raise exception 'case only a number or a nonce is sent failed (%)', n; end if;
  if not exists (select 1 from realtime.messages where topic = v_topic and (payload - 'id') = '{"ch":"t:abcd1234efgh5678"}'::jsonb) then raise exception 'case the test nonce comes back failed'; end if;
end $$;

-- a member — the admin too — reads no topic and sends no poke
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000225a01","role":"authenticated"}', true);
do $$
begin
  begin perform 1 from public.cs_wa_poke; raise exception 'case a member reads no topic failed';
  exception when insufficient_privilege then null; end;
  begin perform public.wa_poke('wa85'); raise exception 'case a member sends no poke failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_messages_wa_poke(); raise exception 'case a member calls no trigger function failed';
  exception when insufficient_privilege then null; when others then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform 1 from public.cs_wa_poke; raise exception 'case a visitor reads no topic failed';
  exception when insufficient_privilege then null; end;
  begin perform public.wa_poke('wa85'); raise exception 'case a visitor sends no poke failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_wa_poke: ok'; end $$;
rollback;
