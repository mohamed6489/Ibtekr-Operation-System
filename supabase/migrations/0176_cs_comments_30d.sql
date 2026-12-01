-- 0176 — customer service's comments: the last 30 days only (Safwat 29 Nov — «في التعليقات لخدمة العملاء محتاج التعليقات تبقي synced
-- دايما يبقي ظاهرلي اخر 30 يوم و التعليق اللي يعدي عليه 30 يوم يتشال من السيستم و من ال database و يفضل في الصفحة علي الفيس ميتمسحش»,
-- and «عايز اعمل ال bulk للكومنتات … او امسح مجموعة كومنتات» → «من الفيسبوك والسيستم»; docs/superpowers/plans/2026-11-29-cs-comments.md):
--   * cs_comments_drop(ids) — comments gone from Facebook / Instagram (a «remove» delivery, or the members' bulk delete once Graph
--     deleted them) leave the inbox: their rows, the replies under them (the page's or anyone's), and a comments conversation left
--     with no comment of its customer (its notes, events and our replies go with it);
--   * cs_comments_expire() — every comment row older than 30 days goes (its time is the comment's own, from Meta), then the same
--     empty conversations, then the posts no conversation points at any more; every 15 minutes (pg_cron). Facebook / Instagram are
--     never touched — the pull reads the same 30 days, so nothing comes back;
--   * the inbox's live line (0038 / 0039) fires on deletes too, so an open page drops what went.
-- Both functions service_role only (cs-channel calls the first; the cron the second). Every DELETE has its WHERE (0137). Re-runnable.

create or replace function public.cs_comments_drop(p_ids text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ids text[];
  convs uuid[];
  n_msgs int := 0;
  n_convs int := 0;
begin
  ids := array(select distinct x from unnest(coalesce(p_ids, '{}'::text[])) x where x ~ '^[0-9_]{1,80}$' limit 500);
  if coalesce(cardinality(ids), 0) = 0 then return jsonb_build_object('messages', 0, 'conversations', 0); end if;
  -- the comments conversations those comments live in
  select array_agg(distinct m.conversation_id) into convs
    from public.cs_messages m join public.cs_conversations c on c.id = m.conversation_id
   where c.seg = 'comments'
     and (m.external_id = any(ids) or (m.meta ->> 'parent_id') = any(ids) or (m.meta ->> 'reply_to_comment') = any(ids));
  if convs is null then return jsonb_build_object('messages', 0, 'conversations', 0); end if;
  -- the comments, and the replies under them (a deleted comment takes its replies on Facebook too)
  delete from public.cs_messages m
   where m.conversation_id = any(convs)
     and (m.external_id = any(ids) or (m.meta ->> 'parent_id') = any(ids) or (m.meta ->> 'reply_to_comment') = any(ids));
  get diagnostics n_msgs = row_count;
  -- a thread left with no comment of its customer goes whole (its messages by the cascade)
  delete from public.cs_conversations c
   where c.id = any(convs) and c.seg = 'comments'
     and not exists (select 1 from public.cs_messages m where m.conversation_id = c.id and m.kind = 'in');
  get diagnostics n_convs = row_count;
  return jsonb_build_object('messages', n_msgs, 'conversations', n_convs);
end $$;
revoke execute on function public.cs_comments_drop(text[]) from public, anon, authenticated;
grant execute on function public.cs_comments_drop(text[]) to service_role;

create or replace function public.cs_comments_expire() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cutoff constant timestamptz := now() - interval '30 days';
  n_msgs int := 0;
  n_convs int := 0;
  n_posts int := 0;
begin
  -- every row of a comments thread older than 30 days (a comment's row carries the comment's own time). Each delete runs only when it
  -- has rows: the inbox's live line fires per statement, and an empty one every 15 minutes would reload every open page for nothing
  if exists (select 1 from public.cs_messages m join public.cs_conversations c on c.id = m.conversation_id where c.seg = 'comments' and m.created_at < cutoff) then
    delete from public.cs_messages m
     using public.cs_conversations c
     where c.id = m.conversation_id and c.seg = 'comments' and m.created_at < cutoff;
    get diagnostics n_msgs = row_count;
  end if;
  -- a thread with no comment of its customer left goes whole; one opened this very minute (its first comment on the way) waits
  if exists (select 1 from public.cs_conversations c where c.seg = 'comments' and c.created_at < now() - interval '10 minutes'
               and not exists (select 1 from public.cs_messages m where m.conversation_id = c.id and m.kind = 'in')) then
    delete from public.cs_conversations c
     where c.seg = 'comments' and c.created_at < now() - interval '10 minutes'
       and not exists (select 1 from public.cs_messages m where m.conversation_id = c.id and m.kind = 'in');
    get diagnostics n_convs = row_count;
  end if;
  -- a post no thread is on any more (kept a day after it was last seen, the pull writes posts before their comments)
  delete from public.cs_posts p
   where coalesce(p.seen_at, now()) < now() - interval '1 day'
     and not exists (select 1 from public.cs_conversations c where c.seg = 'comments' and split_part(c.external_id, ':', 1) = p.id);
  get diagnostics n_posts = row_count;
  return jsonb_build_object('messages', n_msgs, 'conversations', n_convs, 'posts', n_posts);
end $$;
revoke execute on function public.cs_comments_expire() from public, anon, authenticated;
grant execute on function public.cs_comments_expire() to service_role;

-- the inbox's live line on deletes too (0038 / 0039 sent on insert and update only)
drop trigger if exists cs_messages_notify on public.cs_messages;
create trigger cs_messages_notify after insert or update or delete on public.cs_messages
  for each statement execute function public.cs_notify_inbox();
drop trigger if exists cs_conversations_notify on public.cs_conversations;
create trigger cs_conversations_notify after insert or update or delete on public.cs_conversations
  for each statement execute function public.cs_notify_inbox();

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice '0176_cs_comments_30d: pg_cron not installed — the 15-minute job skipped';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cs-comments-expire') then perform cron.unschedule('cs-comments-expire'); end if;
  perform cron.schedule('cs-comments-expire', '7,22,37,52 * * * *', $cron$ select public.cs_comments_expire() $cron$);
end $$;
