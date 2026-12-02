-- 0200 — Safwat 2 Dec («خليه عند الديزاينر» — docs/superpowers/plans/2026-12-02-ai-alerts.md, the question on «آخر التريندات»):
-- the alert «آخر التريندات» is the designer's alone.
--
-- 0175 (28 Nov) had put a second rule on it for the media buyer's team, beside the designer's (0157); on his drawing of 1 Dec the
-- state is one, the designer's (0197 moved both rules to «الذكاء الاصطناعي › معلومات › آخر التريندات»), and the media buyer's rule
-- was left running until he said. Now it goes:
--   * a rule on the trends that serves the media buyer's team only (his role, with or without the admin's) is deleted — the bell's
--     rows it wrote leave the bell at once (hidden by the trigger notif_rules_tidy_delete — 0164; never deleted);
--   * a rule on the trends that serves other teams too keeps them and loses the media buyer's role alone;
--   * a rule still saved on the first division's id (ai › buyer › trends — none after 0197) is the media buyer's by its own type.
-- The designer's rule, the media buyer's other alerts (his campaigns, the competitors' ads, the pixel) and a rule that only carries
-- the trends as one of its extra elements (conds — 0162) are untouched. The trends themselves, the designer's tab and what either
-- assistant answers about them in his chat are as they were. Re-runnable; nothing here reads the activity log.

delete from public.notif_rules
 where element = 'ai' and type = 'buyer' and state = 'trends';

delete from public.notif_rules
 where element = 'ai' and type = 'info' and state = 'trends'
   and 'media_buyer' = any (roles)
   and roles <@ array['admin', 'media_buyer']::text[];

update public.notif_rules
   set roles = array_remove(roles, 'media_buyer')
 where element = 'ai' and type in ('info', 'designer') and state = 'trends'
   and 'media_buyer' = any (roles);
