-- 0204 — «المبتكرين › الأوردرات الفرعية» (Safwat 2 Dec — his drawing: «ضيف في تنبيهات المبتكرين نوع التنبيه الاوردرات الفرعية و في الوضع
-- كل حالات الاوردرات الفرعية، و المؤكدة» and «شغل تنبيه متابعة المبتكرين للاوردرات المؤكده صح و شيل من نوع تنبيه حالة التصنيع "اوردرات
-- مؤكدة جديدة"»; docs/superpowers/plans/2026-12-02-maker-subs.md):
--   * the new type is the catalogue's (مؤكد جديد · قيد التنفيذ · كل حالات الأوردرات الفرعية) and the engine's (notify — order_events);
--     nothing to store for it here;
--   * «حالة التصنيع › أوردرات مؤكدة جديدة» (makers.making.confirmed) is gone from the catalogue: a rule saved on it moves to
--     «الأوردرات الفرعية › مؤكد جديد» (makers.subs.confirmed — the order confirmed, or a maker's product moved into «مؤكد»), its alerts
--     take the new kind first (0179's notif_rules_move), and a rule still on the old default name takes the new one.
-- Depends on 0203 (0202's notif_rule_moved holds every move before it). Re-runnable.

-- the moved id (= IBNotifCatalog.moved): 0202's + the confirmed orders
create or replace function public.notif_rule_moved(e text, t text, s text) returns text[]
language sql immutable set search_path = public as $$
  select case
    when e = 'tickets' and t = 'type' then array['tickets', 'update', s]
    when e = 'tickets' and t in ('leave', 'advance', 'rest', 'special', 'ot') and s = 'new' then array['tickets', 'kind', t]
    when e = 'tickets' and t in ('customer', 'vendor', 'leave', 'advance', 'rest', 'special', 'ot') then array['tickets', 'update', s]
    when e = 'team' and t = 'update' and s in ('req_leave', 'req_advance', 'req_rest', 'req_special', 'req_ot') then array['tickets', 'kind', substr(s, 5)]
    when e = 'ai' and t in ('designer', 'buyer') and s = 'trends' then array['ai', 'info', 'trends']
    when e = 'ai' and t = 'buyer' and s in ('campaigns', 'pixel') then array['ai', 'info', s]
    when e = 'ai' and t = 'dev' and s in ('wp', 'api', 'speed') then array['ai', 'info', s]
    when e = 'faults' and t = 'fault' then array['ai', 'info', 'faults']
    when e = 'storage' and t = 'space' then array['ai', 'info', 'storage']
    when e = 'ai' and t = 'buyer' and s = 'post' then array['ai', 'update', 'post_publish']
    when e = 'makers' and t = 'making' and s = 'confirmed' then array['makers', 'subs', 'confirmed']
    else array[e, t, s] end
$$;
revoke execute on function public.notif_rule_moved(text, text, text) from public, anon;
grant execute on function public.notif_rule_moved(text, text, text) to authenticated, service_role;

select public.notif_rules_move();
-- the old default name on the drawing's word (a name the admin wrote stays)
update public.notif_rules u set name = 'مؤكد جديد' where u.element = 'makers' and u.type = 'subs' and u.state = 'confirmed' and u.name = 'أوردرات مؤكدة جديدة'
  and not exists (select 1 from public.notif_rules o where o.section_id = u.section_id and o.name = 'مؤكد جديد');
