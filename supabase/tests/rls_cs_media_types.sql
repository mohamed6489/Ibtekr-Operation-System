-- Tests for 0228_cs_media_types (Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها» —
-- docs/superpowers/plans/2026-12-06-wa-incoming-media.md): the private bucket cs-media takes the voice notes and the videos too —
-- still private, still 10 MB, and nothing that could run in a page (no HTML, no SVG, no script).
-- Depends on 0001 … 0228. NOTICE 'rls_cs_media_types: ok' only if every case passed. Live-safe: reads only.

do $$
declare t text[];
begin
  if to_regclass('storage.buckets') is not null then
    select allowed_mime_types into t from storage.buckets where id = 'cs-media' and public = false and file_size_limit = 10485760;
    if t is null then raise exception 'case the bucket stays private and 10 MB failed'; end if;
    if not (t @> array['audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'video/mp4']) then raise exception 'case voice notes and video failed: %', t; end if;
    if not (t @> array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']) then raise exception 'case what it took before failed: %', t; end if;
    if exists (select 1 from unnest(t) x where x ~* 'html|svg|xml|javascript|octet') then raise exception 'case nothing that runs in a page failed: %', t; end if;
  end if;
  raise notice 'rls_cs_media_types: ok';
end $$;
