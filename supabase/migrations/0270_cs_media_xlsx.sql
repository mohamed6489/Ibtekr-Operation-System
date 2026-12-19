-- 0270_cs_media_xlsx — a report shared from the system goes into the chat (Safwat 19 Dec «لما ادوس مشاركة يفتحلي بواب المحادثة بتاع
-- الرقم اللي ببعتلوا و لو اخترت بيدي اف او اكسيل يرفعها لوحدوا في المحادثة»; docs/superpowers/plans/2026-12-19-share-chat.md).
-- The member's report file (PDF or Excel) is uploaded to their own folder of the private bucket cs-media (the policies of 0064 —
-- cs.reply, «<uid>/…») and a link to it, signed for seven days, waits in the chat's box. PDF was there; the Excel file joins it.
-- The same 10 MB, the same policies, still private. Re-runnable.

do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$update storage.buckets
               set allowed_mime_types = '{image/png,image/jpeg,image/webp,image/gif,application/pdf,audio/ogg,audio/mpeg,audio/mp4,audio/aac,audio/amr,video/mp4,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet}'
               where id = 'cs-media'$s$;
  end if;
end
$storage$;
