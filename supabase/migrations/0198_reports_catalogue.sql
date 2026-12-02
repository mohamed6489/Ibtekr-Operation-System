-- 0198 — Safwat 2 Dec (docs/superpowers/plans/2026-12-02-reports-catalogue.md): «شيل تقييم العملاء من التقارير و التنبيهات».
--
-- The alerts' catalogue no longer holds «الرسايل › تقييم العملاء» (messages.ratings — «تقييم عميل واطي»): the page lists no rule on
-- it and the engine runs none (IBNotifCatalog.GONE / standing — the code works before this migration). The rules saved on it are
-- deleted here — the bell's rows they wrote leave the bell at once (hidden by the trigger notif_rules_tidy_delete — 0164, never
-- deleted: their read marks stay); a rule that only carries it as one
-- of its extra elements (conds, 0162) loses that element and keeps the rest.
-- The members' new states of «أعضاء الفريق › تحديث» (member_add · member_delete · member_edit · member_suspend · member_activate) need
-- nothing here: the engine keeps its own log of them in sync_state («team_snapshot» / «team_changes»). Re-runnable.

delete from public.notif_rules where element = 'messages' and type = 'ratings';

update public.notif_rules r
   set conds = coalesce((select jsonb_agg(x) from jsonb_array_elements(r.conds) x where not (x ->> 'element' = 'messages' and x ->> 'type' = 'ratings')), '[]'::jsonb)
 where jsonb_typeof(r.conds) = 'array'
   and exists (select 1 from jsonb_array_elements(r.conds) x where x ->> 'element' = 'messages' and x ->> 'type' = 'ratings');
