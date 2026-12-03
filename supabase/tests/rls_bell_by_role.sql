-- Tests for 0163 (the bell by role — Safwat 24 Nov), 0166 («طلبات الفريق» a tab inside «الفريق») and 0167 (the assistants' alerts in the
-- assistants only — Safwat 25 Nov): «الفريق» holds the requests' two rules in one sub-section «طلبات الفريق» after its own tabs and no main
-- section «طلبات الفريق» is left, the ads / design / code sub-sections back under «مساعدين الذكاء الاصطناعي» (0211: no «باقي المساعدين» — the
-- old types are gone) and no «التسويق» left, no «ai» rule outside the assistants, no alert of a catalogue state written after its rule stood without that rule
-- (0210 — the kinds left out on purpose and the alerts from before their rule stay rule-less, out of the bell); each role's sub-sections
-- in their order.
-- Depends on 0001 … 0211 (0210: «الصلاحيات» under «الفريق»; 0211: the assistants' old sub-sections gone). One transaction, rolled back; NOTICE 'rls_bell_by_role: ok' only if every case passed.
begin;
do $$
declare team uuid; req uuid; mkt uuid;
begin
  if exists (select 1 from public.notif_sections where parent_id is null and name = 'طلبات الفريق') then raise exception 'case no main section «طلبات الفريق» failed'; end if;
  select id into team from public.notif_sections where parent_id is null and name = 'الفريق';
  select id into req from public.notif_sections where parent_id = team and name = 'طلبات الفريق';
  if req is null then raise exception 'case «الفريق › طلبات الفريق» failed'; end if;
  if (select array_agg(name order by sort) from public.notif_sections where parent_id = team) is distinct from array['الحضور والانصراف', 'التقييم', 'طلبات الفريق', 'الصلاحيات'] then raise exception 'case «الفريق» tabs in order failed'; end if;
  if (select array_agg(r.state order by r.sort) from public.notif_rules r where r.section_id = req and r.element = 'tickets') is distinct from array['new', 'late'] then raise exception 'case both requests rules under it failed'; end if;
  if exists (select 1 from public.notif_sections s join public.notif_sections m on m.id = s.parent_id where m.name = 'الفريق' and s.name = 'الطلبات') then raise exception 'case «الفريق › الطلبات» (0157) gone failed'; end if;
  if exists (select 1 from public.notif_sections where parent_id is null and name = 'التسويق') then raise exception 'case no main section «التسويق» failed'; end if;
  select id into mkt from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  -- (0202: on their assistants' names — «الإعلانات» → «الميديا باير الذكي» …)
  if (select array_agg(name order by sort) from public.notif_sections where parent_id = mkt and name in ('الميديا باير الذكي', 'الديزاينر الذكي', 'المبرمج الذكي')) is distinct from array['الميديا باير الذكي', 'الديزاينر الذكي', 'المبرمج الذكي'] then raise exception 'case the ads / design / code sub-sections under the assistants failed'; end if;
  if exists (select 1 from public.notif_sections where parent_id = mkt and name = 'باقي المساعدين') then raise exception 'case 0211 no «باقي المساعدين» failed'; end if;
  if exists (select 1 from public.notif_rules r join public.notif_sections s on s.id = r.section_id where r.element = 'ai' and s.parent_id <> mkt) then raise exception 'case no «ai» rule outside the assistants failed'; end if;
  -- (0210: an alert of a catalogue state takes its working rule as it is written — so none of them, written after that rule stood
  -- unchanged, is left without one. A kind the catalogue leaves out stays rule-less on purpose — a request's / an overtime's own
  -- alert, the smart reports (report:smart) — and so do the alerts written before their rule existed; the bell never shows either.)
  if exists (select 1 from public.alerts a, lateral (select public.alerts_rule_of(a.kind, a.entity_id) as k) m
    where a.rule_id is null and (a.hide_at is null or a.hide_at > now()) and m.k is not null
      and exists (select 1 from public.notif_rules u where u.element = m.k[1] and u.type = m.k[2] and u.state = m.k[3] and u.active
        and greatest(u.created_at, coalesce(u.updated_at, u.created_at)) < a.at)) then raise exception 'case no rule-less alert showing failed'; end if;
  if (select array_agg(s.name order by s.sort) from public.notif_sections s join public.notif_sections m on m.id = s.parent_id where m.parent_id is null and m.name = 'خدمة العملاء') is distinct from array['غير مؤكدة', 'في انتظار الرد', 'أوردر متأخر', 'تقييم واطي'] then raise exception 'case the CS order failed'; end if;
  if (select name from public.notif_sections where parent_id is null order by sort limit 1) is distinct from 'خدمة العملاء' then raise exception 'case the main order failed'; end if;
  raise notice 'rls_bell_by_role: ok';
end $$;
rollback;
