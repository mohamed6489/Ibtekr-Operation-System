-- Tests for 0303_cs_messages_read_join (usage plan decision 28, 24 Dec): cs_messages_select reads «the conversation is one I can
-- read» — a join on cs_conversations under its own policy — instead of cs_conv_visible on every row, and who reads what is the same:
--   * the admin every thread's messages, the team's included; cs.view F every thread but the team's; cs.view P the threads assigned
--     to him only; N none; a deleted message's trace (kind «gone») nobody's (0272);
--   * for every member the messages he reads = the ones cs_conv_visible gives him (the old rule), message for message;
--   * the rule has no per-row function any more, and the insert keeps cs_conv_visible (one row a write): a member writes on a thread
--     he reads, gets his row back, and is refused one he doesn't.
-- Depends on 0001 … 0303. One transaction, rolled back; NOTICE 'rls_cs_messages_join: ok' only if every case passed. Live-safe:
-- made-up members, conversations and messages.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000303a01', 'msgj-adm.dev@ibtekr.local', '0100303a01'),
  ('00000000-0000-4000-8000-000000303a02', 'msgj-f.dev@ibtekr.local', '0100303a02'),
  ('00000000-0000-4000-8000-000000303a03', 'msgj-p.dev@ibtekr.local', '0100303a03'),
  ('00000000-0000-4000-8000-000000303a04', 'msgj-n.dev@ibtekr.local', '0100303a04');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000303a01', 'أدمن الرسايل', 'msgj-adm.dev@ibtekr.local', '01099303001', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000303a02', 'خدمة عملاء كاملة', 'msgj-f.dev@ibtekr.local', '01099303002', 'cs', 'active', '{}'),
  ('00000000-0000-4000-8000-000000303a03', 'خدمة عملاء محادثاتي', 'msgj-p.dev@ibtekr.local', '01099303003', 'cs', 'active', '{"cs.view":"P"}'),
  ('00000000-0000-4000-8000-000000303a04', 'من غير رسايل', 'msgj-n.dev@ibtekr.local', '01099303004', 'cs', 'active', '{"cs.view":"N"}');
insert into public.cs_channels (id, name, audience, kind) values ('wa93', 'رقم فريق تجربة الرسايل', 'team', 'meta');
insert into public.cs_conversations (id, seg, platform, channel, assignee, external_id, status) values
  ('00000000-0000-4000-8000-000000303d01', 'customers', 'messenger', 'messenger', '00000000-0000-4000-8000-000000303a03', null, 'مستنية ردنا'),
  ('00000000-0000-4000-8000-000000303d02', 'customers', 'messenger', 'messenger', null, null, 'جديدة'),
  ('00000000-0000-4000-8000-000000303d03', 'team', 'whatsapp', 'wa93', null, '01099303777', 'جديدة'),
  ('00000000-0000-4000-8000-000000303d04', 'comments', 'facebook', 'messenger', null, null, 'جديدة');
insert into public.cs_messages (id, conversation_id, kind, text, delivery, meta, created_at) values
  ('00000000-0000-4000-8000-000000303e01', '00000000-0000-4000-8000-000000303d01', 'in', 'سلام', null, '{}', now() - interval '5 minutes'),
  ('00000000-0000-4000-8000-000000303e02', '00000000-0000-4000-8000-000000303d01', 'out', 'أهلا', 'sent', '{}', now() - interval '4 minutes'),
  ('00000000-0000-4000-8000-000000303e03', '00000000-0000-4000-8000-000000303d01', 'gone', '—', null, '{}', now() - interval '3 minutes'),
  ('00000000-0000-4000-8000-000000303e04', '00000000-0000-4000-8000-000000303d02', 'in', 'عندي سؤال', null, '{}', now() - interval '2 minutes'),
  ('00000000-0000-4000-8000-000000303e05', '00000000-0000-4000-8000-000000303d02', 'note', 'ملاحظة داخلية', null, '{}', now() - interval '1 minute'),
  ('00000000-0000-4000-8000-000000303e06', '00000000-0000-4000-8000-000000303d03', 'auto', 'تنبيه للفريق', 'queued', '{"auto": true}', now()),
  ('00000000-0000-4000-8000-000000303e07', '00000000-0000-4000-8000-000000303d04', 'in', 'تعليق', null, '{}', now());

-- the rule itself: a join, no per-row function; the insert as before
do $$
declare q text; c text;
begin
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'cs_messages' and policyname = 'cs_messages_select' and cmd = 'SELECT';
  if q is null then raise exception 'case the read rule is there failed'; end if;
  if q ~ 'cs_conv_visible' then raise exception 'case the read rule calls no per-row function failed: %', q; end if;
  if q !~ 'cs_conversations' or q !~ 'EXISTS' then raise exception 'case the read rule joins the conversations failed: %', q; end if;
  if q !~ 'gone' then raise exception 'case the read rule keeps a trace hidden failed: %', q; end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'cs_messages' and cmd = 'SELECT') <> 1
    then raise exception 'case one read rule on the messages failed'; end if;
  select with_check into c from pg_policies where schemaname = 'public' and tablename = 'cs_messages' and policyname = 'cs_messages_insert';
  if c !~ 'cs_conv_visible' then raise exception 'case the insert keeps cs_conv_visible failed: %', c; end if;
end $$;

-- the messages each member reads, and the old rule's answer for the same member
create function pg_temp.seen() returns uuid[] language sql as $$
  select coalesce(array_agg(id order by id), '{}') from public.cs_messages where id::text like '00000000-0000-4000-8000-000000303e%' $$;
create function pg_temp.old_rule() returns uuid[] language sql as $$
  select coalesce(array_agg(m.id order by m.id), '{}')
  from (values
    ('00000000-0000-4000-8000-000000303e01'::uuid, '00000000-0000-4000-8000-000000303d01'::uuid, 'in'),
    ('00000000-0000-4000-8000-000000303e02', '00000000-0000-4000-8000-000000303d01', 'out'),
    ('00000000-0000-4000-8000-000000303e03', '00000000-0000-4000-8000-000000303d01', 'gone'),
    ('00000000-0000-4000-8000-000000303e04', '00000000-0000-4000-8000-000000303d02', 'in'),
    ('00000000-0000-4000-8000-000000303e05', '00000000-0000-4000-8000-000000303d02', 'note'),
    ('00000000-0000-4000-8000-000000303e06', '00000000-0000-4000-8000-000000303d03', 'auto'),
    ('00000000-0000-4000-8000-000000303e07', '00000000-0000-4000-8000-000000303d04', 'in')) as m(id, conv, kind)
  where m.kind <> 'gone' and public.cs_conv_visible(m.conv) $$;
create function pg_temp.ids(variadic t text[]) returns uuid[] language sql as $$
  select coalesce(array_agg(('00000000-0000-4000-8000-000000303e' || x)::uuid order by ('00000000-0000-4000-8000-000000303e' || x)::uuid), '{}') from unnest(t) x $$;
grant execute on function pg_temp.seen(), pg_temp.old_rule(), pg_temp.ids(text[]) to authenticated;

set local role authenticated;

-- the admin: every thread, the team's included — never a trace
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000303a01","role":"authenticated"}', true);
do $$ begin
  if pg_temp.seen() <> pg_temp.ids('01', '02', '04', '05', '06', '07') then raise exception 'case the admin reads every thread but a trace failed: %', pg_temp.seen(); end if;
  if pg_temp.seen() <> pg_temp.old_rule() then raise exception 'case the admin: the same as the old rule failed'; end if;
end $$;

-- cs.view F: every thread but the team's
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000303a02","role":"authenticated"}', true);
do $$ declare r uuid;
begin
  if public.has_perm('cs.view') <> 'F' then raise exception 'case the setup: cs.view F failed'; end if;
  if pg_temp.seen() <> pg_temp.ids('01', '02', '04', '05', '07') then raise exception 'case cs.view F reads every thread but the team''s failed: %', pg_temp.seen(); end if;
  if pg_temp.seen() <> pg_temp.old_rule() then raise exception 'case cs.view F: the same as the old rule failed'; end if;
  -- the light reload's shape: a few threads by id, by time
  if (select array_agg(id order by created_at, id) from public.cs_messages
      where conversation_id = any (array['00000000-0000-4000-8000-000000303d02', '00000000-0000-4000-8000-000000303d03']::uuid[]))
     <> pg_temp.ids('04', '05') then raise exception 'case cs.view F: threads by id read the visible ones only failed'; end if;
  -- a note on a thread he reads comes back to him; the team's thread refuses it
  insert into public.cs_messages (conversation_id, kind, text) values ('00000000-0000-4000-8000-000000303d02', 'note', 'ملاحظة تانية') returning id into r;
  if r is null or not exists (select 1 from public.cs_messages where id = r) then raise exception 'case cs.view F gets his own note back failed'; end if;
  begin
    insert into public.cs_messages (conversation_id, kind, text) values ('00000000-0000-4000-8000-000000303d03', 'note', 'x');
    raise exception 'case cs.view F writes no note on the team''s thread failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- cs.view P: his assigned thread only
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000303a03","role":"authenticated"}', true);
do $$ begin
  if public.has_perm('cs.view') <> 'P' then raise exception 'case the setup: cs.view P failed'; end if;
  if pg_temp.seen() <> pg_temp.ids('01', '02') then raise exception 'case cs.view P reads his assigned thread only failed: %', pg_temp.seen(); end if;
  if pg_temp.seen() <> pg_temp.old_rule() then raise exception 'case cs.view P: the same as the old rule failed'; end if;
  begin
    insert into public.cs_messages (conversation_id, kind, text) values ('00000000-0000-4000-8000-000000303d02', 'note', 'x');
    raise exception 'case cs.view P writes nothing on a thread not his failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- cs.view N: nothing
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000303a04","role":"authenticated"}', true);
do $$ begin
  if public.has_perm('cs.view') <> 'N' then raise exception 'case the setup: cs.view N failed'; end if;
  if pg_temp.seen() <> '{}' then raise exception 'case cs.view N reads no message failed: %', pg_temp.seen(); end if;
  if pg_temp.seen() <> pg_temp.old_rule() then raise exception 'case cs.view N: the same as the old rule failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_cs_messages_join: ok'; end $$;

rollback;
