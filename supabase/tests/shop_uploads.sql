-- SF-020 · صور الزبون على مستوى الـ SQL: الطلب، والتأكيد بعد قراية الملف، والمسح، والتنضيفة.
-- البريف: brief-SF-020-v1.md §3 و§4 · 20.4 · 20.5 · 20.6 · 20.10

-- 20.4: اللي اتقال لازم يطابق اللي السيرفر شافه، وإلا الصف gone
do $$
declare v jsonb; v_take jsonb;
begin
  v := public.shop_upload_new(jsonb_build_object('token_hash','u1','id','11111111-1111-1111-1111-111111111111',
    'ext','jpg','product',1,'field','photo','mime','image/jpeg','bytes',1000));
  if coalesce(v->>'path', '') !~ '^new/[0-9a-f]{32}\.jpg$' then raise exception '20.4: the path is not the server''s own'; end if;
  v_take := public.shop_photo_taken(jsonb_build_object('token_hash','u1','mime','image/jpeg','bytes',1000,'w',100,'h',100));
  if v_take is null then raise exception '20.4: a true file was refused'; end if;
  if (select state from public.shop_uploads where token_hash = 'u1') <> 'ready' then
    raise exception '20.4: a true file is not ready';
  end if;
  raise notice 'ok 20.4 · the file the server read is the file that was asked for, and it is ready';

  -- تاني مرة بنفس التوكن: مفيش
  if public.shop_photo_taken(jsonb_build_object('token_hash','u1','mime','image/jpeg','bytes',1000,'w',100,'h',100))
     is not null then raise exception '20.4: one token took two files'; end if;

  -- حجم كداب
  perform public.shop_upload_new(jsonb_build_object('token_hash','u2','id','22222222-2222-2222-2222-222222222222',
    'ext','png','mime','image/png','bytes',2000));
  if public.shop_photo_taken(jsonb_build_object('token_hash','u2','mime','image/png','bytes',9999,'w',10,'h',10))
     is not null then raise exception '20.4: a lying size was taken'; end if;
  if (select state from public.shop_uploads where token_hash = 'u2') <> 'gone' then
    raise exception '20.4: a lying size is not gone';
  end if;

  -- نوع كداب
  perform public.shop_upload_new(jsonb_build_object('token_hash','u3','id','33333333-3333-3333-3333-333333333333',
    'ext','jpg','mime','image/jpeg','bytes',2000));
  if public.shop_photo_taken(jsonb_build_object('token_hash','u3','mime','image/svg+xml','bytes',2000,'w',10,'h',10))
     is not null then raise exception '20.4: a lying type was taken'; end if;

  -- 41 مليون بكسل
  perform public.shop_upload_new(jsonb_build_object('token_hash','u4','id','44444444-4444-4444-4444-444444444444',
    'ext','png','mime','image/png','bytes',2000));
  if public.shop_photo_taken(jsonb_build_object('token_hash','u4','mime','image/png','bytes',2000,'w',7000,'h',7000))
     is not null then raise exception '20.4: 49 megapixels were taken'; end if;

  -- أبعاد صفر
  perform public.shop_upload_new(jsonb_build_object('token_hash','u5','id','55555555-5555-5555-5555-555555555555',
    'ext','png','mime','image/png','bytes',2000));
  if public.shop_photo_taken(jsonb_build_object('token_hash','u5','mime','image/png','bytes',2000,'w',0,'h',0))
     is not null then raise exception '20.4: a file with no size was taken'; end if;
  raise notice 'ok 20.4 · a lying size, a lying type, 49 megapixels and no size are all refused';
end $$;

-- 20.6: التوكن بيخص صورة واحدة، وصورة على أوردر مابتتمسحش ومابتتاخدش تاني
do $$
declare v_drop boolean;
begin
  insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, payment_title,
    payment_method, placed_at, origin)
  values (990900, '990900', 'منى', '01012345077',
    (select system_status from public.status_map order by sort nulls last limit 1), 'processing', 100,
    'الدفع عند الاستلام', 'cod', now(), 'store') on conflict (id) do nothing;
  update public.shop_uploads set order_id = 990900, state = 'ready' where token_hash = 'u1';
  v_drop := public.shop_upload_drop('u1');
  if v_drop then raise exception '20.6: a photo on an order was dropped'; end if;
  if (select state from public.shop_uploads where token_hash = 'u1') <> 'ready' then
    raise exception '20.6: a photo on an order is not ready any more';
  end if;
  perform public.shop_upload_new(jsonb_build_object('token_hash','u6','id','66666666-6666-6666-6666-666666666666',
    'ext','webp','mime','image/webp','bytes',500));
  if not public.shop_upload_drop('u6') then raise exception '20.6: a photo with no order was not dropped'; end if;
  if public.shop_upload_drop('u6') then raise exception '20.6: dropping twice said yes twice'; end if;
  if public.shop_upload_drop('nope') then raise exception '20.6: an unknown token said yes'; end if;
  raise notice 'ok 20.6 · a photo on an order stays, one with no order goes, and an unknown token is no';
end $$;

-- 20.5: التنضيفة بتشيل المتروك، وبتسيب صورة الأوردر
do $$
declare v_plan jsonb; v_paths text[]; v_n int;
begin
  update public.shop_uploads set made_at = now() - interval '4 hours' where token_hash in ('u2','u6');
  v_plan := public.shop_upload_plan(50);
  select array_agg(x) into v_paths from jsonb_array_elements_text(v_plan->'paths') x;
  if not ('new/22222222222222222222222222222222.png' = any (v_paths)) then
    raise exception '20.5: the lying upload is not in the plan';
  end if;
  if (select path from public.shop_uploads where token_hash = 'u1') = any (v_paths) then
    raise exception '20.5: the order''s photo is in the plan';
  end if;
  v_n := public.shop_upload_done(array(select (x)::uuid from jsonb_array_elements_text(v_plan->'ids') x));
  if (select state from public.shop_uploads where token_hash = 'u1') <> 'ready' then
    raise exception '20.5: the order''s photo was closed by the sweep';
  end if;
  raise notice 'ok 20.5 · the sweep takes the abandoned files and leaves the order''s photo alone (closed %)', v_n;
end $$;

-- 20.10: حدود الـ bucket على الـ bucket نفسه
do $$
declare v jsonb;
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'ok 20.10 · no storage schema here: the bucket''s own limits are checked where storage exists';
    return;
  end if;
  select to_jsonb(b) into v from storage.buckets b where b.id = 'shop-uploads';
  if v is null then raise exception '20.10: the bucket is not there'; end if;
  if coalesce((v->>'public')::boolean, true) then raise exception '20.10: the bucket is public'; end if;
  if coalesce((v->>'file_size_limit')::bigint, -1) <> 15728640 then raise exception '20.10: the size limit is not 15 MiB'; end if;
  if not (v->'allowed_mime_types') ? 'image/jpeg' then raise exception '20.10: jpeg is not allowed'; end if;
  if (v->'allowed_mime_types') ? 'image/svg+xml' then raise exception '20.10: svg is allowed'; end if;
  raise notice 'ok 20.10 · the bucket is private, 15 MiB, and the three picture types only';
end $$;

-- 20.6 (تابع): shop_facts بتقول كام صورة جاهزة لكل سطر، والسطر الناقص هو اللي السلة بترفضه
do $$
declare v jsonb; v_line jsonb;
begin
  v := public.shop_facts('ar', jsonb_build_array(
        jsonb_build_object('id', 1, 'qty', 1, 'answers', '[]'::jsonb, 'photos', jsonb_build_array('u1', 'nope'))),
        '{}');
  v_line := v->'lines'->0;
  if coalesce((v_line->'photos'->>'asked')::int, -1) <> 2 then raise exception '20.6: asked is not 2'; end if;
  if coalesce((v_line->'photos'->>'ready')::int, -1) <> 0 then
    raise exception '20.6: a photo already on an order was counted as ready';
  end if;
  v := public.shop_facts('ar', jsonb_build_array(
        jsonb_build_object('id', 1, 'qty', 1, 'answers', '[]'::jsonb)), '{}');
  if (v->'lines'->0->'photos') is not null then raise exception '20.6: a line with no photos grew a photos key'; end if;
  raise notice 'ok 20.6 · shop_facts counts the photos a line asks for and how many are ready, and adds nothing to a line with none';
end $$;

-- 20.6 (place): اللي place بتعمله بالظبط — الصورة بتتاخد مرة واحدة، والتانية مابتلاقيش صف
-- (الأوردر الكامل بيتجرب في shop_orders.sql، وplace بقت نسخة 0458 + البلوك ده؛ الاختبار ده بيثبت الشرط نفسه)
do $$
declare v_first int; v_second int;
begin
  perform public.shop_upload_new(jsonb_build_object('token_hash','p1','id','77777777-7777-7777-7777-777777777777',
    'ext','jpg','mime','image/jpeg','bytes',100));
  perform public.shop_photo_taken(jsonb_build_object('token_hash','p1','mime','image/jpeg','bytes',100,'w',10,'h',10));
  update public.shop_uploads set order_id = 990900
   where token_hash = 'p1' and state = 'ready' and order_id is null;
  get diagnostics v_first = row_count;
  update public.shop_uploads set order_id = 990900
   where token_hash = 'p1' and state = 'ready' and order_id is null;
  get diagnostics v_second = row_count;
  if v_first <> 1 then raise exception '20.6: a ready photo was not claimed'; end if;
  if v_second <> 0 then raise exception '20.6: a claimed photo was claimed again'; end if;
  if public.shop_upload_drop('p1') then raise exception '20.6: a claimed photo was dropped'; end if;
  raise notice 'ok 20.6 · a ready photo is claimed once, never twice, and never dropped once it is on an order';
end $$;

-- 20.11: الدالتين بعد التطبيق من الأول — shop_facts_base هي 0457 بحرفها، وshop_facts هي هي + الصور
-- (الاختبار ده بيشتغل بعد ما كل الميجريشنز اتطبقت بالترتيب من قاعدة فاضية، فالتطبيق نفسه هو اللي بيتثبت)
do $$
declare v_base jsonb; v_new jsonb; v_key text; v_i int; v_n int; v_line jsonb;
begin
  -- الدالتين موجودين مرة واحدة بالظبط، بأرجمينتسهم
  select count(*) into v_n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.proname = 'shop_facts' and p.pronargs = 3;
  if v_n <> 1 then raise exception '20.11: shop_facts is defined % times, not once', v_n; end if;
  select count(*) into v_n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.proname = 'shop_facts_base' and p.pronargs = 3;
  if v_n <> 1 then raise exception '20.11: shop_facts_base is defined % times, not once', v_n; end if;

  -- shop_facts_base هي 0457 نفسها: مابتعرفش حاجة عن الصور
  if (select prosrc from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
       where ns.nspname = 'public' and p.proname = 'shop_facts_base' and p.pronargs = 3)
     ~* 'shop_uploads|photos' then
    raise exception '20.11: shop_facts_base is not 0457''s own body';
  end if;
  if (select prosrc from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
       where ns.nspname = 'public' and p.proname = 'shop_facts' and p.pronargs = 3)
     !~* 'shop_facts_base' then
    raise exception '20.11: shop_facts does not stand on shop_facts_base';
  end if;

  -- نفس المدخل للدالتين: كل حاجة زي ما هي، والسطور هي هي بعد ما نشيل photos، والسطور مابتزيدش مفتاح
  perform public.shop_upload_new(jsonb_build_object('token_hash','n1','id','88888888-8888-8888-8888-888888888888',
    'ext','jpg','mime','image/jpeg','bytes',100));
  perform public.shop_photo_taken(jsonb_build_object('token_hash','n1','mime','image/jpeg','bytes',100,'w',10,'h',10));
  v_base := public.shop_facts_base('ar', jsonb_build_array(
    jsonb_build_object('id', 1, 'qty', 2, 'answers', '[]'::jsonb, 'photos', jsonb_build_array('n1', 'nope')),
    jsonb_build_object('id', 2, 'qty', 1, 'answers', '[]'::jsonb)), '{}');
  v_new := public.shop_facts('ar', jsonb_build_array(
    jsonb_build_object('id', 1, 'qty', 2, 'answers', '[]'::jsonb, 'photos', jsonb_build_array('n1', 'nope')),
    jsonb_build_object('id', 2, 'qty', 1, 'answers', '[]'::jsonb)), '{}');

  if jsonb_typeof(v_base->'lines') <> 'array' or jsonb_array_length(v_base->'lines') <> 2 then
    raise exception '20.11: shop_facts_base does not answer the two lines';
  end if;
  if (v_base->'lines'->0) ? 'photos' or (v_base->'lines'->1) ? 'photos' then
    raise exception '20.11: shop_facts_base grew a photos key';
  end if;
  for v_key in select jsonb_object_keys(v_base) loop
    if v_key <> 'lines' and v_base->v_key is distinct from v_new->v_key then
      raise exception '20.11: shop_facts changed the key %', v_key;
    end if;
  end loop;
  for v_i in 0..1 loop
    if (v_base->'lines'->v_i) is distinct from ((v_new->'lines'->v_i) - 'photos') then
      raise exception '20.11: line % is not the same line', v_i;
    end if;
  end loop;

  -- والزيادة الوحيدة: asked وready، والجاهزة اللي مالهاش أوردر بس
  v_line := v_new->'lines'->0;
  if coalesce((v_line->'photos'->>'asked')::int, -1) <> 2
     or coalesce((v_line->'photos'->>'ready')::int, -1) <> 1 then
    raise exception '20.11: the photos block is not asked 2 / ready 1';
  end if;
  if (v_new->'lines'->1) ? 'photos' then raise exception '20.11: a line with no photos grew one'; end if;
  raise notice 'ok 20.11 · a fresh apply leaves one shop_facts (0457 + photos) and one untouched shop_facts_base';
end $$;

-- 20.7: مفيش لينك عام — الفريق بـ orders.view، والمبتكر بخطّه هو بس
do $$
declare v_n int; v_id uuid; v_line bigint;
begin
  -- صورة على خط المبتكر نفسه
  perform public.shop_upload_new(jsonb_build_object('token_hash','v1','id','99999999-9999-4999-8999-999999999999',
    'ext','jpg','mime','image/jpeg','bytes',100));
  perform public.shop_photo_taken(jsonb_build_object('token_hash','v1','mime','image/jpeg','bytes',100,'w',10,'h',10));
  select id into v_id from public.shop_uploads where token_hash = 'v1';
  insert into public.vendors (id, name) values ('55555555-6666-4777-8888-999999999999', 'Maker Two')
    on conflict (id) do nothing;
  insert into public.order_items (id, order_id, vendor_id, name, qty, total, unit_price, answers)
    values (2000000000002, 990900, '55555555-6666-4777-8888-999999999999', 'لوحة', 1, 500, 500,
      jsonb_build_array(jsonb_build_object('field','photo','value',jsonb_build_array(v_id))))
    on conflict (id) do nothing;
  update public.shop_uploads set order_id = 990900 where token_hash = 'v1';

  -- المبتكر: خطّه هو بس
  select count(*) into v_n from public.shop_photos_vendor(990900, '55555555-6666-4777-8888-999999999999');
  if v_n <> 1 then raise exception '20.7: the maker saw % photos of their own line, not 1', v_n; end if;
  select line into v_line from public.shop_photos_vendor(990900, '55555555-6666-4777-8888-999999999999');
  if v_line <> 2000000000002 then raise exception '20.7: the maker was shown line %', v_line; end if;
  select count(*) into v_n from public.shop_photos_vendor(990900, '66666666-7777-4888-9999-aaaaaaaaaaaa');
  if v_n <> 0 then raise exception '20.7: another maker saw % photos', v_n; end if;

  -- الفريق: من غير orders.view مفيش ولا صف
  select count(*) into v_n from public.shop_photos_of(990900);
  if v_n <> 0 then raise exception '20.7: a caller without orders.view was given % photos', v_n; end if;
  select count(*) into v_n from public.shop_photos_of(1);
  if v_n <> 0 then raise exception '20.7: an order that is not there answered rows'; end if;
end $$;

-- 20.7 (تابع): وبـ orders.view الصورة بتظهر — الشرط هو اللي بيفرق، مش الصف الغايب
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000aa', 'sf020@example.test')
  on conflict (id) do nothing;
insert into public.profiles (id, role_id, status, name, email)
  values ('00000000-0000-4000-8000-0000000000aa', 'admin', 'active', 'مدير', 'sf020@example.test')
  on conflict (id) do nothing;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000aa","role":"authenticated"}';
do $$
declare v_n int;
begin
  select count(*) into v_n from public.shop_photos_of(990900);
  if v_n <> 1 then raise exception '20.7: a member with orders.view saw % photos, not 1', v_n; end if;
end $$;
reset role;
set local request.jwt.claims = '{}';
do $$
declare v_n int;
begin
  select count(*) into v_n from public.shop_photos_of(990900);
  if v_n <> 0 then raise exception '20.7: a caller without a member saw % photos', v_n; end if;
  raise notice 'ok 20.7 · no public link: a member with orders.view sees the photo, without it no rows, and a maker sees only their own line';
end $$;


-- 20.12: الصورة مابتتحجزش غير لصاحبها (الجلسة اللي رفعتها)، والإجابات بتتخزن بالـ uuid بس، والفاشل مابيحرقش الحجز
do $$
declare
  v_vendor uuid := '77777777-8888-4999-8aaa-bbbbbbbbbbbb';
  v_key uuid := '88888888-9999-4aaa-8bbb-cccccccccccc';
  v_upload uuid; v_token text := repeat('k', 64); v_ask jsonb; v_out jsonb; v_answers jsonb;
begin
  insert into public.vendors (id, name) values (v_vendor, 'Maker Three') on conflict (id) do nothing;
  insert into public.products (id, name, vendor_id, price, status, translation_ids)
    values (9501, 'سجادة', v_vendor, 2650, 'publish', '{"ar":9501,"en":9501}'::jsonb) on conflict (id) do nothing;
  insert into public.shop_uploads (token_hash, path, product_id, field, mime, bytes, state, tag, done_at)
    values (v_token, 'new/' || replace(gen_random_uuid()::text, '-', '') || '.jpg', 9501, 'photo', 'image/jpeg',
      100, 'ready', 'session:aa11', now())
    on conflict (token_hash) do update set state = 'ready', order_id = null
    returning id into v_upload;

  v_ask := jsonb_build_object(
    'key', v_key, 'ask_hash', repeat('b', 64), 'lang', 'ar', 'source', 'store', 'terms', true,
    'phone_tag', 'tag-9', 'token_hash', repeat('d', 64), 'coupons', '[]'::jsonb, 'device', 'session:bb22',
    'lines', jsonb_build_array(jsonb_build_object('at', 0, 'id', 9501, 'variation', null, 'qty', 1,
      'vendor', v_vendor, 'name', 'سجادة', 'sku', 'RG-1', 'unit', 2650, 'sum', 2650, 'off', 0,
      'path', '/product/rug/', 'pic', null, 'picked', '[]'::jsonb, 'store', 'Maker Three', 'days', 3,
      'eta', '{"from":"2027-02-10","to":"2027-02-17"}'::jsonb, 'was', null, 'left', 5,
      'photos', jsonb_build_array(v_token),
      'answers', jsonb_build_array(
        jsonb_build_object('field', 'name', 'value', 'سلمى'),
        jsonb_build_object('field', 'photo', 'value', jsonb_build_array(v_token))))),
    'person', jsonb_build_object('name', 'سلمى محمود', 'phone', '01012345099'),
    'to', jsonb_build_object('state', 'EG-01', 'area', 'المعادي', 'areaId', '12', 'street', '12 شارع 9',
      'mark', ''),
    'pay', jsonb_build_object('kind', 'cod'),
    'quote', jsonb_build_object('sums', jsonb_build_object('goods', 2650, 'off', 0, 'ship', 150, 'total', 2800),
      'deposit', 30, 'pay', jsonb_build_object('words', 'الدفع عند الاستلام')));

  -- جهاز تاني: الصورة مش بتاعته، فالأوردر كله بيرجع والصورة لسه قابلة للحجز
  begin
    perform public.shop_place(v_ask);
    raise exception '20.12: another device claimed the photo';
  exception when sqlstate 'P0001' then null;
  end;
  if (select order_id from public.shop_uploads where id = v_upload) is not null then
    raise exception '20.12: the failed order kept the photo';
  end if;

  -- نفس الجهاز: الأوردر بيعدي، والإجابة بتتخزن بالـ uuid
  v_ask := jsonb_set(v_ask, '{device}', '"session:aa11"');
  v_out := public.shop_place(v_ask);
  if (v_out->>'order') is null then raise exception '20.12: the retry made no order: %', v_out; end if;
  if (select order_id from public.shop_uploads where id = v_upload) is null then
    raise exception '20.12: the photo was not claimed by its own device';
  end if;
  select answers into v_answers from public.order_items where order_id = (v_out->>'order')::bigint limit 1;
  if v_answers::text like '%' || v_token || '%' then
    raise exception '20.12: the token was written into the line''s answers';
  end if;
  if not (v_answers @> jsonb_build_array(jsonb_build_object('field', 'photo',
        'value', jsonb_build_array(v_upload::text)))) then
    raise exception '20.12: the line does not carry the photo''s uuid: %', v_answers;
  end if;
  raise notice 'ok 20.12 · a photo is claimed by its own device only, the answers hold the uuid and never the token, and a failed order leaves it claimable';
end $$;
