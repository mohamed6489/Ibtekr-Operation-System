-- Safwat 14 Dec («امسحلي بقي الفيديوهات و الصور اللي اتعملت من الداتا بيز و سيب اللي بيتعملهم generate دلوقتي»):
-- a one-time purge of the campaign files the server generated (gen- / edit- / end- / vid- in bucket «marketing»), leaving
-- the campaigns being worked on now (touched in the last 24 hours or with a running video job) and any file a post names.
-- SQL may not delete a stored object, so the names go in media_purge_once and the 48-hour clean-up in notify removes them
-- through the Storage API: cleanup_plan hands them over as one more «chats» entry under an id no chat has, so data_cleanup
-- deletes no row for it. A name whose file is gone drops out of the plan by itself; the clean-up runs at the next tick.
-- The campaigns keep their text — a removed picture shows the page's empty frame. Nothing on Facebook / Instagram is touched.

create table if not exists public.media_purge_once (name text primary key);
alter table public.media_purge_once enable row level security;
revoke all on public.media_purge_once from public, anon, authenticated;
grant select, insert, delete on public.media_purge_once to service_role;

-- Once only: the names are chosen the first time this file runs («the campaigns being worked on now» is that moment's answer).
-- Applied again it would queue whatever is 24 hours old by then, so the first run leaves a mark in sync_state and a later one
-- chooses nothing. (0257 in the files: it was applied on the live project as «0253_media_purge_once» on 14 Dec — the numbers
-- 0253 to 0255 went to other changes the same day — and the mark was written there by hand right after.)
do $$
begin
  if exists (select 1 from public.sync_state where key = 'media_purge_once') then return; end if;
  -- a database without Supabase's storage (the local test database) holds no file to choose — and no mark to leave
  if to_regclass('storage.objects') is null then return; end if;
  insert into public.media_purge_once (name)
  select o.name from storage.objects o
   where o.bucket_id = 'marketing' and o.name ~ '^[0-9a-f-]{36}/(gen|edit|end|vid)-'
     and split_part(o.name, '/', 1) not in (select id::text from public.mkt_campaigns where updated_at > now() - interval '24 hours')
     and split_part(o.name, '/', 1) not in (select campaign_id::text from public.mkt_video_jobs where status = 'running' and campaign_id is not null)
     and not exists (select 1 from public.mkt_posts p where o.name = any (p.images))
  on conflict do nothing;
  -- run the clean-up at the next notify tick instead of 48 hours after the last one
  update public.sync_state set value = coalesce(value, '{}'::jsonb) || jsonb_build_object('more', true) where key = 'cleanup';
  insert into public.sync_state (key, value) values ('media_purge_once', jsonb_build_object('at', now())) on conflict (key) do nothing;
end $$;

create or replace function public.cleanup_plan(p_limit int default 500)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_lim int := greatest(1, least(coalesce(p_limit, 500), 2000));
        v_studio jsonb; v_images jsonb; v_jobs jsonb; v_chats jsonb; v_purge jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'files', coalesce((select jsonb_agg(o.name) from storage.objects o
           where o.bucket_id = 'studio' and o.name like b.id::text || '/%'), '[]'::jsonb))), '[]'::jsonb)
    into v_studio
    from (select id from public.studio_batches where archived_at is not null and archived_at < now() - interval '30 days' order by archived_at limit v_lim) b;
  select coalesce(jsonb_agg(o.name), '[]'::jsonb) into v_images
    from (select name from storage.objects where bucket_id = 'ai-images' and created_at < now() - interval '30 days' order by created_at limit v_lim) o;
  select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'file',
           case when j.path is null or j.path = '' then null
                when exists (select 1 from public.mkt_campaigns c where position(j.path in c.state::text) > 0) then null
                when exists (select 1 from public.mkt_posts p where position(j.path in p.images::text) > 0) then null
                else j.path end)), '[]'::jsonb)
    into v_jobs
    from (select id, path from public.mkt_video_jobs where status in ('done', 'failed') and updated_at < now() - interval '30 days' order by updated_at limit v_lim) j;
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'files', coalesce((select jsonb_agg(o.name) from storage.objects o
           where o.bucket_id = 'marketing' and o.name like 'agents/' || c.member_id::text || '/' || c.id::text || '/%'), '[]'::jsonb))), '[]'::jsonb)
    into v_chats
    from (select id, member_id from public.mkt_agent_chats where deleted_at is not null and deleted_at < now() - interval '1 day' order by deleted_at limit v_lim) c;
  -- the one-time purge (0257): the names still stored, under an id no chat has
  select jsonb_agg(m.name) into v_purge
    from (select p.name from public.media_purge_once p
           where exists (select 1 from storage.objects o where o.bucket_id = 'marketing' and o.name = p.name)
           order by p.name limit v_lim) m;
  if v_purge is not null then
    v_chats := v_chats || jsonb_build_array(jsonb_build_object('id', '00000000-0000-0000-0000-000000000000', 'files', v_purge));
  end if;
  return jsonb_build_object('studio', v_studio, 'images', v_images, 'jobs', v_jobs, 'chats', v_chats);
end $$;
revoke execute on function public.cleanup_plan(int) from public, anon, authenticated;
grant execute on function public.cleanup_plan(int) to service_role;

