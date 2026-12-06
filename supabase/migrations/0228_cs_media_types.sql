-- 0228_cs_media_types — a voice note or a video somebody sent is kept too (Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها»;
-- docs/superpowers/plans/2026-12-06-wa-incoming-media.md).
-- The private bucket cs-media (0064) took images and PDF only, so a customer's voice note fetched from Meta (cs-whatsapp media_url)
-- was refused by Storage itself, and the files the QR bridge now hands over (cs-wa «media») would be too. The same bucket, the same
-- 10 MB, the same policies — a few types more: the voice notes WhatsApp sends (OGG / Opus), the audio files (MP3, M4A, AAC, AMR — the
-- last two as Meta names them) and MP4 video. Who reads what does not change (cs_media_visible). Re-runnable.

do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$update storage.buckets
               set allowed_mime_types = '{image/png,image/jpeg,image/webp,image/gif,application/pdf,audio/ogg,audio/mpeg,audio/mp4,audio/aac,audio/amr,video/mp4}'
               where id = 'cs-media'$s$;
  end if;
end
$storage$;
