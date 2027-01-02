-- SF-025 · الكتالوج على مستوى الـSQL (§3 و§4): الصلاحية، ونفس الـ SKU = نفس المنتج، و`stale`، والعنوان والـ 301،
-- والفحص، والتاريخ من غير عمولة ولا تكلفة. البريف: brief-SF-025-v1.md §3 و§4 · 25.3 · 25.4 · 25.5 · 25.6 · 25.7 · 25.10
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000431b01', 'cat-add.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-000000431b02', 'cat-edit.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-000000431b03', 'cat-view.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000431b01', 'مضيف منتجات', 'cat-add.dev@ibtekr.local', 'viewer', 'active',
   '{"products.add":"F","products.view":"F"}'),
  ('00000000-0000-4000-8000-000000431b02', 'محرر منتجات', 'cat-edit.dev@ibtekr.local', 'viewer', 'active',
   '{"products.add":"F","products.edit":"F","products.view":"F"}'),
  ('00000000-0000-4000-8000-000000431b03', 'قارئ منتجات', 'cat-view.dev@ibtekr.local', 'viewer', 'active',
   '{"products.view":"F"}');

insert into public.vendors (id, name, status) values ('00000000-0000-4000-8000-0000004310ff', 'مبتكر الاختبار', 'active')
on conflict (id) do update set name = excluded.name;
insert into public.shop_media (id, kind, path, url, bytes, w, h) values
  ('22222222-2222-4222-8222-222222222222', 'picture',
   '/media/2027/01/bag-0246abcd.webp', 'https://ibtekr.club/media/2027/01/bag-0246abcd.webp', 1000, 1200, 1200),
  ('33333333-3333-4333-8333-333333333333', 'picture',
   '/media/2027/01/small-1357abcd.webp', 'https://ibtekr.club/media/2027/01/small-1357abcd.webp', 400, 640, 640);
delete from public.shop_history where kind = 'product';
delete from public.sf_redirects where path_from like '/product/c25-%' or path_from like '/ar/product/c25-%';
delete from public.products where id between 100000000 and 100099999;
delete from public.sf_variations where variation_id between 100000000 and 100099999;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

/** منتج كامل وسليم: الاسم والسعر والصورة والقسم والمبتكر. */
create or replace function pg_temp.good(p_name text, p_sku text) returns jsonb language sql as $$
  select jsonb_build_object(
    'fields', jsonb_build_object('name', p_name, 'sku', p_sku, 'status', 'publish', 'slug', 'c25-' || p_sku,
      'regular_price', 500, 'sale_price', 400, 'categories', jsonb_build_array(11),
      'pictures', jsonb_build_array('22222222-2222-4222-8222-222222222222'), 'description', '<p>وصف</p>'),
    'ar', jsonb_build_object('name', 'شنطة ' || p_name, 'slug', 'c25-ar-' || p_sku, 'description', 'وصف'),
    'vendor_id', '00000000-0000-4000-8000-0000004310ff')
$$;

do $$
declare
  v_add text := '00000000-0000-4000-8000-000000431b01';
  v_edit text := '00000000-0000-4000-8000-000000431b02';
  v_doc jsonb;
  v_out jsonb;
  v_id bigint;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  -- عمولة وتكلفة على المنتج، عشان نتأكد إنهم مابيتسربوش للتاريخ
  -- (الصفوف بتتكتب بعد المنتج، فبنكتبها على منتج موجود قبل الاختبار)
  perform pg_temp.as_member(v_add);
  v_doc := pg_temp.good('Clutch', 'C25-A');
  v_out := public.shop_product_write(v_doc, null);
  if (v_out ->> 'ok')::boolean is not true then raise exception '25.3: الإضافة مالقيتش رد سليم: %', v_out; end if;
  v_id := (v_out ->> 'id')::bigint;
  if v_id < 100000000 then raise exception '25.3: رقم المنتج % مش من الكتالوج (100,000,000)', v_id; end if;
  if (select count(*) from public.products where sku = 'C25-A' and trashed_at is null) <> 1 then
    raise exception '25.3: الـ SKU الواحد بقى أكتر من منتج';
  end if;
  if (select lang from public.products where id = v_id) <> 'en' then raise exception '25.3: صف الإنجليزي مش en'; end if;
  if (select nullif(translation_ids ->> 'ar', '')::bigint from public.products where id = v_id) is null then
    raise exception '25.3: مفيش صف عربي مربوط';
  end if;
  raise notice '25.3 ok — a member with products.add wrote a new product from the sheet, both languages, from the catalog numbers';
end $$;

do $$
declare
  v_add text := '00000000-0000-4000-8000-000000431b01';
  v_out jsonb;
  v_before bigint;
  v_after bigint;
  v_path text;
  v_msg text;
begin
  perform pg_temp.as_member(v_add);
  select count(*) into v_before from public.products where sku = 'C25-A';
  begin
    perform public.shop_product_write(jsonb_set(pg_temp.good('Clutch', 'C25-A'), '{fields,regular_price}', '999'), null);
    raise exception '25.3: عضو products.add بس عدّل منتج موجود';
  exception when insufficient_privilege then
    get stacked diagnostics v_msg = message_text; -- الرفض لازم يكون بسبب products.edit نفسه، مش أي 42501
  end;
  if v_msg is distinct from 'no permission: products.edit' then
    raise exception '25.3b: الرفض جه لسبب تاني — «%» — يعني الصلاحية مش هي اللي وقفت الكتابة', v_msg;
  end if;
  select count(*) into v_after from public.products where sku = 'C25-A';
  select price::text into v_path from public.products where sku = 'C25-A' and lang = 'en';
  if v_before <> v_after or v_path <> '400.00' then
    raise exception '25.3: الصف اتغيّر رغم الرفض (السعر بقى %)', v_path;
  end if;
  raise notice '25.3b ok — a sheet with products.add cannot touch a product that is already there (the price stayed 400)';
end $$;

do $$
declare
  v_edit text := '00000000-0000-4000-8000-000000431b02';
  v_one jsonb;
  v_two jsonb;
  v_id bigint;
  v_seen timestamptz;
  v_path text;
  v_path2 text;
begin
  perform pg_temp.as_member(v_edit);
  v_one := public.shop_product_write(pg_temp.good('Clutch', 'C25-A'), null);
  if (v_one ->> 'wrote')::boolean is not false then
    raise exception '25.4: نفس الرفع تاني كتب حاجة (%): ', v_one ->> 'wrote';
  end if;
  v_id := (v_one ->> 'id')::bigint;
  select permalink, updated_at into v_path, v_seen from public.products where id = v_id;
  v_two := public.shop_product_write(jsonb_set(pg_temp.good('Clutch', 'C25-A'), '{fields,regular_price}', '750'), v_seen);
  if (v_two ->> 'id')::bigint <> v_id then
    raise exception '25.4: سعر جديد بنفس الـ SKU عمل منتج تاني (%)', v_two ->> 'id';
  end if;
  select permalink into v_path2 from public.products where id = v_id;
  if v_path2 <> v_path then raise exception '25.4: اللينك اتغيّر (%)', v_path2; end if;
  raise notice '25.4 ok — the same SKU is the same product: the second upload wrote nothing, and a new price kept the number and the link';
end $$;

do $$
declare
  v_edit text := '00000000-0000-4000-8000-000000431b02';
  v_id bigint;
  v_old text;
  v_new text;
  v_to text;
begin
  perform pg_temp.as_member(v_edit);
  select id, permalink into v_id, v_old from public.products where sku = 'C25-A' and lang = 'en';
  perform public.shop_product_write(jsonb_set(pg_temp.good('Clutch', 'C25-A'), '{fields,slug}', '"c25-clutch-new"'), null);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  select permalink into v_new from public.products where id = v_id;
  if v_new = v_old then raise exception '25.5: العنوان ماغيّرش (%)', v_new; end if;
  select path_to into v_to from public.sf_redirects where path_from = v_old;
  if v_to is null or v_to <> v_new then
    raise exception '25.5: القديم (%) مش 301 على الجديد (%) — اللي في الجدول: %', v_old, v_new, v_to;
  end if;
  raise notice '25.5 ok — the old address is a 301 to the new one, and the product sits on the new one';
end $$;

-- 25.6: كل منتج مكسور بيقف بسببه، والرسالة بتفتح الخانة اللي فيها السبب
do $$
declare
  v_edit text := '00000000-0000-4000-8000-000000431b02';
  v_cases jsonb := jsonb_build_array(
    jsonb_build_object('why', 'name_missing', 'field', 'name', 'p', '{"fields":{"name":"","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]},"ar":{"name":""}}'),
    jsonb_build_object('why', 'price_missing', 'field', 'regular_price', 'p', '{"fields":{"name":"x","categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]}}'),
    jsonb_build_object('why', 'picture_missing', 'field', 'pictures', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11]}}'),
    jsonb_build_object('why', 'category_missing', 'field', 'categories', 'p', '{"fields":{"name":"x","regular_price":500,"pictures":["22222222-2222-4222-8222-222222222222"]}}'),
    jsonb_build_object('why', 'maker_missing', 'field', 'vendor_id', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]}}'),
    jsonb_build_object('why', 'sale_not_below', 'field', 'sale_price', 'p', '{"fields":{"name":"x","regular_price":500,"sale_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]},"vendor_id":null}'),
    jsonb_build_object('why', 'sku_taken', 'field', 'sku', 'p', '{"fields":{"name":"x","sku":"C25-A","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]}}'),
    jsonb_build_object('why', 'variation_no_price', 'field', 'variations', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]},"variations":[{"options":{"color":"red"}}]}'),
    jsonb_build_object('why', 'variation_twice', 'field', 'variations', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]},"variations":[{"regular_price":10,"options":{"color":"red"}},{"regular_price":20,"options":{"color":"red"}}]}'),
    jsonb_build_object('why', 'choice_no_variation', 'field', 'attributes', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"],"attributes":[{"key":"color","terms":[7],"variation":true}]}}'),
    jsonb_build_object('why', 'no_description', 'field', 'description', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]},"vendor_id":null}'),
    jsonb_build_object('why', 'picture_small', 'field', 'pictures', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11],"pictures":["33333333-3333-4333-8333-333333333333"]}}'),
    jsonb_build_object('why', 'shipping_class_empty', 'field', 'shipping_class', 'p', '{"fields":{"name":"x","regular_price":500,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"],"weight":"40"}}'),
    jsonb_build_object('why', 'discount_deep', 'field', 'sale_price', 'p', '{"fields":{"name":"x","regular_price":5000,"sale_price":4000,"categories":[11],"pictures":["22222222-2222-4222-8222-222222222222"]}}'));
  c jsonb;
  v_checks jsonb;
  v_hit jsonb;
  v_written jsonb;
  v_bad int := 0;
begin
  perform pg_temp.as_member(v_edit);
  for c in select * from jsonb_array_elements(v_cases) loop
    v_checks := public.shop_product_check((c ->> 'p')::jsonb);
    v_hit := (select x from jsonb_array_elements(v_checks) x where x ->> 'word' = c ->> 'why');
    if v_hit is null then
      v_bad := v_bad + 1;
      raise warning '25.6: السبب % ماظهرش في الفحص: %', c ->> 'why', v_checks;
    elsif (v_hit ->> 'field') <> (c ->> 'field') then
      v_bad := v_bad + 1;
      raise warning '25.6: % بيفتح خانة % بدل %', c ->> 'why', v_hit ->> 'field', c ->> 'field';
    end if;
  end loop;
  if v_bad > 0 then raise exception '25.6: % حالة من % ماظهرتش صح', v_bad, jsonb_array_length(v_cases); end if;
  -- واللي بيوقف النشر بيتحفظ مسودة حتى لو الطلب قال publish
  v_written := public.shop_product_write(jsonb_set(jsonb_set(
    '{"fields":{"name":"مكسور","regular_price":500,"categories":[11],"status":"publish","slug":"c25-broken"},"ar":{"name":"مكسور"}}'::jsonb,
    '{fields,pictures}', '["22222222-2222-4222-8222-222222222222"]'::jsonb), '{fields,name}', '"مكسور"'), null);
  if (v_written ->> 'status') <> 'draft' then
    raise exception '25.6: منتج من غير مبتكر اتنشر بدل ما يبقى مسودة (%)', v_written;
  end if;
  raise notice '25.6 ok — % reasons each stop the publish with the field they open, and a broken product is saved as a draft', jsonb_array_length(v_cases);
end $$;

-- 25.7: اللي بيطلع للموقع بعد الكتابة زي ما هو، ومفيش عمولة ولا تكلفة في التاريخ ولا في أي رد عام
do $$
declare
  v_edit text := '00000000-0000-4000-8000-000000431b02';
  v_id bigint;
  v_out jsonb;
  v_hist jsonb;
  v_mirror jsonb;
begin
  perform pg_temp.as_member(v_edit);
  select id into v_id from public.products where sku = 'C25-A' and lang = 'en';
  -- عمولة وتكلفة على المنتج: الحقول اللي ممنوعة تتسرب
  reset role;
  perform set_config('request.jwt.claims', '', true);
  insert into public.product_commissions (product_id, rate, type, fee) values (v_id, 12, 'percent', 5)
  on conflict (product_id) do update set rate = 12, type = 'percent', fee = 5;
  insert into public.products (id, name, raw) select v_id, name, '{"cost": 77, "commission": 12}'::jsonb from public.products where id = v_id
  on conflict (id) do update set raw = excluded.raw;
  perform pg_temp.as_member(v_edit);
  v_out := public.shop_product_write(jsonb_set(pg_temp.good('Clutch', 'C25-A'), '{fields,regular_price}', '820'), null);
  v_hist := public.shop_history_of('product', v_id::text);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  if v_hist::text like '%cost%' or v_hist::text like '%commission%' or v_hist::text like '%raw%' then
    raise exception '25.7: العمولة أو التكلفة دخلت التاريخ: %', v_hist;
  end if;
  -- المنتج زي ما هو على الموقع: نفس مفاتيح sf_product، ومفيش كلمة عمولة ولا تكلفة
  v_mirror := public.sf_product(v_id, 'en');
  if v_mirror is null then raise exception '25.7: المنتج مش على الموقع بعد الكتابة'; end if;
  if v_mirror::text like '%commission%' or v_mirror::text like '%cost%' then
    raise exception '25.7: العمولة أو التكلفة بانوا في رد الموقع';
  end if;
  if (v_mirror ->> 'name') <> 'Clutch' then raise exception '25.7: الاسم على الموقع %', v_mirror ->> 'name'; end if;
  if (v_mirror ->> 'path') <> '/product/c25-C25-A/' then
    raise exception '25.7: مسار المنتج على الموقع % مش العنوان الجديد', v_mirror ->> 'path';
  end if;
  raise notice '25.7 ok — the product is on the site at its new address, and neither the history nor the site answer carries a commission or a cost';
end $$;

-- 25.10: جلستين بيحفظوا نفس المنتج — التاني `stale`
do $$
declare
  v_edit text := '00000000-0000-4000-8000-000000431b02';
  v_id bigint;
  v_seen timestamptz;
  v_first jsonb;
  v_second jsonb;
  v_price text;
begin
  perform pg_temp.as_member(v_edit);
  select id, updated_at into v_id, v_seen from public.products where sku = 'C25-A' and lang = 'en';
  v_first := public.shop_product_write(jsonb_set(pg_temp.good('Clutch', 'C25-A'), '{fields,regular_price}', '900'), v_seen);
  if (v_first ->> 'ok')::boolean is not true then raise exception '25.10: الحفظ الأول اترفض: %', v_first; end if;
  v_second := public.shop_product_write(jsonb_set(pg_temp.good('Clutch', 'C25-A'), '{fields,regular_price}', '100'), v_seen);
  if (v_second ->> 'error') is distinct from 'stale' then
    raise exception '25.10: التاني مارجعش stale: %', v_second;
  end if;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  select regular_price::text into v_price from public.products where id = v_id;
  if v_price <> '900.00' then raise exception '25.10: السعر بقى % وال stale كتب', v_price; end if;
  raise notice '25.10 ok — a second save from a screen that saw the old version is refused with stale and writes nothing';
end $$;

rollback;
