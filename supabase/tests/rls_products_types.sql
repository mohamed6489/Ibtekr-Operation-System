-- Tests for 0218 (Safwat 5 Dec — «المنتجات»: «تحديث» · «الكمية المتوفرة»; «المرتجعات» gone, «مرتجع يحتاج فحص» into «تحديث»):
--   * notif_rule_moved = IBNotifCatalog.moved: products.returns.wait → products.update.wait (and every move before it);
--   * a rule saved on the old id moves with its alerts (their kind first — the tidy trigger keeps them in the bell), its name, show and
--     level as the admin chose them; «الكمية المتوفرة» (products.stock) and «تحديث»'s other states stay; nothing changes the second time.
-- Depends on 0001 … 0218. One transaction, rolled back; NOTICE 'rls_products_types: ok' only if every case passed.
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000218a01', 'pt-adm.dev@ibtekr.local', '0100218a01');
insert into public.profiles (id, name, email, phone, role_id, status) values ('00000000-0000-4000-8000-000000218a01', 'أدمن المنتجات', 'pt-adm.dev@ibtekr.local', '0100218a01', 'admin', 'active');
do $$
declare m uuid; s uuid; r1 uuid; r2 uuid; r3 uuid; adm uuid := '00000000-0000-4000-8000-000000218a01';
begin
  if public.notif_rule_moved('products', 'returns', 'wait') <> array['products', 'update', 'wait'] then raise exception 'case moved wait failed'; end if;
  if public.notif_rule_moved('products', 'stock', 'out') <> array['products', 'stock', 'out'] or public.notif_rule_moved('products', 'update', 'trash') <> array['products', 'update', 'trash']
    then raise exception 'case the quantity and the updates stay failed'; end if;
  if public.notif_rule_moved('makers', 'making', 'confirmed') <> array['makers', 'subs', 'confirmed'] or public.notif_rule_moved('ai', 'buyer', 'post') <> array['ai', 'update', 'post_publish']
    then raise exception 'case the moves before stay failed'; end if;
  insert into public.notif_sections (name) values ('مخزن تجريبي') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('مرتجع يحتاج فحص', m) returning id into s;
  insert into public.notif_rules (section_id, name, element, type, state, roles, show, hours, level) values (s, 'مرتجع يحتاج فحص', 'products', 'returns', 'wait', '{admin}', 'until_state', 0, 'critical') returning id into r1;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s, 'الكمية نفذت', 'products', 'stock', 'out', '{admin}') returning id into r2;
  insert into public.notif_rules (section_id, name, element, type, state, roles) values (s, 'سحب تلقائي', 'products', 'update', 'pulled', '{admin}') returning id into r3;
  insert into public.alerts (at, kind, title, user_id, entity_id, rule_id, section_id) values (now(), 'rule:products.returns', 'مرتجع يحتاج فحص — IBT-1', adm, 'ret:L1', r1, s);
  if public.notif_rules_move() <> 1 then raise exception 'case one rule moved failed'; end if;
  if (select array[element, type, state, name, show, level] from public.notif_rules where id = r1) <> array['products', 'update', 'wait', 'مرتجع يحتاج فحص', 'until_state', 'critical']
    then raise exception 'case the rule moved as it was failed'; end if;
  if (select array[element, type, state] from public.notif_rules where id = r2) <> array['products', 'stock', 'out']
    or (select array[element, type, state] from public.notif_rules where id = r3) <> array['products', 'update', 'pulled'] then raise exception 'case the others stay failed'; end if;
  if (select kind from public.alerts where rule_id = r1) <> 'rule:products.update' or exists (select 1 from public.alerts where rule_id = r1 and hide_at is not null)
    then raise exception 'case the alert followed failed'; end if;
  if public.notif_rules_move() <> 0 then raise exception 'case the second run failed'; end if;
  if exists (select 1 from public.notif_rules where element = 'products' and type = 'returns') then raise exception 'case no rule on the old type failed'; end if;
  raise notice 'rls_products_types: ok';
end $$;
rollback;
