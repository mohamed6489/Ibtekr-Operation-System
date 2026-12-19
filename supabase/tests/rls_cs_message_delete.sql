-- Tests for 0272 (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-chat-delete.md): deleting a chat message.
--   * cs_messages_delete is the admin's and cs.manage = F's, on a conversation he sees — never a comments thread, an event, a team
--     thread that is not his to see; anything else is «missing»;
--   * «system»: the message is gone for every member (a hidden trace keeps its platform id from being stored again; a row no
--     platform knows is deleted); the thread's stamp moves by a hair, its status and its unread stay;
--   * a message on its way out is not deleted («sending»); a reply the bridge has not taken yet is cancelled;
--   * «everyone»: our own message, sent, on a QR number that is connected, inside the window — a request on the row; every other
--     case says why;
--   * the files: only a message's own go to the trash (never a path a row merely names, never a file another message still shows);
--     the clean-up takes the traces' files first, and a trace with nothing left to remember goes;
--   * cs_messages_gone / cs_message_own_files / the clean-up are the server's only.
-- Depends on 0001 … 0272. One transaction, rolled back; NOTICE 'rls_cs_message_delete: ok' only if every case passed. Live-safe:
-- made-up members, numbers, conversations and messages (the storage part runs on a plain local Postgres only).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000271a01', 'del-adm.dev@ibtekr.local', '0100271a01'),
  ('00000000-0000-4000-8000-000000271a02', 'del-mgr.dev@ibtekr.local', '0100271a02'),
  ('00000000-0000-4000-8000-000000271a03', 'del-agent.dev@ibtekr.local', '0100271a03'),
  ('00000000-0000-4000-8000-000000271a04', 'del-mine.dev@ibtekr.local', '0100271a04');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000271a01', 'أدمن المسح', 'del-adm.dev@ibtekr.local', '01099271001', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000271a02', 'مدير خدمة العملاء', 'del-mgr.dev@ibtekr.local', '01099271002', 'cs', 'active', '{"cs.view":"F","cs.reply":"F","cs.manage":"F"}'),
  ('00000000-0000-4000-8000-000000271a03', 'موظف من غير إدارة', 'del-agent.dev@ibtekr.local', '01099271003', 'cs', 'active', '{"cs.view":"F","cs.reply":"F","cs.manage":"N"}'),
  ('00000000-0000-4000-8000-000000271a04', 'مدير محادثاته بس', 'del-mine.dev@ibtekr.local', '01099271004', 'cs', 'active', '{"cs.view":"P","cs.reply":"F","cs.manage":"F"}');
insert into public.cs_channels (id, name, audience, kind, status) values
  ('wa81', 'رقم عملاء بالـ QR تجربة المسح', 'customers', 'qr', 'connected'),
  ('wa82', 'رقم عملاء بالـ QR فاصل', 'customers', 'qr', 'disconnected'),
  ('wa83', 'رقم عملاء على Meta تجربة المسح', 'customers', 'meta', 'connected'),
  ('wa84', 'رقم فريق بالـ QR تجربة المسح', 'team', 'qr', 'connected');
insert into public.cs_conversations (id, seg, platform, channel, external_id, status, assignee) values
  ('00000000-0000-4000-8000-000000271c01', 'customers', 'whatsapp', 'wa81', '01099271501', 'مستنية ردنا', '00000000-0000-4000-8000-000000271a04'),
  ('00000000-0000-4000-8000-000000271c02', 'customers', 'whatsapp', 'wa82', '01099271502', 'مستنية ردنا', null),
  ('00000000-0000-4000-8000-000000271c03', 'customers', 'whatsapp', 'wa83', '01099271503', 'مستنية ردنا', null),
  ('00000000-0000-4000-8000-000000271c04', 'team', 'whatsapp', 'wa84', '01099271504', 'مستنية ردنا', null),
  ('00000000-0000-4000-8000-000000271c05', 'comments', 'facebook', 'messenger', 'post271:user271', 'مستنية ردنا', null),
  ('00000000-0000-4000-8000-000000271c06', 'customers', 'whatsapp', 'wa81', '01099271506', 'اتحلت', '00000000-0000-4000-8000-000000271a02');

insert into public.cs_messages (id, conversation_id, kind, text, author, external_id, delivery, meta, created_at) values
  -- c01 (QR, connected)
  ('00000000-0000-4000-8000-000000271e01', '00000000-0000-4000-8000-000000271c01', 'in', 'رسالة عميل للتجربة', null, 'T271IN01', null, '{}', now() - interval '3 hours'),
  ('00000000-0000-4000-8000-000000271e02', '00000000-0000-4000-8000-000000271c01', 'note', 'ملاحظة داخلية للتجربة', '00000000-0000-4000-8000-000000271a02', null, null, '{}', now() - interval '3 hours'),
  ('00000000-0000-4000-8000-000000271e03', '00000000-0000-4000-8000-000000271c01', 'event', 'حدث للتجربة', '00000000-0000-4000-8000-000000271a02', null, null, '{}', now() - interval '3 hours'),
  ('00000000-0000-4000-8000-000000271e04', '00000000-0000-4000-8000-000000271c01', 'out', 'رد اتبعت للتجربة', '00000000-0000-4000-8000-000000271a02', 'T271OUT04', 'delivered', '{}', now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000271e05', '00000000-0000-4000-8000-000000271c01', 'out', 'رد قديم للتجربة', '00000000-0000-4000-8000-000000271a02', 'T271OUT05', 'read', '{}', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000271e06', '00000000-0000-4000-8000-000000271c01', 'out', 'رد فشل للتجربة', '00000000-0000-4000-8000-000000271a02', null, 'failed', '{"error":"send_failed"}', now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000271e07', '00000000-0000-4000-8000-000000271c01', 'out', 'رد أيام Meta للتجربة', '00000000-0000-4000-8000-000000271a02', 'wamid.T271OUT07', 'read', '{}', now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000271e08', '00000000-0000-4000-8000-000000271c01', 'out', 'رد مستني الجسر', '00000000-0000-4000-8000-000000271a02', null, 'queued', '{}', now() - interval '10 seconds'),
  ('00000000-0000-4000-8000-000000271e09', '00000000-0000-4000-8000-000000271c01', 'out', 'رد الجسر خده', '00000000-0000-4000-8000-000000271a02', null, 'queued', '{}', now() - interval '20 seconds'),
  ('00000000-0000-4000-8000-000000271e10', '00000000-0000-4000-8000-000000271c01', 'auto', 'رسالة تلقائية للتجربة', null, 'T271AUTO10', 'sent', '{"auto":true}', now() - interval '1 hour'),
  -- an incoming picture with its HD copy, and a row that merely names that picture
  ('00000000-0000-4000-8000-000000271e11', '00000000-0000-4000-8000-000000271c01', 'in', '[صورة]', null, 'T271IN11', null,
   '{"kind":"image","media_path":"inbound/00000000-0000-4000-8000-000000271e11.jpg","hd_path":"inbound/00000000-0000-4000-8000-000000271e11.hd.jpg","hd_mime":"image/jpeg"}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e12', '00000000-0000-4000-8000-000000271c01', 'in', '[ملف]', null, 'T271IN12', null,
   '{"kind":"document","media_path":"inbound/00000000-0000-4000-8000-000000271e13.jpg"}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e13', '00000000-0000-4000-8000-000000271c01', 'in', '[صورة]', null, 'T271IN13', null,
   '{"kind":"image","media_path":"inbound/00000000-0000-4000-8000-000000271e13.jpg"}', now() - interval '1 hour'),
  -- a member's attachment in his own folder (on two rows), one in a foreign folder, and a forged hd_path
  ('00000000-0000-4000-8000-000000271e14', '00000000-0000-4000-8000-000000271c01', 'out', '📎 ملف', '00000000-0000-4000-8000-000000271a02', null, 'failed',
   '{"media":{"path":"00000000-0000-4000-8000-000000271a02/ab12cd34-file.pdf","type":"application/pdf"}}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e15', '00000000-0000-4000-8000-000000271c01', 'out', '📎 نفس الملف', '00000000-0000-4000-8000-000000271a02', null, 'failed',
   '{"media":{"path":"00000000-0000-4000-8000-000000271a02/ab12cd34-file.pdf","type":"application/pdf"}}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e16', '00000000-0000-4000-8000-000000271c01', 'out', '📎 ملف حد تاني', '00000000-0000-4000-8000-000000271a02', null, 'failed',
   '{"media":{"path":"00000000-0000-4000-8000-000000271a03/zz99-other.pdf"},"hd_path":"inbound/00000000-0000-4000-8000-000000271e13.jpg","media_path":"inbound/00000000-0000-4000-8000-000000271e13.jpg"}', now() - interval '1 hour'),
  -- c02 (QR, not connected), c03 (Meta), c04 (the team's), c05 (comments), c06 (a closed thread, not the «mine» member's)
  ('00000000-0000-4000-8000-000000271e21', '00000000-0000-4000-8000-000000271c02', 'out', 'رد على رقم فاصل', '00000000-0000-4000-8000-000000271a02', 'T271OUT21', 'sent', '{}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e31', '00000000-0000-4000-8000-000000271c03', 'out', 'رد على رقم Meta', '00000000-0000-4000-8000-000000271a02', 'wamid.T271OUT31', 'sent', '{}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e32', '00000000-0000-4000-8000-000000271c03', 'out', 'رد لسه بيتبعت على Meta', '00000000-0000-4000-8000-000000271a02', null, 'queued', '{}', now() - interval '5 seconds'),
  ('00000000-0000-4000-8000-000000271e33', '00000000-0000-4000-8000-000000271c03', 'out', 'رد واقف من بدري على Meta', '00000000-0000-4000-8000-000000271a02', null, 'queued', '{}', now() - interval '30 minutes'),
  ('00000000-0000-4000-8000-000000271e41', '00000000-0000-4000-8000-000000271c04', 'in', 'رسالة عضو للتجربة', null, 'T271IN41', null, '{}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e51', '00000000-0000-4000-8000-000000271c05', 'in', 'تعليق للتجربة', null, 'T271CM51', null, '{}', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000271e61', '00000000-0000-4000-8000-000000271c06', 'in', 'رسالة في محادثة حد تاني', null, 'T271IN61', null, '{}', now() - interval '1 hour');
update public.cs_messages set claimed_at = now() - interval '30 seconds' where id = '00000000-0000-4000-8000-000000271e09';

-- ---- no cs.manage: nothing is deleted
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000271a03","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e02']::uuid[], 'system'); raise exception 'case no cs.manage deletes nothing failed';
  exception when insufficient_privilege then null; end;
  -- the server's own are not a member's to call
  begin perform public.cs_messages_gone(array['00000000-0000-4000-8000-000000271e02']::uuid[]); raise exception 'case gone is the server''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_message_own_files('00000000-0000-4000-8000-000000271e11', 'in', null, '{}'::jsonb); raise exception 'case own files is the server''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_media_trash(5); raise exception 'case the clean-up names are the server''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_media_expired_done(array['inbound/x.jpg']); raise exception 'case the clean-up end is the server''s failed';
  exception when insufficient_privilege then null; end;
  if public.cs_revoke_hours() <> 48 then raise exception 'case the window is two days failed'; end if;
  begin perform public.cs_messages_revoked(array['00000000-0000-4000-8000-000000271e13']::uuid[]); raise exception 'case the person''s own delete is the server''s to write failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_threads_nudge(array['00000000-0000-4000-8000-000000271c01']::uuid[]); raise exception 'case the nudge is the server''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_messages_revoke_failed(array['00000000-0000-4000-8000-000000271e04']::uuid[], 'x'); raise exception 'case the end of a request is the server''s failed';
  exception when insufficient_privilege then null; end;
  if not exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e02' and kind = 'note') then raise exception 'case the note is still there failed'; end if;
end $$;
reset role;

-- ---- a manager who sees his own conversations only: c01 is his, c06 is not
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000271a04","role":"authenticated"}', true);
do $$
declare j jsonb;
begin
  if not public.cs_media_visible('inbound/00000000-0000-4000-8000-000000271e11.jpg') then raise exception 'case his thread''s file is his to read failed'; end if;
  -- a member's own row never carries the server's marks: no ask of its own, no «the customer deleted it», no trash
  insert into public.cs_messages (id, conversation_id, kind, text, revoke_state, revoke_at, meta) values
    ('00000000-0000-4000-8000-000000271e90', '00000000-0000-4000-8000-000000271c01', 'note', 'ملاحظة بعلامات مش بتاعتها', 'queued', now(),
     '{"revoke":"queued","revoke_at":"2026-01-01T00:00:00Z","revoke_error":"x","revoked":"them","revoked_at":"2026-01-01T00:00:00Z","trash":["inbound/00000000-0000-4000-8000-000000271e13.jpg"],"tpl":"يفضل"}');
  if not exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e90' and revoke_state is null and revoke_at is null and meta = '{"tpl":"يفضل"}'::jsonb) then
    raise exception 'case a member''s row carries none of the server''s marks failed';
  end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e61', '00000000-0000-4000-8000-000000271e02']::uuid[], 'system');
  if j->'gone' <> '["00000000-0000-4000-8000-000000271e02"]'::jsonb or j->'refused' <> '[{"id":"00000000-0000-4000-8000-000000271e61","why":"missing"}]'::jsonb then
    raise exception 'case another member''s thread is not his failed: %', j;
  end if;
  if exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e02') then raise exception 'case his note is gone failed'; end if;
end $$;
reset role;
do $$
begin
  -- a note no platform knows, with no file: the row itself went; the other thread's message stayed
  if exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e02') then raise exception 'case a note is deleted outright failed'; end if;
  if not exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e61' and kind = 'in') then raise exception 'case the other thread is untouched failed'; end if;
end $$;

-- ---- the customer-service manager (cs.view F, cs.manage F)
do $$ begin perform set_config('t271.stamp', (select updated_at::text from public.cs_conversations where id = '00000000-0000-4000-8000-000000271c01'), true);
  perform set_config('t271.unread', (select unread::text from public.cs_conversations where id = '00000000-0000-4000-8000-000000271c01'), true); end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000271a02","role":"authenticated"}', true);
do $$
declare j jsonb; n integer;
begin
  -- what is asked wrongly is refused whole
  begin perform public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e01']::uuid[], 'phone'); raise exception 'case a scope that is none failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_messages_delete('{}'::uuid[], 'system'); raise exception 'case no ids failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_messages_delete((select array_agg(gen_random_uuid()) from generate_series(1, 51)), 'system'); raise exception 'case more than 50 failed';
  exception when invalid_parameter_value then null; end;

  -- an event, a comment, the team's thread, a message that is not there: «missing»
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e03', '00000000-0000-4000-8000-000000271e51', '00000000-0000-4000-8000-000000271e41', '00000000-0000-4000-8000-0000002710ff']::uuid[], 'system');
  if jsonb_array_length(j->'gone') <> 0 or jsonb_array_length(j->'refused') <> 4
     or exists (select 1 from jsonb_array_elements(j->'refused') x where x->>'why' <> 'missing') then raise exception 'case what is not his to delete is missing failed: %', j; end if;

  -- on its way out: the bridge took it a moment ago / a Meta number's reply written a moment ago — in both scopes
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e09', '00000000-0000-4000-8000-000000271e32']::uuid[], 'system');
  if jsonb_array_length(j->'gone') <> 0 or (select count(*) from jsonb_array_elements(j->'refused') x where x->>'why' = 'sending') <> 2 then raise exception 'case a message on its way is kept failed: %', j; end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e09']::uuid[], 'everyone');
  if j->'refused'->0->>'why' <> 'sending' then raise exception 'case on its way, for everyone failed: %', j; end if;

  -- a reply the bridge has not taken (a QR number) and a reply stuck for long (a Meta number): cancelled — the rows are deleted
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e08', '00000000-0000-4000-8000-000000271e33']::uuid[], 'system');
  if jsonb_array_length(j->'gone') <> 2 or jsonb_array_length(j->'refused') <> 0 then raise exception 'case a waiting reply is cancelled failed: %', j; end if;

  -- «system»: the customer's message, a sent reply, an automatic message
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e01', '00000000-0000-4000-8000-000000271e06', '00000000-0000-4000-8000-000000271e10']::uuid[], 'system');
  if jsonb_array_length(j->'gone') <> 3 or jsonb_array_length(j->'queued') <> 0 or jsonb_array_length(j->'refused') <> 0 then raise exception 'case deleted from the system failed: %', j; end if;
  -- gone for the member: not one of them is read again, by its id or in its thread
  select count(*) into n from public.cs_messages where id in ('00000000-0000-4000-8000-000000271e01', '00000000-0000-4000-8000-000000271e06', '00000000-0000-4000-8000-000000271e10', '00000000-0000-4000-8000-000000271e08', '00000000-0000-4000-8000-000000271e33');
  if n <> 0 then raise exception 'case a deleted message is not read again failed: %', n; end if;
  if exists (select 1 from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000271c01' and kind = 'gone') then raise exception 'case a trace is nobody''s to read failed'; end if;
  -- the same message again is «missing»
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e01']::uuid[], 'system');
  if j->'refused'->0->>'why' <> 'missing' then raise exception 'case deleted twice failed: %', j; end if;

  -- «everyone»: each case says why
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e13']::uuid[], 'everyone');
  if j->'refused'->0->>'why' <> 'not_ours' then raise exception 'case the customer''s message is not ours to revoke failed: %', j; end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e31', '00000000-0000-4000-8000-000000271e07']::uuid[], 'everyone');
  if (select count(*) from jsonb_array_elements(j->'refused') x where x->>'why' = 'channel') <> 2 then raise exception 'case a Meta number / a Meta-days message failed: %', j; end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e14']::uuid[], 'everyone');
  if j->'refused'->0->>'why' <> 'not_sent' then raise exception 'case a reply that never went failed: %', j; end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e05']::uuid[], 'everyone');
  if j->'refused'->0->>'why' <> 'late' then raise exception 'case past the window failed: %', j; end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e21']::uuid[], 'everyone');
  if j->'refused'->0->>'why' <> 'offline' then raise exception 'case a number that is not connected failed: %', j; end if;
  -- our own, sent, on a connected QR number, inside the window: asked — the message stays where it is till the bridge answers
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e04']::uuid[], 'everyone');
  if j->'queued' <> '["00000000-0000-4000-8000-000000271e04"]'::jsonb or jsonb_array_length(j->'refused') <> 0 or jsonb_array_length(j->'gone') <> 0 then raise exception 'case a revoke is asked failed: %', j; end if;
  if not exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e04' and kind = 'out' and revoke_state = 'queued' and revoke_at is not null and text = 'رد اتبعت للتجربة'
                   and meta->>'revoke' = 'queued' and (meta->>'revoke_at') is not null) then
    raise exception 'case the request sits on the row (and in its meta, where the pages read it) failed';
  end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e04']::uuid[], 'everyone');
  if j->'refused'->0->>'why' <> 'pending' then raise exception 'case asked already failed: %', j; end if;
end $$;
reset role;

do $$
declare r record; n integer;
begin
  -- the traces: a row its platform knows keeps its id and nothing else; a row no platform knows is deleted
  select kind, text, author, delivery, meta, revoke_state into r from public.cs_messages where id = '00000000-0000-4000-8000-000000271e01';
  if r.kind <> 'gone' or r.text <> '—' or r.author is not null or r.delivery is not null or r.meta <> '{}'::jsonb then raise exception 'case the trace is wiped failed: %', r; end if;
  select kind, text, meta into r from public.cs_messages where id = '00000000-0000-4000-8000-000000271e10';
  if r.kind <> 'gone' or r.text <> '—' or r.meta <> '{}'::jsonb then raise exception 'case an automatic message''s trace failed: %', r; end if;
  select count(*) into n from public.cs_messages where id in ('00000000-0000-4000-8000-000000271e06', '00000000-0000-4000-8000-000000271e08', '00000000-0000-4000-8000-000000271e33');
  if n <> 0 then raise exception 'case rows no platform knows are deleted failed: %', n; end if;
  -- the same platform id never comes back as a new message
  begin
    insert into public.cs_messages (conversation_id, kind, text, external_id) values ('00000000-0000-4000-8000-000000271c01', 'in', 'نفس الرسالة تاني', 'T271IN01');
    raise exception 'case the trace keeps the message from coming back failed';
  exception when unique_violation then null; end;
  -- the thread: its stamp moved by a hair for each deletion and each request (never to now()), its status and its unread as they were
  select status, unread, updated_at into r from public.cs_conversations where id = '00000000-0000-4000-8000-000000271c01';
  if r.status <> 'مستنية ردنا' or r.unread::text <> current_setting('t271.unread') then raise exception 'case the thread stays as it is failed: %', r; end if;
  if r.updated_at <> current_setting('t271.stamp')::timestamptz + interval '3 milliseconds' then -- two deletions and one request
    raise exception 'case the stamp moves by a hair failed: % (was %)', r.updated_at, current_setting('t271.stamp');
  end if;
  -- the log: who, where, how many — never a word of a message
  select count(*) into n from public.activity_log where action = 'cs.message.delete' and actor = '00000000-0000-4000-8000-000000271a02';
  if n <> 3 then raise exception 'case the deletions are logged failed: %', n; end if;
  if exists (select 1 from public.activity_log where action = 'cs.message.delete' and (new_value::text like '%تجربة%' or new_value::text like '%رد %')) then raise exception 'case no text in the log failed'; end if;
  if not exists (select 1 from public.activity_log where action = 'cs.message.delete' and entity = 'cs_conversation' and entity_id = '00000000-0000-4000-8000-000000271c01' and new_value = to_jsonb('system · 3'::text)) then
    raise exception 'case the log line failed';
  end if;
  -- a request the bridge never answered may be asked again after the wait
  update public.cs_messages set revoke_at = now() - interval '21 minutes' where id = '00000000-0000-4000-8000-000000271e04';
  -- the bridge is poked for a revoke as for a message (0225)
  if not exists (select 1 from pg_trigger where tgrelid = 'public.cs_messages'::regclass and tgname = 'cs_messages_wa_poke_revoke' and not tgisinternal) then raise exception 'case the revoke pokes the bridge failed'; end if;
end $$;

-- ---- the admin: the team's thread is his; a request left unanswered is asked again
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000271a01","role":"authenticated"}', true);
do $$
declare j jsonb;
begin
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e41']::uuid[], 'system');
  if j->'gone' <> '["00000000-0000-4000-8000-000000271e41"]'::jsonb then raise exception 'case the admin deletes in the team''s thread failed: %', j; end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e04']::uuid[], 'everyone');
  if j->'queued' <> '["00000000-0000-4000-8000-000000271e04"]'::jsonb then raise exception 'case asked again after the wait failed: %', j; end if;
end $$;
reset role;

-- ---- the bridge could not: the request ends «failed» with a code (never words), the message stays, and it may be asked again
set local role service_role;
do $$
declare n integer; r record; t timestamptz;
begin
  select updated_at into t from public.cs_conversations where id = '00000000-0000-4000-8000-000000271c01';
  n := public.cs_messages_revoke_failed(array['00000000-0000-4000-8000-000000271e04', '00000000-0000-4000-8000-000000271e05']::uuid[], 'time out! <b>');
  select kind, text, revoke_state, meta into r from public.cs_messages where id = '00000000-0000-4000-8000-000000271e04';
  if n <> 1 or r.kind <> 'out' or r.text <> 'رد اتبعت للتجربة' or r.revoke_state <> 'failed' or r.meta->>'revoke_error' <> 'timeoutb' or r.meta->>'revoke' <> 'failed' then raise exception 'case a request that failed failed: % %', n, r; end if;
  if (select revoke_state from public.cs_messages where id = '00000000-0000-4000-8000-000000271e05') is not null then raise exception 'case a row that was not asked is untouched failed'; end if;
  if (select updated_at from public.cs_conversations where id = '00000000-0000-4000-8000-000000271c01') <> t + interval '1 millisecond' then raise exception 'case the failure moves the stamp by a hair failed'; end if;
  if public.cs_messages_revoke_failed(array['00000000-0000-4000-8000-000000271e04']::uuid[], null) <> 0 then raise exception 'case failed twice failed'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000271a02","role":"authenticated"}', true);
do $$
declare j jsonb;
begin
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e04']::uuid[], 'everyone');
  if j->'queued' <> '["00000000-0000-4000-8000-000000271e04"]'::jsonb then raise exception 'case a failed request is asked again failed: %', j; end if;
  if exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e04' and (meta ? 'revoke_error' or meta->>'revoke' <> 'queued')) then raise exception 'case the old reason leaves with the new request failed'; end if;
end $$;
reset role;

-- ---- the server: the end of a revoke, a delete done on the phone, the files
set local role service_role;
do $$
declare n integer; m jsonb; f text[]; t timestamptz;
begin
  -- a message's own files only
  f := public.cs_message_own_files('00000000-0000-4000-8000-000000271e11', 'in', null,
    '{"media_path":"inbound/00000000-0000-4000-8000-000000271e11.jpg","hd_path":"inbound/00000000-0000-4000-8000-000000271e11.hd.jpg"}'::jsonb);
  if cardinality(f) <> 2 then raise exception 'case an incoming message''s two files failed: %', f; end if;
  f := public.cs_message_own_files('00000000-0000-4000-8000-000000271e12', 'in', null, '{"media_path":"inbound/00000000-0000-4000-8000-000000271e13.jpg"}'::jsonb);
  if cardinality(f) <> 0 then raise exception 'case another message''s file is not its own failed: %', f; end if;
  f := public.cs_message_own_files('00000000-0000-4000-8000-000000271e16', 'out', '00000000-0000-4000-8000-000000271a02',
    '{"media":{"path":"00000000-0000-4000-8000-000000271a03/zz99-other.pdf"},"hd_path":"inbound/00000000-0000-4000-8000-000000271e13.jpg"}'::jsonb);
  if cardinality(f) <> 0 then raise exception 'case a foreign folder / a forged path is not its own failed: %', f; end if;
  f := public.cs_message_own_files('00000000-0000-4000-8000-000000271e14', 'out', '00000000-0000-4000-8000-000000271a02',
    '{"media":{"path":"00000000-0000-4000-8000-000000271a02/../00000000-0000-4000-8000-000000271a03/x.pdf"}}'::jsonb);
  if cardinality(f) <> 0 then raise exception 'case a path that climbs is not its own failed: %', f; end if;

  -- the person deleted his own message for everyone: it stays, marked — never one of ours, never twice
  select updated_at into t from public.cs_conversations where id = '00000000-0000-4000-8000-000000271c01';
  n := public.cs_messages_revoked(array['00000000-0000-4000-8000-000000271e13', '00000000-0000-4000-8000-000000271e05', '00000000-0000-4000-8000-000000271e03']::uuid[]);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e13' and kind = 'in' and text = '[صورة]';
  if n <> 1 or m->>'revoked' <> 'them' or (m->>'revoked_at') is null or m->>'media_path' is null then raise exception 'case the person''s own delete is a mark failed: % %', n, m; end if;
  if exists (select 1 from public.cs_messages where id in ('00000000-0000-4000-8000-000000271e05', '00000000-0000-4000-8000-000000271e03') and meta ? 'revoked') then raise exception 'case only his own message is marked failed'; end if;
  if (select updated_at from public.cs_conversations where id = '00000000-0000-4000-8000-000000271c01') <> t + interval '1 millisecond' then raise exception 'case the mark moves the stamp by a hair failed'; end if;
  if public.cs_messages_revoked(array['00000000-0000-4000-8000-000000271e13']::uuid[]) <> 0 then raise exception 'case marked once failed'; end if;

  -- the revoke went through (cs-wa): the message is gone here too
  if (select revoke_state from public.cs_messages where id = '00000000-0000-4000-8000-000000271e04') is distinct from 'queued' then raise exception 'case asked again after it failed failed'; end if;
  n := public.cs_messages_gone(array['00000000-0000-4000-8000-000000271e04']::uuid[]);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e04' and kind = 'gone' and revoke_state is null and revoke_at is null;
  if n <> 1 or m <> '{}'::jsonb then raise exception 'case the end of a revoke failed: % %', n, m; end if;
  -- the picture with its HD copy: both named on the trace; the row that merely named another's file, and the forged one: nothing
  n := public.cs_messages_gone(array['00000000-0000-4000-8000-000000271e11', '00000000-0000-4000-8000-000000271e12', '00000000-0000-4000-8000-000000271e16']::uuid[]);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e11';
  if n <> 3 or jsonb_array_length(m->'trash') <> 2 or not (m->'trash' @> '["inbound/00000000-0000-4000-8000-000000271e11.jpg","inbound/00000000-0000-4000-8000-000000271e11.hd.jpg"]'::jsonb) then
    raise exception 'case the picture''s files go to the trash failed: % %', n, m;
  end if;
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e12';
  if m <> '{}'::jsonb then raise exception 'case a named file is no trash failed: %', m; end if;
  if exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e16') then raise exception 'case the forged row leaves nothing failed'; end if;
  -- the same attachment on two rows: it stays while one still shows it, and goes with the last
  n := public.cs_messages_gone(array['00000000-0000-4000-8000-000000271e14']::uuid[]);
  if exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e14') then raise exception 'case a shared attachment stays failed'; end if;
  n := public.cs_messages_gone(array['00000000-0000-4000-8000-000000271e15']::uuid[]);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e15' and kind = 'gone';
  if m->'trash' <> '["00000000-0000-4000-8000-000000271a02/ab12cd34-file.pdf"]'::jsonb then raise exception 'case the last row takes the attachment failed: %', m; end if;
  -- a second time, an id that is not there, an event: nothing
  if public.cs_messages_gone(array['00000000-0000-4000-8000-000000271e15', '00000000-0000-4000-8000-0000002710ff', '00000000-0000-4000-8000-000000271e03']::uuid[]) <> 0 then raise exception 'case nothing twice failed'; end if;
  if public.cs_messages_gone(null) <> 0 or public.cs_messages_gone('{}'::uuid[]) <> 0 then raise exception 'case no ids failed'; end if;
  if not exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e03' and kind = 'event') then raise exception 'case an event is never touched failed'; end if;

  -- the clean-up's end: the trace lets go of what was removed; one with nothing left to remember goes; 0234's part as it was
  n := public.cs_media_expired_done(array['inbound/00000000-0000-4000-8000-000000271e11.hd.jpg', '00000000-0000-4000-8000-000000271a02/ab12cd34-file.pdf', 'inbound/00000000-0000-4000-8000-000000271e13.jpg']);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e11';
  if m->'trash' <> '["inbound/00000000-0000-4000-8000-000000271e11.jpg"]'::jsonb then raise exception 'case the trace lets go of one file failed: %', m; end if;
  if exists (select 1 from public.cs_messages where id = '00000000-0000-4000-8000-000000271e15') then raise exception 'case a trace with nothing left goes failed'; end if;
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e13';
  if n <> 1 or m ? 'media_path' or (m->>'media_gone') is distinct from 'true' then raise exception 'case a live message lets go of its file as before failed: % %', n, m; end if;
  n := public.cs_media_expired_done(array['inbound/00000000-0000-4000-8000-000000271e11.jpg']);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-000000271e11' and kind = 'gone';
  if m <> '{}'::jsonb then raise exception 'case a trace its platform knows stays, empty failed: %', m; end if;
end $$;
reset role;

-- ---- a deleted message's file is not read by its message any more (a member who sees his own conversations only)
update public.cs_messages set kind = 'in', text = '[صورة]', meta = '{"media_path":"inbound/00000000-0000-4000-8000-000000271e11.jpg"}' where id = '00000000-0000-4000-8000-000000271e11';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000271a04","role":"authenticated"}', true);
do $$
declare j jsonb;
begin
  if not public.cs_media_visible('inbound/00000000-0000-4000-8000-000000271e11.jpg') then raise exception 'case the file is read while its message is there failed'; end if;
  j := public.cs_messages_delete(array['00000000-0000-4000-8000-000000271e11']::uuid[], 'system');
  if jsonb_array_length(j->'gone') <> 1 then raise exception 'case his own thread''s picture is deleted failed: %', j; end if;
  if public.cs_media_visible('inbound/00000000-0000-4000-8000-000000271e11.jpg') then raise exception 'case a deleted message''s file is not read failed'; end if;
end $$;
reset role;

-- ---- the names the clean-up takes for the deleted messages: their traces' files, whatever their age — and 0234's list stays the
-- incoming files past their days (a plain local Postgres only — on Supabase the bucket is the real one, and nothing of it is touched)
do $$
declare names text[];
begin
  if to_regclass('storage.objects') is null then
    create schema storage;
    create table storage.objects (bucket_id text, name text, created_at timestamptz default now());
    insert into storage.objects (bucket_id, name, created_at) values
      ('cs-media', 'inbound/00000000-0000-4000-8000-000000271e11.jpg', now() - interval '1 hour'),      -- a trace's file, fresh
      ('cs-media', 'inbound/00000000-0000-4000-8000-000000271e13.jpg', now() - interval '5 days'),      -- past its days
      ('cs-media', 'inbound/00000000-0000-4000-8000-000000271e61.jpg', now() - interval '1 day'),       -- fresh, its message is there
      ('cs-media', '00000000-0000-4000-8000-000000271a02/keep-me.pdf', now() - interval '30 days'),     -- a member's own file: never by age
      ('other', 'inbound/00000000-0000-4000-8000-000000271e11.jpg', now() - interval '9 days');         -- another bucket
    names := public.cs_media_trash(10);
    if names <> array['inbound/00000000-0000-4000-8000-000000271e11.jpg'] then raise exception 'case the traces'' files failed: %', names; end if;
    names := public.cs_media_expired(10);
    if names <> array['inbound/00000000-0000-4000-8000-000000271e13.jpg'] then raise exception 'case 0234''s list is as it was failed: %', names; end if;
    -- a member's attachment a deleted message left is named too; one that no trace names never is
    update public.cs_messages set meta = '{"trash":["00000000-0000-4000-8000-000000271a02/gone-file.pdf","inbound/00000000-0000-4000-8000-000000271e11.jpg"]}' where id = '00000000-0000-4000-8000-000000271e11';
    insert into storage.objects (bucket_id, name, created_at) values ('cs-media', '00000000-0000-4000-8000-000000271a02/gone-file.pdf', now() - interval '2 hours');
    names := public.cs_media_trash(10);
    if names <> array['00000000-0000-4000-8000-000000271a02/gone-file.pdf', 'inbound/00000000-0000-4000-8000-000000271e11.jpg'] then raise exception 'case the oldest first failed: %', names; end if;
    if public.cs_media_trash(1) <> array['00000000-0000-4000-8000-000000271a02/gone-file.pdf'] then raise exception 'case the limit failed'; end if;
  end if;
end $$;

do $$ begin raise notice 'rls_cs_message_delete: ok'; end $$;
rollback;
