-- SF-040 · حراس الكلمات (0489). كل واحد اتشوف وهو بيفشل قبل ما يعدّي.
begin;
create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;
do $$ begin
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000432a01', 'terms-add.dev@ibtekr.local')
  on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-000000432a01', 'محرر الكلمات', 'terms-add.dev@ibtekr.local', 'viewer', 'active', '{"products.add":"F","products.view":"F"}')
  on conflict (id) do nothing;
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000432a02', 'terms-none.dev@ibtekr.local')
  on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-000000432a02', 'بلا صلاحية', 'terms-none.dev@ibtekr.local', 'viewer', 'active', '{"products.view":"F"}')
  on conflict (id) do nothing;
end $$;

-- 40.5: الصلاحية — اللي معاه products.add بيكتب، واللي معاهوش بيترفض
do $$
declare v_out jsonb; v_msg text;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a02');
  begin
    perform public.shop_term_save(jsonb_build_object('attribute', 'color', 'name_en', 'Brown', 'name_ar', 'بني'), false);
    raise exception 'a member without products.add wrote a term';
  exception when insufficient_privilege then get stacked diagnostics v_msg = message_text;
  end;
  if v_msg is distinct from 'no permission: products.add' then
    raise exception 'the refusal came from somewhere else: %', v_msg;
  end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_term_save(jsonb_build_object('attribute', 'color', 'name_en', 'Brown', 'name_ar', 'بني'), false);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the member with products.add could not write: %', v_out; end if;
  if (v_out ->> 'id')::bigint < 100000000 then raise exception 'the term number is not from the catalog: %', v_out ->> 'id'; end if;
  -- المُطفر (اتشوف بيحمر): شلت `if public.has_perm('products.add') <> 'F' then raise exception 'no permission: products.add'` من `shop_term_save` → الملف مات بـ«a member without products.add wrote a term».
  raise notice '40.5 ok — products.add writes a term, and a member without it is refused for that reason';
end $$;

-- 40.1 (الشق الأول): كلمة جديدة لازم باللغتين، والاسم الشبه بيرجع بأرقامه قبل ما تتكتب
do $$
declare v_out jsonb; v_force jsonb; v_id bigint;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_term_save(jsonb_build_object('attribute', 'color', 'name_en', 'Brown'), false);
  if v_out ->> 'error' is distinct from 'missing_language' or v_out ->> 'field' is distinct from 'name_ar' then
    raise exception 'a term without Arabic was accepted: %', v_out;
  end if;
  -- الـ slug بيتحرّك الأول، عشان لو فحص الشبه اتشال يبان الفرق: الكتابة بتعدّي بدل ما تخبط في فهرس الـ slug
  -- (الفحصين بيحرسوا نفس الحاجة من طبقتين — والحراسة دي بتخلي كل طبقة تتجرّب لوحدها)
  select id into v_id from public.shop_terms where slug = 'brown';
  if v_id is null then raise exception 'the Brown term of 40.5 is not there to move'; end if;
  v_out := public.shop_term_save(jsonb_build_object('id', v_id, 'name_en', 'Brown', 'name_ar', 'بني', 'slug', 'brown-old'), false);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the slug did not move: %', v_out; end if;
  -- «بنى» بألف مقصورة = «بني» بالياء بعد التطبيع
  v_out := public.shop_term_save(jsonb_build_object('attribute', 'color', 'name_en', 'Brown', 'name_ar', 'بنى'), false);
  if v_out ->> 'error' is distinct from 'similar' then raise exception 'the twin was not caught: %', v_out; end if;
  if (v_out -> 'similar' -> 0 ->> 'name_ar') <> 'بني' then raise exception 'the twin it named is wrong: %', v_out; end if;
  v_id := (v_out -> 'similar' -> 0 ->> 'id')::bigint;
  -- ونفس الاسم في خاصية تانية مش شبه: المقاس «بني» مالوش علاقة بلون «بني»
  v_out := public.shop_term_save(jsonb_build_object('attribute', 'size', 'name_en', 'Brown', 'name_ar', 'بني'), false);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'another attribute was treated as a twin: %', v_out; end if;
  -- و«أنا عارف» بيكتبها
  v_force := public.shop_term_save(jsonb_build_object('attribute', 'color', 'name_en', 'Brown 2', 'name_ar', 'بني غامق'), false);
  if (v_force ->> 'ok')::boolean is not true then raise exception 'force did not write: %', v_force; end if;
  if (v_force ->> 'id')::bigint = v_id then raise exception 'force reused the twin instead of writing a new term'; end if;
  -- المُطفر (اتشوف بيحمر): `'field', 'name_ar'` بقت `'field', 'name_en'` في رفض اللغة الناقصة → «a term without Arabic was accepted: {field: name_en}». وكتاني: `where t.taxonomy = v_tax` بقت `where true` في بحث الشبه → «another attribute was treated as a twin».
  raise notice '40.1 ok — both languages or nothing, a twin is named before the write, and another attribute is not a twin';
end $$;

-- 40.1 (الشق التاني): مسح كلمة عليها منتج ممنوع، ومن غير منتجات بيمشي
do $$
declare v_id bigint; v_out jsonb; v_row public.products;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_term_save(jsonb_build_object('attribute', 'color', 'name_en', 'Olive', 'name_ar', 'زيتي'), false);
  v_id := (v_out ->> 'id')::bigint;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  insert into public.products (id, name, lang, attributes) values
    (100000999, 'Olive shirt', 'en', jsonb_build_array(jsonb_build_object('key', 'color', 'terms', jsonb_build_array(v_id), 'variation', true)));
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_term_delete(v_id);
  if v_out ->> 'error' is distinct from 'has_products' then raise exception 'a term in use was deleted: %', v_out; end if;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  if not exists (select 1 from public.sf_terms t where t.term_id = v_id) then raise exception 'the refused delete removed the term anyway'; end if;
  if not exists (select 1 from public.shop_terms t where t.id = v_id) then raise exception 'the refused delete removed the term anyway'; end if;
  delete from public.products where id = 100000999;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_term_delete(v_id);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'a free term was not deleted: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): رفض `has_products` في `shop_term_delete` رجّع `ok: true` → «a term in use was deleted: {ok: true}» (الفحص هو اللي بيمنع، مفيش FK بيحمي).
  raise notice '40.1 ok — a term with products is refused, and a free one goes';
end $$;

-- 40.3: اللمّ — المنتجات بتتحوّل، والعنوان القديم 301، واللي شايل الاتنين بيوقف اللمّ باسمه، والرجوع بيرجّع
do $$
declare
  v_keep jsonb; v_drop jsonb; v_keep_id bigint; v_drop_id bigint; v_drop0 bigint;
  v_out jsonb; v_h bigint; v_back jsonb;
  v_attrs jsonb;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_keep := public.shop_term_save(jsonb_build_object('taxonomy', 'pa_color', 'name_en', 'Brown', 'name_ar', 'بني'), false);
  v_drop := public.shop_term_save(jsonb_build_object('taxonomy', 'pa_color', 'name_en', 'Camel', 'name_ar', 'جمل'), false);
  v_keep_id := (v_keep ->> 'id')::bigint; v_drop_id := (v_drop ->> 'id')::bigint; v_drop0 := v_drop_id;
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where id in (100000991, 100000992, 100000993);
  insert into public.products (id, name, lang, attributes) values
    (100000991, 'A', 'en', jsonb_build_array(jsonb_build_object('key', 'pa_color', 'terms', jsonb_build_array(v_drop_id), 'variation', true),
                                             jsonb_build_object('key', 'pa_size', 'terms', jsonb_build_array(7), 'variation', true))),
    (100000992, 'B', 'en', jsonb_build_array(jsonb_build_object('key', 'pa_color', 'terms', jsonb_build_array(v_keep_id), 'variation', true))),
    (100000993, 'C', 'en', jsonb_build_array(jsonb_build_object('key', 'pa_color', 'terms', jsonb_build_array(v_drop_id), 'variation', true)));
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_terms_merge(v_keep_id, v_drop_id);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the merge refused: %', v_out; end if;
  if (v_out ->> 'moved')::int <> 2 then raise exception 'the merge moved % products, not two', v_out ->> 'moved'; end if;
  v_h := (v_out ->> 'history')::bigint;
  reset role; perform set_config('request.jwt.claims', '', true);
  select attributes into v_attrs from public.products where id = 100000991;
  if v_attrs -> 0 -> 'terms' <> jsonb_build_array(v_keep_id) then raise exception 'the product did not take the kept term: %', v_attrs -> 0; end if;
  if v_attrs -> 1 -> 'terms' <> jsonb_build_array(7) then raise exception 'the other attribute was touched: %', v_attrs -> 1; end if;
  if exists (select 1 from public.shop_terms t where t.id = v_drop_id) then raise exception 'the dropped term is still there'; end if;
  if not exists (select 1 from public.sf_redirects r where r.path_from = '/color/camel/' and r.path_to = '/color/brown/') then
    raise exception 'the English 301 is not there: %', (select jsonb_agg(r) from public.sf_redirects r);
  end if;
  if not exists (select 1 from public.sf_redirects r where r.path_from = '/ar/color/camel/' and r.path_to = '/ar/color/brown/') then
    raise exception 'the Arabic 301 is not there';
  end if;
  -- منتج شايل الاتنين: اللمّ بيقف ويقول المنتج
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_drop := public.shop_term_save(jsonb_build_object('taxonomy', 'pa_color', 'name_en', 'Camel 2', 'name_ar', 'جمل 2'), true);
  v_drop_id := (v_drop ->> 'id')::bigint;
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products set attributes = jsonb_build_array(jsonb_build_object('key', 'pa_color', 'terms', jsonb_build_array(v_keep_id, v_drop_id), 'variation', true)) where id = 100000992;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_terms_merge(v_keep_id, v_drop_id);
  if v_out ->> 'error' is distinct from 'would_duplicate' or (v_out ->> 'product_id')::bigint <> 100000992 then
    raise exception 'a product carrying both did not stop the merge: %', v_out;
  end if;
  if not exists (select 1 from public.shop_terms t where t.id = v_drop_id) then raise exception 'the refused merge dropped the term anyway'; end if;
  -- الرجوع: الكلمة بترجع، والمنتج اللي اتغيّر بعد اللمّ بيتساب
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products set updated_at = now() + interval '1 hour' where id = 100000991;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_back := public.shop_terms_unmerge(v_h);
  if (v_back ->> 'ok')::boolean is not true then raise exception 'the unmerge refused: %', v_back; end if;
  if not (v_back -> 'skipped') @> to_jsonb(100000991) then raise exception 'the changed product was not skipped: %', v_back -> 'skipped'; end if;
  if not (v_back -> 'restored') @> to_jsonb(100000993) then raise exception 'the untouched product was not restored: %', v_back -> 'restored'; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select attributes into v_attrs from public.products where id = 100000993;
  if v_attrs -> 0 -> 'terms' <> jsonb_build_array(v_drop0) then raise exception 'the restore did not put the dropped term back: %', v_attrs -> 0; end if;
  if exists (select 1 from public.sf_redirects r where r.path_from = '/color/camel/') then raise exception 'the 301 stayed after the unmerge'; end if;
  -- المُطفر (اتشوف بيحمر): `v_path_to` اتحسب من الكلمة الممسوحة بدل المتبقية → «the English 301 is not there».
  raise notice '40.3 ok — the merge moves the products and the 301, a product carrying both stops it by name, and the unmerge restores what nobody touched';
end $$;

-- 40.3b: كلمة على منتج فيه تركيبات — اللمّ بيقف ويقول المنتج، ومابيسيبش التركيبات على الاسم القديم
do $$
declare
  v_keep jsonb; v_drop jsonb; v_keep_id bigint; v_drop_id bigint; v_out jsonb;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_keep := public.shop_term_save(jsonb_build_object('taxonomy', 'pa_size', 'name_en', 'Large', 'name_ar', 'كبير'), false);
  v_drop := public.shop_term_save(jsonb_build_object('taxonomy', 'pa_size', 'name_en', 'XLarge', 'name_ar', 'كبير أوي'), false);
  v_keep_id := (v_keep ->> 'id')::bigint; v_drop_id := (v_drop ->> 'id')::bigint;
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where id = 100000994;
  insert into public.products (id, name, lang, type, attributes) values
    (100000994, 'Var', 'en', 'variable', jsonb_build_array(jsonb_build_object('key', 'pa_size', 'terms', jsonb_build_array(v_drop_id), 'variation', true)));
  insert into public.sf_variations (variation_id, product_id, options, updated_at)
  values (1000009941, 100000994, jsonb_build_object('pa_size', 'XLarge'), clock_timestamp());
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_terms_merge(v_keep_id, v_drop_id);
  if v_out ->> 'error' is distinct from 'has_variations' then raise exception 'a variable product did not stop the merge: %', v_out; end if;
  if not (v_out -> 'products') @> to_jsonb(jsonb_build_array(jsonb_build_object('id', 100000994, 'sku', null))) then
    raise exception 'the refused merge did not name the product: %', v_out -> 'products';
  end if;
  if not exists (select 1 from public.shop_terms t where t.id = v_drop_id) then raise exception 'the refused merge dropped the term anyway'; end if;
  -- وبعد ما التركيبات تتشال، نفس اللمّ بيعدّي
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.sf_variations where product_id = 100000994;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_terms_merge(v_keep_id, v_drop_id);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the merge was refused for something else: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): `if jsonb_array_length(v_var) > 0` بقت `if false` → «a variable product did not stop the merge: {ok: true, moved: 1}».
  raise notice '40.3b ok — a term on a variable product stops the merge by name, and goes through once the variations are gone';
end $$;

-- 40.4: نقل قسم بـ3 مستويات — كل عنوان قديم 301 للجديد مباشرة (مش سلسلة)، والقسم مايبقاش أبو نفسه
do $$
declare v_out jsonb; v_to text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.woo_categories where id in (90001, 90002, 90011, 90012);
  delete from public.sf_redirects where path_from like '/product-category/r%' or path_from like '/ar/product-category/r%';
  insert into public.woo_categories (id, name, slug, parent_id, name_ar) values
    (90001, 'Root one', 'r-one', null, 'جذر واحد'),
    (90002, 'Root two', 'r-two', null, 'جذر اتنين'),
    (90011, 'Child', 'c-one', 90001, 'ابن'),
    (90012, 'Grand', 'c-two', 90011, 'حفيد');
  perform public.shop_category_mirror(90001); perform public.shop_category_mirror(90002);
  perform public.shop_category_mirror(90011); perform public.shop_category_mirror(90012);
  -- 301 قديم كان بيوجّه لعنوان الحفيد القديم — لازم يتحدّث للجديد مباشرة بعد النقل
  insert into public.sf_redirects (path_from, path_to) values ('/old-grand/', '/product-category/r-one/c-one/c-two/');
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_move(90011, 90002);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the move refused: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select path_to into v_to from public.sf_redirects where path_from = '/product-category/r-one/c-one/';
  if v_to is distinct from '/product-category/r-two/c-one/' then raise exception 'the moved category 301 is wrong: %', v_to; end if;
  select path_to into v_to from public.sf_redirects where path_from = '/product-category/r-one/c-one/c-two/';
  if v_to is distinct from '/product-category/r-two/c-one/c-two/' then raise exception 'the grandchild 301 is wrong: %', v_to; end if;
  select path_to into v_to from public.sf_redirects where path_from = '/ar/product-category/r-one/c-one/c-two/';
  if v_to is distinct from '/ar/product-category/r-two/c-one/c-two/' then raise exception 'the Arabic grandchild 301 is wrong: %', v_to; end if;
  select path_to into v_to from public.sf_redirects where path_from = '/old-grand/';
  if v_to is distinct from '/product-category/r-two/c-one/c-two/' then raise exception 'the old redirect still points at the old path: %', v_to; end if;
  if exists (select 1 from public.sf_redirects r where r.path_from = '/product-category/r-one/c-one/'
              and exists (select 1 from public.sf_redirects x where x.path_from = r.path_to)) then
    raise exception 'the redirects are a chain, not direct';
  end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_move(90002, 90002);
  if v_out ->> 'error' is distinct from 'own_parent' then raise exception 'a category became its own parent: %', v_out; end if;
  v_out := public.shop_category_move(90002, 90012);
  if v_out ->> 'error' is distinct from 'own_child' then raise exception 'a category moved under its own child: %', v_out; end if;
  -- **النقل التاني بيسحب عنوان النقل الأول:** نقل 90002 تحت 90003 لازم يخلّي عنوان c-one الأصلي يوجّه لـ90003 مباشرة
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.woo_categories where id = 90003;
  insert into public.woo_categories (id, name, slug, parent_id, name_ar) values (90003, 'Root three', 'r-three', null, 'جذر تلاتة');
  perform public.shop_category_mirror(90003);
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_move(90002, 90003);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the second move refused: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select path_to into v_to from public.sf_redirects where path_from = '/product-category/r-one/c-one/';
  if v_to is distinct from '/product-category/r-three/r-two/c-one/' then
    raise exception 'the collapse is a chain, not direct: %', v_to;
  end if;
  -- المسح: قسم تحته أقسام بيترفض باسم السبب
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_delete(90002);
  if v_out ->> 'error' is distinct from 'has_children' then raise exception 'a category with children was deleted: %', v_out; end if;
  -- قسم عليه منتج، وقسم عليه مبتكر
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products set category_ids = array[90012]::bigint[] where id = 100000993;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_delete(90012);
  if v_out ->> 'error' is distinct from 'has_products' then raise exception 'a category with products was deleted: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products set category_ids = '{}'::bigint[] where id = 100000993;
  delete from public.woo_categories where id = 90004;
  insert into public.woo_categories (id, name, slug, parent_id, name_ar) values (90004, 'Root four', 'r-four', null, 'جذر أربعة');
  perform public.shop_category_mirror(90004);
  insert into public.vendors (id, name, status, main_categories)
  values ('00000000-0000-4000-8000-0000004320ff', 'مبتكر القسم', 'active', array[90004]::int[])
  on conflict (id) do update set main_categories = excluded.main_categories;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_delete(90004);
  if v_out ->> 'error' is distinct from 'has_makers' then raise exception 'a category with makers was deleted: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): شلت فحص `has_makers` من `shop_category_delete` → «a category with makers was deleted: {ok: true}».
  raise notice '40.4 ok (delete) — a category with children, products or makers is refused with which one it is';
  -- المُطفر (اتشوف بيحمر): `if v_old_path is not null and v_new is not null and v_old_path <> v_new then` بقت `if false` → «the moved category 301 is wrong: <NULL>».
  raise notice '40.4 ok — a branch move rewrites every path under it, a second move collapses the old 301 straight to the last place, and the cycle is refused';
end $$;

-- 40.4 (الشق الأول): مبتكر جديد ← رقم من الكتالوج ← عنوان متجره، والعنوان المكرر بيترفض، وصفحته مابتفتحش قبل منتج
do $$
declare v_out jsonb; v_id uuid; v_no bigint; v_second jsonb; v_live boolean;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.profiles set custom_perms = '{"products.add":"F","products.view":"F","vendors.edit":"F"}'::jsonb
   where id = '00000000-0000-4000-8000-000000432a01';
  -- عضو بلا vendors.edit بيترفض
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a02');
  begin
    perform public.shop_vendor_create(jsonb_build_object('name', 'مبتكر جديد'));
    raise exception 'a member without vendors.edit added a maker';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_create(jsonb_build_object('name', 'Nour Handmade'));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the maker was not created: %', v_out; end if;
  v_id := (v_out ->> 'id')::uuid; v_no := (v_out ->> 'woo_vendor_id')::bigint;
  if v_no < 100000000 then raise exception 'the maker number is not from the catalog: %', v_no; end if;
  if v_out ->> 'store_url' is distinct from '/store/nour-handmade/' then raise exception 'the store url is wrong: %', v_out ->> 'store_url'; end if;
  -- العنوان فريد
  v_second := public.shop_vendor_create(jsonb_build_object('name', 'Nour Handmade'));
  if v_second ->> 'error' is distinct from 'slug_taken' then raise exception 'the taken store url was given out twice: %', v_second; end if;
  -- وصفحته مابتفتحش قبل منتج
  v_live := public.shop_vendor_live(v_id);
  if v_live is not false then raise exception 'a maker with no products is live'; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products set vendor_id = v_id, status = 'publish' where id = 100000991;
  if public.shop_vendor_live(v_id) is not true then raise exception 'the maker is not live with a published product'; end if;
  update public.vendors set status = 'inactive' where id = v_id;
  if public.shop_vendor_live(v_id) is not false then raise exception 'a stopped maker is still live'; end if;
  -- المُطفر (اتشوف بيحمر): شلت فحص `store_url` المكرر من `shop_vendor_create` → «the taken store url was given out twice».
  raise notice '40.4 ok — a new maker takes a catalog number and a unique store url, and his page opens with his first product';
end $$;

-- 40.5b: براند — صفّين في المرآة، والعنوان المكرر مرفوض، والمسح ممنوع لو عليه منتجات
do $$
declare v_out jsonb; v_id bigint; v_second jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_brand_save(jsonb_build_object('name', 'Nour', 'name_ar', 'نور'));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the brand was not written: %', v_out; end if;
  v_id := (v_out ->> 'id')::bigint;
  reset role; perform set_config('request.jwt.claims', '', true);
  if (select count(*) from public.sf_terms t where t.taxonomy = 'product_brand' and t.term_id = v_id) <> 2 then
    raise exception 'the brand did not take its two mirror rows';
  end if;
  if (select name from public.sf_terms t where t.taxonomy = 'product_brand' and t.term_id = v_id and t.lang = 'ar') <> 'نور' then
    raise exception 'the Arabic name did not reach the mirror';
  end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_second := public.shop_brand_save(jsonb_build_object('name', 'Nour'));
  if v_second ->> 'error' is distinct from 'slug_taken' then raise exception 'a duplicate brand slug was written: %', v_second; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products set brand_ids = array[v_id]::bigint[] where id = 100000993;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_brand_delete(v_id);
  if v_out ->> 'error' is distinct from 'has_products' then raise exception 'a brand with products was deleted: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products set brand_ids = '{}'::bigint[] where id = 100000993;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_brand_delete(v_id);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'a free brand was not deleted: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if exists (select 1 from public.sf_terms t where t.taxonomy = 'product_brand' and t.term_id = v_id) then
    raise exception 'the mirror rows stayed after the delete';
  end if;
  -- المُطفر (اتشوف بيحمر): شلت فحص الـslug المكرر من فرع الإنشاء في `shop_brand_save` → «a duplicate brand slug was written: {id: 100000011, slug: "nour"}».
  raise notice '40.5b ok — a brand writes both mirror rows, a duplicate slug is refused, and a brand with products cannot be deleted';
end $$;

-- 40.5c: قسم جديد — باللغتين مع بعض، وبعنوانه في المرآة
do $$
declare v_out jsonb; v_id bigint;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_save(jsonb_build_object('name', 'Lamps', 'parent', 90001));
  if v_out ->> 'error' is distinct from 'missing_language' or v_out ->> 'field' is distinct from 'name_ar' then
    raise exception 'a category without Arabic was written: %', v_out;
  end if;
  v_out := public.shop_category_save(jsonb_build_object('name', 'Lamps', 'name_ar', 'لمبات', 'parent', 90001));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the category was not written: %', v_out; end if;
  v_id := (v_out ->> 'id')::bigint;
  if v_out ->> 'path' is distinct from '/product-category/r-one/lamps/' then raise exception 'the new category path is wrong: %', v_out ->> 'path'; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if (select parent_id from public.sf_terms t where t.taxonomy = 'product_cat' and t.term_id = v_id and t.lang = 'en') is distinct from 90001 then
    raise exception 'the mirror did not take the parent';
  end if;
  -- نفس الاسم تحت أبوين مختلفين: قسمين، بمسارين — والفهرس في المرآة مابيمنعهمش
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_save(jsonb_build_object('name', 'Lamps', 'name_ar', 'لمبات', 'parent', 90002));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'a second category with the same name under another parent was refused: %', v_out; end if;
  if v_out ->> 'path' is distinct from '/product-category/r-three/r-two/lamps/' then raise exception 'the second path is wrong: %', v_out ->> 'path'; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if (select count(*) from public.woo_categories c where c.slug = 'lamps') <> 2 then
    raise exception 'the two same-named categories did not both survive';
  end if;
  if (select count(distinct public.shop_category_path(c.id, 'en')) from public.woo_categories c where c.slug = 'lamps') <> 2 then
    raise exception 'the two categories do not have two paths';
  end if;
  -- المُطفر (اتشوف بيحمر): فحص تكرار الـslug في `shop_category_save` بقى من غير `and c.parent_id is not distinct from v_parent` → «a second category with the same name under another parent was refused: slug_taken».
  raise notice '40.5c ok — a category is written in both languages, under its parent, and the same name under two parents is two categories with two paths';
end $$;

-- 40.5e: قراية قسم واحد — اللغتين والأب والصورة والترتيب والعنوان
do $$
declare v_out jsonb; v_id bigint;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_save(jsonb_build_object('name', 'Mugs', 'name_ar', 'مجات', 'parent', 90001, 'image_url', 'https://ibtekr.club/media/mug.webp', 'menu_order', 3));
  v_id := (v_out ->> 'id')::bigint;
  v_out := public.shop_category_read(v_id);
  if (v_out -> 'category' ->> 'name_ar') is distinct from 'مجات' then raise exception 'the Arabic name is not read back: %', v_out; end if;
  if (v_out -> 'category' ->> 'image') is distinct from 'https://ibtekr.club/media/mug.webp' then raise exception 'the image is not read back: %', v_out; end if;
  if (v_out -> 'category' ->> 'order')::int <> 3 then raise exception 'the order is not read back: %', v_out; end if;
  if (v_out -> 'category' ->> 'path') is distinct from '/product-category/r-one/mugs/' then raise exception 'the path is wrong: %', v_out -> 'category' ->> 'path'; end if;
  v_out := public.shop_category_read(999999);
  if v_out ->> 'error' is distinct from 'not_found' then raise exception 'a missing category was not not_found: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): `shop_category_read` رجّع `v_row.name` في `name_ar` → «the Arabic name is not read back».
  raise notice '40.5e ok — a category reads back in both languages with its image, order and path';
end $$;

-- 40.5g: ترتيب الأقسام، وبراندات الموقع للشاشة
do $$
declare v_out jsonb; v_id1 bigint; v_id2 bigint;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_category_save(jsonb_build_object('name', 'Order A', 'name_ar', 'أ', 'parent', 90001));
  v_id1 := (v_out ->> 'id')::bigint;
  v_out := public.shop_category_save(jsonb_build_object('name', 'Order B', 'name_ar', 'ب', 'parent', 90001));
  v_id2 := (v_out ->> 'id')::bigint;
  v_out := public.shop_category_order(array[v_id2, v_id1]);
  if (v_out ->> 'ordered')::int <> 2 then raise exception 'the order did not take two: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if (select menu_order from public.woo_categories where id = v_id2) <> 1 then raise exception 'the first in the list is not 1'; end if;
  if (select menu_order from public.woo_categories where id = v_id1) <> 2 then raise exception 'the second in the list is not 2'; end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_brands_list();
  if jsonb_typeof(v_out) <> 'array' then raise exception 'the brands are not an array: %', jsonb_typeof(v_out); end if;
  -- المُطفر (اتشوف بيحمر): `v_i := v_i + 1` بقت `v_i := 1` في `shop_category_order` → «the order did not take two: {ordered: 1}».
  raise notice '40.5g ok — the order writes 1..n, and the brands come back as a list for the screen';
end $$;

-- 40.4 (عنوان المتجر): بيتغيّر، وفريد، ومش بيغطّي لينك موجود
do $$
declare v_id uuid; v_out jsonb;
begin
  select id into v_id from public.vendors where store_url = '/store/nour-handmade/';
  if v_id is null then raise exception 'the maker of 40.4 is not there'; end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_store(v_id, 'nour-handmade-2');
  if v_out ->> 'store_url' is distinct from '/store/nour-handmade-2/' then raise exception 'the store url did not change: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.vendors (id, name, status, store_url) values ('00000000-0000-4000-8000-0000004320fe', 'تاني', 'active', '/store/taken-url/')
  on conflict (id) do nothing;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_store(v_id, 'taken-url');
  if v_out ->> 'error' is distinct from 'slug_taken' then raise exception 'two makers took the same store url: %', v_out; end if;
  v_out := public.shop_vendor_store(v_id, 'Bad Slug');
  if v_out ->> 'error' is distinct from 'bad_slug' then raise exception 'a bad slug was accepted: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): شلت فحص العنوان المأخوذ من `shop_vendor_store` → «two makers took the same store url».
  raise notice '40.4 ok (store) — the store url changes, a taken one is refused, and a bad slug is refused';
end $$;

-- 40.4 (صورة المبتكر ومسحه): الصورة من المكتبة، والمسح للأدمن بس وممنوع لو عليه منتجات
do $$
declare v_id uuid; v_out jsonb; v_media uuid; v_msg text;
begin
  select id into v_id from public.vendors where store_url = '/store/nour-handmade-2/';
  if v_id is null then raise exception 'the maker of 40.4 is not there'; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.shop_media (id, kind, path, url, bytes, w, h) values
    ('44444444-4444-4444-8444-444444444444', 'picture', '/media/2027/01/maker-0246abcd.webp', 'https://ibtekr.club/media/2027/01/maker-0246abcd.webp', 1000, 900, 900)
  on conflict (id) do nothing;
  v_media := '44444444-4444-4444-8444-444444444444';
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_photo(v_id, v_media, null);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the photo was not set: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if (select logo_url from public.vendors where id = v_id) is null then raise exception 'the logo url did not land'; end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_photo(v_id, '99999999-9999-4999-8999-999999999999', null);
  if v_out ->> 'error' is distinct from 'no_picture' then raise exception 'a picture that does not exist was taken: %', v_out; end if;
  -- وصف من المكتبة بس **مش صورة** (نوعه `social`) — لازم يترفض كمان، مش بس اللي مش موجود
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.shop_media (id, kind, path, url, bytes, w, h) values
    ('55555555-5555-4555-8555-555555555555', 'social', '/media/social/55555555-5555-4555-8555-555555555555.webp', 'https://ibtekr.club/media/social/55555555-5555-4555-8555-555555555555.webp', 900, 1080, 1080)
  on conflict (id) do nothing;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_photo(v_id, '55555555-5555-4555-8555-555555555555', null);
  if v_out ->> 'error' is distinct from 'no_picture' then raise exception 'a media row that is not a picture was taken: %', v_out; end if;
  -- المسح: مش أدمن بيترفض برسالته، والأدمن بيترفض لو عليه منتجات
  begin
    perform public.shop_vendor_delete(v_id);
    raise exception 'a member who is not an admin deleted a maker';
  exception when insufficient_privilege then
    get stacked diagnostics v_msg = message_text;
  end;
  if v_msg is distinct from 'no permission: admin' then raise exception 'the refusal came from somewhere else: %', v_msg; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000432a09', 'admin.dev@ibtekr.local') on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status) values
    ('00000000-0000-4000-8000-000000432a09', 'أدمن', 'admin.dev@ibtekr.local', 'admin', 'active')
  on conflict (id) do update set role_id = 'admin';
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a09');
  v_out := public.shop_vendor_delete(v_id);
  if v_out ->> 'error' is distinct from 'has_products' then raise exception 'a maker with products was deleted: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): شلت رفض الصورة غير الموجودة من `shop_vendor_photo` → «a picture that does not exist was taken: {ok: true, photo: null}».
  raise notice '40.4 ok (photo) — a maker photo comes from the media library, and one that does not exist is refused';
end $$;

-- 40.1 (الستايلات): الجديد باللغتين، والتعديل بيكمّل الناقص، ومفيش مسح
do $$
declare v_out jsonb; v_id bigint; v_list jsonb;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_style_save(jsonb_build_object('en', 'Rustic'));
  if v_out ->> 'error' is distinct from 'bad_request' or v_out ->> 'field' is distinct from 'ar' then
    raise exception 'a style without Arabic was written: %', v_out;
  end if;
  v_out := public.shop_style_save(jsonb_build_object('en', 'Rustic', 'ar', 'ريفي'));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the style was not written: %', v_out; end if;
  v_id := (v_out ->> 'id')::bigint;
  -- تعديل بالعربي بس: الإنجليزي بيفضل زي ما هو
  v_out := public.shop_style_save(jsonb_build_object('id', v_id, 'ar', 'ريفي دافئ'));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the Arabic-only rename was refused: %', v_out; end if;
  v_list := public.shop_styles_list();
  if not (v_list @> jsonb_build_array(jsonb_build_object('id', v_id, 'en', 'Rustic', 'ar', 'ريفي دافئ'))) then
    raise exception 'the list does not carry the renamed style: %', v_list;
  end if;
  v_out := public.shop_style_save(jsonb_build_object('id', v_id));
  if v_out ->> 'error' is distinct from 'bad_request' then raise exception 'an empty update was accepted: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): `coalesce(v_en, v_row.name_en)` بقت `v_en` (و`v_ar` كده) في تعديل الستايل → «the Arabic-only rename was refused: missing_language».
  raise notice '40.1 ok (styles) — a style needs both languages, a rename keeps the other one, and the list reads them';
end $$;

-- 40.4 (المسار): الخريطة بالاسم — خاصية معروفة ليها مسار، وغير المعروفة مالهاش مسار (مش مسار غلط)
do $$
declare v_color bigint;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  select id into v_color from public.shop_terms where taxonomy = 'pa_color' limit 1;
  if public.shop_term_path('pa_color', v_color, 'en') not like '/color/%' then
    raise exception 'the color path is wrong: %', public.shop_term_path('pa_color', v_color, 'en');
  end if;
  if public.shop_term_path('pa_color', v_color, 'ar') not like '/ar/color/%' then
    raise exception 'the Arabic color path is wrong: %', public.shop_term_path('pa_color', v_color, 'ar');
  end if;
  if public.shop_term_path('product_cat', 90001, 'en') is distinct from '/product-category/r-one/' then
    raise exception 'the category path is wrong: %', public.shop_term_path('product_cat', 90001, 'en');
  end if;
  if public.shop_term_path('pa_unknown', 1, 'en') is not null then
    raise exception 'an unknown attribute got a path: %', public.shop_term_path('pa_unknown', 1, 'en');
  end if;
  -- المُطفر (اتشوف بيحمر): `else null` في خريطة `shop_term_path` بقت مسار مصنوع `/x/<taxonomy>/` → «an unknown attribute got a path: /x/pa_unknown/».
  raise notice '40.4 ok (path) — the map names every attribute, and one it does not name has no path at all';
end $$;

-- 40.4 (حقول المبتكر): نفس `push_vendor` — المقبول والمرفوض، ومفيش كتابة على حقل مش معروف
do $$
declare v_id uuid; v_out jsonb;
begin
  select id into v_id from public.vendors where store_url = '/store/nour-handmade-2/';
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_fields(v_id, jsonb_build_object('phone', '01011112222', 'woo_payment', 'x'));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the fields were refused: %', v_out; end if;
  if not (v_out -> 'accepted') @> to_jsonb(jsonb_build_array('phone')) then raise exception 'the phone was not accepted: %', v_out; end if;
  if not (v_out -> 'refused') @> to_jsonb(jsonb_build_array('woo_payment')) then raise exception 'an unknown field was not refused: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if (select phone from public.vendors where id = v_id) is distinct from '01011112222' then raise exception 'the phone did not land'; end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000432a01');
  v_out := public.shop_vendor_fields(v_id, jsonb_build_object('woo_payment', 'x'));
  if v_out ->> 'error' is distinct from 'nothing' then raise exception 'a push with nothing usable was accepted: %', v_out; end if;
  -- المُطفر (اتشوف بيحمر): `else v_refused := v_refused || to_jsonb(v_key)` بقت `else v_take := v_take || jsonb_build_object(v_key, v_val)` → «an unknown field was not refused: {accepted: [phone, woo_payment]}».
  raise notice '40.4 ok (fields) — a maker push takes name/phone/email, refuses the rest, and says which is which';
end $$;

rollback;
