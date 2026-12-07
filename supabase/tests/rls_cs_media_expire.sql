-- RLS tests for 0234_cs_media_expire (Safwat 7 Dec — the chats' incoming files go after 3 days): cs_media_expired_done lets a message
-- go of the file that went — the first file (media_path + media_id, media_gone set), its HD copy (hd_path + hd_mime), or both — and
-- of nothing else: never another message's path, never a row that is not «in», never a name of another shape; the message and its
-- text stay. cs_media_expired / cs_media_expired_done are the server's only. One transaction rolled back; prints NOTICE
-- 'rls_cs_media_expire: ok'. Live-safe (only the rows made here).

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000234a1', 'me-admin.dev@ibtekr.local', '01000234a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000234a1', 'أدمن الملفات', 'me-admin.dev@ibtekr.local', '01000234a01', 'admin', 'active');
insert into public.cs_conversations (id, seg, platform, channel, status) values
  ('00000000-0000-4000-8000-0000000234c1', 'customers', 'whatsapp', 'wa1', 'مستنية ردنا');
insert into public.cs_messages (id, conversation_id, kind, text, meta) values
  -- the first file and its HD copy
  ('00000000-0000-4000-8000-0000000234b1', '00000000-0000-4000-8000-0000000234c1', 'in', '[صورة]',
   '{"kind":"image","mime":"image/jpeg","media_path":"inbound/00000000-0000-4000-8000-0000000234b1.jpg","hd_path":"inbound/00000000-0000-4000-8000-0000000234b1.hd.jpg","hd_mime":"image/jpeg"}'),
  -- a Meta number's file (fetched once): its media_id goes with it, so it is not fetched again
  ('00000000-0000-4000-8000-0000000234b2', '00000000-0000-4000-8000-0000000234c1', 'in', '[رسالة صوتية]',
   '{"kind":"audio","mime":"audio/ogg","media_id":"998877665544","media_path":"inbound/00000000-0000-4000-8000-0000000234b2.ogg"}'),
  -- a message whose file stays
  ('00000000-0000-4000-8000-0000000234b3', '00000000-0000-4000-8000-0000000234c1', 'in', '[صورة]',
   '{"kind":"image","mime":"image/jpeg","media_path":"inbound/00000000-0000-4000-8000-0000000234b3.jpg"}'),
  -- a row that names another message's file: never cleared by that file's going
  ('00000000-0000-4000-8000-0000000234b4', '00000000-0000-4000-8000-0000000234c1', 'in', '[ملف]',
   '{"kind":"document","media_path":"inbound/00000000-0000-4000-8000-0000000234b3.jpg"}');

set local role service_role;
do $$
declare n integer; m jsonb;
begin
  if public.cs_media_keep_days() <> 3 then raise exception 'case 3 days failed'; end if;
  if public.cs_media_expired(10) is null then raise exception 'case the names are a list failed'; end if;
  -- the HD copy alone went: the first file stays as it was
  n := public.cs_media_expired_done(array['inbound/00000000-0000-4000-8000-0000000234b1.hd.jpg']);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-0000000234b1';
  if n <> 1 or m ? 'hd_path' or m ? 'hd_mime' or m->>'media_path' is null or m ? 'media_gone' then raise exception 'case the HD copy alone failed: % %', n, m; end if;
  -- the first file went (and a Meta file with it); names of another shape and of no message count for nothing
  n := public.cs_media_expired_done(array[
    'inbound/00000000-0000-4000-8000-0000000234b1.jpg', 'inbound/00000000-0000-4000-8000-0000000234b2.ogg',
    '00000000-0000-4000-8000-0000000234a1/mine.png', 'inbound/not-a-message.jpg', 'inbound/00000000-0000-4000-8000-0000000234ff.jpg']);
  if n <> 2 then raise exception 'case two messages cleared failed: %', n; end if;
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-0000000234b1';
  if m ? 'media_path' or m->>'media_gone' <> 'true' or m->>'kind' <> 'image' then raise exception 'case the first file failed: %', m; end if;
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-0000000234b2';
  if m ? 'media_path' or m ? 'media_id' or m->>'media_gone' <> 'true' then raise exception 'case the Meta file failed: %', m; end if;
  if (select text from public.cs_messages where id = '00000000-0000-4000-8000-0000000234b2') <> '[رسالة صوتية]' then raise exception 'case the message stays failed'; end if;
  -- the others are as they were
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-0000000234b3';
  if m->>'media_path' is null or m ? 'media_gone' then raise exception 'case a file that stays failed: %', m; end if;
  -- b3's file went: b3 is cleared — b4, which only names it, is not
  n := public.cs_media_expired_done(array['inbound/00000000-0000-4000-8000-0000000234b3.jpg']);
  select meta into m from public.cs_messages where id = '00000000-0000-4000-8000-0000000234b4';
  if n <> 1 or m->>'media_path' is null or m ? 'media_gone' then raise exception 'case another message''s path failed: % %', n, m; end if;
  if public.cs_media_expired_done('{}') <> 0 or public.cs_media_expired_done(null) <> 0 then raise exception 'case nothing handed failed'; end if;
end $$;

-- a member (even the admin) calls neither
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000234a1","role":"authenticated","aal":"aal2"}', true);
do $$
begin
  begin perform public.cs_media_expired(10); raise exception 'case a member lists the names failed'; exception when insufficient_privilege then null; end;
  begin perform public.cs_media_expired_done(array['inbound/00000000-0000-4000-8000-0000000234b3.jpg']); raise exception 'case a member clears failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_cs_media_expire: ok'; end $$;
rollback;
