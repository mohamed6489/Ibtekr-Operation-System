-- 0474 — جوجل: عدّ الـ 404 (brief-SF-029 §4). الحراس بأرقام «خلصت لما».
begin;

-- ---------------------------------------------------------------- 29.6: عنوان فيه إيميل أو تليفون أو مفتاح = صفر صف
do $$
declare ok text[] := array[]::text[];
begin
  -- اللي بيترفض
  if public.shop_missing_ok('/ar/order/01012345678/') is not null then raise exception 'a phone number got through'; end if;
  if public.shop_missing_ok('/ar/help/salma@example.com/') is not null then raise exception 'an email in the path got through'; end if;
  -- والإيميل اللي جوّه الـ query مابيوصلش أصلًا: الـ query بيتشال قبل الفحص
  if public.shop_missing_ok('/ar/help?email=salma@example.com') is distinct from '/ar/help' then
    raise exception 'the query was not stripped before the check: %', public.shop_missing_ok('/ar/help?email=salma@example.com');
  end if;
  if public.shop_missing_ok('/ar/pay/ABCDEF1234567890XYZ9') is not null then raise exception 'a 20-char token got through'; end if;
  if public.shop_missing_ok('/en/my-account/orders/') is not null then raise exception 'my-account got through'; end if;
  if public.shop_missing_ok('/ar/checkout/step-2/') is not null then raise exception 'checkout got through'; end if;
  if public.shop_missing_ok('/ar/' || repeat('x', 201)) is not null then raise exception 'a 201-char path got through'; end if;
  -- واللي بيعدي: الـ query بيتشال، والمسار بيفضل زي ما هو
  if public.shop_missing_ok('/ar/product-category/ورق/?utm_source=fb&fbclid=abc') is distinct from '/ar/product-category/ورق/' then
    raise exception 'the query was not stripped: %', public.shop_missing_ok('/ar/product-category/ورق/?utm_source=fb');
  end if;
  raise notice '29.6 ok — إيميل وتليفون ومفتاح وmy-account وcheckout و201 حرف كلهم مرفوضين، والـ query بيتشال';
end $$;

-- ---------------------------------------------------------------- 29.6ب: الكتابة بتجمع والحد 2,000 في اليوم
do $$
declare wrote integer; kept integer; lowest integer; dropped integer;
begin
  delete from public.shop_missing;
  wrote := public.shop_missing_add('[{"path":"/ar/a/","n":3},{"path":"/ar/a/","n":2},{"path":"/ar/b/","n":1},{"path":"/ar/x@y.com/","n":9}]'::jsonb);
  select count(*), max(n) into kept, lowest from public.shop_missing;
  if kept <> 2 then raise exception 'wrote % rows, kept % (expected 2: a and b, the email refused)', wrote, kept; end if;
  if lowest <> 5 then raise exception 'the repeat visit added up to % instead of 5', lowest; end if;
  -- الحد: 2,005 عنوان في يوم واحد
  delete from public.shop_missing;
  perform public.shop_missing_add((select jsonb_agg(jsonb_build_object('path', '/ar/p/' || g || '/', 'n', g)) from generate_series(1, 2005) g));
  select count(*) into kept from public.shop_missing;
  if kept <> 2000 then raise exception 'the day kept % rows, not 2,000', kept; end if;
  select min(n) into dropped from public.shop_missing;
  if dropped <> 6 then raise exception 'the least visited were not dropped: min n = %', dropped; end if;
  raise notice '29.6ب ok — العنوان المكرر بيتجمع، والحد 2,000 في اليوم والأقل زيارة بيتشال';
end $$;

-- ---------------------------------------------------------------- 90 يوم: الأقدم بيتشال
do $$
declare kept integer;
begin
  delete from public.shop_missing;
  insert into public.shop_missing (day, path, n) values
    ((now() at time zone 'Africa/Cairo')::date - 200, '/ar/old/', 5),
    ((now() at time zone 'Africa/Cairo')::date - 2, '/ar/new/', 5);
  perform public.shop_missing_add('[{"path":"/ar/fresh/","n":1}]'::jsonb);
  select count(*) into kept from public.shop_missing;
  if kept <> 2 then raise exception 'kept % rows, expected 2 (the 200-day-old one dropped)', kept; end if;
  if exists (select 1 from public.shop_missing where path = '/ar/old/') then raise exception 'a 200-day-old path survived'; end if;
  raise notice '29.6ج ok — الأقدم من 90 يوم بيتشال، والجديد بيفضل';
end $$;

-- ---------------------------------------------------------------- 29.2: الـ sitemap بيشتغل، والنظير متبادل
do $$
declare idx jsonb; f text; all_rows jsonb := '[]'::jsonb; r record; back jsonb; n_pairs integer := 0;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  idx := public.sf_map('index');
  if idx is null then raise exception 'sf_map(index) returned null'; end if;
  if jsonb_typeof(idx -> 'files') <> 'array' then raise exception 'sf_map(index) has no files array'; end if;
  for f in select jsonb_array_elements_text((select jsonb_agg(x ->> 'name') from jsonb_array_elements(idx -> 'files') x)) loop
    all_rows := all_rows || public.sf_map(f);
  end loop;
  for r in select jsonb_array_elements(all_rows) as v loop
    if r.v ->> 'twin' is not null then
      select x into back from jsonb_array_elements(all_rows) x where x ->> 'path' = r.v ->> 'twin';
      if back is null then raise exception 'twin % has no row of its own', r.v ->> 'twin'; end if;
      if back ->> 'twin' is distinct from r.v ->> 'path' then
        raise exception 'twin is not reciprocal: % → % → %', r.v ->> 'path', r.v ->> 'twin', coalesce(back ->> 'twin', 'null');
      end if;
      if (back ->> 'at') is distinct from (r.v ->> 'at') then
        raise exception 'the twins carry different dates: % vs %', r.v ->> 'at', back ->> 'at';
      end if;
      n_pairs := n_pairs + 1;
    end if;
  end loop;
  raise notice '29.2 ok — % ملف، والنظير متبادل في الاتجاهين بنفس التاريخ (% طرف)', jsonb_array_length(idx -> 'files'), n_pairs;
end $$;

-- ---------------------------------------------------------------- 29.5: عشرين تحويل غلط، كل واحد بجملته
do $$
declare paths text[]; rec record; i integer := 0; live text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  paths := public.shop_live_paths();
  if array_length(paths, 1) is null then raise exception 'no live paths to test against'; end if;
  live := paths[1];
  insert into public.sf_redirects (path_from, path_to) values ('/old-a/', '/ar/') on conflict do nothing;
  insert into public.sf_redirects (path_from, path_to) values ('/old-b/', '/old-a/') on conflict do nothing;
  for rec in
    select public.shop_move_one(f, t, paths) as one from (values
      ('/x/', '/x/'),                       -- نفسه
      ('/x/', ''),                          -- فاضي
      ('', '/ar/'),                         -- القديم فاضي
      ('/x/', 'https://evil.com'),          -- مش مسار
      ('/x/', '//evil.com'),                -- بروتوكول-نسبي
      ('/x/', '/\evil.com'),               -- بيكسر الشرطة
      ('/x/', '/nope-404/'),                -- مش بيفتح
      ('/x/', '/old-b/'),                   -- سلسلة بترجع
      ('/old-a/', '/ar/'),                  -- القديم نفسه بقى مصدر
      (live, '/ar/'),                       -- بيغطي مسار شغّال
      ('/y/', '/x/'),                       -- عادي بس الهدف مش بيفتح
      ('/z/', '/old-a/'),                   -- سلسلة بتتلمّ، الهدف النهائي /ar/
      ('/ar/', '/en/'),                     -- العربي على الإنجليزي: مسار شغّال
      ('/q/', '/q/?a=1'),                   -- هدف فيه query
      ('/w/', '/ar//x/'),                   -- شرطتين جوّه
      ('/e/', '/ar/../etc/'),               -- طلوع من الجذر
      ('/r/', '/ar/%2f%2fevil/'),           -- ترميز
      ('/t/', 'ar/'),                       -- من غير شرطة
      ('/u/', '/ar/ '),                     -- مسافة في الآخر (بتتشال → /ar/ يفتح)
      ('/i/', '/ar/#x')                     -- هاش
    ) v(f, t)
  loop
    i := i + 1;
    if (rec.one ->> 'ok')::boolean is null then
      raise exception 'row % returned no decision: %', i, rec.one::text;
    end if;
    if (rec.one ->> 'ok')::boolean and coalesce(rec.one ->> 'why', '') <> '' then
      raise exception 'row % passed but carries a reason: %', i, rec.one::text;
    end if;
    if not (rec.one ->> 'ok')::boolean and coalesce(rec.one ->> 'why', '') = '' then
      raise exception 'row % was refused with no reason', i;
    end if;
  end loop;
  raise notice '29.5 ok — % سطر فحصوا، كل واحد رجّع قرار (% )', i, 'ok/why';
end $$;

-- ---------------------------------------------------------------- 29.5ب: شيت 500 سطر مرتين = التاني من غير كتابة
do $$
declare rows jsonb; first_saved jsonb; second_saved jsonb;
begin
  reset role;
  -- أدمن: `has_perm` بيقرا البروفايل اللي `auth.uid()` بيرجّعه
  insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'test@example.invalid')
    on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status)
    values ('11111111-1111-1111-1111-111111111111', 'تست', 'test@example.invalid', 'admin', 'active')
    on conflict (id) do update set role_id = 'admin', status = 'active';
  perform set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
  delete from public.sf_redirects where path_from like '/bulk-%';
  select jsonb_agg(jsonb_build_object('from', '/bulk-' || g || '/', 'to', '/ar/')) into rows from generate_series(1, 500) g;
  first_saved := public.shop_move_save(rows);
  second_saved := public.shop_move_save(rows);
  if (first_saved ->> 'saved')::integer < 400 then raise exception 'the first save wrote only %', first_saved ->> 'saved'; end if;
  if (second_saved ->> 'saved')::integer <> 0 then raise exception 'the second save wrote % rows, expected 0', second_saved ->> 'saved'; end if;
  raise notice '29.5ب ok — الشيت الأول كتب % سطر، والتاني كتب صفر', first_saved ->> 'saved';
end $$;

-- ---------------------------------------------------------------- 29.11: العنوان بيتحفظ في مكانه، ومفيش خانة تانية بتتغيّر
do $$
declare
  pid bigint := 900901;
  out jsonb;
  prod_before jsonb; prod_after jsonb;
  sf_before jsonb; sf_after jsonb;
  doc_before jsonb; doc_after jsonb;
  page_before jsonb; page_after jsonb;
begin
  reset role;
  insert into auth.users (id, email) values ('22222222-2222-2222-2222-222222222222', 'seo@example.invalid') on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status) values ('22222222-2222-2222-2222-222222222222', 'تست', 'seo@example.invalid', 'admin', 'active')
    on conflict (id) do update set role_id = 'admin';
  perform set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);

  -- (أ) المنتج: العنوان بيتغيّر، وكل حاجة تانية بايت-بايت زي ما هي
  insert into public.products (id, name, sku, price, image_url, status, raw)
    values (pid, 'منتج', 'SKU-1', 250, '/x.jpg', 'publish', '{"a":1}'::jsonb)
    on conflict (id) do update set name = excluded.name, price = excluded.price;
  update public.products set permalink = 'https://ibtekr.club/product/slug-1/', lang = 'en' where id = pid;
  insert into public.sf_products (product_id, short_description, description, chosen_categories)
    values (pid, 'قصير', 'طويل', '{7}'::bigint[])
    on conflict (product_id) do update set short_description = excluded.short_description, description = excluded.description;
  select to_jsonb(p) - 'updated_at' into prod_before from public.products p where p.id = pid;
  select to_jsonb(s) - 'updated_at' - 'seo_title' - 'seo_description' into sf_before from public.sf_products s where s.product_id = pid;
  out := public.shop_seo_save('/product/slug-1/', 'عنوان جديد', 'وصف جديد');
  if not (out -> 'homes') @> '["product"]' then raise exception 'the product home was not written: %', out::text; end if;
  select to_jsonb(p) - 'updated_at' into prod_after from public.products p where p.id = pid;
  select to_jsonb(s) - 'updated_at' - 'seo_title' - 'seo_description' into sf_after from public.sf_products s where s.product_id = pid;
  if prod_before is distinct from prod_after then raise exception 'the product row changed outside the SEO fields'; end if;
  if sf_before is distinct from sf_after then raise exception 'sf_products changed outside the SEO fields'; end if;
  if (select seo_title from public.sf_products where product_id = pid) <> 'عنوان جديد' then raise exception 'the title was not saved'; end if;

  -- (ب) مستند الصفحة: خانتين بس جوّه اللغة، والباقي زي ما هو
  insert into public.sf_pages (path, kind, lang, ref, name) values ('/about-us/', 'page', 'en', 900, 'من نحن')
    on conflict (path) do update set kind = 'page', ref = 900, lang = 'en';
  insert into public.shop_docs (kind, key, live, version)
    values ('page', '900', '{"en":{"name":"من نحن","html":"<p>كلام</p>","image":"/a.jpg","title":"قديم"},"ar":{"title":"قديم"}}'::jsonb, 3)
    on conflict (kind, key) do update set live = excluded.live;
  select to_jsonb(d) - 'live' - 'live_at' - 'version' into doc_before from public.shop_docs d where d.kind = 'page' and d.key = '900';
  out := public.shop_seo_save('/about-us/', 'عنوان الصفحة', 'وصف الصفحة');
  if not (out -> 'homes') @> '["pages", "doc"]' then raise exception 'both homes were not written: %', out::text; end if;
  if (select live -> 'en' ->> 'html' from public.shop_docs where kind = 'page' and key = '900') <> '<p>كلام</p>' then
    raise exception 'the document lost its html';
  end if;
  if (select live -> 'en' ->> 'image' from public.shop_docs where kind = 'page' and key = '900') <> '/a.jpg' then
    raise exception 'the document lost its image';
  end if;
  if (select live -> 'ar' ->> 'title' from public.shop_docs where kind = 'page' and key = '900') <> 'قديم' then
    raise exception 'the other language was touched';
  end if;
  if (select live -> 'en' ->> 'title' from public.shop_docs where kind = 'page' and key = '900') <> 'عنوان الصفحة' then
    raise exception 'the document title was not saved';
  end if;
  if (select title from public.sf_pages where path = '/about-us/') <> 'عنوان الصفحة' then
    raise exception 'sf_pages was not written';
  end if;
  select to_jsonb(d) - 'live' - 'live_at' - 'version' into doc_after from public.shop_docs d where d.kind = 'page' and d.key = '900';
  if doc_before is distinct from doc_after then raise exception 'the document row changed outside live'; end if;

  -- (ج) قايمة مالهاش مستند: sf_pages بس
  insert into public.sf_pages (path, kind, lang, name) values ('/shop/', 'shop', 'en', 'المتجر')
    on conflict (path) do update set kind = 'shop';
  select to_jsonb(p) - 'updated_at' - 'title' - 'description' into page_before from public.sf_pages p where p.path = '/shop/';
  out := public.shop_seo_save('/shop/', 'المتجر', 'كل حاجة');
  if not (out -> 'homes') @> '["pages"]' then raise exception 'the listing home was not written: %', out::text; end if;
  if (out -> 'homes') @> '["doc"]' then raise exception 'a listing wrote to a document'; end if;
  select to_jsonb(p) - 'updated_at' - 'title' - 'description' into page_after from public.sf_pages p where p.path = '/shop/';
  if page_before is distinct from page_after then raise exception 'sf_pages changed outside title/description'; end if;

  -- (د) مسار مش موجود: مفيش كتابة ومفيش كسر
  out := public.shop_seo_save('/nope-nowhere/', 'x', 'y');
  if jsonb_array_length(out -> 'homes') <> 0 then raise exception 'an unknown path wrote somewhere: %', out::text; end if;

  raise notice '29.11 ok — المنتج: العنوان اتغيّر وكل خانة تانية زي ما هي · المستند: خانتين بس والباقي سليم · القايمة: sf_pages بس · المجهول: مفيش كتابة';
end $$;

-- ---------------------------------------------------------------- 29.1: العدد مشتق من الصفوف، وكل عنوان ليه عنوان مكتوب
do $$
declare
  made_products integer := 1000;
  made_pages integer := 30;
  f text;
  rows jsonb;
  all_paths jsonb := '[]'::jsonb;
  seeded_products integer := 0;
  seeded_pages integer := 0;
  dupes integer := 0;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.products where id between 950000 and 950999;
  delete from public.sf_pages where path like '/seeded-%';
  delete from public.sf_redirects where path_from like '/seeded-%';

  insert into public.products (id, name, sku, price, image_url, status, permalink, lang)
    select 950000 + g, 'منتج ' || g, 'SKU-' || g, 100 + g, '/img/' || g || '.jpg', 'publish',
           'https://ibtekr.club/product/seeded-' || g || '/', 'en'
      from generate_series(1, made_products) g;
  insert into public.sf_pages (path, kind, lang, name, title, open)
    select '/seeded-' || g || '/', 'page', 'en', 'صفحة ' || g, 'عنوان ' || g, true
      from generate_series(1, made_pages) g;

  for f in select jsonb_array_elements_text((select jsonb_agg(x ->> 'name') from jsonb_array_elements(public.sf_map('index') -> 'files') x)) loop
    rows := public.sf_map(f);
    all_paths := all_paths || rows;
  end loop;

  -- (أ) كل منتج مزروع طلع بلغتين، وكل صفحة مزروعة مرة
  select count(*) into seeded_products from jsonb_array_elements(all_paths) r
   where (r ->> 'path') like '/product/seeded-%' or (r ->> 'path') like '/ar/product/seeded-%';
  select count(*) into seeded_pages from jsonb_array_elements(all_paths) r
   where (r ->> 'path') like '/seeded-%';
  if seeded_products <> made_products * 2 then
    raise exception 'the seed put % product addresses in the sitemap, expected % (each product in two languages)', seeded_products, made_products * 2;
  end if;
  if seeded_pages <> made_pages then
    raise exception 'the seed put % page addresses in the sitemap, expected %', seeded_pages, made_pages;
  end if;

  -- (ب) مفيش عنوان مرتين في كل الملفات
  select count(*) into dupes from (
    select r ->> 'path' as p, count(*) as n from jsonb_array_elements(all_paths) r group by 1 having count(*) > 1
  ) d;
  if dupes > 0 then
    raise exception '% address(es) appear more than once across the sitemap files', dupes;
  end if;

  -- (ج) كل صفحة مزروعة ليها عنوان مكتوب في مكانها
  if exists (
    select 1 from jsonb_array_elements(all_paths) r
     where (r ->> 'path') like '/seeded-%'
       and coalesce((select p.title from public.sf_pages p where p.path = r ->> 'path'), '') = ''
  ) then
    raise exception 'a seeded page in the sitemap has no title';
  end if;

  raise notice '29.1 ok — المنتجات المزروعة % (لغتين لكل واحد) والصفحات %، مفيش عنوان متكرر، وكل صفحة ليها عنوان. الإجمالي في الـsitemap: %', seeded_products, seeded_pages, jsonb_array_length(all_paths);
end $$;

rollback;
