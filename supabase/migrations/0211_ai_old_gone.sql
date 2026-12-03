-- 0211 — Safwat 3 Dec («امسحها» — docs/superpowers/plans/2026-12-02-ai-alerts-2.md decision 5): the assistants' alerts his two drawings
-- do not hold come out. «الذكاء الاصطناعي» in the alerts = «معلومات» and «تحديث» only; the first division's types — each built-in
-- assistant's own (its team's daily summary «ملخص الفريق اليومي», the work late at its team «الشغل المتأخر عند الفريق», its own rules
-- «قواعد المساعد»), the designer's «بناء حملة» and «باقي المساعدين» — are no types any more: the page lists no rule on them and the
-- engine runs none (IBNotifCatalog.OLD_AI / GONE / standing — the code works before this migration). Here (notif_ai_old_gone()):
--   * the rules saved on them are deleted — by their moved ids (notif_rule_moved: a rule still on an id that moved, like the designer's
--     «آخر التريندات», reads as «معلومات» and is not one of them); the bell's rows they wrote leave the bell at once (hidden by the trigger
--     notif_rules_tidy_delete — 0164, never deleted: their read marks stay);
--   * a rule that only carries one as an extra element (conds — 0162) loses that element and keeps the rest;
--   * a sub-section those rules were in that is left with no rule goes too (the bell = the settings: an empty tab otherwise) — on the
--     live project «التشغيل الذكي» … «المحتوى الذكي» and «باقي المساعدين»; «المدير العام» and «الديزاينر الذكي» keep their «تحديث» /
--     «معلومات» rules and stay.
-- The assistants' notes (ai_agent_notes) are not touched: «معلومات» still reads the media buyer's and the developer's, and «تحديث» the
-- general manager's. Re-runnable: notif_ai_old_gone() → how many rules, extra elements and sub-sections went (0 the second time).

create or replace function public.notif_ai_old_gone() returns int
language plpgsql security definer set search_path = public as $$
declare
  -- IBNotifCatalog.OLD_AI (app/js/pages/notif-catalog.js = supabase/functions/_shared/notif-catalog.js)
  v_old constant text[] := array['designer', 'manager', 'stock', 'cs', 'makers', 'accountant', 'hr', 'content', 'any'];
  v_subs uuid[]; n int := 0; k int;
begin
  -- the sub-sections the old rules sit in (to see which are left empty)
  select coalesce(array_agg(distinct r.section_id), '{}'::uuid[]) into v_subs from public.notif_rules r
   where (public.notif_rule_moved(r.element, r.type, r.state))[1] = 'ai' and (public.notif_rule_moved(r.element, r.type, r.state))[2] = any (v_old);
  -- an extra element on an old type leaves its rule; the rule keeps the rest
  update public.notif_rules r
     set conds = coalesce((select jsonb_agg(c order by o) from jsonb_array_elements(r.conds) with ordinality as x(c, o)
                            where not ((public.notif_rule_moved(c ->> 'element', c ->> 'type', c ->> 'state'))[1] = 'ai'
                                       and (public.notif_rule_moved(c ->> 'element', c ->> 'type', c ->> 'state'))[2] = any (v_old))), '[]'::jsonb)
   where jsonb_typeof(r.conds) = 'array'
     and exists (select 1 from jsonb_array_elements(r.conds) c
                  where (public.notif_rule_moved(c ->> 'element', c ->> 'type', c ->> 'state'))[1] = 'ai'
                    and (public.notif_rule_moved(c ->> 'element', c ->> 'type', c ->> 'state'))[2] = any (v_old));
  get diagnostics k = row_count; n := n + k;
  -- the rules on an old type (their alerts leave the bell — notif_rules_tidy_delete)
  delete from public.notif_rules r
   where (public.notif_rule_moved(r.element, r.type, r.state))[1] = 'ai' and (public.notif_rule_moved(r.element, r.type, r.state))[2] = any (v_old);
  get diagnostics k = row_count; n := n + k;
  -- their sub-sections left with no rule (never a main section)
  delete from public.notif_sections d
   where d.id = any (v_subs) and d.parent_id is not null
     and not exists (select 1 from public.notif_rules u where u.section_id = d.id);
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke execute on function public.notif_ai_old_gone() from public, anon, authenticated;
grant execute on function public.notif_ai_old_gone() to service_role;

select public.notif_ai_old_gone();
