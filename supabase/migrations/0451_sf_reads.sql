-- 0451 — SF-006 · v1 · 3c62fdc94e49 · 29 ديسمبر 2026 — اللي الموقع الجديد بيقرا منه: تلات جداول إعدادات، وست دوال بمفتاح anon.
-- بريف SF-006 v1. كل صفحة بنداء واحد، ومفيش جدول بيتقري من برّه: الجداول دي للسيرفر بس، والدوال الست هي الباب.
-- Re-runnable: `if not exists` · `create or replace` · `on conflict do nothing`.

-- الجداول التلاتة: إعدادات الموقع، وصفحاته، وتحويلاته. مفيش policy: `service_role` بس، ومايدخلوش `data_wipe_map`.
create table if not exists public.sf_site (
  lang text primary key check (lang in ('ar', 'en')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.sf_pages (
  path text primary key,
  kind text,
  lang text,
  ref bigint,
  name text,
  guest text,
  title text,
  description text,
  heading text,
  html text,
  image text,
  other text,
  open boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.sf_redirects (
  path_from text primary key,
  path_to text not null
);

create index if not exists sf_pages_kind_idx on public.sf_pages (kind, lang, ref);
create index if not exists sf_terms_name_idx on public.sf_terms (taxonomy, lang, name);
create index if not exists sf_terms_twin_idx on public.sf_terms (taxonomy, twin_id);

comment on table public.sf_site is 'إعدادات الموقع الجديد: القوايم والكلام والثيم والفلاتر — سطر لكل لغة.';
comment on table public.sf_pages is 'صفحات الموقع الجديد: عنوانها ونوعها وكلامها وعنوانها في اللغة التانية — سطر لكل عنوان.';
comment on table public.sf_redirects is 'تحويلات 301 الوحيدة المسموحة في الموقع الجديد.';

alter table public.sf_site enable row level security;
alter table public.sf_pages enable row level security;
alter table public.sf_redirects enable row level security;
revoke all on public.sf_site from anon, authenticated;
revoke all on public.sf_pages from anon, authenticated;
revoke all on public.sf_redirects from anon, authenticated;
grant all on public.sf_site to service_role;
grant all on public.sf_pages to service_role;
grant all on public.sf_redirects to service_role;

-- What a choice of a product has beside its price: its own pictures, an order without stock, and whether it is open.
alter table public.sf_variations add column if not exists image_set text;
alter table public.sf_variations add column if not exists backorders boolean;
alter table public.sf_variations add column if not exists is_on boolean not null default true;

-- الأرقام اللي جاية من برّه: نص مش رقم = null، مش غلطة.
create or replace function public.sf_num(p_value jsonb) returns bigint
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p_value) = 'number' then (p_value #>> '{}')::bigint
              when jsonb_typeof(p_value) = 'string' and p_value #>> '{}' ~ '^[0-9]{1,18}$' then (p_value #>> '{}')::bigint
         end
$$;
revoke execute on function public.sf_num(jsonb) from public, anon, authenticated;
grant execute on function public.sf_num(jsonb) to service_role;

-- اللغة اللي عنوان بيفتح بيها.
create or replace function public.sf_lang_of(p_path text) returns text
language sql immutable set search_path = public as $$
  select case when p_path like '/ar/%' or p_path = '/ar/' then 'ar' else 'en' end
$$;
revoke execute on function public.sf_lang_of(text) from public, anon, authenticated;
grant execute on function public.sf_lang_of(text) to service_role;

-- رقم الكلمة اللي بيجمع سطرين اللغة: هي ورقمها ونظيرها في التانية = رقم واحد.
create or replace function public.sf_group_of(p_taxonomy text, p_term bigint) returns bigint
language sql stable set search_path = public as $$
  select least(p_term, coalesce(min(t.twin_id) filter (where t.twin_id is not null), p_term))
    from public.sf_terms t where t.taxonomy = p_taxonomy and t.term_id = p_term
$$;
revoke execute on function public.sf_group_of(text, bigint) from public, anon, authenticated;
grant execute on function public.sf_group_of(text, bigint) to service_role;

-- الـslug بتاع الكلمة في اللغة المطلوبة، وإلا في التانية.
create or replace function public.sf_slug_of(p_taxonomy text, p_term bigint, p_lang text) returns text
language sql stable set search_path = public as $$
  select coalesce((select t.slug from public.sf_terms t
                    where t.taxonomy = p_taxonomy and t.term_id = p_term and t.lang = p_lang),
                  (select t.slug from public.sf_terms t
                    where t.taxonomy = p_taxonomy and t.term_id = p_term order by t.lang limit 1))
$$;
revoke execute on function public.sf_slug_of(text, bigint, text) from public, anon, authenticated;
grant execute on function public.sf_slug_of(text, bigint, text) to service_role;

-- رقم الكلمة في اللغة المطلوبة: هي لو ليها سطر هناك، وإلا نظيرها، وإلا هي نفسها.
create or replace function public.sf_term_in(p_taxonomy text, p_term bigint, p_lang text) returns bigint
language sql stable set search_path = public as $$
  select case when exists (select 1 from public.sf_terms t
                            where t.taxonomy = p_taxonomy and t.term_id = p_term and t.lang = p_lang) then p_term
              when exists (select 1 from public.sf_terms t join public.sf_terms w
                             on w.taxonomy = t.taxonomy and w.term_id = t.twin_id and w.lang = p_lang
                            where t.taxonomy = p_taxonomy and t.term_id = p_term) then
                (select t.twin_id from public.sf_terms t
                  where t.taxonomy = p_taxonomy and t.term_id = p_term and t.twin_id is not null limit 1)
              else p_term end
$$;
revoke execute on function public.sf_term_in(text, bigint, text) from public, anon, authenticated;
grant execute on function public.sf_term_in(text, bigint, text) to service_role;

-- اسم الكلمة في لغة الصفحة: سطرها هناك، وإلا سطر نظيرها، وإلا اسمها في أي لغة.
create or replace function public.sf_name_of(p_taxonomy text, p_term bigint, p_lang text) returns text
language sql stable set search_path = public as $$
  select coalesce((select t.name from public.sf_terms t
                    where t.taxonomy = p_taxonomy and t.term_id = public.sf_term_in(p_taxonomy, p_term, p_lang)
                      and t.lang = p_lang),
                  (select t.name from public.sf_terms t
                    where t.taxonomy = p_taxonomy and t.term_id = p_term order by t.lang limit 1))
$$;
revoke execute on function public.sf_name_of(text, bigint, text) from public, anon, authenticated;
grant execute on function public.sf_name_of(text, bigint, text) to service_role;

-- سطر الكلمة لأعلى: هي، وأبوها، وجدها… من الأول للآخر (العمق الأكبر = الأب الأعلى).
create or replace function public.sf_term_chain(p_taxonomy text, p_term bigint, p_lang text)
returns table (depth int, term_id bigint)
language sql stable set search_path = public as $$
  with recursive step as (
    select 0 as depth, t.term_id, t.parent_id
      from public.sf_terms t
     where t.taxonomy = p_taxonomy and t.term_id = p_term
       and t.lang = coalesce((select t2.lang from public.sf_terms t2
                               where t2.taxonomy = p_taxonomy and t2.term_id = p_term and t2.lang = p_lang), t.lang)
    union all
    select s.depth + 1, t.term_id, t.parent_id
      from step s
      join public.sf_terms t on t.taxonomy = p_taxonomy and t.term_id = s.parent_id
     where s.depth < 12
       and t.lang = coalesce((select t2.lang from public.sf_terms t2
                               where t2.taxonomy = p_taxonomy and t2.term_id = t.term_id and t2.lang = p_lang), t.lang)
  )
  select step.depth, step.term_id from step order by step.depth desc
$$;
revoke execute on function public.sf_term_chain(text, bigint, text) from public, anon, authenticated;
grant execute on function public.sf_term_chain(text, bigint, text) to service_role;

-- عنوان الكلمة في اللغة المطلوبة: القسم بأسماء آبائه، والبراند والخاصية بجزء واحد.
create or replace function public.sf_term_path(p_taxonomy text, p_term bigint, p_lang text) returns text
language sql stable set search_path = public as $$
  select case
    when p_taxonomy = 'product_cat' then
      (case when p_lang = 'ar' then '/ar' else '' end) || '/product-category/' ||
      (select string_agg(public.sf_slug_of(p_taxonomy, c.term_id, p_lang), '/' order by c.depth desc) || '/'
         from public.sf_term_chain(p_taxonomy, p_term, p_lang) c)
    when p_taxonomy = 'product_brand' then
      (case when p_lang = 'ar' then '/ar' else '' end) || '/brand/' ||
      public.sf_slug_of(p_taxonomy, p_term, p_lang) || '/'
    else
      (case when p_lang = 'ar' then '/ar' else '' end) || '/' || substr(p_taxonomy, 4) || '/' ||
      public.sf_slug_of(p_taxonomy, p_term, p_lang) || '/'
  end
$$;
revoke execute on function public.sf_term_path(text, bigint, text) from public, anon, authenticated;
grant execute on function public.sf_term_path(text, bigint, text) to service_role;

-- عنوان الكلمة في اللغة التانية (الزرار اللي بيقلب اللغة)، أو null لو مالها سطر هناك.
create or replace function public.sf_term_other(p_taxonomy text, p_term bigint, p_lang text) returns text
language sql stable set search_path = public as $$
  with twin as (
    select case when p_lang = 'ar' then 'en' else 'ar' end as lang,
           coalesce((select min(t.twin_id) filter (where t.twin_id is not null) from public.sf_terms t
                      where t.taxonomy = p_taxonomy and t.term_id = p_term), p_term) as term_id
  )
  select case when exists (select 1 from public.sf_terms t, twin w
                            where t.taxonomy = p_taxonomy and t.term_id = w.term_id and t.lang = w.lang)
              then public.sf_term_path(p_taxonomy, (select term_id from twin), (select lang from twin)) end
$$;
revoke execute on function public.sf_term_other(text, bigint, text) from public, anon, authenticated;
grant execute on function public.sf_term_other(text, bigint, text) to service_role;

-- عنوان المنتج من اللينك اللي ووكومرس كتبه: من غير الدومين، وبسلاش في الآخر.
create or replace function public.sf_path_of(p_permalink text) returns text
language sql immutable set search_path = public as $$
  select case when p_permalink is null or p_permalink = '' then null
              else regexp_replace(regexp_replace(p_permalink, '^[a-z]+://[^/]+', ''), '/+$', '') || '/' end
$$;
revoke execute on function public.sf_path_of(text) from public, anon, authenticated;
grant execute on function public.sf_path_of(text) to service_role;

-- عنوان متجر المبتكر في اللغة المطلوبة من العنوان اللي المبتكر كتبه (فيه /ar أو لأ).
create or replace function public.sf_store_path(p_url text, p_lang text) returns text
language sql immutable set search_path = public as $$
  select case when p_url is null then null
              else (case when p_lang = 'ar' then '/ar' else '' end) || '/store/' ||
                   (regexp_match(regexp_replace(p_url, '^[a-z]+://[^/]+', ''), '^/(?:ar/)?store/([^/]+)/?$'))[1] || '/'
         end
$$;
revoke execute on function public.sf_store_path(text, text) from public, anon, authenticated;
grant execute on function public.sf_store_path(text, text) to service_role;

-- المنتجات اللي بتفتح في لغة: منشورة، مش في السلة، وليها عنوان — وبلغة الصفحة، والإنجليزي اللي مالوش عربي في العربي.
-- السعر هنا مرة واحدة: المتنوع من أرخص تركيبة، والبسيط من سعره هو (ومايبصش على تركيباته القديمة).
create or replace function public.sf_open(p_lang text, p_ids bigint[] default null) returns table (
  id bigint, name text, path text, image text, row_lang text, sales int, modified timestamptz, kind text,
  cats bigint[], brands bigint[], vendor uuid, visibility text, attributes jsonb, tags text[], chosen bigint[],
  addons boolean, alone boolean, price numeric, was numeric, to_price numeric, in_stock boolean,
  sku text, photos jsonb, short text, html text, seo_title text, seo_description text
) language sql stable set search_path = public as $$
  with v as (select product_id, price, regular_price, stock_status, variation_id
               from public.sf_variations where price > 0),
       ranked as (select product_id, min(price) as low, max(price) as high from v group by product_id),
       cheap as (select distinct on (product_id) product_id, regular_price
                   from v order by product_id, price, variation_id)
  select p.id, p.name, public.sf_path_of(p.permalink), p.image_url, p.lang, coalesce(p.total_sales, 0),
         p.woo_modified_at, p.type, coalesce(p.category_ids, '{}'), coalesce(p.brand_ids, '{}'), p.vendor_id,
         coalesce(m.catalog_visibility, 'visible'), coalesce(m.attributes, '[]'::jsonb), coalesce(m.tags, '{}'),
         coalesce(m.chosen_categories, '{}'), m.has_addons, m.sold_individually,
         case when p.type = 'variable' then r.low else case when p.price > 0 then p.price end end,
         case when p.type = 'variable' then case when c.regular_price > r.low then c.regular_price end
              else case when p.regular_price > p.price and p.price > 0 then p.regular_price end end,
         case when p.type = 'variable' then nullif(r.high, r.low) end,
         coalesce(p.stock_status = 'instock', false),
         p.sku, p.photos, m.short_description, m.description, m.seo_title, m.seo_description
    from public.products p
    join public.sf_products m on m.product_id = p.id
    left join ranked r on r.product_id = p.id
    left join cheap c on c.product_id = p.id
   where p.status = 'publish' and p.trashed_at is null and p.permalink is not null
     and (p_ids is null or p.id = any (p_ids))
     and (p.lang = p_lang or (p_lang = 'ar' and p.lang = 'en' and coalesce(p.translation_ids->>'ar', '') = ''))
$$;
revoke execute on function public.sf_open(text, bigint[]) from public, anon, authenticated;
grant execute on function public.sf_open(text, bigint[]) to service_role;

-- اللي في الاتنين: التقاطع، ولو مفيش حاجة بيتفضى.
create or replace function public.sf_both(p_a bigint[], p_b bigint[]) returns bigint[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg(x), '{}') from unnest(p_a) x where x = any (p_b)
$$;
revoke execute on function public.sf_both(bigint[], bigint[]) from public, anon, authenticated;
grant execute on function public.sf_both(bigint[], bigint[]) to service_role;

-- مجموعات الفلتر اللي الزائر اختارها: الخاصية، وقيمها بالـslug، واللي مش خاصية عندنا بيتساب.
create or replace function public.sf_asked(p_filters jsonb, p_lang text) returns table (taxonomy text, vals text[])
language sql stable set search_path = public as $$
  with terms as (
    select e.key, e.value
      from jsonb_each(case when jsonb_typeof(p_filters->'terms') = 'object' then p_filters->'terms'
                           else '{}'::jsonb end) e
     where jsonb_typeof(e.value) = 'array'
  ), named as (
    select case when t.key = 'product_brand' then 'product_brand'
                when exists (select 1 from public.sf_site s, jsonb_array_elements(s.data->'facets') f
                              where s.lang = p_lang and f->>'key' = t.key)
                  then (select f->>'taxonomy' from public.sf_site s, jsonb_array_elements(s.data->'facets') f
                         where s.lang = p_lang and f->>'key' = t.key limit 1)
                else 'pa_' || t.key end as taxonomy,
           t.value
      from terms t
  )
  select n.taxonomy, array_agg(lower(v.value) order by v.value)
    from named n cross join lateral jsonb_array_elements_text(n.value) v(value)
   where exists (select 1 from public.sf_terms x where x.taxonomy = n.taxonomy)
   group by n.taxonomy
$$;
revoke execute on function public.sf_asked(jsonb, text) from public, anon, authenticated;
grant execute on function public.sf_asked(jsonb, text) to service_role;

-- كروت المنتجات بترتيب الأرقام اللي جات: 40 بالكتير، وكل كارت فيه `asked` وهو الرقم اللي اتسأل بيه.
create or replace function public.sf_cards(ids bigint[], lang text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $cards$
#variable_conflict use_variable
begin
  if not public.sf_door() then
    return null;
  end if;
  return (
    with asked as (
      select k.id as asked, k.ord,
             coalesce((select p.id from public.products p where p.id = k.id and p.lang = lang),
                      public.sf_twin_of(k.id, lang)) as id
        from unnest((ids)[1:40]) with ordinality k(id, ord)
    ), wanted as (
      select a.asked, a.ord, a.id from asked a where a.id is not null
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', o.id, 'asked', w.asked,
             'path', case when o.row_lang = 'ar' or lang = 'en' then o.path else '/ar' || o.path end,
             'name', o.name, 'image', o.image, 'set', m.pictures -> 0 ->> 'set',
             'short', left(public.sf_plain(o.short), 160), 'days', v.lead_days,
             'price', round(o.price)::bigint, 'to', round(o.to_price)::bigint, 'was', round(o.was)::bigint,
             'off', case when o.was is not null and o.price is not null
                         then round((o.was - o.price) * 100 / o.was)::int end,
             'choose', exists (select 1 from jsonb_array_elements(o.attributes) e where (e->>'variation')::boolean),
             'custom', coalesce(o.addons, false), 'stock', o.in_stock,
             'brand', case when o.brands[1] is not null
                           then public.sf_name_of('product_brand', o.brands[1], lang) end)
             order by w.ord), '[]'::jsonb)
      from wanted w
      join public.sf_open(lang, (select array_agg(w2.id) from wanted w2)) o on o.id = w.id
      left join public.sf_products m on m.product_id = o.id
      left join public.vendors v on v.id = o.vendor
  );
end $cards$;
revoke execute on function public.sf_cards(bigint[], text) from public, anon, authenticated;
grant execute on function public.sf_cards(bigint[], text) to service_role;

-- sf_card: كارت واحد، بنفس القراية.
create or replace function public.sf_card(p_id bigint, p_lang text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $card$
begin
  if not public.sf_door() then
    return null;
  end if;
  return (
    select public.sf_cards(array[p_id], p_lang)
  );
end $card$;
revoke execute on function public.sf_card(bigint, text) from public, anon, authenticated;
grant execute on function public.sf_card(bigint, text) to service_role;

-- 39.1: عنوان المجموعة `/collection/<slug>/` — `sf_links` بقى بيرجّع سطر لكل مجموعة شغالة في اللغتين، والراوتر بيقرا
-- `sf_links` فمفيش سطر بيتغيّر فيه. الدالة بتتعاد كتابتها هنا كاملة، والزيادة الوحيدة `collection_rows`.
create or replace function public.sf_links() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $door$
begin
  if not public.sf_door() then
    return null;
  end if;
  return (
    with term_rows as (
      select case t.taxonomy when 'product_cat' then 'category' when 'product_brand' then 'brand' else 'attribute' end
               as kind,
             t.lang, t.term_id as id, t.path, null::text as guest, t.name
        from (with recursive step as (
                select x.taxonomy, x.term_id, x.lang, x.parent_id,
                       (case when x.lang = 'ar' then '/ar' else '' end) || case x.taxonomy
                         when 'product_cat' then '/product-category/' when 'product_brand' then '/brand/'
                         else '/' || substr(x.taxonomy, 4) || '/' end || x.slug || '/' as path, 0 as depth
                  from public.sf_terms x
                 where not exists (select 1 from public.sf_terms p
                                    where p.taxonomy = x.taxonomy and p.term_id = x.parent_id)
                union all
                select c.taxonomy, c.term_id, c.lang, c.parent_id, s.path || c.slug || '/', s.depth + 1
                  from step s
                  join public.sf_terms c on c.taxonomy = s.taxonomy and c.parent_id = s.term_id and c.lang = s.lang
                 where s.depth < 12)
              select step.taxonomy, step.term_id, step.lang, step.path, x.name
                from step join public.sf_terms x on x.taxonomy = step.taxonomy
                  and x.term_id = step.term_id and x.lang = step.lang
              union all
              select y.taxonomy, y.term_id, y.lang, public.sf_term_path(y.taxonomy, y.term_id, y.lang), y.name
                from public.sf_terms y
               where not exists (select 1 from step z
                                  where z.taxonomy = y.taxonomy and z.term_id = y.term_id and z.lang = y.lang)) t
       where t.taxonomy in ('product_cat', 'product_brand') or t.taxonomy like 'pa\_%'
    ), product_rows as (
      select 'product'::text as kind, l.lang, p.id,
             case when p.lang = l.lang then
               rtrim(regexp_replace(p.permalink, '^[a-z]+://[^/]+', ''), '/') || '/'
             else '/ar' || rtrim(regexp_replace(p.permalink, '^[a-z]+://[^/]+', ''), '/') || '/' end as path,
             null::text as guest, null::text as name
        from public.products p cross join (values ('en'), ('ar')) l(lang)
       where p.status = 'publish' and p.trashed_at is null and p.permalink is not null
         and (p.lang = l.lang or (l.lang = 'ar' and p.lang = 'en' and coalesce(p.translation_ids->>'ar', '') = ''))
    ), page_rows as (
      select p.kind, p.lang, p.ref as id, p.path, p.guest, p.name
        from public.sf_pages p
       where p.kind in ('home', 'shop', 'page', 'post', 'topic', 'project') and p.path is not null
    ), store_rows as (
      select 'store'::text as kind, l.lang, v.woo_vendor_id::bigint as id,
             public.sf_store_path(v.store_url, l.lang) as path, null::text as guest, v.name
        from public.vendors v cross join (values ('en'), ('ar')) l(lang)
       where v.site_removed_at is null and v.woo_vendor_id is not null
         and v.store_url ~ '^([a-z]+://[^/]+)?/(ar/)?store/[^/]+/?$'
         and exists (select 1 from public.products p
                      where p.vendor_id = v.id and p.status = 'publish' and p.trashed_at is null)
    ), collection_rows as (
      select 'collection'::text as kind, l.lang, c.id,
             (case when l.lang = 'ar' then '/ar' else '' end) || '/collection/' || (case when l.lang = 'ar' then c.slug_ar else c.slug_en end) || '/' as path,
             null::text as guest, (case when l.lang = 'ar' then c.name_ar else c.name_en end) as name
        from public.shop_collections c cross join (values ('en'), ('ar')) l(lang)
       where c.is_on
    )
    select jsonb_build_object(
      'rows', coalesce((select jsonb_agg(jsonb_build_object('kind', u.kind, 'lang', u.lang, 'id', u.id,
                                                            'path', u.path, 'guest', u.guest, 'name', u.name))
                          from (select u.kind, u.lang, u.id, u.path, u.guest, u.name from term_rows u
                                union all select u.kind, u.lang, u.id, u.path, u.guest, u.name from product_rows u
                                union all select u.kind, u.lang, u.id, u.path, u.guest, u.name from page_rows u
                                union all select u.kind, u.lang, u.id, u.path, u.guest, u.name from store_rows u
                                union all select u.kind, u.lang, u.id, u.path, u.guest, u.name from collection_rows u) u), '[]'::jsonb),
      'redirects', coalesce((select jsonb_agg(jsonb_build_object('from', r.path_from, 'to', r.path_to)
                                               order by r.path_from) from public.sf_redirects r), '[]'::jsonb))
  );
end $door$;
revoke execute on function public.sf_links() from public, anon, authenticated;
grant execute on function public.sf_links() to anon, service_role;

-- ============ 10. `sf_site` بترجّع أرقام المنصات كمان (SF-028 §3) ============
-- الوسم اللي في القشرة بيقرا الأرقام من `data-track`، والأرقام بتيجي مع نفس القراءة اللي بتجيب الموقع —
-- نفس الكاش (`readCached(env,'sf_site')`)، فالصفحة مابتاخدش رحلة زيادة للداتابيز.
-- اللي بيطلع: الخانات اللي فيها قيمة بس، ومفيش ولا مفتاح سرّي هنا (دي أرقام بتتطبع في الصفحة أصلًا).
create or replace function public.sf_site(lang text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $site$
declare
  want text := case when $1 = 'ar' then 'ar' else 'en' end;
  data jsonb;
  eta jsonb;
  swatches jsonb;
  track jsonb;
begin
  if not public.sf_door() then
    return null;
  end if;
  select s.data into data from public.sf_site s where s.lang = want;
  if data is null then
    return null;
  end if;
  select coalesce(jsonb_object_agg(t.slug, t.color), '{}'::jsonb) into swatches
    from public.sf_terms t
   where t.taxonomy = 'pa_color' and t.lang = want and coalesce(t.color, '') <> '';
  select jsonb_build_object(
           'ship', coalesce(e.data -> 'ship', '3'::jsonb),
           'span', coalesce(e.data -> 'span', '5'::jsonb),
           'mode', coalesce(e.data -> 'mode', '"days"'::jsonb),
           'off', coalesce(e.data -> 'off', '[5]'::jsonb),
           'holidays', coalesce(e.data -> 'holidays', '[]'::jsonb)
         ) into eta
    from (select coalesce((select st.data from public.settings st where st.section = 'notif_eta'), '{}'::jsonb) as data) e;
  -- أرقام المنصات: الخانة اللي فيها قيمة بس، والمنصات الستة اللي السكريبت بيعرفها
  select coalesce(jsonb_strip_nulls(jsonb_build_object(
           'meta', nullif(btrim(coalesce(d.live -> 'both' ->> 'meta', '')), ''),
           'tiktok', nullif(btrim(coalesce(d.live -> 'both' ->> 'tiktok', '')), ''),
           'ga4', nullif(btrim(coalesce(d.live -> 'both' ->> 'ga4', '')), ''),
           'ads', nullif(btrim(coalesce(d.live -> 'both' ->> 'ads', '')), ''),
           'clarity', nullif(btrim(coalesce(d.live -> 'both' ->> 'clarity', '')), '')
         )), '{}'::jsonb) into track
    from (select (select dd.live from public.shop_docs dd where dd.kind = 'tracking' and dd.key = '') as live) d;
  return data || jsonb_build_object(
    'live', coalesce((select m.live from public.shop_mode m limit 1), false),
    'swatches', jsonb_build_object('color', swatches),
    'eta', eta,
    'track', coalesce(track, '{}'::jsonb)
  );
end $site$;
revoke execute on function public.sf_site(text) from public, anon, authenticated;
grant execute on function public.sf_site(text) to anon, service_role;

-- sf_page زي 0454 بالظبط، وبترجّع مفتاح post كمان: null على أي صفحة مش مقال.
create or replace function public.sf_page(path text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $door$
begin
  if not public.sf_door() then
    return null;
  end if;
  return (
    select jsonb_build_object('title', p.title, 'description', coalesce(p.description, ''),
                              'heading', coalesce(nullif(p.heading, ''), p.name, ''), 'html', coalesce(p.html, ''),
                              'image', p.image, 'other', p.other, 'index', p.open,
                              'picture', p.picture,
                              -- البلوكات: بلوك المنتجات بيحمل السؤال، والكروت بتتبني وقت النداء من مساعد الكروت لوحده
                              'blocks', coalesce((select jsonb_agg(b.blk order by b.ord)
                                  from (select e.ord,
                                               case when e.blk->>'kind' = 'products'
                                                    then e.blk || jsonb_build_object('lists',
                                                      coalesce((select jsonb_agg(l.lst || jsonb_build_object('items',
                                                                 public.sf_cards(coalesce((select array_agg((x->>'id')::bigint)
                                                                     from jsonb_array_elements(public.sf_list(l.lst->'ask'
                                                                       || jsonb_build_object('lang', p.lang))->'items') x), '{}'), p.lang))
                                                                 order by l.ord)
                                                        from jsonb_array_elements(coalesce(e.blk->'lists', '[]'::jsonb))
                                                          with ordinality l(lst, ord)
                                                        where l.lst ? 'ask'), '[]'::jsonb))
                                                    else e.blk end as blk
                                          from jsonb_array_elements(coalesce(p.blocks, '[]'::jsonb))
                                            with ordinality e(blk, ord)) b), '[]'::jsonb),
                              'post', public.sf_post_of(p.path))
      from public.sf_pages p
     where p.path = $1 and p.guest is null and p.kind is distinct from 'project'
  );
end $door$;
revoke execute on function public.sf_page(text) from public, anon, authenticated;
grant execute on function public.sf_page(text) to anon, service_role;

-- sf_words: كلمات البحث — والباب أول سطر.
create or replace function public.sf_words(lang text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $door$
begin
  if not public.sf_door() then
    return null;
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'sku', o.sku,
                                                 'short', left(public.sf_plain(o.short), 160),
                                                 'tags', (select coalesce(array_agg(distinct t order by t), '{}')
                                                            from unnest(o.tags || coalesce(tw.tags, '{}')) t),
                                                 'cats', c.names)
                              order by o.sales desc, o.id desc), '[]'::jsonb)
      from public.sf_open(case when $1 = 'ar' then 'ar' else 'en' end) o
      -- تاجات النظير: العربي محطوط على الإنجليزي، فالبحث بالعربي بيلاقي المنتج من تاجاته
      left join public.sf_products tw
             on tw.product_id = public.sf_twin_of(o.id, case when $1 = 'ar' then 'en' else 'ar' end)
      cross join lateral (
        select coalesce(jsonb_agg(public.sf_name_of('product_cat', k.term_id,
                                                     case when $1 = 'ar' then 'ar' else 'en' end)
                                  order by k.depth desc), '[]'::jsonb) as names
          from public.sf_term_chain('product_cat', coalesce(o.chosen[1], o.cats[1]),
                                    case when $1 = 'ar' then 'ar' else 'en' end) k
         where k.term_id = any (o.cats)
      ) c
     where o.visibility in ('visible', 'search')
  );
end $door$;
revoke execute on function public.sf_words(text) from public, anon, authenticated;
grant execute on function public.sf_words(text) to anon, service_role;

-- sf_options: الخيارات — اللي بيختار منها العميل مش بتتعرض في جدول المعلومات، ولكل قيمة لينكها.
create or replace function public.sf_options(p_attributes jsonb, p_row_lang text, p_lang text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', e.attr->>'slug',
           'label', coalesce((select s.data->'labels'->>(e.attr->>'slug') from public.sf_site s where s.lang = p_lang),
                             e.attr->>'name'),
           'choose', coalesce((e.attr->>'variation')::boolean, false),
           'show', not coalesce((e.attr->>'variation')::boolean, false),
           'values', coalesce((select jsonb_agg(jsonb_build_object('slug', public.sf_slug_of(e.attr->>'slug', tv.term_id, p_lang),
                                                                   'label', public.sf_name_of(e.attr->>'slug', tv.term_id, p_lang),
                                                                   'to', public.sf_term_path(e.attr->>'slug',
                                                                           public.sf_term_in(e.attr->>'slug', tv.term_id, p_lang), p_lang))
                                              order by w.ord)
                                 from jsonb_array_elements_text(coalesce(e.attr->'values', '[]'::jsonb)) with ordinality w(value, ord)
                                 join lateral (select t.term_id from public.sf_terms t
                                                where t.taxonomy = e.attr->>'slug' and t.lang = p_row_lang
                                                  and t.name = w.value limit 1) tv on true), '[]'::jsonb))
         order by e.ord), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_attributes, '[]'::jsonb)) with ordinality e(attr, ord)
$$;
revoke execute on function public.sf_options(jsonb, text, text) from public, anon, authenticated;
grant execute on function public.sf_options(jsonb, text, text) to service_role;

-- رقم نسخة المنتج في اللغة التانية من سطور الترجمة، أو null لو مالوش نسخة هناك.
create or replace function public.sf_twin_of(p_id bigint, p_lang text) returns bigint
language sql stable set search_path = public as $$
  select case when p.translation_ids->>p_lang ~ '^[0-9]{1,18}$' then (p.translation_ids->>p_lang)::bigint end
    from public.products p where p.id = p_id
$$;
revoke execute on function public.sf_twin_of(bigint, text) from public, anon, authenticated;
grant execute on function public.sf_twin_of(bigint, text) to service_role;


-- sf_var: التركيبات — ومعاها صورة التركيبة بمقاسها، والـ sku بتاعها.
create or replace function public.sf_var(p_id bigint, p_row_lang text, p_lang text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', v.variation_id,
           'price', case when v.price > 0 then v.price end,
           'was', case when v.regular_price > v.price and v.price > 0 then v.regular_price end,
           'stock', case when v.stock_status = 'instock' then 'in' else 'out' end,
           'image', v.image_url, 'pic', jsonb_build_object('src', v.image_url, 'set', v.image_set),
           'sku', v.sku,
           'options', coalesce((select jsonb_object_agg(o.key, public.sf_slug_of(o.key, t.term_id, p_lang))
                                  from jsonb_each_text(v.options) o(key, value)
                                  join lateral (select t0.term_id from public.sf_terms t0
                                                 where t0.taxonomy = o.key and t0.lang = p_row_lang
                                                   and t0.name = o.value limit 1) t on true), '{}'::jsonb))
         order by v.variation_id), '[]'::jsonb)
    from public.sf_variations v where v.product_id = p_id
$$;
revoke execute on function public.sf_var(bigint, text, text) from public, anon, authenticated;
grant execute on function public.sf_var(bigint, text, text) to service_role;

-- طريقه من أول الموقع: قسمه المختار وكل اللي فوقه، بأسمائهم وعناوينهم في لغة الصفحة.
create or replace function public.sf_up(p_cat bigint, p_lang text) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'label', public.sf_name_of('product_cat', k.term_id, p_lang),
           'to', public.sf_term_path('product_cat', public.sf_term_in('product_cat', k.term_id, p_lang), p_lang))
         order by k.depth desc), '[]'::jsonb)
    from public.sf_term_chain('product_cat', p_cat, p_lang) k
$$;
revoke execute on function public.sf_up(bigint, text) from public, anon, authenticated;
grant execute on function public.sf_up(bigint, text) to service_role;

-- 8 زي المنتج من قسمه المختار: موجودين، وبيبانوا في القايمة، ومش هو.
create or replace function public.sf_related(p_id bigint, p_cat bigint, p_lang text) returns jsonb
language sql stable set search_path = public as $related$
  select public.sf_cards(coalesce(array_agg(s.id order by s.sales desc, s.id desc), '{}'), p_lang)
    from (select p.id, coalesce(p.total_sales, 0) as sales
            from public.products p
            join public.sf_products m on m.product_id = p.id
           where p_cat is not null and coalesce(p.category_ids, '{}') && array[p_cat]
             and p.id <> p_id and coalesce(p.stock_status, '') = 'instock'
             and coalesce(m.catalog_visibility, 'visible') in ('visible', 'catalog')
             and p.status = 'publish' and p.trashed_at is null and p.permalink is not null
             and (p.lang = p_lang or (p_lang = 'ar' and p.lang = 'en'
                  and coalesce(p.translation_ids->>'ar', '') = ''))
           order by sales desc, p.id desc limit 8) s
$related$;
revoke execute on function public.sf_related(bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.sf_related(bigint, bigint, text) to service_role;

-- كل الأرقام اللي تحت قسم في الشكل الموحّد للغتين: هو وكل اللي تحته.
create or replace function public.sf_subtree(p_taxonomy text, p_term bigint) returns bigint[]
language sql stable set search_path = public as $$
  with recursive map as (
    select t.term_id, t.parent_id,
           least(t.term_id, coalesce(min(t.twin_id) filter (where t.twin_id is not null), t.term_id)) as g
      from public.sf_terms t where t.taxonomy = p_taxonomy
     group by t.term_id, t.parent_id
  ), edges as (select m.g, p.g as parent_g from map m left join map p on p.term_id = m.parent_id),
     sub as (
       select least(p_term, coalesce(min(t.twin_id) filter (where t.twin_id is not null), p_term)) as g
         from public.sf_terms t where t.taxonomy = p_taxonomy and t.term_id = p_term
       union
       select e.g from edges e join sub s on e.parent_g = s.g
     )
  select coalesce(array_agg(sub.g), '{}') from sub
$$;
revoke execute on function public.sf_subtree(text, bigint) from public, anon, authenticated;
grant execute on function public.sf_subtree(text, bigint) to service_role;

-- 0403 · SF-037 §3: the product page's own kit. 0396's body whole, with one line changed — `bundle` is `shop_kit_of(v_id)` (0469)
-- rather than the studio's raw `{pieces, discount}`: the page needs each piece's price, its list price, its stock and its maker to
-- draw the pieces and «وفّرت», and none of that is stored on the kit's row. A product that is not a kit still answers null, so the
-- page draws what it drew before. Brief: brief-SF-037-v1.md §3.
create or replace function public.sf_product(id bigint, lang text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare
  v_lang text := case when lang = 'ar' then 'ar' else 'en' end;
  v_id bigint := id;
  o record;
  v_other text; v_cat bigint; v_brand jsonb; v_store jsonb; v_days int; v_stock text; v_title text; v_descr text;
  v_images jsonb; v_prev jsonb; v_next jsonb; v_reviews jsonb; v_note text; v_tree bigint[];
begin
  if not public.sf_door() then
    return null;
  end if;
  if v_id is null then return null; end if;
  select s.id, s.name, s.path, s.image, s.row_lang, s.sales, s.modified, s.kind, s.cats, s.brands,
         s.vendor, s.visibility, s.attributes, s.tags, s.chosen, s.addons, s.alone, s.price, s.was,
         s.to_price, s.in_stock, s.sku, s.photos, s.short, s.html, s.seo_title, s.seo_description
    into o from public.sf_open(v_lang, array[v_id]) s where s.id = v_id;
  if o.id is null then return null; end if;
  v_cat := coalesce(o.chosen[1], o.cats[1]);
  if v_lang = 'en' then
    select s.path into v_other from public.sf_open('ar', array[public.sf_twin_of(v_id, 'ar')]) s
     where s.row_lang = 'ar' and s.id = public.sf_twin_of(v_id, 'ar');
    if v_other is null and public.sf_twin_of(v_id, 'ar') is null then v_other := '/ar' || o.path; end if;
  elsif o.row_lang = 'en' then
    v_other := o.path;
  else
    select s.path into v_other from public.sf_open('en', array[public.sf_twin_of(v_id, 'en')]) s
     where s.row_lang = 'en' and s.id = public.sf_twin_of(v_id, 'en');
  end if;
  if o.brands[1] is not null then
    v_brand := jsonb_build_object('id', o.brands[1],
      'name', public.sf_name_of('product_brand', o.brands[1], v_lang),
      'to', public.sf_term_path('product_brand', public.sf_term_in('product_brand', o.brands[1], v_lang), v_lang),
      'image', (select t.image from public.sf_terms t where t.taxonomy = 'product_brand'
                 and t.term_id = o.brands[1] and t.lang = o.row_lang limit 1),
      'set', (select t.image_set from public.sf_terms t where t.taxonomy = 'product_brand'
               and t.term_id = o.brands[1] and t.lang = o.row_lang limit 1));
  end if;
  if o.vendor is not null then
    select jsonb_build_object('name', v.name, 'to', public.sf_store_path(v.store_url, v_lang)),
           coalesce((select d.days from public.product_lead_days d where d.product_id = v_id), v.lead_days)
      into v_store, v_days
      from public.vendors v where v.id = o.vendor;
  end if;
  -- الصور: من المرآة بمقاساتها، وإن مفيش مرآة فمن صور ووكومرس بلا مقاس
  select coalesce(m.pictures,
                  (select jsonb_agg(jsonb_build_object('src', x, 'set', null, 'alt', null))
                     from jsonb_array_elements_text(coalesce(o.photos, '[]'::jsonb)) x), '[]'::jsonb)
    into v_images
    from public.sf_products m where m.product_id = v_id;
  v_images := coalesce(v_images, '[]'::jsonb);
  v_tree := public.sf_subtree('product_cat', v_cat);
  -- الجار في قسمه المختار: اللي قبله واللي بعده بترتيب القايمة (الأكثر مبيعًا)، من غير ما تتقرا الصفحة كلها
  select jsonb_build_object('name', p.name,
                            'path', case when p.lang = 'ar' or v_lang = 'en' then public.sf_path_of(p.permalink)
                                         else '/ar' || public.sf_path_of(p.permalink) end)
    into v_prev
    from public.products p
   where p.status = 'publish' and p.trashed_at is null and p.permalink is not null
     and coalesce(p.category_ids, '{}') && v_tree
     and (p.lang = v_lang or (v_lang = 'ar' and p.lang = 'en' and coalesce(p.translation_ids->>'ar', '') = ''))
     and (coalesce(p.total_sales, 0), p.id) > (coalesce(o.sales, 0), v_id)
   order by coalesce(p.total_sales, 0), p.id limit 1;
  select jsonb_build_object('name', p.name,
                            'path', case when p.lang = 'ar' or v_lang = 'en' then public.sf_path_of(p.permalink)
                                         else '/ar' || public.sf_path_of(p.permalink) end)
    into v_next
    from public.products p
   where p.status = 'publish' and p.trashed_at is null and p.permalink is not null
     and coalesce(p.category_ids, '{}') && v_tree
     and (p.lang = v_lang or (v_lang = 'ar' and p.lang = 'en' and coalesce(p.translation_ids->>'ar', '') = ''))
     and (coalesce(p.total_sales, 0), p.id) < (coalesce(o.sales, 0), v_id)
   order by coalesce(p.total_sales, 0) desc, p.id desc limit 1;
  -- التقييمات: الظاهر بس، وأحدث عشرين
  select case when count(*) = 0 then null else jsonb_build_object(
           'count', count(*), 'average', round(avg(r.rating)::numeric, 1),
           'items', (select coalesce(jsonb_agg(jsonb_build_object('rating', x.rating, 'words', x.words,
                                                                  'name', x.name, 'day', x.day)
                                              order by x.day desc nulls last, x.id desc), '[]'::jsonb)
                       from (select r2.id, r2.rating, r2.words, r2.name, r2.day from public.sf_reviews r2
                              where r2.product_id = v_id and r2.hidden_at is null
                              order by r2.day desc nulls last, r2.id desc limit 20) x)) end
    into v_reviews
    from public.sf_reviews r where r.product_id = v_id and r.hidden_at is null;
  select t.note into v_note from public.sf_terms t
   where t.taxonomy = 'product_cat' and t.term_id = v_cat and t.lang = v_lang limit 1;
  v_stock := case when o.in_stock then 'in'
                  when exists (select 1 from public.products p where p.id = v_id and p.stock_status = 'onbackorder') then 'order'
                  else 'out' end;
  v_title := coalesce(o.seo_title, o.name || case when v_lang = 'ar' then ' - ابتكر كلوب' else ' - Ibtekr club' end);
  v_descr := coalesce(o.seo_description,
    nullif(btrim(regexp_replace(regexp_replace(coalesce(o.short, ''), '<[^>]*>', ' ', 'g'), '\s+', ' ', 'g')), ''));
  v_descr := left(v_descr, 300);
  return jsonb_build_object(
    'id', o.id, 'lang', v_lang, 'path', case when o.row_lang = 'ar' or v_lang = 'en' then o.path
                                              else '/ar' || o.path end,
    'other', v_other, 'name', o.name, 'sku', o.sku,
    'choose', exists (select 1 from jsonb_array_elements(o.attributes) e where (e->>'variation')::boolean),
    'custom', coalesce(o.addons, false), 'one', coalesce(o.alone, false), 'stock', v_stock,
    'price', round(o.price)::bigint, 'to', round(o.to_price)::bigint, 'was', round(o.was)::bigint,
    'off', case when o.was is not null and o.price is not null then round((o.was - o.price) * 100 / o.was)::int end,
    'images', v_images, 'short', o.short, 'html', o.html,
    'options', public.sf_options(o.attributes, o.row_lang, v_lang),
    'first', coalesce((select m.default_attributes from public.sf_products m where m.product_id = v_id), '{}'::jsonb),
    'variations', case when o.kind = 'variable' then public.sf_var(v_id, o.row_lang, v_lang) else '[]'::jsonb end,
    'brand', v_brand, 'store', v_store, 'days', v_days, 'up', public.sf_up(v_cat, v_lang),
    'prev', v_prev, 'next', v_next, 'reviews', v_reviews, 'fields', public.sf_fields(v_id, v_tree, v_lang), 'note', v_note,
    'related', public.sf_related(v_id, v_cat, v_lang), 'title', v_title, 'description', v_descr, 'index', true,
    -- SF-037: the product that carries a design (the button replaces «أضف للسلة»), and the kit it is sold as
    'design', exists (select 1 from public.design_products d where d.product_id = v_id and d.active),
    -- SF-037 §3: the kit as the page draws it — its pieces with their own prices, stock and makers (0469's own reader), not the raw
    -- shape the studio wrote. A product that is not a kit answers null.
    'bundle', public.shop_kit_of(v_id));
end $fn$;
revoke execute on function public.sf_product(bigint, text) from public, anon, authenticated;
grant execute on function public.sf_product(bigint, text) to anon, service_role;

-- sf_list: القايمة — بالزيادة اللي في §4، والباب أول سطر.
create or replace function public.sf_list(ask jsonb) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
begin
  if not public.sf_door() then
    return null;
  end if;
  return (
  with a as (
    select coalesce(ask->>'kind', '') as kind,
           case when ask->>'lang' = 'ar' then 'ar' else 'en' end as lang,
           public.sf_num(ask->'id') as id,
           greatest(1, coalesce(public.sf_num(ask->'page'), 1)) as page,
           case when ask->>'sort' in ('new', 'cheap', 'dear', 'popular') then ask->>'sort'
                when coalesce(ask->>'kind', '') = 'search' then 'ids' else 'popular' end as sort,
           case when jsonb_typeof(ask->'filters') = 'object' then ask->'filters' else '{}'::jsonb end as f,
           case when jsonb_typeof(ask->'ids') = 'array' then ask->'ids' else '[]'::jsonb end as ids,
           case when public.sf_num(ask->'per') between 4 and 48 then public.sf_num(ask->'per')::int else 24 end as per
  ),
  tax as materialized (
    select a.*, case a.kind
             when 'category' then 'product_cat'
             when 'brand' then 'product_brand'
             when 'attribute' then (select t.taxonomy from public.sf_terms t
                                     where t.taxonomy like 'pa\_%' and t.term_id = a.id and t.lang = a.lang
                                     order by t.taxonomy limit 1) end as taxonomy
      from a
  ),
  go as materialized (
    select case t.kind
             when 'shop' then true when 'search' then true
             when 'store' then exists (select 1 from public.vendors v
                                        where v.woo_vendor_id = t.id and v.site_removed_at is null
                                          and v.store_url ~ '^([a-z]+://[^/]+)?/(ar/)?store/[^/]+/?$')
             else exists (select 1 from public.sf_terms s
                           where s.taxonomy = t.taxonomy and s.term_id = t.id and s.lang = t.lang)
           end as ok
      from tax t
  ),
  tree as materialized (
    select public.sf_subtree('product_cat', t.id) as ids from tax t where t.kind = 'category'
  ),
  map as materialized (
    select s.taxonomy, s.term_id,
           least(s.term_id, coalesce(min(s.twin_id) filter (where s.twin_id is not null), s.term_id)) as g
      from public.sf_terms s where s.taxonomy in ('product_cat', 'product_brand')
     group by s.taxonomy, s.term_id
  ),
  attrval as materialized (
    select t.taxonomy, public.sf_name_of(t.taxonomy, t.id, 'en') as name_en,
           public.sf_name_of(t.taxonomy, t.id, 'ar') as name_ar
      from tax t where t.kind = 'attribute'
  ),
  cand as materialized (
    select p.id, p.name, p.image_url as image, p.lang as row_lang, coalesce(p.total_sales, 0) as sales,
           p.woo_modified_at as modified, coalesce(p.category_ids, '{}') as cats, coalesce(p.brand_ids, '{}') as brands,
           coalesce(m.attributes, '[]'::jsonb) as attributes, coalesce(m.catalog_visibility, 'visible') as visibility,
           m.has_addons as addons, p.vendor_id as vendor,
           case when p.type = 'variable' then vv.low else case when p.price > 0 then p.price end end as price,
           case when p.type = 'variable' then case when vc.regular_price > vv.low then vc.regular_price end
                else case when p.regular_price > p.price and p.price > 0 then p.regular_price end end as was,
           case when p.type = 'variable' then nullif(vv.high, vv.low) end as to_price,
           coalesce(p.stock_status = 'instock', false) as in_stock,
           (case when p.lang = 'en' and t.lang = 'ar' then '/ar' else '' end) ||
           rtrim(regexp_replace(p.permalink, '^[a-z]+://[^/]+', ''), '/') || '/' as path
      from public.products p
      join public.sf_products m on m.product_id = p.id
      cross join tax t cross join go
      left join lateral (select min(v.price) as low, max(v.price) as high from public.sf_variations v
                          where v.product_id = p.id and v.price > 0) vv on true
      left join lateral (select v.regular_price from public.sf_variations v
                          where v.product_id = p.id and v.price > 0
                          order by v.price, v.variation_id limit 1) vc on true
     where go.ok
       and p.status = 'publish' and p.trashed_at is null and p.permalink is not null
       and (p.lang = t.lang or (t.lang = 'ar' and p.lang = 'en' and coalesce(p.translation_ids->>'ar', '') = ''))
       and case t.kind
             when 'category' then coalesce(p.category_ids, '{}') && (select coalesce(array_agg(mp.term_id), '{}')
                                                from map mp where mp.taxonomy = 'product_cat'
                                                  and mp.g in (select unnest(ids) from tree))
             when 'brand' then coalesce(p.brand_ids, '{}') && (select coalesce(array_agg(mp.term_id), '{}')
                                                from map mp where mp.taxonomy = 'product_brand'
                                                  and mp.g = (select g0.g from map g0
                                                               where g0.taxonomy = 'product_brand'
                                                                 and g0.term_id = t.id))
             when 'attribute' then coalesce(m.attributes, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object(
                                     'slug', (select taxonomy from attrval),
                                     'values', jsonb_build_array(case p.lang when 'en' then (select name_en from attrval)
                                                                           else (select name_ar from attrval) end)))
             when 'store' then p.vendor_id = (select v.id from public.vendors v
                                               where v.woo_vendor_id = t.id and v.site_removed_at is null
                                                 and v.store_url ~ '^([a-z]+://[^/]+)?/(ar/)?store/[^/]+/?$')
             when 'search' then p.id in (select (e.value)::bigint from jsonb_array_elements_text(t.ids) with ordinality e(value, ord)
                                          where e.value ~ '^[0-9]{1,18}$' and e.ord <= 1000)
             else true end
  ),
  need as materialized (
    select coalesce(array_agg(distinct x), '{}') as tax from (
      select f->>'taxonomy' as x from jsonb_array_elements(coalesce(
               (select s.data->'facets' from public.sf_site s, tax t where s.lang = t.lang), '[]'::jsonb)) f
      union
      select g.taxonomy from public.sf_asked((select f from tax), (select lang from tax)) g
    ) z
  ),
  vals as materialized (
    select c.id, e.attr->>'slug' as taxonomy, lower(coalesce(sm.canon, tt.slug, s.slug)) as slug,
           coalesce(tt.name, s.name) as label
      from cand c
      join public.sf_products m on m.product_id = c.id
      cross join lateral jsonb_array_elements(coalesce(m.attributes, '[]'::jsonb)) e(attr)
      cross join lateral jsonb_array_elements_text(coalesce(e->'values', '[]'::jsonb)) w(value)
      cross join lateral (select s0.term_id, s0.slug, s0.name, s0.twin_id, s0.lang from public.sf_terms s0
                           where s0.taxonomy = e->>'slug' and s0.name = w.value and s0.lang = c.row_lang
                             and s0.taxonomy in (select unnest(tax) from need)
                           limit 1) s
      left join lateral (select s1.slug, s1.name from public.sf_terms s1, tax t
                          where s1.taxonomy = e->>'slug' and s1.lang = t.lang
                            and s1.term_id = case when s.lang = t.lang then s.term_id
                                                  else coalesce(s.twin_id, s.term_id) end limit 1) tt on true
      left join public.sf_same sm on sm.taxonomy = e->>'slug' and sm.lang = c.row_lang and sm.slug = lower(s.slug)
    union all
    select c.id, 'product_brand', lower(coalesce(tw.slug, s.slug)), coalesce(tw.name, s.name)
      from cand c cross join unnest(c.brands) b(brand)
      cross join lateral (select s0.term_id, s0.slug, s0.name, s0.twin_id, s0.lang from public.sf_terms s0
                           where s0.taxonomy = 'product_brand' and s0.term_id = b.brand and s0.lang = c.row_lang
                           limit 1) s
      left join lateral (select s1.slug, s1.name from public.sf_terms s1, tax t
                          where s1.taxonomy = 'product_brand' and s1.lang = t.lang
                            and s1.term_id = case when s.lang = t.lang then s.term_id
                                                  else coalesce(s.twin_id, s.term_id) end limit 1) tw on true
  ),
  shown as materialized (
    select c.* from cand c, tax t
     where c.visibility = 'visible' or c.visibility = case t.kind when 'search' then 'search' else 'catalog' end
  ),
  groups as materialized (
    select g.taxonomy,
           (select coalesce(array_agg(distinct w.mapped order by w.mapped), '{}')
              from (select coalesce(sm.canon,
                                    case when v.value ~ '^[0-9]{1,18}$' and g.taxonomy = 'product_brand'
                                         then coalesce((select s.slug from public.sf_terms s
                                                         where s.taxonomy = 'product_brand'
                                                           and s.term_id = v.value::bigint and s.lang = t.lang
                                                         limit 1), v.value)
                                         else v.value end) as mapped
                      from unnest(g.vals) v(value)
                      left join public.sf_same sm on sm.taxonomy = g.taxonomy and sm.lang = t.lang
                                                     and sm.slug = v.value) w) as vals
      from tax t, public.sf_asked(t.f, t.lang) g
  ),
  gids as materialized (
    select distinct g.taxonomy, v.id from groups g
      join vals v on v.taxonomy = g.taxonomy and v.slug = any (g.vals)
  ),
  soft as materialized (
    select s.* from shown s, tax t
     where (case when jsonb_typeof(t.f->'sale') = 'boolean' then (t.f->>'sale')::boolean else false end is not true
            or s.was is not null)
       and (case when jsonb_typeof(t.f->'stock') = 'boolean' then (t.f->>'stock')::boolean else false end is not true
            or s.in_stock)
  ),
  priced as materialized (
    select p.* from soft p, tax t
     where (coalesce(t.f->>'min', '') !~ '^[0-9]{1,9}$' or p.price >= (t.f->>'min')::numeric)
       and (coalesce(t.f->>'max', '') !~ '^[0-9]{1,9}$' or p.price <= (t.f->>'max')::numeric)
  ),
  gt as materialized (select coalesce(array_agg(distinct taxonomy), '{}') as all_tax from groups),
  hit as materialized (select i.id, array_agg(distinct i.taxonomy) as tax from gids i group by i.id),
  pgroups as materialized (
    select o.id, array_agg(distinct mp.g) as gs from shown o
      cross join unnest(o.cats) cc join map mp on mp.taxonomy = 'product_cat' and mp.term_id = cc
     group by o.id
  ),
  grouped as materialized (
    select p.* from soft p left join hit h on h.id = p.id
     where not exists (select 1 from unnest((select all_tax from gt)) x
                        where not (x = any (coalesce(h.tax, '{}'))))
  ),
  kept as materialized (
    select p.* from priced p left join hit h on h.id = p.id
     where not exists (select 1 from unnest((select all_tax from gt)) x
                        where not (x = any (coalesce(h.tax, '{}'))))
  ),
  page as materialized (
    select k.*, row_number() over () as ord from (
      select k.* from kept k, tax t
       order by k.in_stock desc,
                case when t.sort = 'popular' then k.sales end desc nulls last,
                case when t.sort = 'new' then k.modified end desc nulls last,
                case when t.sort = 'cheap' then k.price end nulls last,
                case when t.sort = 'dear' then k.price end desc nulls last,
                case when t.sort = 'ids' then (select e.ord from jsonb_array_elements_text(t.ids) with ordinality e(value, ord)
                                                where e.value = k.id::text limit 1) end,
                k.id desc
       limit (select per from tax) offset ((select page from tax) - 1) * (select per from tax)) k
  ),
  head as (
    select t.kind, t.lang, t.id, t.sort, t.page,
           case t.kind
             when 'category' then public.sf_name_of('product_cat', t.id, t.lang)
             when 'brand' then public.sf_name_of('product_brand', t.id, t.lang)
             when 'attribute' then public.sf_name_of(t.taxonomy, t.id, t.lang)
             when 'store' then (select v.name from public.vendors v where v.woo_vendor_id = t.id)
             when 'shop' then coalesce((select pg.name from public.sf_pages pg
                                         where pg.path = case when t.lang = 'ar' then '/ar/shop/' else '/shop/' end), 'Shop')
             else '' end as hname,
           case t.kind
             when 'category' then public.sf_term_path('product_cat', t.id, t.lang)
             when 'brand' then public.sf_term_path('product_brand', t.id, t.lang)
             when 'attribute' then public.sf_term_path(t.taxonomy, t.id, t.lang)
             when 'store' then public.sf_store_path((select v.store_url from public.vendors v
                                                      where v.woo_vendor_id = t.id), t.lang)
             when 'shop' then case when t.lang = 'ar' then '/ar/shop/' else '/shop/' end
             else case when t.lang = 'ar' then '/ar/search/' else '/search/' end end as hpath,
           case t.kind
             when 'category' then (select w.image_url from public.woo_categories w
                                    where w.id = t.id or w.ar_id = t.id limit 1)
             when 'store' then (select v.logo_url from public.vendors v where v.woo_vendor_id = t.id)
           end as himage,
           case t.kind
             when 'category' then public.sf_term_other('product_cat', t.id, t.lang)
             when 'brand' then public.sf_term_other('product_brand', t.id, t.lang)
             when 'attribute' then public.sf_term_other(t.taxonomy, t.id, t.lang)
             when 'store' then public.sf_store_path((select v.store_url from public.vendors v
                                                      where v.woo_vendor_id = t.id),
                                                    case when t.lang = 'ar' then 'en' else 'ar' end)
             when 'shop' then case when t.lang = 'ar' then '/shop/' else '/ar/shop/' end
           end as hother,
           case t.kind
             when 'category' then (select s.image_set from public.sf_terms s
                                    where s.taxonomy = 'product_cat' and s.term_id = t.id and s.lang = t.lang)
             when 'brand' then (select s.image_set from public.sf_terms s
                                 where s.taxonomy = 'product_brand' and s.term_id = t.id and s.lang = t.lang)
             when 'attribute' then (select s.image_set from public.sf_terms s
                                     where s.taxonomy = t.taxonomy and s.term_id = t.id and s.lang = t.lang)
           end as hset,
           case t.kind
             when 'category' then (select coalesce(jsonb_agg(jsonb_build_object(
                        'label', public.sf_name_of('product_cat', k.term_id, t.lang),
                        'to', public.sf_term_path('product_cat',
                                                  public.sf_term_in('product_cat', k.term_id, t.lang), t.lang))
                        order by k.depth desc), '[]'::jsonb)
                 from public.sf_term_chain('product_cat', t.id, t.lang) k where k.depth > 0)
             else '[]'::jsonb end as hup
      from tax t
  ),
  words as (
    select h.*, coalesce(pg.title, h.hname || case when h.lang = 'ar' then ' - ابتكر كلوب' else ' - Ibtekr club' end) as title,
           coalesce(pg.description, '') as descr
      from head h
      left join lateral (select p0.title, p0.description from public.sf_pages p0
                          where p0.lang = h.lang
                            and ((p0.kind = h.kind and p0.ref = h.id)
                                 or (h.kind = 'shop' and p0.kind = 'shop' and p0.path = h.hpath))
                          order by (p0.kind = h.kind) desc limit 1) pg on true
  ),
  child as materialized (
    select s.term_id, s.name, public.sf_term_path('product_cat', s.term_id, t.lang) as path,
           public.sf_subtree('product_cat', s.term_id) as tree,
           (select w.image_url from public.woo_categories w
             where w.id = s.term_id or w.ar_id = s.term_id limit 1) as image,
           s.image_set as set,
           coalesce((select w.menu_order from public.woo_categories w
                      where w.id = s.term_id or w.ar_id = s.term_id limit 1), 0) as menu
      from public.sf_terms s
      join map mp on mp.taxonomy = 'product_cat' and mp.term_id = s.term_id
      cross join tax t
     where s.taxonomy = 'product_cat' and s.lang = t.lang and t.kind = 'category'
       and exists (select 1 from map p where p.taxonomy = 'product_cat'
                    and p.term_id = s.parent_id
                    and p.g = (select g0.g from map g0 where g0.taxonomy = 'product_cat' and g0.term_id = t.id))
  ),
  shopkid as materialized (
    select s.term_id, s.name, public.sf_term_path('product_cat', s.term_id, t.lang) as path,
           public.sf_subtree('product_cat', s.term_id) as tree,
           coalesce(s.image, (select w.image_url from public.woo_categories w
                               where w.id = s.term_id or w.ar_id = s.term_id limit 1)) as image,
           s.image_set as set,
           coalesce((select w.menu_order from public.woo_categories w
                      where w.id = s.term_id or w.ar_id = s.term_id limit 1), 0) as menu
      from public.sf_terms s
      join map mp on mp.taxonomy = 'product_cat' and mp.term_id = s.term_id
      cross join tax t
     where s.taxonomy = 'product_cat' and s.lang = t.lang and t.kind = 'shop'
       and coalesce(s.parent_id, 0) = 0
       and lower(coalesce(s.slug, '')) <> 'uncategorized'
  ),
  gtop as materialized (
    select mp.g, coalesce((select k.term_id from shopkid k where mp.g = any (k.tree) limit 1), mp.g) as top
      from map mp where mp.taxonomy = 'product_cat'
  ),
  shopcount as materialized (
    select gt.top as term_id, count(distinct g.id) as n
      from pgroups g cross join unnest(g.gs) x(g)
      join gtop gt on gt.g = x.g
     group by gt.top
  ),
  kidn as materialized (
    select c.name, c.path, c.image, c.set, c.menu,
           (select count(*) from pgroups g where g.gs && c.tree) as n
      from child c
    union all
    select k.name, k.path, k.image, k.set, k.menu, coalesce(sc.n, 0) as n
      from shopkid k left join shopcount sc on sc.term_id = k.term_id
  ),
  kids as (
    select coalesce(jsonb_agg(jsonb_build_object('label', c.name, 'to', c.path, 'image', c.image,
                                                 'set', c.set, 'count', c.n)
                              order by c.menu, c.name), '[]'::jsonb) as list
      from kidn c where c.n > 0
  ),
  money as (
    select case when count(p.price) = 0 then 'null'::jsonb
                else jsonb_build_object('min', (floor(min(p.price) / 50) * 50)::bigint,
                                        'max', (ceil(max(p.price) / 50) * 50)::bigint,
                                        'low', round(percentile_disc(0.05) within group (order by p.price))::bigint,
                                        'high', round(percentile_disc(0.95) within group (order by p.price))::bigint)
           end as v
      from grouped p
  ),
  facet as materialized (
    select f.x as f, f.ord
      from tax t, jsonb_array_elements(coalesce((select s.data->'facets' from public.sf_site s where s.lang = t.lang),
                                                '[]'::jsonb)) with ordinality f(x, ord)
  ),
  counts as materialized (
    select v.taxonomy as ftax, v.slug, min(v.label) as label, count(distinct v.id) as n
      from vals v
      join priced p on p.id = v.id
      left join hit h on h.id = v.id
     where exists (select 1 from facet f where f.f->>'taxonomy' = v.taxonomy)
       and not exists (select 1 from unnest((select all_tax from gt)) x
                        where x <> v.taxonomy and not (x = any (coalesce(h.tax, '{}'))))
     group by v.taxonomy, v.slug
  ),
  chosen as materialized (
    select f.f->>'taxonomy' as ftax, y.value as slug
      from facet f, groups g, unnest(g.vals) y(value)
     where g.taxonomy = f.f->>'taxonomy'
  ),
  onv as materialized (
    select c.ftax, c.slug, min(v.label) as label from chosen c
      join vals v on v.taxonomy = c.ftax and v.slug = c.slug
     group by c.ftax, c.slug
  ),
  allv as (
    select coalesce(c.ftax, o.ftax) as ftax, coalesce(c.slug, o.slug) as slug,
           coalesce(c.label, o.label) as label, coalesce(c.n, 0) as n, (o.slug is not null) as on_it
      from counts c full join onv o on o.ftax = c.ftax and o.slug = c.slug
  ),
  brandpic as materialized (
    select coalesce(jsonb_object_agg(lower(s.slug), jsonb_build_object('image', s.image, 'set', s.image_set)),
                    '{}'::jsonb) as m
      from public.sf_terms s, tax t
     where s.taxonomy = 'product_brand' and s.lang = t.lang
  ),
  chosen_out as (
    select coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'slug', c.slug, 'label', c.label)
                              order by c.key, c.slug), '[]'::jsonb) as v
      from (
        select coalesce((select f.f->>'key' from facet f where f.f->>'taxonomy' = g.taxonomy), g.taxonomy) as key,
               y.value as slug,
               coalesce((select s.name from public.sf_terms s, tax t
                          where s.taxonomy = g.taxonomy and lower(s.slug) = y.value and s.lang = t.lang limit 1),
                        (select s2.name from public.sf_terms s2
                          where s2.taxonomy = g.taxonomy and lower(s2.slug) = y.value limit 1),
                        y.value) as label
          from groups g, unnest(g.vals) y(value)
      ) c
  ),
  groups_out as (
    select coalesce(jsonb_agg(jsonb_build_object('key', f.f->>'key', 'label', f.f->>'label',
             'values', coalesce((select jsonb_agg(jsonb_build_object('slug', a.slug, 'label', a.label,
                                                                     'count', a.n, 'on', a.on_it)
                                    || case when f.f->>'taxonomy' = 'product_brand'
                                            then coalesce((select b.m -> lower(a.slug) from brandpic b), '{}'::jsonb)
                                            else '{}'::jsonb end
                                                  order by a.n desc, a.label)
                                  from allv a where a.ftax = f.f->>'taxonomy' and (a.n > 0 or a.on_it)), '[]'::jsonb))
             order by f.ord), '[]'::jsonb) as v
      from facet f
  ),
  items as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', pg.id, 'path', pg.path, 'name', pg.name, 'image', pg.image,
             'set', mi.pictures -> 0 ->> 'set', 'short', left(public.sf_plain(mi.short_description), 160),
             'days', coalesce(ld.days, vd.lead_days),
             'note', (select s.note from public.sf_terms s, tax t
                       where t.kind in ('category', 'brand', 'attribute')
                         and s.taxonomy = t.taxonomy and s.term_id = t.id and s.lang = t.lang),
             'price', round(pg.price)::bigint, 'to', round(pg.to_price)::bigint, 'was', round(pg.was)::bigint,
             'off', case when pg.was is not null and pg.price is not null
                         then round((pg.was - pg.price) * 100 / pg.was)::int end,
             'choose', exists (select 1 from jsonb_array_elements(pg.attributes) e where (e->>'variation')::boolean),
             'custom', coalesce(pg.addons, false), 'stock', pg.in_stock,
             'brand', case when pg.brands[1] is not null
                           then public.sf_name_of('product_brand', pg.brands[1], (select lang from tax)) end)
             order by pg.ord), '[]'::jsonb) as v
      from page pg
      left join public.sf_products mi on mi.product_id = pg.id
      left join public.product_lead_days ld on ld.product_id = pg.id
      left join public.vendors vd on vd.id = pg.vendor
  )
  select case when not (select ok from go) then null else jsonb_build_object(
    'total', (select count(*) from kept),
    'page', (select page from tax),
    'pages', greatest(1, ceil((select count(*) from kept) / (select per from tax)::numeric)::int),
    'sort', (select sort from tax),
    'index', (select kind from tax) <> 'search' and (select count(*) from shown) > 0,
    'head', jsonb_build_object('name', (select hname from words), 'path', (select hpath from words),
                               'image', (select himage from words), 'other', (select hother from words),
                               'up', (select hup from words), 'set', (select hset from words),
                               'title', (select title from words),
                               'description', (select descr from words)),
    'children', (select list from kids),
    'chosen', (select v from chosen_out),
    'items', (select v from items),
    'price', (select v from money),
    'groups', (select v from groups_out)) end
  );
end $fn$;
revoke execute on function public.sf_list(jsonb) from public, anon, authenticated;
grant execute on function public.sf_list(jsonb) to anon, service_role;
