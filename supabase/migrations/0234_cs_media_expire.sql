-- 0234_cs_media_expire — the files that come in on the chats go after 3 days (Safwat 7 Dec: «ايه الافضل بالنسبة لمساحتي اخلي الصور
-- تتمسح بعد اد ايه» → «3 ايام»). docs/superpowers/plans/2026-12-07-cs-media-expire.md.
--
-- What goes: the objects of the bucket «cs-media» under inbound/ (a customer's / a maker's / a member's picture, voice note, video,
-- sticker or file — a QR number's from the bridge, a Meta number's after its first fetch — and the HD copy beside it) older than
-- cs_media_keep_days() days. The message itself stays, with its text («[صورة]») and meta.media_gone = true; its media_path / hd_path
-- (and media_id — a Meta file is not fetched again) leave its meta. What a member attached to a reply (<uid>/…) is not touched.
--
-- How: Supabase refuses a delete on storage.objects from SQL, so — as 0132's clean-up — the notify tick (once an hour,
-- _shared/cleanup.js) asks cs_media_expired() for the names, removes them through the Storage API and hands the removed ones to
-- cs_media_expired_done(), which clears the messages. Both are the server's only. An object whose message is gone (a row deleted, a
-- number's threads cleared — 0227) goes the same way. No table, no column.

create or replace function public.cs_media_keep_days() returns integer
  language sql immutable set search_path = public as $$ select 3 $$;
revoke execute on function public.cs_media_keep_days() from public, anon;
grant execute on function public.cs_media_keep_days() to authenticated, service_role;

-- the names to remove: the oldest first, the incoming files only, by their own shape (inbound/<message id>[.hd].<ext>)
create or replace function public.cs_media_expired(p_limit integer default 200) returns text[]
  language plpgsql stable security definer set search_path = public as $$
declare v_out text[] := '{}'; v_lim integer := greatest(1, least(coalesce(p_limit, 200), 1000));
begin
  if to_regclass('storage.objects') is null then return v_out; end if;
  execute $q$
    select coalesce(array_agg(o.name), '{}') from (
      select name from storage.objects
       where bucket_id = 'cs-media' and name ~ '^inbound/[0-9a-f-]{36}(\.hd)?\.[a-z0-9]{1,5}$'
         and created_at < now() - make_interval(days => $1)
       order by created_at limit $2) o $q$
    into v_out using public.cs_media_keep_days(), v_lim;
  return coalesce(v_out, '{}');
end $$;
revoke execute on function public.cs_media_expired(integer) from public, anon, authenticated;
grant execute on function public.cs_media_expired(integer) to service_role;

-- after the Storage API removed them: each message lets go of the file that went (the first file, its HD copy, or both) — one
-- statement, so the pages are told once. Returns the messages cleared.
create or replace function public.cs_media_expired_done(p_names text[]) returns integer
  language plpgsql security definer set search_path = public as $$
declare v_n integer := 0;
begin
  if p_names is null or cardinality(p_names) = 0 then return 0; end if;
  with gone as (
    select n as name, split_part(split_part(n, '/', 2), '.', 1)::uuid as id
      from unnest(p_names) n where n ~ '^inbound/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.hd)?\.[a-z0-9]{1,5}$'),
  per as (
    select m.id,
           bool_or(g.name = m.meta->>'media_path') as first_gone,
           bool_or(g.name = m.meta->>'hd_path') as hd_gone
      from public.cs_messages m join gone g on g.id = m.id
     where m.kind = 'in' and (g.name = m.meta->>'media_path' or g.name = m.meta->>'hd_path')
     group by m.id),
  upd as (
    update public.cs_messages m
       set meta = (case when p.hd_gone then m.meta - 'hd_path' - 'hd_mime' else m.meta end)
                  - (case when p.first_gone then array['media_path', 'media_id'] else array[]::text[] end)
                  || (case when p.first_gone then jsonb_build_object('media_gone', true) else '{}'::jsonb end)
      from per p where m.id = p.id
    returning 1)
  select count(*) into v_n from upd;
  return v_n;
end $$;
revoke execute on function public.cs_media_expired_done(text[]) from public, anon, authenticated;
grant execute on function public.cs_media_expired_done(text[]) to service_role;
