-- Tests for 0176 (customer service's comments: the last 30 days only — Safwat 29 Nov): cs_comments_expire deletes every row of a
-- comments thread older than 30 days, the threads left with no customer comment (not one opened this very minute), the posts no thread
-- is on (seen more than a day ago), and never a customers / vendors conversation; cs_comments_drop deletes the comments gone from
-- Facebook, the replies under them, and a thread left without its customer — a thread with another comment of its customer stays;
-- members can call neither.
-- Depends on 0001 … 0176. One transaction, rolled back; NOTICE 'rls_cs_comments_30d: ok' only if every case passed.
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000176a01', 'cmt-adm.dev@ibtekr.local', '0100176a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000176a01', 'أدمن التعليقات', 'cmt-adm.dev@ibtekr.local', '0100176a01', 'admin', 'active');
insert into public.cs_conversations (id, seg, platform, channel, external_id, handle, status, created_at) values
  -- an old thread: its only comment 40 days old → goes whole (with our reply and a note)
  ('00000000-0000-4000-8000-000000176c01', 'comments', 'facebook', 'messenger', '111_1:42', 'قديم', 'مستنية العميل', now() - interval '40 days'),
  -- a mixed thread: a 40-day comment and a 2-day one → the old row goes, the thread stays
  ('00000000-0000-4000-8000-000000176c02', 'comments', 'facebook', 'messenger', '111_2:43', 'نص نص', 'مستنية ردنا', now() - interval '40 days'),
  -- a fresh thread → untouched
  ('00000000-0000-4000-8000-000000176c03', 'comments', 'instagram', 'instagram', '1801:77', 'جديد', 'جديدة', now() - interval '1 day'),
  -- a customers conversation 60 days old → never touched by the comments' expiry
  ('00000000-0000-4000-8000-000000176c04', 'customers', 'messenger', 'messenger', '900', 'عميل', 'اتحلت', now() - interval '60 days'),
  -- an empty comments thread opened this minute (its first comment on the way) → waits
  ('00000000-0000-4000-8000-000000176c05', 'comments', 'facebook', 'messenger', '111_3:44', 'لسه', 'جديدة', now()),
  -- the drop: a thread with two comments of its customer, and one with a single comment + the page's reply under it
  ('00000000-0000-4000-8000-000000176c06', 'comments', 'facebook', 'messenger', '111_4:45', 'اتنين', 'مستنية ردنا', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000176c07', 'comments', 'facebook', 'messenger', '111_4:46', 'واحد', 'مستنية العميل', now() - interval '3 days');
insert into public.cs_messages (conversation_id, kind, text, author, external_id, delivery, meta, created_at) values
  ('00000000-0000-4000-8000-000000176c01', 'in', 'بكام؟', null, '1_10', null, '{"comment_id":"1_10","post_id":"111_1","parent_id":"111_1"}', now() - interval '40 days'),
  ('00000000-0000-4000-8000-000000176c01', 'out', 'أهلا', '00000000-0000-4000-8000-000000176a01', '1_11', 'sent', '{"reply_to_comment":"1_10"}', now() - interval '39 days'),
  ('00000000-0000-4000-8000-000000176c01', 'note', 'ملاحظة', '00000000-0000-4000-8000-000000176a01', null, null, '{}', now() - interval '39 days'),
  ('00000000-0000-4000-8000-000000176c02', 'in', 'قديم', null, '2_10', null, '{"comment_id":"2_10","post_id":"111_2"}', now() - interval '40 days'),
  ('00000000-0000-4000-8000-000000176c02', 'in', 'جديد', null, '2_11', null, '{"comment_id":"2_11","post_id":"111_2"}', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000176c03', 'in', 'حلو', null, '1801_1', null, '{"comment_id":"1801_1","post_id":"1801"}', now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000176c04', 'in', 'رسالة قديمة', null, 'm.900', null, '{}', now() - interval '60 days'),
  ('00000000-0000-4000-8000-000000176c06', 'in', 'أول', null, '4_10', null, '{"comment_id":"4_10","post_id":"111_4"}', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000176c06', 'in', 'تاني', null, '4_11', null, '{"comment_id":"4_11","post_id":"111_4"}', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000176c07', 'in', 'متاح؟', null, '4_20', null, '{"comment_id":"4_20","post_id":"111_4"}', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000176c07', 'out', 'متاح', null, '4_21', 'sent', '{"echo":true,"comment_id":"4_21","parent_id":"4_20"}', now() - interval '2 days');
insert into public.cs_posts (id, platform, caption, seen_at) values
  ('111_1', 'facebook', 'بوست قديم', now() - interval '40 days'),
  ('111_2', 'facebook', 'بوست عليه تعليق جديد', now() - interval '40 days'),
  ('111_9', 'facebook', 'بوست لسه متشاف', now());
do $$
declare r jsonb;
begin
  r := public.cs_comments_expire();
  if (r ->> 'messages')::int <> 4 then raise exception 'case the four old rows go failed (%)', r; end if;
  if exists (select 1 from public.cs_conversations where id = '00000000-0000-4000-8000-000000176c01') then raise exception 'case the old thread goes whole failed'; end if;
  if (select array_agg(external_id order by external_id) from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000176c02') is distinct from array['2_11']
    then raise exception 'case the mixed thread keeps its fresh comment failed'; end if;
  if not exists (select 1 from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000176c03') then raise exception 'case a fresh thread untouched failed'; end if;
  if not exists (select 1 from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000176c04') then raise exception 'case a customers conversation untouched failed'; end if;
  if not exists (select 1 from public.cs_conversations where id = '00000000-0000-4000-8000-000000176c05') then raise exception 'case a thread opened this minute waits failed'; end if;
  if (select array_agg(id order by id) from public.cs_posts) is distinct from array['111_2', '111_9'] then raise exception 'case only the post no thread is on goes failed'; end if;
  if (r ->> 'conversations')::int <> 1 or (r ->> 'posts')::int <> 1 then raise exception 'case the counts failed (%)', r; end if;
  -- the drop: the first comment of a two-comment thread → that row only; the single comment of the other → the thread with its reply
  r := public.cs_comments_drop(array['4_10', '4_20', 'not an id', null]);
  if (r ->> 'messages')::int <> 3 or (r ->> 'conversations')::int <> 1 then raise exception 'case the drop counts failed (%)', r; end if;
  if (select array_agg(external_id) from public.cs_messages where conversation_id = '00000000-0000-4000-8000-000000176c06') is distinct from array['4_11']
    then raise exception 'case a thread with another comment of its customer stays failed'; end if;
  if exists (select 1 from public.cs_conversations where id = '00000000-0000-4000-8000-000000176c07') then raise exception 'case a thread left without its customer goes failed'; end if;
  r := public.cs_comments_drop(array['9_99']);
  if (r ->> 'messages')::int <> 0 then raise exception 'case an unknown id drops nothing failed'; end if;
  r := public.cs_comments_drop(null);
  if (r ->> 'messages')::int <> 0 then raise exception 'case no ids drops nothing failed'; end if;
end $$;
-- a member can call neither
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000176a01","role":"authenticated"}';
do $$
begin
  begin perform public.cs_comments_expire(); raise exception 'case a member can''t expire failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_comments_drop(array['2_11']); raise exception 'case a member can''t drop failed';
  exception when insufficient_privilege then null; end;
  raise notice 'rls_cs_comments_30d: ok';
end $$;
rollback;
