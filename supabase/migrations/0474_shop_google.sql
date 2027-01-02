-- 0474 — جوجل (brief-SF-029): الـ sitemap (`sf_map`)، عدّ الـ 404 (`shop_missing`)، التحويلات (`shop_move_*`)،
-- وعناوين الصفحات (`shop_seo_save`). مفيش كتابة على الموقع الحقيقي من هنا: كله دوال بتتنادى من الـ Worker أو من اللوحة.

-- ============ 1. الـ 404: عدّ في الذاكرة في الـ Worker، وكتابة هنا ============
-- 90 يوم بس، 2,000 عنوان في اليوم بالكتير، والأقل زيارة بيتشال. والأرقام تقريبية بقصد (brief §4).
create table if not exists public.shop_missing (
  day date not null,
  path text not null check (char_length(path) between 1 and 200),
  n integer not null default 1 check (n > 0),
  seen_at timestamptz not null default now(),
  primary key (day, path)
);
comment on table public.shop_missing is 'عناوين 404 اللي الزوار طلبوها: يوم ومسار وعدد. مفيش IP ولا إيميل ولا تليفون — الفلتر قبل الكتابة.';
create index if not exists shop_missing_day_idx on public.shop_missing (day desc, n desc);

/**
 * العنوان يستاهل يتسجّل؟ الفحص ده **نفسه** في الـ Worker وفي الدالة (brief §4).
 * اللي بيترفض: إيميل · 7 أرقام ورا بعض · قطعة 20 حرف وأرقام مخلوطين · تحت `my-account` أو `checkout` باللغتين · أطول من 200.
 * والـ query بيتشال قبل أي حاجة.
 * @param p_path المسار زي ما الـ Worker بعته.
 * @returns المسار نضيف لو ينفع، و`null` لو مينفعش.
 */
create or replace function public.shop_missing_ok(p_path text) returns text
language plpgsql immutable as $ok$
declare
  p text;
begin
  p := split_part(coalesce(p_path, ''), '?', 1);
  p := left(btrim(p), 200);
  if p = '' or char_length(p) > 200 then
    return null;
  end if;
  if p ~ '[^[:space:]]@[^[:space:]]' then                    -- إيميل
    return null;
  end if;
  if p ~ '[0-9]{7,}' then                                    -- تليفون أو رقم أوردر
    return null;
  end if;
  if p ~ '[A-Za-z0-9]{20,}' then                             -- مفتاح أو توكن
    return null;
  end if;
  if p ~* '(^|/)(my-account|checkout|حسابى|حسابي|الدفع)(/|$)' then
    return null;
  end if;
  return p;
end $ok$;

/**
 * كتابة عدّ الـ 404 اللي الـ Worker جمعه في الذاكرة (brief §4 · العقد §3.2 الفعل `count`).
 * @param p_rows `[{ path, n }]` — مسارات وأعدادها من أول زيارة بعد دقيقة.
 * @returns عدد الصفوف اللي اتكتبت فعلًا.
 */
create or replace function public.shop_missing_add(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public set jit = off as $add$
declare
  day0 date := (now() at time zone 'Africa/Cairo')::date;
  wrote integer := 0;
  over integer;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    return 0;
  end if;
  with clean as (
    select public.shop_missing_ok(r ->> 'path') as path,
           greatest(1, least(1000000, coalesce((r ->> 'n')::integer, 1))) as n
      from jsonb_array_elements(p_rows) r
  ), kept as (
    -- نفس المسار مرتين في نفس الدفعة = مجموعهم، مش أكبيرهم
    select path, sum(n)::integer as n from clean where path is not null group by path
  )
  insert into public.shop_missing as m (day, path, n)
  select day0, path, n from kept
  on conflict (day, path) do update set n = m.n + excluded.n, seen_at = now();
  get diagnostics wrote = row_count;
  -- الحد: 2,000 عنوان في اليوم، والأقل زيارة بيتشال
  select count(*) into over from public.shop_missing m where m.day = day0;
  if over > 2000 then
    delete from public.shop_missing m
     where m.day = day0
       and m.path in (select x.path from public.shop_missing x
                       where x.day = day0 order by x.n asc, x.path asc limit over - 2000);
  end if;
  -- 90 يوم بس
  delete from public.shop_missing m where m.day < day0 - 90;
  return wrote;
end $add$;
revoke execute on function public.shop_missing_add(jsonb) from public, anon, authenticated;
grant execute on function public.shop_missing_add(jsonb) to service_role;

/**
 * قايمة الـ 404 للشاشة: الأكثر زيارة في آخر كام يوم.
 * @param p_days عدد الأيام (1..90).
 * @param p_limit أقصى عدد صفوف (1..500).
 * @returns `[{ path, n, day }]`.
 */
create or replace function public.shop_missing_list(p_days integer default 30, p_limit integer default 200)
returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $list$
declare
  days integer := greatest(1, least(90, coalesce(p_days, 30)));
  lim integer := greatest(1, least(500, coalesce(p_limit, 200)));
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('path', t.path, 'n', t.n, 'day', t.day) order by t.n desc, t.path)
      from (select m.path, sum(m.n)::integer as n, max(m.day) as day
              from public.shop_missing m
             where m.day >= (now() at time zone 'Africa/Cairo')::date - days
             group by m.path
             order by sum(m.n) desc, m.path
             limit lim) t), '[]'::jsonb);
end $list$;
revoke execute on function public.shop_missing_list(integer, integer) from public, anon;
grant execute on function public.shop_missing_list(integer, integer) to authenticated, service_role;

-- ============ 2. الـ sitemap: تعريف واحد لـ«يستاهل يدخل» ============
-- نفس التعريف بيحكم الـ`noindex` في الصفحة (brief §2): 200 · مش noindex · مش تحويل · وفيه منتجات لو قايمة ·
-- ومش سلة ولا دفع ولا حساب ولا بحث.
create or replace function public.shop_map_banned(p_path text) returns boolean
language sql immutable as $ban$
  select coalesce(p_path, '') ~* '(^|/)(cart|checkout|my-account|account|search|wishlist|preview|سلة|الدفع|حسابى|حسابي)(/|$|\?)'
      or coalesce(p_path, '') ~ '\?'
$ban$;

/**
 * الـ sitemap (brief-SF-029 §2). `index` بترجّع الملفات وعدد كل واحد، وأي اسم تاني بترجّع صفوفه.
 * النظير (`twin`) **متبادل بالبناء**: الصفين بيحسبوا بعض بنفس القاعدة `(kind, id)` في اللغة التانية،
 * فمستحيل واحد يشاور على التاني من غير ما التاني يشاور عليه — وده شرط جوجل في `xhtml:link`.
 * @param name `index` أو اسم ملف (`product-sitemap1` · `product_cat-sitemap` …).
 * @returns `index`: `{files:[{name, count}]}` · غيره: `[{path, at, twin}]` بحد 1,000.
 */
create or replace function public.sf_map(name text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $map$
declare
  want text := coalesce(nullif(btrim(name), ''), 'index');
begin
  if not public.sf_door() then
    return null;
  end if;
  return (
    with link_rows as (
      select case t.taxonomy when 'product_cat' then 'category' when 'product_brand' then 'brand'
               when 'post_category' then 'post_cat' else 'attribute' end as kind,
             t.taxonomy as tax, t.term_id as id, t.lang,
             public.sf_term_path(t.taxonomy, t.term_id, t.lang) as path, t.updated_at as at, null::text as hint
        from public.sf_terms t
       where t.taxonomy in ('product_cat', 'product_brand', 'post_category') or t.taxonomy like 'pa\_%'
      union all
      select 'product', null, p.id, l.lang,
             case when p.lang = l.lang
                  then rtrim(regexp_replace(p.permalink, '^[a-z]+://[^/]+', ''), '/') || '/'
                  else '/ar' || rtrim(regexp_replace(p.permalink, '^[a-z]+://[^/]+', ''), '/') || '/' end,
             p.updated_at, null::text
        from public.products p cross join (values ('en'), ('ar')) l(lang)
       where p.status = 'publish' and p.trashed_at is null and p.permalink is not null
         and (p.lang = l.lang or (l.lang = 'ar' and p.lang = 'en' and coalesce(p.translation_ids ->> 'ar', '') = ''))
      union all
      select 'page', p.kind, null, p.lang, p.path, p.updated_at, nullif(p.other, '')
        from public.sf_pages p
       where p.kind in ('home', 'shop', 'page', 'post', 'topic', 'project') and p.path is not null and p.open
      union all
      select 'store', null, v.woo_vendor_id, l.lang, public.sf_store_path(v.store_url, l.lang), now(), null::text
        from public.vendors v cross join (values ('en'), ('ar')) l(lang)
       where v.site_removed_at is null and v.woo_vendor_id is not null
         and v.store_url ~ '^([a-z]+://[^/]+)?/(ar/)?store/[^/]+/?$'
    ), worth as (
      -- «فيه منتجات لو قايمة»: قسم من `chosen_categories`، وبراند/خصيصة من `attributes`، وتاجر من منتجاته
      select l.* from link_rows l
       where not public.shop_map_banned(l.path)
         and not exists (select 1 from public.sf_redirects r where r.path_from = l.path)
         and (l.kind <> 'category' or exists (
               select 1 from public.sf_products sp join public.products p on p.id = sp.product_id
                where p.status = 'publish' and p.trashed_at is null and l.id = any (sp.chosen_categories)))
         and (l.kind not in ('brand', 'attribute') or exists (
               select 1 from public.sf_products sp, jsonb_array_elements(sp.attributes) a
                where a ->> 'slug' = l.tax and exists (
                        select 1 from jsonb_array_elements_text(a -> 'values') v
                         where v = (select t2.slug from public.sf_terms t2
                                     where t2.taxonomy = l.tax and t2.term_id = l.id and t2.lang = l.lang))))
         and (l.kind <> 'store' or exists (
               select 1 from public.products p join public.vendors v2 on v2.id = p.vendor_id
                where v2.woo_vendor_id = l.id and p.status = 'publish' and p.trashed_at is null))
    ), paired as (
      -- النظير متبادل بالبناء: الاتنين بيحسبوا بعض بنفس القاعدة (kind, id) في اللغة التانية
      select w.kind, w.tax, w.id, w.lang, w.path, w.at,
             coalesce(w.hint,
               (select w2.path from worth w2
                 where w.id is not null and w2.kind = w.kind and w2.id = w.id
                   and coalesce(w2.tax, '') = coalesce(w.tax, '') and w2.lang <> w.lang
                 limit 1)) as twin
        from worth w
    ), fixed as (
      -- النظير بيفضل بس لو الطرف التاني بيشاور عليه — ده شرط جوجل، والصف اللي مش متبادل بيتشال نظيره
      select p.kind, p.tax, p.id, p.lang, p.path, p.at,
             case when p.twin is null then null
                  when exists (select 1 from paired q where q.path = p.twin and q.twin = p.path) then p.twin
                  else null end as twin
        from paired p
    ), named as (
      select p.*,
             case p.kind
               when 'product' then 'product-sitemap'
               when 'category' then 'product_cat-sitemap'
               when 'brand' then 'brand'
               when 'attribute' then case p.tax when 'pa_color' then 'color' when 'pa_style' then 'style'
                                               when 'pa_material' then 'material' else 'attribute' end
               when 'post' then 'post-sitemap'
               when 'post_cat' then 'category'
               when 'store' then 'store'
               else 'page-sitemap' end as file
        from fixed p
    ), numbered as (
      select n.path, n.at, n.twin,
             case when n.file = 'product-sitemap'
                  then 'product-sitemap' || ((row_number() over (order by n.path) - 1) / 1000 + 1)
                  else n.file end as fname
        from named n
    )
    select case when want = 'index' then
             jsonb_build_object('files', coalesce((
               select jsonb_agg(jsonb_build_object('name', f.fname, 'count', f.n) order by f.fname)
                 from (select x.fname, count(*) as n from numbered x group by x.fname) f), '[]'::jsonb))
           else coalesce((
             select jsonb_agg(jsonb_build_object('path', x.path, 'at', x.at, 'twin', x.twin) order by x.path)
               from (select * from numbered y where y.fname = want order by y.path limit 1000) x), '[]'::jsonb)
           end
  );
end $map$;
revoke execute on function public.sf_map(text) from public, anon, authenticated;
grant execute on function public.sf_map(text) to anon, service_role;

-- ============ 3. التحويلات (brief-SF-029 §4) ============
/**
 * فحص سطر تحويل واحد. الفحص **قبل** الحفظ، وكل رفض بجملته.
 * @param p_from القديم · @param p_to الجديد · @param p_paths المسارات الحيّة (من `sf_links`).
 * @returns `{ ok, to, why }` — `to` بعد لمّ السلسلة.
 */
create or replace function public.shop_move_one(p_from text, p_to text, p_paths text[]) returns jsonb
language plpgsql stable set search_path = public as $one$
declare
  f text := btrim(coalesce(p_from, ''));
  t text := btrim(coalesce(p_to, ''));
  seen integer := 0;
  step text;
begin
  if f = '' or t = '' then
    return jsonb_build_object('ok', false, 'to', t, 'why', 'سطر فاضي');
  end if;
  if f = t then
    return jsonb_build_object('ok', false, 'to', t, 'why', 'بيشاور على نفسه');
  end if;
  if left(t, 1) <> '/' or left(t, 2) = '//' or left(t, 2) = '/\' then
    return jsonb_build_object('ok', false, 'to', t, 'why', 'الهدف لازم يبدأ بـ`/` ومش `//` — مفيش تحويل لموقع برّه');
  end if;
  if f = any (p_paths) then
    return jsonb_build_object('ok', false, 'to', t, 'why', 'ده مسار شغّال — التحويل بيغطيه');
  end if;
  -- السلسلة بتتلمّ في خطوة: لو الهدف نفسه بيتحوّل، بناخد آخره
  step := t;
  while seen < 10 loop
    select r.path_to into step from public.sf_redirects r where r.path_from = step;
    if step is null then exit; end if;
    seen := seen + 1;
    if step = f then
      return jsonb_build_object('ok', false, 'to', t, 'why', 'لفّة: الهدف بيرجع للقديم');
    end if;
    t := step;
  end loop;
  if seen >= 10 then
    return jsonb_build_object('ok', false, 'to', t, 'why', 'سلسلة طويلة بلا نهاية');
  end if;
  if not (t = any (p_paths)) then
    return jsonb_build_object('ok', false, 'to', t, 'why', 'الهدف مش بيفتح على الموقع');
  end if;
  return jsonb_build_object('ok', true, 'to', t, 'why', '');
end $one$;

/** المسارات الحيّة كلها من `sf_links` — مصدر واحد، ونفسه اللي بيحكم الـsitemap. */
create or replace function public.shop_live_paths() returns text[]
language plpgsql stable security definer set search_path = public set jit = off as $live$
begin
  return coalesce((select array_agg(r ->> 'path') from jsonb_array_elements(public.sf_links() -> 'rows') r), array[]::text[]);
end $live$;
revoke execute on function public.shop_live_paths() from public, anon, authenticated;

/**
 * قايمة التحويلات للشاشة، وبحث فيها.
 * @param p_ask نص بحث (أو فاضي).
 * @returns `[{from, to, ok, why}]` — و`ok` بيقول السطر المنشور لسه سليم ولا بقى بيغطي مسار شغّال.
 */
create or replace function public.shop_move_list(p_ask text default '') returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $list$
declare
  paths text[] := public.shop_live_paths();
  ask text := btrim(coalesce(p_ask, ''));
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('from', x.path_from, 'to', x.path_to,
                                        'ok', (public.shop_move_one(x.path_from, x.path_to, paths) ->> 'ok')::boolean,
                                        'why', public.shop_move_one(x.path_from, x.path_to, paths) ->> 'why')
                     order by x.path_from)
      from public.sf_redirects x
     where ask = '' or x.path_from ilike '%' || ask || '%' or x.path_to ilike '%' || ask || '%'), '[]'::jsonb);
end $list$;

/**
 * فحص دفعة قبل الحفظ — كل سطر بجملته، ومفيش كتابة.
 * @param p_rows `[{from, to}]`.
 * @returns `[{from, to, ok, why}]`.
 */
create or replace function public.shop_move_check(p_rows jsonb) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $check$
declare
  paths text[] := public.shop_live_paths();
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('from', r ->> 'from', 'to', c ->> 'to',
                                        'ok', (c ->> 'ok')::boolean, 'why', c ->> 'why') order by r ->> 'from')
      from jsonb_array_elements(p_rows) r
      cross join lateral (select public.shop_move_one(r ->> 'from', r ->> 'to', paths) as c) x), '[]'::jsonb);
end $check$;

/**
 * الحفظ: الفحص الأول، ولو سطر واحد وقع مفيش كتابة خالص (brief §4: «الفحص قبل الحفظ»).
 * @param p_rows `[{from, to}]`.
 * @returns `{saved, bad:[{from,to,why}]}`.
 */
create or replace function public.shop_move_save(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public set jit = off as $save$
declare
  paths text[] := public.shop_live_paths();
  checked jsonb;
  bad jsonb;
  saved integer := 0;
begin
  if public.has_perm('store.edit') = 'N' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    return jsonb_build_object('saved', 0, 'bad', '[]'::jsonb);
  end if;
  checked := public.shop_move_check(p_rows);
  select coalesce(jsonb_agg(x order by x ->> 'from'), '[]'::jsonb) into bad
    from jsonb_array_elements(checked) x where (x ->> 'ok')::boolean is not true;
  if jsonb_array_length(bad) > 0 then
    return jsonb_build_object('saved', 0, 'bad', bad);
  end if;
  with rows as (
    select btrim(r ->> 'from') as f, public.shop_move_one(r ->> 'from', r ->> 'to', paths) ->> 'to' as t
      from jsonb_array_elements(p_rows) r
  )
  insert into public.sf_redirects (path_from, path_to)
  select f, t from rows
   where f <> '' and t is not null
     -- السطر اللي هو هو مش بيتكتب تاني: الشيت اللي بيتحفظ مرتين مابيكتبش حاجة في التانية
     and not exists (select 1 from public.sf_redirects r where r.path_from = f and r.path_to = t)
  on conflict (path_from) do update set path_to = excluded.path_to;
  get diagnostics saved = row_count;
  return jsonb_build_object('saved', saved, 'bad', '[]'::jsonb);
end $save$;
revoke execute on function public.shop_move_save(jsonb) from public, anon;
grant execute on function public.shop_move_save(jsonb) to authenticated, service_role;
revoke execute on function public.shop_move_check(jsonb) from public, anon;
grant execute on function public.shop_move_check(jsonb) to authenticated, service_role;
revoke execute on function public.shop_move_list(text) from public, anon;
grant execute on function public.shop_move_list(text) to authenticated, service_role;

-- ============ 4. عنوان الصفحة ووصفها (brief-SF-029 §3) ============
/**
 * حفظ عنوان صفحة ووصفها في مكانه الأصلي (brief §3). **مفيش قراية-تعديل-كتابة على الصف كله:**
 * كل مكان بيتكتب فيه خانتين بس، فمستحيل الحفظ يمسح سعر أو مخزون أو صورة أو مفتاح تاني في المستند.
 * - صفحة أو مقال ليه مستند `page` → المستند (`shop_docs` · kind='page' · key = `sf_pages.ref`) و`sf_pages` مع بعض.
 * - قايمة أو صفحة مالهاش مستند → `sf_pages` بس.
 * - منتج → خانتين `seo_title` و`seo_description` في `sf_products` بس.
 * @param p_path مسار الصفحة كما هو على الموقع.
 * @param p_title العنوان (أو null/فاضي = يمسح وياخد القالب).
 * @param p_description الوصف.
 * @returns `{homes:[...], path}` — الأماكن اللي اتكتبت فعلًا.
 */
create or replace function public.shop_seo_save(p_path text, p_title text, p_description text) returns jsonb
language plpgsql security definer set search_path = public set jit = off as $seo$
declare
  v_path text := btrim(coalesce(p_path, ''));
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_descr text := nullif(btrim(coalesce(p_description, '')), '');
  page public.sf_pages;
  prod bigint;
  homes text[] := array[]::text[];
begin
  if public.has_perm('store.edit') = 'N' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  if v_path = '' then
    raise exception 'a path is required' using errcode = '22023';
  end if;
  select * into page from public.sf_pages p where p.path = v_path;
  if page.path is not null then
    update public.sf_pages p
       set title = coalesce(v_title, p.title), description = coalesce(v_descr, p.description), updated_at = now()
     where p.path = v_path;
    homes := homes || 'pages'::text;
    if page.kind = 'page' and page.ref is not null then
      -- المستند: خانتين بس جوّه اللغة، والباقي زي ما هو
      update public.shop_docs d
         set live = jsonb_set(jsonb_set(d.live, array[coalesce(page.lang, 'en'), 'title'], to_jsonb(coalesce(v_title, ''))),
                              array[coalesce(page.lang, 'en'), 'seo_description'], to_jsonb(coalesce(v_descr, ''))),
             version = d.version + 1,
             live_at = now()
       where d.kind = 'page' and d.key = page.ref::text and d.live is not null;
      if found then
        homes := homes || 'doc'::text;
      end if;
    end if;
    return jsonb_build_object('homes', to_jsonb(homes), 'path', v_path);
  end if;
  -- منتج: بالمpermalink زي ما `sf_links` بيقراه — خانتين بس، مفيش صف بيتكتب كله
  select p.id into prod
    from public.products p
   where p.permalink is not null
     and (rtrim(regexp_replace(p.permalink, '^[a-z]+://[^/]+', ''), '/') || '/' = v_path
       or '/ar' || rtrim(regexp_replace(p.permalink, '^[a-z]+://[^/]+', ''), '/') || '/' = v_path)
   limit 1;
  if prod is not null then
    update public.sf_products sp
       set seo_title = v_title, seo_description = v_descr, updated_at = now()
     where sp.product_id = prod;
    if found then
      homes := homes || 'product'::text;
    end if;
    return jsonb_build_object('homes', to_jsonb(homes), 'path', v_path);
  end if;
  return jsonb_build_object('homes', to_jsonb(homes), 'path', v_path);
end $seo$;
revoke execute on function public.shop_seo_save(text, text, text) from public, anon;
grant execute on function public.shop_seo_save(text, text, text) to authenticated, service_role;

/** عنوان صفحة ووصفها زي ما هما محفوظين — للشاشة، والقالب اللي بيتحط لو الخانة فاضية. */
create or replace function public.shop_seo_read(p_path text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $read$
declare
  v_path text := btrim(coalesce(p_path, ''));
  page public.sf_pages;
  doc jsonb;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  select * into page from public.sf_pages p where p.path = v_path;
  if page.path is not null and page.kind = 'page' and page.ref is not null then
    select d.live into doc from public.shop_docs d where d.kind = 'page' and d.key = page.ref::text;
  end if;
  return jsonb_build_object(
    'path', v_path,
    'kind', coalesce(page.kind, ''),
    'lang', coalesce(page.lang, 'en'),
    'title', coalesce(doc -> coalesce(page.lang, 'en') ->> 'title', page.title, ''),
    'description', coalesce(doc -> coalesce(page.lang, 'en') ->> 'seo_description', page.description, '')
  );
end $read$;
revoke execute on function public.shop_seo_read(text) from public, anon;
grant execute on function public.shop_seo_read(text) to authenticated, service_role;
