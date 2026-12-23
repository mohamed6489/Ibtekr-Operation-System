-- 0278 — «المبتكرين › الأوردرات الفرعية»: وضع لكل حالة منتج، و«أوردرات ملغية» اتشالت من «حالة التصنيع» (صفوت 21 ديسمبر — «بدل كل حالات
-- الاوردرات الفرعية في الوضع لكل حالة اوردر لوحده و شيل الاوردر الملغي من حالة التتصنيع»؛
-- docs/superpowers/plans/2026-12-21-sub-status-alerts.md):
--   * أوضاع «الأوردرات الفرعية» بقت حالات المنتج نفسها (dyn: 'sub' — اللي الأدمن بيضيفها كمان)، و«كل حالات الأوردرات الفرعية» (any) اتشال
--   * «حالة التصنيع» فيها «أوردرات متأخرة» و«أوردرات قابلة للتأخير» بس — «أوردرات ملغية» = حالة «ملغي» جوه الأوردرات الفرعية
--   * القاعدة المحفوظة بتتنقل بـ notif_rule_moved (= IBNotifCatalog.moved) و notif_rules_move() بتاعة 0179 (تنبيهاتها بتاخد الـ kind الجديد
--     الأول): makers.subs.confirmed → makers.subs.مؤكد · makers.subs.in_progress → makers.subs.قيد التنفيذ ·
--     makers.making.cancelled → makers.subs.ملغي · makers.making.confirmed → makers.subs.مؤكد
--   * القاعدة اللي على makers.subs.any بتتمسح (تنبيهاتها بتخرج من الجرس — notif_rules_tidy_delete)
-- بتعتمد على 0263 (أحدث notif_rule_moved). Re-runnable.

-- (1) القواعد اللي على «كل حالات الأوردرات الفرعية» بتتمسح قبل النقل (الوضع ده مابقاش موجود)
update public.notif_rules r
   set conds = coalesce((select jsonb_agg(c) from jsonb_array_elements(r.conds) c
                          where not (c ->> 'element' = 'makers' and c ->> 'type' = 'subs' and c ->> 'state' = 'any')), '[]'::jsonb)
 where jsonb_typeof(r.conds) = 'array'
   and exists (select 1 from jsonb_array_elements(r.conds) c
                where c ->> 'element' = 'makers' and c ->> 'type' = 'subs' and c ->> 'state' = 'any');

delete from public.notif_rules where element = 'makers' and type = 'subs' and state = 'any';

-- (2) الـ id المنقول (= IBNotifCatalog.moved): بتاع 0263 + حالات المنتج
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
    when e = 'makers' and t = 'making' and s in ('confirmed', 'cancelled') then array['makers', 'subs', case when s = 'confirmed' then 'مؤكد' else 'ملغي' end]
    when e = 'makers' and t = 'subs' and s in ('confirmed', 'in_progress') then array['makers', 'subs', case when s = 'confirmed' then 'مؤكد' else 'قيد التنفيذ' end]
    when e = 'products' and t = 'returns' and s = 'wait' then array['products', 'update', 'wait']
    when e = 'customers' and t = 'order_new' then array['customers', 'order_status', 'new']
    else array[e, t, s] end
$$;
revoke execute on function public.notif_rule_moved(text, text, text) from public, anon;
grant execute on function public.notif_rule_moved(text, text, text) to authenticated, service_role;

select public.notif_rules_move();
