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

-- 41.2 بالحجم التاني: **2,000 سطر بأسامي ووصف كامل باللغتين** — نفس الحراس، بس السيناريو اللي البريف سماه
do $$
declare
  v_batch uuid;
  v_items jsonb := '[]'::jsonb;
  v_out jsonb;
  v_rounds int := 0;
  v_t0 timestamptz;
  v_ms int;
  v_done int; v_wait int; v_products int; v_ar int; v_ar_desc int;
begin
  select jsonb_agg(jsonb_build_object('fields', jsonb_build_object(
      'sku', 'BULK2-' || i,
      'name', 'Bulk two row ' || i,
      'description', 'A full English description for row ' || i || ', long enough to be stored whole.',
      'name_ar', 'صف الجملة ' || i,
      'description_ar', 'وصف عربي كامل للصف ' || i || '، بطول كفاية إنه يتخزن كله.',
      'status', 'draft')))
    into v_items from generate_series(1, 2000) i;
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where sku like 'BULK2-%';
  insert into public.studio_batches (title, state, status)
  values ('دفعة 41.2 بألفين سطر', jsonb_build_object('flow', 2, 'items', v_items), 'uploading')
  returning id into v_batch;
  set role authenticated;
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000433a01","role":"authenticated","aal":"aal2"}', false);
  perform public.shop_upload_begin(v_batch);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  v_t0 := clock_timestamp();
  loop
    v_out := public.shop_upload_run(v_batch, 10);
    v_rounds := v_rounds + 1;
    exit when (v_out ->> 'left')::int = 0 or v_rounds > 400;
  end loop;
  v_ms := round(extract(epoch from clock_timestamp() - v_t0) * 1000);
  select count(*) filter (where r.state = 'done'), count(*) filter (where r.state in ('wait', 'writing'))
    into v_done, v_wait from public.shop_upload_rows r where r.batch_id = v_batch;
  if v_done <> 2000 or v_wait <> 0 then raise exception 'the two thousand did not finish: % done, % left', v_done, v_wait; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select count(*) into v_products from public.products p where p.sku like 'BULK2-%' and p.lang is distinct from 'ar';
  if v_products <> 2000 then raise exception 'the batch made % products for 2,000 rows', v_products; end if;
  -- الترجمة العربية اتكتبت لكل صف: الاسم والوصف
  -- الترجمة العربية: الصف بيتعمل لكل سطر. الوصف العربي بيتطبع كرقم لأنه **مش** بيتكتب (عيب مفتوح،
  -- مسجّل في request §5 و§6) — الحارس مابيدّعيش حاجة مش متأكد منها.
  -- الصف العربي اتعمل لكل سطر (العدد)، والنص نفسه بيتقاس في 41.2b — عشان المُطفر يقع على النص مش على عدّاد
  select count(*) into v_ar from public.products p join public.sf_products sp on sp.product_id = p.id
   where p.lang = 'ar' and coalesce(p.name, '') <> '';
  if v_ar <> 2000 then raise exception 'only % of 2,000 rows got their Arabic row', v_ar; end if;
  select count(*) into v_ar_desc from public.products p join public.sf_products sp on sp.product_id = p.id
   where p.lang = 'ar' and coalesce(sp.description, '') <> '';
  raise notice '41.2 ok (بألفين سطر باللغتين) — 2000 rows written in % rounds of 10, % ms, % products + % Arabic rows (% with an Arabic description), none twice', v_rounds, v_ms, v_products, v_ar, v_ar_desc;
end $$;

-- 41.2b: الوصف العربي بيوصل **زي ما الشيت كتبه** — على الصف العربي نفسه بالنص، مش عدد صفوف.
-- (البذرة الصغيرة كانت بتعدّ المنتجات الإنجليزية بس، فالعيب ده ماكانش بيبان.)
do $$
declare
  v_en bigint;
  v_ar bigint;
  v_name text;
  v_desc text;
begin
  select p.id into v_en from public.products p where p.sku = 'BULK2-7' and p.lang is distinct from 'ar';
  select (p.translation_ids ->> 'ar')::bigint into v_ar from public.products p where p.id = v_en;
  select p.name, sp.description into v_name, v_desc
    from public.products p join public.sf_products sp on sp.product_id = p.id where p.id = v_ar;
  if v_name is distinct from 'صف الجملة 7' then
    raise exception 'the Arabic row carries % as its name, not the sheet''s Arabic name', coalesce(v_name, 'NULL');
  end if;
  if v_desc is distinct from 'وصف عربي كامل للصف 7، بطول كفاية إنه يتخزن كله.' then
    raise exception 'the Arabic row carries % as its description, not the sheet''s Arabic description', coalesce(v_desc, 'NULL');
  end if;
  raise notice '41.2b ok — the Arabic row carries the sheet''s own name and description, not the English copy';
end $$;

-- 41.2c: عمود `slug_ar` بيوصل — الصف العربي بياخد الـslug اللي الشيت كتبه، مش slug إنجليزي
do $$
declare
  v_batch uuid;
  v_out jsonb;
  v_ar bigint;
  v_path text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.studio_batches (title, state, status) values ('دفعة السلاج', jsonb_build_object('flow', 2,
    'items', jsonb_build_array(jsonb_build_object('fields', jsonb_build_object(
      'sku', 'SLUG-1', 'name', 'Arabic slug row', 'slug', 'arabic-slug-row',
      'name_ar', 'صف السلاج', 'slug_ar', 'shal-kattan-ar', 'status', 'draft')))), 'uploading')
  returning id into v_batch;
  set role authenticated;
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000433a01","role":"authenticated","aal":"aal2"}', false);
  perform public.shop_upload_begin(v_batch);
  reset role; perform set_config('request.jwt.claims', '', true);
  perform public.shop_upload_run(v_batch, 10);
  select (p.translation_ids ->> 'ar')::bigint into v_ar from public.products p where p.sku = 'SLUG-1';
  select p.permalink into v_path from public.products p where p.id = v_ar;
  if v_path is null or position('shal-kattan-ar' in v_path) = 0 then
    raise exception 'the Arabic row''s path is %, not the slug the sheet wrote', coalesce(v_path, 'NULL');
  end if;
  raise notice '41.2c ok — the Arabic row carries the slug the sheet wrote (%), not an English one', v_path;
end $$;

-- 41.4 (عمود): عمود الشيت اللي الكاتب مايعرفهوش بيوقف الدفعة **باسمه**، بدل ما يتخزن ويختفي
do $$
declare
  v_batch uuid;
  v_out jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.studio_batches (title, state, status) values ('دفعة بعمود غريب', jsonb_build_object('flow', 2,
    'items', jsonb_build_array(jsonb_build_object('fields', jsonb_build_object(
      'sku', 'BADCOL-1', 'name', 'Row with a column nobody knows', 'color_ar', 'بني', 'status', 'draft')))), 'uploading')
  returning id into v_batch;
  set role authenticated;
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000433a01","role":"authenticated","aal":"aal2"}', false);
  v_out := public.shop_upload_begin(v_batch);
  reset role; perform set_config('request.jwt.claims', '', true);
  if (v_out ->> 'ok')::boolean then raise exception 'a sheet with an unknown column began: %', v_out; end if;
  if v_out ->> 'error' is distinct from 'bad_column' then raise exception 'the refusal was % not bad_column', v_out; end if;
  if not (v_out -> 'columns') ? 'color_ar' then
    raise exception 'the refusal did not name the column: %', v_out -> 'columns';
  end if;
  if jsonb_array_length(coalesce(v_out -> 'known', '[]'::jsonb)) < 20 then
    raise exception 'the refusal did not say what the upload knows: %', v_out -> 'known';
  end if;
  raise notice '41.4 ok (عمود) — a sheet carrying an unknown column was refused by name (%), not stored and lost',
    v_out -> 'columns';
end $$;

-- 41.4 (عمود فاضي): عمود زي`Column1` اللي إكسل بيسبه في الآخر، فاضي في كل السطور، مابيرفضش الدفعة —
  -- وإلا الرفض بيمنع الاستعمال العادي وهو بيحميه.
do $$
declare
  v_batch uuid;
  v_out jsonb;
  v_rows int;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.studio_batches (title, state, status) values ('دفعة بعمود فاضي', jsonb_build_object('flow', 2,
    'items', jsonb_build_array(
      jsonb_build_object('fields', jsonb_build_object('sku', 'EMPTYCOL-1', 'name', 'Row one', 'Column1', '', 'notes', null, 'status', 'draft')),
      jsonb_build_object('fields', jsonb_build_object('sku', 'EMPTYCOL-2', 'name', 'Row two', 'Column1', '   ', 'status', 'draft')))), 'uploading')
  returning id into v_batch;
  set role authenticated;
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000433a01","role":"authenticated","aal":"aal2"}', false);
  v_out := public.shop_upload_begin(v_batch);
  if (v_out ->> 'ok')::boolean is not true then
    raise exception 'a sheet with a trailing empty column was refused: %', v_out;
  end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  perform public.shop_upload_run(v_batch, 10);
  select count(*) into v_rows from public.products p where p.sku like 'EMPTYCOL-%';
  if v_rows <> 2 then raise exception 'the empty-column sheet wrote % products, not 2', v_rows; end if;
  raise notice '41.4 ok (عمود فاضي) — a trailing empty column (Column1, notes) does not refuse the batch: % rows written', v_rows;
end $$;

commit;
