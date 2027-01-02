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

-- 41.2: الدفعة بتكمّل من مكانها — الصفوف اللي اتكتبت مابتترجعش تاني، والبداية التانية مابتنسخش تاني
do $$
declare
  v_batch uuid;
  v_items jsonb := '[]'::jsonb;
  v_out jsonb; v_rows jsonb; v_row jsonb;
  v_i int;
  v_seen jsonb := '[]'::jsonb;
  v_first int[] := '{}';
  v_second int[] := '{}';
begin
  select jsonb_agg(jsonb_build_object('fields', jsonb_build_object('sku', 'B-' || i, 'name', 'Batch ' || i, 'status', 'draft')))
    into v_items from generate_series(1, 12) i;
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.studio_batches (title, state, status)
  values ('دفعة 41.2', jsonb_build_object('flow', 2, 'items', v_items), 'uploading')
  returning id into v_batch;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  v_out := public.shop_upload_begin(v_batch);
  if (v_out ->> 'rows')::int <> 12 or (v_out ->> 'begun')::boolean is not true then
    raise exception 'the batch did not begin with its 12 rows: %', v_out;
  end if;
  -- أول 5
  perform pg_temp.as_server();
  v_rows := public.shop_upload_take(v_batch, 5) -> 'rows';
  if jsonb_array_length(v_rows) <> 5 then raise exception 'the first take gave % rows, not 5', jsonb_array_length(v_rows); end if;
  for v_row in select * from jsonb_array_elements(v_rows) loop
    v_first := v_first || (v_row ->> 'row')::int;
    perform pg_temp.as_server();
    v_out := public.shop_upload_row_write(v_batch, (v_row ->> 'row')::int);
    if (v_out ->> 'ok')::boolean is not true then raise exception 'row % did not write: %', v_row ->> 'row', v_out; end if;
  end loop;
  if v_first <> array[0,1,2,3,4] then raise exception 'the first take was not the first five: %', v_first; end if;
  -- **الحارس:** النداء اللي بعده بيكمّل من 5، مش من 0 — لو الموضع كان في المتصفح أو اتقرا من الحالة،
  -- نفس الخمسة ترجع تاني والكتابة تتكرر.
  perform pg_temp.as_server();
  v_rows := public.shop_upload_take(v_batch, 5) -> 'rows';
  for v_row in select * from jsonb_array_elements(v_rows) loop
    v_second := v_second || (v_row ->> 'row')::int;
    perform pg_temp.as_server();
    v_out := public.shop_upload_row_write(v_batch, (v_row ->> 'row')::int);
  end loop;
  if v_second <> array[5,6,7,8,9] then
    raise exception 'the batch did not resume where it stopped — it took %', v_second;
  end if;
  for v_i in select unnest(v_first) loop
    if v_i = any (v_second) then raise exception 'row % was written twice', v_i; end if;
  end loop;
  -- الكتابة على صف خلص مابتكتبش تاني
  perform pg_temp.as_server();
  v_out := public.shop_upload_row_write(v_batch, 0);
  if (v_out ->> 'wrote')::boolean is not false or v_out ->> 'skipped' is distinct from 'done' then
    raise exception 'a done row was written again: %', v_out;
  end if;
  -- البداية التانية مابتنسخش تاني ومابتضيّعش الموضع
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  v_out := public.shop_upload_begin(v_batch);
  if (v_out ->> 'begun')::boolean is not false or (v_out ->> 'rows')::int <> 12 then
    raise exception 'a second begin re-snapshotted the batch: %', v_out;
  end if;
  perform pg_temp.as_server();
  v_out := public.shop_upload_progress(v_batch);
  if (v_out ->> 'done')::int <> 10 or (v_out ->> 'wait')::int <> 2 then
    raise exception 'the progress does not match what was written: %', v_out;
  end if;
  -- المُطفر (اتشوف بيحمر): `where r.batch_id = p_batch and r.state = 'wait'` في `shop_upload_take` بقت `where r.batch_id = p_batch` (الموضع اتقرا من غير حالة الصف) → «the batch did not resume where it stopped — it took {0,1,2,3,4}» — نفس الصفوف رجعت تاني، ده التكرار اللي 41.2 بيمنعه.
  raise notice '41.2 ok — the batch resumes from its own rows, a done row is not written twice, and a second begin keeps the position';
end $$;

-- 41.10: تعديل الدفعة بعد ما بدأت مابيغيّرش اللي بيتكتب — الكتابة من نسخة البداية
do $$
declare v_batch uuid; v_items jsonb; v_out jsonb; v_rows jsonb; v_sku text;
begin
  select jsonb_agg(jsonb_build_object('fields', jsonb_build_object('sku', 'S-' || i, 'name', 'Sheet ' || i, 'status', 'draft')))
    into v_items from generate_series(1, 3) i;
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.studio_batches (title, state, status)
  values ('دفعة 41.10', jsonb_build_object('flow', 2, 'items', v_items), 'uploading') returning id into v_batch;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  perform public.shop_upload_begin(v_batch);
  -- عضو عنده products.add بيعدّل الحالة بعد البداية: السعر والـSKU بتوع السطر الأول
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.studio_batches b
     set state = jsonb_set(b.state, '{items,0,fields,sku}', '"HACKED"')
   where b.id = v_batch;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  perform pg_temp.as_server();
  v_rows := public.shop_upload_take(v_batch, 3) -> 'rows';
  perform pg_temp.as_server();
  v_out := public.shop_upload_row_write(v_batch, 0);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the row did not write: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select p.sku into v_sku from public.products p where p.id = (v_out ->> 'product')::bigint;
  if v_sku is distinct from 'S-1' then raise exception 'the write took the edited state, not the snapshot: %', v_sku; end if;
  if exists (select 1 from public.products p where p.sku = 'HACKED') then raise exception 'the edited sku was written'; end if;
  -- المُطفر (اتشوف بيحمر): `shop_upload_row_write` قرا `studio_batches.state -> items -> row` بدل `v_row.item` → «the write took the edited state, not the snapshot: HACKED».
  raise notice '41.10 ok — the row writes the snapshot it began with, and an edit to the batch state does not reach it';
end $$;

-- 41.4: الصلاحية بتتقرا مع كل سطر — سحبها في نص الدفعة بيوقفها، و`may` سجل مش بوابة
do $$
declare v_batch uuid; v_items jsonb; v_out jsonb;
begin
  select jsonb_agg(jsonb_build_object('fields', jsonb_build_object('sku', 'N-' || i, 'name', 'No perm ' || i, 'status', 'draft')))
    into v_items from generate_series(1, 3) i;
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.studio_batches (title, state, status)
  values ('دفعة 41.4', jsonb_build_object('flow', 2, 'items', v_items), 'uploading') returning id into v_batch;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  perform public.shop_upload_begin(v_batch);
  -- السطر الأول بيتكتب عادي، والـ`may` بيتسجل بصلاحيته وقت البداية
  perform pg_temp.as_server();
  perform public.shop_upload_take(v_batch, 1);
  v_out := public.shop_upload_row_write(v_batch, 0);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the first row did not write: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if (select r.may ->> 'products.add' from public.shop_upload_rows r where r.batch_id = v_batch and r.row = 0) is distinct from 'F' then
    raise exception 'the row did not record the permission it began with';
  end if;
  -- **السحب في نص الدفعة:** الصلاحية اتشالت من العضو والدفعة شغالة — السطر اللي بعده بيقف
  update public.profiles p set custom_perms = '{"products.view":"F"}' where p.id = '00000000-0000-4000-8000-000000433a01';
  perform pg_temp.as_server();
  perform public.shop_upload_take(v_batch, 1);
  v_out := public.shop_upload_row_write(v_batch, 1);
  -- **الكتابة بتمنعها طبقتين:** الفحص هنا (بيسمّي السبب `no_permission` للشاشة) و`shop_product_write` جوّه
  --   (بتسأل `has_perm` بنفس الـclaims). اللي الحارس ده بيقيسه إن **الرد** بيبقى `no_permission`،
  --   والمُطفر بيورّي إن من غيره الرد بيبقى `write_failed` — الكتابة نفسها لسه ممنوعة بالطبقة الجوّانية.
  if v_out ->> 'error' is distinct from 'no_permission' then raise exception 'a revoked member''s row did not stop as no_permission: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  if exists (select 1 from public.products p where p.sku = 'N-2') then raise exception 'the refused row wrote a product anyway'; end if;
  if not exists (select 1 from public.shop_upload_rows r where r.batch_id = v_batch and r.row = 1 and r.state = 'failed' and r.why = 'no_permission') then
    raise exception 'the refused row was not marked failed with its reason';
  end if;
  -- **و`may` مش البوابة:** الصلاحية رجعت، والصف اللي `may` بتاعه بيقول ممنوع بيكتب
  update public.profiles p set custom_perms = '{"products.add":"F","products.edit":"F","products.view":"F"}' where p.id = '00000000-0000-4000-8000-000000433a01';
  update public.shop_upload_rows r set may = '{"products.add":"N"}' where r.batch_id = v_batch and r.row = 2;
  perform pg_temp.as_server();
  perform public.shop_upload_take(v_batch, 1);
  v_out := public.shop_upload_row_write(v_batch, 2);
  if (v_out ->> 'ok')::boolean is not true then
    raise exception 'the row was gated by its snapshot instead of the live permission: %', v_out;
  end if;
  raise notice '41.4 ok — the permission is read at each row: a mid-batch revoke stops it, and the recorded may is not the gate';
end $$;

-- 41.6: المخزون بيتكتب مرة واحدة — القطعة اللي خلصت بتظهر «خلص» مع أول لفّة، واللفّة اللي بعدها مابتخصمش تاني
do $$
declare v_out jsonb; v_q1 int; v_q2 int; v_s1 text; v_s2 text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.product_stock where sku in ('STK-1', 'STK-2');
  delete from public.products where id in (100000201, 100000202, 100000203);
  insert into public.products (id, name, lang, sku, status, stock_quantity, stock_status, translation_ids)
  values (100000201, 'Stock A', 'en', 'STK-1', 'publish', 5, 'instock', jsonb_build_object('ar', 100000202)),
         (100000202, 'مخزون أ', 'ar', 'STK-1', 'publish', 5, 'instock', jsonb_build_object('en', 100000201)),
         (100000203, 'Stock B', 'en', 'STK-2', 'publish', 3, 'instock', null);
  -- قطعة المبتكر خلصت: مفيش متاح في المخزن، ومفيش قطع جاهزة، والموقع لسه بيقول 5
  insert into public.product_stock (sku, maker_ready, site_sync, when_out, product_id)
  values ('STK-1', 0, true, 'out', 100000201);
  perform pg_temp.as_server();
  v_out := public.shop_stock_apply('STK-1');
  if (v_out ->> 'written')::int <> 1 then raise exception 'the due row was not written: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select p.stock_quantity, p.stock_status into v_q1, v_s1 from public.products p where p.id = 100000201;
  select p.stock_quantity, p.stock_status into v_q2, v_s2 from public.products p where p.id = 100000202;
  if v_q1 <> 0 or v_s1 <> 'outofstock' then raise exception 'the English row did not go out: % / %', v_q1, v_s1; end if;
  if v_q2 <> 0 or v_s2 <> 'outofstock' then raise exception 'the Arabic row did not go out: % / %', v_q2, v_s2; end if;
  -- اللفّة اللي بعدها: الصف مابقاش due، فمفيش كتابة تانية والرقم زي ما هو
  perform pg_temp.as_server();
  v_out := public.shop_stock_apply('STK-1');
  if (v_out ->> 'written')::int <> 0 then raise exception 'the same figure was written twice: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select p.stock_quantity into v_q1 from public.products p where p.id = 100000201;
  if v_q1 <> 0 then raise exception 'the second pass changed the figure: %', v_q1; end if;
  -- والصف اللي مالوش `product_stock` خالص مابيتلمسش
  if (select p.stock_quantity from public.products p where p.id = 100000203) <> 3 then
    raise exception 'a product with no stock row was changed';
  end if;
  -- المُطفر (اتشوف بيحمر): `set pushed = case when v_row.site_sync then v_want else null end` في `shop_stock_apply` بقت `set pushed = s.pushed` (الرقم اتكتب ومااتعلّمش) → «the same figure was written twice: {written: 1}».
  raise notice '41.6 ok — a finished piece reaches the site on the first pass (both languages), and a second pass writes nothing';
end $$;

-- 41.7: طقم من 3 قطع — بينشر على الموقع بقطعه وخصمه، وبيقف ويسمّي القطعة اللي مش على الموقع
do $$
declare v_out jsonb; v_bundle jsonb; v_b jsonb; v_cat bigint;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where id in (100000211, 100000212, 100000213, 100000214);
  insert into public.products (id, name, lang, sku, status, price, regular_price, translation_ids)
  values (100000211, 'Piece A', 'en', 'PC-A', 'publish', 100, 100, null),
         (100000212, 'Piece B', 'en', 'PC-B', 'publish', 50, 50, null),
         (100000213, 'Piece C', 'en', 'PC-C', 'draft', 30, 30, null);
  -- قسم الطقم: فرع «العروض المجمعة»
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  v_out := public.shop_category_save(jsonb_build_object('name', 'Bundles', 'name_ar', 'أطقم', 'slug', 'bundles41'));
  v_cat := (v_out ->> 'id')::bigint;
  v_bundle := jsonb_build_object('discount', 10, 'pieces', jsonb_build_array(
    jsonb_build_object('product', 100000211, 'qty', 1),
    jsonb_build_object('product', 100000212, 'qty', 2),
    jsonb_build_object('product', 100000213, 'qty', 1)));
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  -- قطعة مسودة = الطقم بيقف ويسمّيها
  v_out := public.shop_bundle_publish(jsonb_build_object('name', 'Bundle X', 'name_ar', 'طقم', 'category', v_cat, 'bundle', v_bundle));
  if v_out ->> 'error' is distinct from 'piece_missing' or not (v_out -> 'products') @> to_jsonb(100000213) then
    raise exception 'a bundle with a draft piece was published: %', v_out;
  end if;
  if exists (select 1 from public.products p where p.name = 'Bundle X') then raise exception 'the refused bundle was written anyway'; end if;
  -- القطعة بقت منشورة: الطقم بينشر، وقطعه وخصمه على المرآة
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.products p set status = 'publish' where p.id = 100000213;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  v_out := public.shop_bundle_publish(jsonb_build_object('name', 'Bundle X', 'name_ar', 'طقم', 'category', v_cat, 'bundle', v_bundle));
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the bundle did not publish: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select s.bundle into v_b from public.sf_products s where s.product_id = (v_out ->> 'id')::bigint;
  if v_b is distinct from v_bundle then raise exception 'the mirror does not carry the pieces: %', v_b; end if;
  if (select p.status from public.products p where p.id = (v_out ->> 'id')::bigint) is distinct from 'publish' then
    raise exception 'the bundle product is not published';
  end if;
  -- المُطفر (اتشوف بيحمر): فحص القطع في `shop_bundle_publish` بقى `if false` → «a bundle with a draft piece was published: {ok: true, id: 100000027}».
  raise notice '41.7 ok — a bundle publishes with its pieces and discount on the mirror, and a bundle with a piece not on the site is refused by number';
end $$;

-- 41.7b: الإعفاء بيتفتح بحجة على الدالة بعد التحقق — مستند فيه `bundle` من اللي بيكتب مابيشتريش الإعفاء
do $$
declare v_out jsonb; v_status text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where id in (select p.id from public.products p where p.sku = 'CRAFT-1');
  delete from public.woo_categories where id = 100000221;
  insert into public.woo_categories (id, name, slug, parent_id, name_ar) values (100000221, 'Craft', 'craft41', null, 'حرفة')
  on conflict (id) do nothing;
  -- قسم ومبتكر: الحاجة الوحيدة اللي فاضلة بين المستند ده والنشر هي السعر والصورة
  insert into public.vendors (id, name, status) values ('00000000-0000-4000-8000-000000433a11', 'مبتكر الحارس', 'active')
  on conflict (id) do nothing;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  -- مستند عادي، بلا سعر وبلا صورة، ومعه `bundle: {}` — لو الإعفاء كان بخانة في المستند كان هينشر
  v_out := public.shop_product_write(jsonb_build_object(
    'fields', jsonb_build_object('sku', 'CRAFT-1', 'name', 'Crafted', 'status', 'publish',
      'categories', jsonb_build_array(100000221), 'vendor_id', '00000000-0000-4000-8000-000000433a11'),
    'ar', jsonb_build_object('name', 'مصنوع'),
    'bundle', '{}'::jsonb), null);
  if (v_out ->> 'ok')::boolean is not true then raise exception 'the crafted write was refused outright: %', v_out; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select p.status into v_status from public.products p where p.sku = 'CRAFT-1' and p.lang is distinct from 'ar';
  if v_status is distinct from 'draft' then
    raise exception 'a crafted bundle field bought the exemption — the product is %', v_status;
  end if;
  if not (public.shop_product_check(jsonb_build_object('fields', jsonb_build_object('sku', 'CRAFT-1', 'name', 'Crafted', 'status', 'publish',
        'categories', jsonb_build_array(100000221), 'vendor_id', '00000000-0000-4000-8000-000000433a11'), 'bundle', '{}'::jsonb)) @>
        to_jsonb(jsonb_build_array(jsonb_build_object('word', 'price_missing')))) then
    raise exception 'the crafted product was stopped by something else, not the price: %',
      public.shop_product_check(jsonb_build_object('fields', jsonb_build_object('name', 'Crafted', 'categories', jsonb_build_array(100000221), 'vendor_id', '00000000-0000-4000-8000-000000433a11')));
  end if;
  if exists (select 1 from public.sf_products s join public.products p on p.id = s.product_id where p.sku = 'CRAFT-1' and s.bundle is not null) then
    raise exception 'the crafted bundle reached the mirror';
  end if;
  -- المُطفر (اتشوف بيحمر): `shop_product_check(p, p_bundle is not null)` في `shop_product_write` بقت `... or jsonb_typeof(p -> 'bundle') = 'object'` (الإعفاء بقى بخانة في المستند) → «a crafted bundle field bought the exemption — the product is publish».
  raise notice '41.7b ok — a bundle field sent by the writer buys nothing: the exemption opens only through the argument, after the server checks the pieces';
end $$;

-- 41.8: «منتجات فيها مشكلة» على كتالوج 5,000 منتج — الرقم مطبوع في السطر، مش الحكم بس
do $$
declare v_t0 timestamptz; v_ms numeric; v_out jsonb; v_rows int; v_n int; v_page2 jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where id between 100020001 and 100025000;
  -- 5,000 منتج منشور: نصهم سليم (سعر + صورة + قسم + مبتكر) ونصهم ناقص السعر — الفحص بيتنادى على كل واحد
  insert into public.products (id, name, lang, sku, status, regular_price, price, image_url, category_ids, vendor_id, updated_at)
  select 100020000 + g, 'Bulk ' || g, 'en', 'BLK-' || g, 'publish',
         case when g % 2 = 0 then 100 else null end,
         case when g % 2 = 0 then 100 else null end,
         case when g % 2 = 0 then 'https://ibtekr.club/media/2026/01/bulk-' || g || '.png' else null end,
         case when g % 2 = 0 then array[100000221]::bigint[] else '{}'::bigint[] end,
         case when g % 2 = 0 then '00000000-0000-4000-8000-000000433a11'::uuid else null end,
         clock_timestamp()
    from generate_series(1, 5000) g;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  v_t0 := clock_timestamp();
  v_out := public.shop_product_problems(1);
  v_ms := round(extract(epoch from clock_timestamp() - v_t0) * 1000);
  v_rows := jsonb_array_length(v_out -> 'rows');
  if v_rows <> 50 then raise exception 'the page did not come back with 50 rows: %', v_rows; end if;
  -- العدد الكلي مع الصفحة: 2,500 منتج ناقص السعر في الكتالوج اللي بنيناه (+ اللي سابته الحراس اللي قبله)،
  -- وثابت بين الصفحتين — العدد اللي بيتغيّر مع الصفحة مش عدد
  if (v_out ->> 'total')::int < 2500 then raise exception 'the total did not come with the page: %', v_out ->> 'total'; end if;
  v_page2 := public.shop_product_problems(2);
  if (v_page2 ->> 'total')::int <> (v_out ->> 'total')::int then
    raise exception 'the total changed between pages: % then %', v_out ->> 'total', v_page2 ->> 'total';
  end if;
  if (v_page2 -> 'rows' -> 0 ->> 'id') = (v_out -> 'rows' -> 0 ->> 'id') then raise exception 'page two is page one'; end if;
  if (v_out -> 'rows' -> 0 ->> 'id') is null then raise exception 'a row has no product: %', v_out -> 'rows' -> 0; end if;
  if jsonb_array_length(v_out -> 'rows' -> 0 -> 'checks') = 0 then raise exception 'a row has no problem on it'; end if;
  -- **الرقم مطبوع**: 900ms النهارده، والفشل عند 2000 — الانزياح بيبان قبل ما يبقى أحمر
  if v_ms > 2000 then raise exception 'the problem list took % ms on 5,000 products', v_ms; end if;
  -- المُطفر (اتشوف بيحمر): `limit 50 offset v_off` في `shop_product_problems` بقت `limit 5000` (حجم الصفحة اتنسي) → «the page did not come back with 50 rows: 5000». الحد الزمني (2000ms) **حزام أمان** مش هو اللي المُطفر بيثبته — الرقم نفسه بيطلع مطبوع في السطر كل مرة (974ms النهارده) عشان الانزياح يبان قبل ما يبقى أحمر.
  raise notice '41.8 ok — the problem list over 5,000 products came back in % ms (limit 2000): 50 rows and the total % on the same page, each row carrying its checks', v_ms, v_out ->> 'total';
end $$;

-- 41.3: نفس الشيت مرتين — التاني «مفيش فرق» لكل السطور وصفر كتابة
do $$
declare
  v_items jsonb; v_a uuid; v_b uuid; v_out jsonb; v_rows jsonb; v_row jsonb;
  v_wrote int := 0; v_products int;
begin
  select jsonb_agg(jsonb_build_object('fields', jsonb_build_object('sku', 'SAME-' || i, 'name', 'Same ' || i, 'status', 'draft')))
    into v_items from generate_series(1, 4) i;
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where sku like 'SAME-%';
  delete from public.studio_batches where title in ('دفعة 41.3 أ', 'دفعة 41.3 ب');
  insert into public.studio_batches (title, state, status) values ('دفعة 41.3 أ', jsonb_build_object('flow', 2, 'items', v_items), 'uploading') returning id into v_a;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  perform public.shop_upload_begin(v_a);
  perform pg_temp.as_server();
  v_out := public.shop_upload_run(v_a, 10);
  if (v_out ->> 'left')::int <> 0 then raise exception 'the first batch did not finish: %', v_out ->> 'left'; end if;
  -- نفس الشيت تاني: دفعة جديدة بنفس السطور
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.studio_batches (title, state, status) values ('دفعة 41.3 ب', jsonb_build_object('flow', 2, 'items', v_items), 'uploading') returning id into v_b;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  perform public.shop_upload_begin(v_b);
  perform pg_temp.as_server();
  v_out := public.shop_upload_run(v_b, 10);
  for v_row in select * from jsonb_array_elements(v_out -> 'done') loop
    if (v_row ->> 'ok')::boolean is not true then raise exception 'a row of the second batch failed: %', v_row; end if;
    if (v_row ->> 'wrote')::boolean is true then v_wrote := v_wrote + 1; end if;
  end loop;
  if v_wrote <> 0 then raise exception '% rows of the same sheet were written again', v_wrote; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select count(*) into v_products from public.products p where p.sku like 'SAME-%' and p.lang is distinct from 'ar';
  if v_products <> 4 then raise exception 'the second run made twins: % products for 4 rows', v_products; end if;
  -- المُطفر (اتشوف بيحمر): `'wrote', coalesce((v_out ->> 'wrote')::boolean, false)` في `shop_upload_row_write` بقت `'wrote', true` → «4 rows of the same sheet were written again». (ده بيثبت إن الحارس بيقرا الفرق اللي الكتابة بتبلّغ عنه؛ نصفه التاني — مفيش توأم — بيقيسه عدد المنتجات، ومُطفرُه هو شيل بحث الـSKU من `shop_product_write`، وده مش اتعمل.)
  raise notice '41.3 ok — the same sheet a second time wrote nothing (% rows, «مفيش فرق»), and made no twin', 4;
end $$;

-- 41.2 (بالحجم): 1,000 سطر في دفعة — الدالة بتكمّل على دفعات 10، ومفيش سطر بيتكتب مرتين
do $$
declare
  v_items jsonb; v_batch uuid; v_out jsonb; v_rounds int := 0; v_t0 timestamptz; v_ms numeric;
  v_done int; v_wait int; v_products int;
begin
  select jsonb_agg(jsonb_build_object('fields', jsonb_build_object('sku', 'BULK-' || i, 'name', 'Bulk row ' || i, 'status', 'draft')))
    into v_items from generate_series(1, 1000) i;
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where sku like 'BULK-%';
  insert into public.studio_batches (title, state, status) values ('دفعة 41.2 الكبيرة', jsonb_build_object('flow', 2, 'items', v_items), 'uploading')
  returning id into v_batch;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  perform public.shop_upload_begin(v_batch);
  perform pg_temp.as_server();
  v_t0 := clock_timestamp();
  loop
    v_out := public.shop_upload_run(v_batch, 10);
    v_rounds := v_rounds + 1;
    exit when (v_out ->> 'left')::int = 0 or v_rounds > 200;
  end loop;
  v_ms := round(extract(epoch from clock_timestamp() - v_t0) * 1000);
  select count(*) filter (where r.state = 'done'), count(*) filter (where r.state in ('wait', 'writing'))
    into v_done, v_wait from public.shop_upload_rows r where r.batch_id = v_batch;
  if v_done <> 1000 or v_wait <> 0 then raise exception 'the thousand did not finish: % done, % left', v_done, v_wait; end if;
  reset role; perform set_config('request.jwt.claims', '', true);
  select count(*) into v_products from public.products p where p.sku like 'BULK-%' and p.lang is distinct from 'ar';
  if v_products <> 1000 then raise exception 'the batch made % products for 1,000 rows', v_products; end if;
  -- **الرقم مطبوع**: الصفوف والوقت، مش «خلصت» بس
  raise notice '41.2 ok (بالحجم) — 1000 rows written in % rounds of 10, % ms, % products, none twice', v_rounds, v_ms, v_products;
end $$;

-- 41.4 (الدفعة): سطر شيت بـSKU فيه علامة اتجاه بيفشل بـbad_field — مش بيتكتب بشكل تاني (توأم)
do $$
declare v_batch uuid; v_items jsonb; v_out jsonb; v_bad int; v_products int;
begin
  v_items := jsonb_build_array(
    jsonb_build_object('fields', jsonb_build_object('sku', 'DIRTY-' || chr(8238) || '1', 'name', 'Dirty', 'status', 'draft')),
    jsonb_build_object('fields', jsonb_build_object('sku', 'CLEAN-1', 'name', 'Clean', 'status', 'draft')));
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where sku in ('CLEAN-1') or sku like 'DIRTY-%';
  delete from public.studio_batches where title = 'دفعة 41.4 SKU';
  insert into public.studio_batches (title, state, status) values ('دفعة 41.4 SKU', jsonb_build_object('flow', 2, 'items', v_items), 'uploading')
  returning id into v_batch;
  perform pg_temp.as_member('00000000-0000-4000-8000-000000433a01');
  perform public.shop_upload_begin(v_batch);
  perform pg_temp.as_server();
  v_out := public.shop_upload_run(v_batch, 10);
  -- الصف الوسخ: فشل بسبب مفهوم، مش غايب
  reset role; perform set_config('request.jwt.claims', '', true);
  if not exists (select 1 from public.shop_upload_rows r where r.batch_id = v_batch and r.row = 0 and r.state = 'failed' and r.why = 'bad_field') then
    raise exception 'the dirty SKU row did not fail with bad_field';
  end if;
  -- ومفيش منتج اتكتب بالاسم المنضّف — التوأم اللي كان هيحصل
  select count(*) into v_products from public.products p where p.sku like 'DIRTY-%';
  if v_products <> 0 then raise exception 'the dirty SKU was written anyway (% products)', v_products; end if;
  -- والسطر النضيف عدّى
  if not exists (select 1 from public.shop_upload_rows r where r.batch_id = v_batch and r.row = 1 and r.state = 'done') then
    raise exception 'the clean row did not write';
  end if;
  -- المُطفر (اتشوف بيحمر): فحص الـSKU في `shop_upload_row_write` بقى `if false` → «the dirty SKU row did not fail with bad_field». (لو الفحص اتشال، السطر بيتكتب بالـSKU الوسخ زي ما هو — والتوأم بييجي في الرفعة اللي بعده.)
  raise notice '41.4 ok (الدفعة) — a sheet row with a direction mark in its SKU fails as bad_field and writes nothing, and the clean row beside it goes through';
end $$;

rollback;

commit;
