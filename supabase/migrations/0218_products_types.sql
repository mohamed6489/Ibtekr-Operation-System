-- 0218 — «المنتجات» in the alerts and the reports: «تحديث» · «الكمية المتوفرة» (Safwat 5 Dec — «بدل في نوع البيانات لعنصر المنتجات من
-- "حالة المنتج" الي "الكمية المتوفرة" و الغي قسم "مرتجعات" و انقل وضع "مرتجع يحتاج لفحص" جوه تحديث»;
-- docs/superpowers/plans/2026-12-05-products-types.md):
--   * «الكمية المتوفرة» is the catalogue's new name of «حالة المنتج» — its id («stock») stays, nothing to store for it;
--   * «المرتجعات» is gone: a rule saved on «مرتجع يحتاج فحص» (products.returns.wait) moves to «تحديث › مرتجع يحتاج فحص»
--     (products.update.wait — still a state: it stays till the return is inspected), its alerts take the new kind first (0179's
--     notif_rules_move). The rule's name, section, show and everything the admin chose stay as they are.
-- Depends on 0204 (its notif_rule_moved holds every move before it). Re-runnable.

-- the moved id (= IBNotifCatalog.moved): 0204's + the returns waiting for their inspection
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
    when e = 'products' and t = 'returns' and s = 'wait' then array['products', 'update', 'wait']
    else array[e, t, s] end
$$;
revoke execute on function public.notif_rule_moved(text, text, text) from public, anon;
grant execute on function public.notif_rule_moved(text, text, text) to authenticated, service_role;

select public.notif_rules_move();
