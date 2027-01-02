-- SF-041 · حراس الدفعات (0490). كل واحد بيتشوف وهو بيفشل قبل ما يعدّي، والمُطفر مكتوب فوقه.
begin;

do $$ begin
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000433a01', 'batch.dev@ibtekr.local')
  on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-000000433a01', 'بادئ الدفعة', 'batch.dev@ibtekr.local', 'viewer', 'active',
          '{"products.add":"F","products.edit":"F","products.view":"F"}')
  on conflict (id) do nothing;
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000433a02', 'nobatch.dev@ibtekr.local')
  on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-000000433a02', 'بلا صلاحية', 'nobatch.dev@ibtekr.local', 'viewer', 'active', '{"products.view":"F"}')
  on conflict (id) do nothing;
end $$;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;
-- السيرفر: الدالة اللي بتنادي `take` و`row_write` (service_role) — مافيش عضو، والصفوف هي اللي بتقول صلاحيتها
create or replace function pg_temp.as_server() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end $$;


-- 41.4 (القايمة والقيمة) — **حارس واحد دلالي:** كل عمود في القايمة المسموحة بياخد قيمة شيت مميزة،
-- الدفعة بتتكتب، والقيمة بتتدوّر في صف المنتج أو صفه العربي. مفيش فحص على نص الدالة: عمود في تعليق
-- ماينفعش يعدّي، وعمود بيتقرا باسم تاني مايفشلش. اللي مش بيتقاس بيتقال سببه هنا.
do $$
declare
  -- الأعمدة اللي محتاجة صف خارجي موجود الأول (فئة · ماركة · صورة · مبتكر) — سبب مش «مش مفتاح خارجي»
  v_skipped text[] := array['categories', 'brands', 'pictures', 'vendor_id', 'status']; -- status بيتقاس تحت على عموده
  v_cases jsonb := jsonb_build_object(
    'sku', 'sku-token', 'name', 'name-token',
    'name_ar', 'اسم-مميز', 'slug', 'slug-token-en', 'slug_ar', 'slug-token-ar',
    'description', 'وصف-إنجليزي-مميز', 'description_ar', 'وصف-عربي-مميز',
    'short_description', 'short-token', 'short_description_ar', 'short-ar-token',
    'seo_title', 'seo-title-token', 'seo_title_ar', 'seo-title-ar-token',
    'seo_description', 'seo-desc-token', 'seo_description_ar', 'seo-desc-ar-token',
    'regular_price', 1111, 'sale_price', 999, 'stock_status', 'outofstock',
    'stock_quantity', 7, 'backorders', 'notify', 'low_stock_amount', 3,
    'shipping_class', 'fragile', 'weight', '2.5', 'featured', true, 'manage_stock', true,
    'tags', jsonb_build_array('tag-token'),
    'attributes', jsonb_build_array(jsonb_build_object('key', 'pa_color', 'terms', jsonb_build_array('attr-token'))));
  -- القيم اللي نصّها جوّه المصفوفة/الكائن (مش `#>> '{}'` اللي بيرجّع الـJSON كله)
  v_tokens jsonb := jsonb_build_object('tags', 'tag-token', 'attributes', 'attr-token');
  v_col text;
  v_val jsonb;
  v_token text;
  v_sku text;
  v_batch uuid;
  v_text text;
  v_seen int := 0;
  v_missing text[] := '{}';
begin
  -- أي عمود في القايمة مالوش قيمة اختبار = وعد من غير دليل (بما فيهم الجديد اللي حد يضيفه)
  foreach v_col in array public.shop_upload_columns() loop
    if not (v_col = any (v_skipped)) and not (v_cases ? v_col) then v_missing := v_missing || v_col; end if;
  end loop;
  if array_length(v_missing, 1) > 0 then
    raise exception 'the allowlist promises columns with no test value: %', v_missing;
  end if;
  for v_col, v_val in select key, value from jsonb_each(v_cases) loop
    -- البوليانات بتتقاس تحت على عمودها (صف الداتابيز بيكتب 't' مش 'true')
    if v_col in ('featured', 'manage_stock') then v_seen := v_seen + 1; continue; end if;
    v_token := coalesce(v_tokens ->> v_col, btrim(v_val #>> '{}'));
    v_sku := case when v_col = 'sku' then btrim(v_val #>> '{}') else 'COL-' || v_col end;
    reset role; perform set_config('request.jwt.claims', '', true);
    insert into public.studio_batches (title, state, status) values ('عمود ' || v_col, jsonb_build_object('flow', 2,
      'items', jsonb_build_array(jsonb_build_object('fields',
        jsonb_build_object('sku', v_sku, 'name', 'Row for ' || v_col, 'status', 'draft')
          || jsonb_build_object(v_col, v_val)))), 'uploading')
    returning id into v_batch;
    set role authenticated;
    perform set_config('request.jwt.claims',
      '{"sub":"00000000-0000-4000-8000-000000433a01","role":"authenticated","aal":"aal2"}', false);
    perform public.shop_upload_begin(v_batch);
    reset role; perform set_config('request.jwt.claims', '', true);
    perform public.shop_upload_run(v_batch, 10);
    select coalesce(string_agg(p::text || ' ' || coalesce(sp::text, ''), ' '), '')
      into v_text
      from public.products p left join public.sf_products sp on sp.product_id = p.id
     where p.sku = v_sku
        or p.id = (select (p2.translation_ids ->> 'ar')::bigint from public.products p2 where p2.sku = v_sku);
    if position(v_token in v_text) = 0 then v_missing := v_missing || v_col; end if;
    v_seen := v_seen + 1;
  end loop;
  if array_length(v_missing, 1) > 0 then
    raise exception 'sheet values that never landed: % (of % columns tried)', v_missing, v_seen;
  end if;
  -- `status`: بيتقاس على منتج **كامل** — publish لازم يعدّي الفحص ويفضل publish. لو الشيت مالوش لازمة،
  -- الصف بيرجع draft (الافتراضي) والحارس يحمر. (draft لوحده مايثبتش حاجة: هو الافتراضي.)
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.vendors (id, name, woo_vendor_id) values ('00000000-0000-4000-8000-000000433a99', 'مبتكر الاختبار', 43399)
  on conflict (id) do nothing;
  insert into public.studio_batches (title, state, status) values ('عمود status', jsonb_build_object('flow', 2,
    'items', jsonb_build_array(jsonb_build_object('fields', jsonb_build_object('sku', 'COL-status',
      'name', 'Row for status', 'status', 'publish', 'regular_price', 500,
      'pictures', jsonb_build_array(43301), 'categories', jsonb_build_array(1),
      'vendor_id', '00000000-0000-4000-8000-000000433a99')))), 'uploading')
  returning id into v_batch;
  set role authenticated;
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000433a01","role":"authenticated","aal":"aal2"}', false);
  perform public.shop_upload_begin(v_batch);
  reset role; perform set_config('request.jwt.claims', '', true);
  perform public.shop_upload_run(v_batch, 10);
  if not exists (select 1 from public.products p where p.sku = 'COL-status' and p.status = 'publish') then
    raise exception 'the sheet''s status was not read: a complete row asked for publish and came back %',
      (select p.status from public.products p where p.sku = 'COL-status');
  end if;
  v_seen := v_seen + 1;
  -- البوليانات مالهاش نص في صف الداتابيز ('t' مش 'true')، فبتتقاس على عمودها
  insert into public.studio_batches (title, state, status) values ('عمود featured', jsonb_build_object('flow', 2,
    'items', jsonb_build_array(jsonb_build_object('fields', jsonb_build_object('sku', 'COL-bool',
      'name', 'Row for booleans', 'status', 'draft', 'featured', true, 'manage_stock', true)))), 'uploading')
  returning id into v_batch;
  set role authenticated;
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000433a01","role":"authenticated","aal":"aal2"}', false);
  perform public.shop_upload_begin(v_batch);
  reset role; perform set_config('request.jwt.claims', '', true);
  perform public.shop_upload_run(v_batch, 10);
  if not exists (select 1 from public.products p where p.sku = 'COL-bool' and p.featured is true and p.manage_stock is true) then
    raise exception 'the boolean columns did not land: featured/manage_stock are not true on the written row';
  end if;
  raise notice '41.4 ok (القايمة والقيمة) — % allowlisted columns carried their sheet value into the written rows, and the only untested ones are the four external keys',
    v_seen;
end $$;

commit;
