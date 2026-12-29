-- a trial of SF-006, to try the acceptance test on: not delivered
create table if not exists public.sf_site (lang text primary key check (lang in ('ar', 'en')), data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table if not exists public.sf_pages (path text primary key check (path ~ '^/([^/].*)?$'), kind text not null, lang text not null check (lang in ('ar', 'en')), ref bigint, name text, guest text, title text, description text, heading text, html text, image text, other text, open boolean not null default true, updated_at timestamptz not null default now());
create table if not exists public.sf_redirects (path_from text primary key, path_to text not null);
alter table public.sf_site enable row level security; alter table public.sf_pages enable row level security; alter table public.sf_redirects enable row level security;
revoke all on public.sf_site, public.sf_pages, public.sf_redirects from anon, authenticated; grant all on public.sf_site, public.sf_pages, public.sf_redirects to service_role;

create or replace function public.sf_path_of(url text) returns text language sql immutable set search_path = public as $$ select regexp_replace(url, '^https?://[^/]+', '') $$;
create or replace function public.sf_store_of(url text) returns text language sql immutable set search_path = public as $$ select '/store/' || (regexp_match(url, '^https?://[^/]+/(?:ar/)?store/([^/?#]+)'))[1] || '/' $$;
create or replace view public.sf_term_paths with (security_invoker = true) as
with recursive t as (
  select s.taxonomy, s.term_id, s.lang, s.name, s.slug, s.parent_id, s.twin_id, s.slug || '/' as tail, 1 as deep from public.sf_terms s where s.parent_id is null or not exists (select 1 from public.sf_terms u where u.taxonomy = s.taxonomy and u.term_id = s.parent_id)
  union all select s.taxonomy, s.term_id, s.lang, s.name, s.slug, s.parent_id, s.twin_id, t.tail || s.slug || '/', t.deep + 1 from public.sf_terms s join t on t.taxonomy = s.taxonomy and t.term_id = s.parent_id and (t.lang = s.lang or not exists (select 1 from public.sf_terms u where u.taxonomy = s.taxonomy and u.term_id = s.parent_id and u.lang = s.lang)) where t.deep < 12)
select t.taxonomy, t.term_id, t.lang, t.name, t.slug, t.parent_id, t.twin_id, case t.taxonomy when 'product_cat' then 'category' when 'product_brand' then 'brand' else 'attribute' end as kind,
  case t.lang when 'ar' then '/ar/' else '/' end || case t.taxonomy when 'product_cat' then 'product-category' when 'product_brand' then 'brand' else substr(t.taxonomy, 4) end || '/' || t.tail as path
  from t where t.taxonomy in ('product_cat', 'product_brand', 'pa_color', 'pa_material', 'pa_style', 'pa_weight', 'pa_dimensions');
revoke all on public.sf_term_paths from anon, authenticated; grant select on public.sf_term_paths to service_role;

create or replace function public.sf_links() returns jsonb language sql stable security definer set search_path = public set jit = off as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('kind', r.kind, 'lang', r.lang, 'id', r.id, 'path', r.path, 'guest', r.guest, 'name', r.name)), '[]'::jsonb) from (
      select kind, lang, ref as id, path, guest, name from sf_pages where kind in ('home', 'shop', 'page', 'post', 'topic', 'project')
      union all select 'store', x.l, v.woo_vendor_id, case x.l when 'ar' then '/ar' else '' end || sf_store_of(v.store_url), null, v.name from vendors v cross join (values ('en'), ('ar')) x(l) where v.woo_vendor_id is not null and v.site_removed_at is null and sf_store_of(v.store_url) is not null and exists (select 1 from products p where p.vendor_id = v.id and p.status = 'publish' and p.trashed_at is null)
      union all select kind, lang, term_id, path, null, name from sf_term_paths
      union all select 'product', p.lang, p.id, sf_path_of(p.permalink), null, null from products p where p.status = 'publish' and p.trashed_at is null and p.permalink is not null and p.lang in ('ar', 'en')
      union all select 'product', 'ar', p.id, '/ar' || sf_path_of(p.permalink), null, null from products p where p.status = 'publish' and p.trashed_at is null and p.permalink is not null and p.lang = 'en' and p.translation_ids->>'ar' is null) r),
    'redirects', (select coalesce(jsonb_agg(jsonb_build_object('from', path_from, 'to', path_to)), '[]'::jsonb) from sf_redirects))
$$;
create or replace function public.sf_site(lang text) returns jsonb language sql stable security definer set search_path = public set jit = off as $$ select s.data from sf_site s where s.lang = case when $1 = 'ar' then 'ar' else 'en' end $$;
create or replace function public.sf_page(path text) returns jsonb language sql stable security definer set search_path = public set jit = off as $$
  select jsonb_build_object('title', coalesce(g.title, g.name || case g.lang when 'ar' then ' - ابتكر كلوب' else ' - Ibtekr club' end), 'description', coalesce(g.description, ''), 'heading', coalesce(g.heading, g.name), 'html', g.html, 'image', g.image, 'other', g.other, 'index', g.open)
    from sf_pages g where g.path = $1 and g.kind in ('home', 'shop', 'page', 'post', 'topic') and g.guest is null $$;

create or replace function public.sf_money(p_id bigint, p_type text, p_price numeric, p_regular numeric) returns jsonb language sql stable set search_path = public as $$
  with v as (select v.price, v.regular_price from sf_variations v where v.product_id = p_id and p_type = 'variable' and v.price > 0),
  low as (select price, regular_price from v order by price, regular_price desc nulls last limit 1),
  a as (select coalesce((select price from low), nullif(p_price, 0)) as price, (select max(price) from v) as top, case when exists (select 1 from low) then (select regular_price from low) else p_regular end as was)
  select jsonb_build_object('price', price, 'to', case when top > price then top end, 'was', case when was > price then was end, 'off', case when was > price then nullif(round((was - price) / was * 100), 0) end) from a $$;
create or replace function public.sf_card(p_id bigint, l text) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', p.id, 'path', case when p.lang <> l then '/ar' else '' end || sf_path_of(p.permalink), 'name', p.name, 'image', p.image_url, 'choose', p.type = 'variable', 'custom', coalesce(m.has_addons, false), 'stock', coalesce(p.stock_status, 'instock') <> 'outofstock',
      'brand', (select t.name from sf_terms t where t.taxonomy = 'product_brand' and t.term_id = any (p.brand_ids) and t.lang = l order by t.term_id limit 1)) || sf_money(p.id, p.type, p.price, p.regular_price)
    from products p left join sf_products m on m.product_id = p.id where p.id = p_id $$;
revoke execute on function public.sf_money(bigint, text, numeric, numeric), public.sf_card(bigint, text), public.sf_path_of(text), public.sf_store_of(text) from public, anon, authenticated;

create or replace function public.sf_under(n bigint, l text) returns bigint[] language sql stable set search_path = public as $$
  with recursive d as (select x.id, 1 as deep from (select n as id union select t.twin_id from sf_terms t where l = 'ar' and t.taxonomy = 'product_cat' and t.lang = 'ar' and t.term_id = n and t.twin_id is not null) x union all select c.term_id, d.deep + 1 from sf_terms c join d on c.parent_id = d.id where c.taxonomy = 'product_cat' and d.deep < 12) select array_agg(distinct id) from d $$;
create or replace function public.sf_up(n bigint, l text, self boolean) returns jsonb language sql stable set search_path = public as $$
  with recursive u as ((select t.term_id as id, t.lang, t.parent_id, t.twin_id, 1 as deep from sf_terms t where t.taxonomy = 'product_cat' and t.term_id = n order by t.lang = l desc limit 1)
      union all select x.* from u cross join lateral (select t.term_id, t.lang, t.parent_id, t.twin_id, u.deep + 1 from sf_terms t where t.taxonomy = 'product_cat' and t.term_id = u.parent_id and u.deep < 12 order by t.lang = l desc limit 1) x)
  select coalesce(jsonb_agg(jsonb_build_object('label', p.name, 'to', p.path) order by u.deep desc), '[]'::jsonb) from u join sf_term_paths p on p.taxonomy = 'product_cat' and p.lang = l and p.term_id = case when u.lang = l then u.id else u.twin_id end where self or u.deep > 1 $$;
revoke execute on function public.sf_under(bigint, text), public.sf_up(bigint, text, boolean) from public, anon, authenticated;
create or replace function public.sf_list(ask jsonb) returns jsonb language plpgsql stable security definer set search_path = public set jit = off as $$
declare
  l text := case when ask->>'lang' = 'ar' then 'ar' else 'en' end; k text := ask->>'kind'; n bigint := case when ask->>'id' ~ '^[0-9]{1,15}$' then (ask->>'id')::bigint end;
  pg int := least(greatest(coalesce(case when ask->>'page' ~ '^[0-9]{1,4}$' then (ask->>'page')::int end, 1), 1), 500);
  so text := case when ask->>'sort' in ('popular', 'new', 'cheap', 'dear') then ask->>'sort' when k = 'search' then 'given' else 'popular' end;
  lo numeric := case when ask#>>'{filters,min}' ~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' then (ask#>>'{filters,min}')::numeric end; hi numeric := case when ask#>>'{filters,max}' ~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' then (ask#>>'{filters,max}')::numeric end;
  sale boolean := coalesce(ask#>>'{filters,sale}', '') = 'true'; stock boolean := coalesce(ask#>>'{filters,stock}', '') = 'true';
  given bigint[]; under bigint[]; tax text; who uuid; head jsonb; result jsonb; facets jsonb; words jsonb;
begin
  if k is null or k not in ('shop', 'category', 'brand', 'attribute', 'store', 'search') then return null; end if;
  if k in ('category', 'brand', 'attribute') then
    select jsonb_build_object('name', t.name, 'path', t.path, 'image', case when k = 'category' then (select c.image_url from woo_categories c where c.id = t.term_id or c.ar_id = t.term_id limit 1) end,
        'other', (select u.path from sf_term_paths u where u.taxonomy = t.taxonomy and u.lang <> t.lang and u.term_id = coalesce(t.twin_id, t.term_id) limit 1)), t.taxonomy into head, tax from sf_term_paths t where t.kind = k and t.lang = l and t.term_id = n;
    if head is null then return null; end if;
    if k = 'category' then
      under := sf_under(n, l);
    end if;
  elsif k = 'store' then
    select v.id, jsonb_build_object('name', v.name, 'path', case l when 'ar' then '/ar' else '' end || sf_store_of(v.store_url), 'image', v.logo_url, 'other', case l when 'ar' then '' else '/ar' end || sf_store_of(v.store_url)) into who, head from vendors v where v.woo_vendor_id = n and v.site_removed_at is null and sf_store_of(v.store_url) is not null;
    if who is null then return null; end if;
  elsif k = 'shop' then head := jsonb_build_object('name', coalesce((select g.name from sf_pages g where g.kind = 'shop' and g.lang = l limit 1), 'Shop'), 'path', case l when 'ar' then '/ar/shop/' else '/shop/' end, 'image', null, 'other', case l when 'ar' then '/shop/' else '/ar/shop/' end);
  else
    select coalesce(array_agg(x.v::bigint order by x.i), '{}') into given from (select v, i from jsonb_array_elements_text(case when jsonb_typeof(ask->'ids') = 'array' then ask->'ids' else '[]'::jsonb end) with ordinality q(v, i) where v ~ '^[0-9]{1,15}$' and i <= 1000) x;
    head := jsonb_build_object('name', null, 'path', null, 'image', null, 'other', null);
  end if;
  select coalesce(s.data->'facets', '[]'::jsonb) into facets from sf_site s where s.lang = l; facets := coalesce(facets, '[]'::jsonb);
  words := case when jsonb_typeof(ask#>'{filters,terms}') = 'object' then ask#>'{filters,terms}' else '{}'::jsonb end;
  with groups as materialized (select f->>'key' as key, f->>'taxonomy' as taxonomy, f->>'label' as label, i as place from jsonb_array_elements(facets) with ordinality q(f, i)),
  asked as materialized (select * from (select w.key, coalesce(g.taxonomy, case when w.key in ('product_brand', 'product_cat') then w.key else 'pa_' || w.key end) as taxonomy, (select array_agg(distinct lower(v)) from jsonb_array_elements_text(w.value) with ordinality q(v, i) where i <= 20) as slugs
      from jsonb_each(words) w left join groups g on g.key = w.key where jsonb_typeof(w.value) = 'array' and jsonb_array_length(w.value) > 0 limit 20) y where exists (select 1 from sf_terms t where t.taxonomy = y.taxonomy) limit 6),
  taxes as materialized (select taxonomy from groups union select taxonomy from asked union select tax where k = 'attribute'),
  shown as materialized (select p.id, p.lang as own, p.price, p.regular_price, p.stock_status, p.total_sales, p.category_ids, p.brand_ids, m.attributes from products p left join sf_products m on m.product_id = p.id
      where p.status = 'publish' and p.trashed_at is null and p.permalink is not null and (p.lang = l or (l = 'ar' and p.lang = 'en' and p.translation_ids->>'ar' is null))
        and coalesce(m.catalog_visibility, 'visible') in ('visible', case when k = 'search' then 'search' else 'catalog' end)
        and case k when 'category' then p.category_ids && under when 'brand' then n = any (p.brand_ids) when 'store' then p.vendor_id = who when 'search' then p.id = any (given) else true end),
  terms as materialized (select t.taxonomy, t.lang, t.name, t.term_id as own_id, t.slug as own_slug, coalesce(u.term_id, t.term_id) as term_id, coalesce(u.slug, t.slug) as slug, coalesce(u.name, t.name) as label, t.lang <> l as other
      from sf_terms t left join sf_terms u on t.lang <> l and u.taxonomy = t.taxonomy and u.lang = l and u.term_id = coalesce(t.twin_id, t.term_id) where t.taxonomy in (select taxonomy from taxes)),
  said as materialized (select s.id, s.own, a->>'slug' as taxonomy, v as name from shown s cross join lateral jsonb_array_elements(s.attributes) a cross join lateral jsonb_array_elements_text(a->'values') v where a->>'slug' in (select taxonomy from taxes)),
  marks as materialized (
    select distinct s.id, t.taxonomy, t.term_id, t.slug, t.label from said s join terms t on t.taxonomy = s.taxonomy and t.lang = s.own and t.name = s.name
    union select s.id, t.taxonomy, t.term_id, t.slug, t.label from shown s cross join lateral unnest(s.brand_ids) b join terms t on t.taxonomy = 'product_brand' and t.lang = s.own and t.own_id = b
    union select s.id, t.taxonomy, t.term_id, t.slug, t.label from shown s cross join lateral unnest(s.category_ids) b join terms t on t.taxonomy = 'product_cat' and t.lang = s.own and t.own_id = b),
  here as materialized (select s.* from shown s where k <> 'attribute' or exists (select 1 from marks m where m.id = s.id and m.taxonomy = tax and m.term_id = n)),
  met as materialized (select m.id, array_agg(distinct a.key) as keys from marks m join asked a on a.taxonomy = m.taxonomy and m.slug = any (a.slugs) group by m.id),
  judged as materialized (select h.*, coalesce((select array_agg(a.key) from asked a where not (a.key = any (coalesce(t.keys, '{}')))), '{}')
        || case when (lo is not null and coalesce(h.price, 0) < lo) or (hi is not null and coalesce(h.price, 0) > hi) then array['·price'] else '{}' end || case when sale and not coalesce(h.regular_price > h.price, false) and not exists (select 1 from sf_variations v where v.product_id = h.id and v.regular_price > v.price) then array['·sale'] else '{}' end
        || case when stock and h.stock_status = 'outofstock' then array['·stock'] else '{}' end as fails from here h left join met t on t.id = h.id),
  hits as materialized (select *, row_number() over (order by (coalesce(stock_status, '') = 'outofstock'), case when so = 'given' then array_position(given, id) end, case when so = 'popular' then coalesce(total_sales, 0) end desc, case when so = 'cheap' then nullif(price, 0) end asc nulls last, case when so = 'dear' then coalesce(price, 0) end desc, id desc) as place from judged where fails = '{}'),
  values_ as (select g.key, m.slug, m.label, count(distinct m.id) as count from groups g join marks m on m.taxonomy = g.taxonomy join judged j on j.id = m.id and j.fails <@ array[g.key] group by 1, 2, 3)
  select jsonb_build_object('total', (select count(*) from hits), 'page', pg, 'pages', ceil((select count(*) from hits) / 24.0), 'sort', so,
    'items', (select coalesce(jsonb_agg(sf_card(id, l) order by place), '[]'::jsonb) from hits where place > (pg - 1) * 24 and place <= pg * 24),
    'price', (select case when count(*) > 0 then jsonb_build_object('min', min(price), 'max', max(price), 'low', percentile_disc(0.05) within group (order by price), 'high', percentile_disc(0.95) within group (order by price)) end from judged where fails <@ array['·price'] and price > 0),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('key', g.key, 'label', g.label, 'values', x.v) order by g.place), '[]'::jsonb) from groups g cross join lateral (
        select jsonb_agg(jsonb_build_object('slug', y.slug, 'label', y.label, 'count', y.count, 'on', y.picked) order by y.count desc, y.label) as v from (
          select slug, label, count, lower(slug) = any (coalesce((select a.slugs from asked a where a.key = g.key), '{}')) as picked from values_ where key = g.key
          union all select t.slug, t.name, 0, true from asked a join sf_terms t on t.taxonomy = a.taxonomy and t.lang = l and lower(t.slug) = any (a.slugs) where a.key = g.key and not exists (select 1 from values_ z where z.key = g.key and z.slug = t.slug)) y) x where x.v is not null),
    'index', k <> 'search' and exists (select 1 from here),
    'children', case when k = 'category' then (select coalesce(jsonb_agg(jsonb_build_object('label', c.name, 'to', c.path, 'image', c.image, 'count', c.count) order by c.menu, c.name), '[]'::jsonb) from (
        select t.name, t.path, w.image_url as image, coalesce(w.menu_order, 0) as menu, (select count(*) from (select sf_under(t.term_id, l) as ids offset 0) z join shown s on s.category_ids && z.ids) as count
          from sf_term_paths t left join woo_categories w on w.id = t.term_id or w.ar_id = t.term_id where t.taxonomy = 'product_cat' and t.lang = l and t.parent_id = n) c where c.count > 0) else '[]'::jsonb end) into result;
  result := result || jsonb_build_object('head', head || jsonb_build_object('up', case when k = 'category' then sf_up(n, l, false) else '[]'::jsonb end)
    || (select jsonb_build_object('title', coalesce(max(g.title), (head->>'name') || case l when 'ar' then ' - ابتكر كلوب' else ' - Ibtekr club' end), 'description', coalesce(max(g.description), '')) from sf_pages g where g.path = head->>'path'));
  return result;
end $$;

create or replace function public.sf_product(id bigint, lang text) returns jsonb language plpgsql stable security definer set search_path = public set jit = off as $$
declare l text := case when $2 = 'ar' then 'ar' else 'en' end; p products; m sf_products; labels jsonb; twin products; cat bigint; under bigint[]; own text;
begin
  select * into p from products q where q.id = $1 and q.status = 'publish' and q.trashed_at is null and q.permalink is not null and (q.lang = l or (l = 'ar' and q.lang = 'en' and q.translation_ids->>'ar' is null)); if p.id is null then return null; end if;
  select * into m from sf_products q where q.product_id = p.id; own := p.lang; select s.data->'labels' into labels from sf_site s where s.lang = l; labels := coalesce(labels, '{}'::jsonb);
  if p.lang = l and p.translation_ids->>(case l when 'ar' then 'en' else 'ar' end) ~ '^[0-9]+$' then select * into twin from products q where q.id = (p.translation_ids->>(case l when 'ar' then 'en' else 'ar' end))::bigint and q.status = 'publish' and q.trashed_at is null and q.lang <> l; end if;
  cat := coalesce(m.chosen_categories[1], p.category_ids[1]);
  return jsonb_build_object('id', p.id, 'lang', l, 'path', case when own <> l then '/ar' else '' end || sf_path_of(p.permalink), 'name', p.name, 'sku', p.sku, 'choose', p.type = 'variable', 'custom', coalesce(m.has_addons, false), 'one', coalesce(m.sold_individually, false),
      'stock', case coalesce(p.stock_status, 'instock') when 'outofstock' then 'out' when 'onbackorder' then 'order' else 'in' end, 'images', coalesce(p.photos, case when p.image_url is null then '[]'::jsonb else jsonb_build_array(p.image_url) end), 'short', coalesce(m.short_description, ''), 'html', coalesce(m.description, ''),
      'other', case when twin.id is not null then sf_path_of(twin.permalink) when own <> l then sf_path_of(p.permalink) when l = 'en' and p.translation_ids->>'ar' is null then '/ar' || sf_path_of(p.permalink) end)
    || sf_money(p.id, p.type, p.price, p.regular_price)
    || jsonb_build_object('options', (select coalesce(jsonb_agg(jsonb_build_object('key', a->>'slug', 'label', coalesce(labels->>(a->>'slug'), a->>'name'), 'choose', (a->>'variation')::boolean, 'values', (select coalesce(jsonb_agg(jsonb_build_object('slug', coalesce(t.slug, v), 'label', v) order by j), '[]'::jsonb) from jsonb_array_elements_text(a->'values') with ordinality q(v, j) left join lateral (select t.slug from sf_terms t where t.taxonomy = a->>'slug' and t.lang = own and t.name = v order by t.term_id limit 1) t on true)) order by i), '[]'::jsonb) from jsonb_array_elements(coalesce(m.attributes, '[]'::jsonb)) with ordinality q(a, i)),
      'first', coalesce((select jsonb_object_agg(d.key, coalesce((select t.slug from sf_terms t where t.taxonomy = d.key and t.lang = own and (t.slug = d.value or t.name = d.value) order by (t.slug = d.value) desc, t.term_id limit 1), d.value)) from jsonb_each_text(m.default_attributes) d), '{}'::jsonb),
      'variations', (select coalesce(jsonb_agg(jsonb_build_object('id', v.variation_id, 'price', nullif(v.price, 0), 'was', case when v.regular_price > v.price then v.regular_price end, 'stock', case coalesce(v.stock_status, 'instock') when 'outofstock' then 'out' when 'onbackorder' then 'order' else 'in' end, 'image', v.image_url,
          'options', coalesce((select jsonb_object_agg(o.key, coalesce((select t.slug from sf_terms t where t.taxonomy = o.key and t.lang = own and (t.name = o.value or t.slug = o.value) order by (t.name = o.value) desc, t.term_id limit 1), o.value)) from jsonb_each_text(v.options) o), '{}'::jsonb)) order by v.variation_id), '[]'::jsonb) from sf_variations v where v.product_id = p.id and p.type = 'variable'),
      'brand', (select jsonb_build_object('name', t.name, 'to', t.path) from sf_term_paths t where t.taxonomy = 'product_brand' and t.lang = l and t.term_id = any (p.brand_ids) order by t.term_id limit 1),
      'store', (select jsonb_build_object('name', v.name, 'to', case l when 'ar' then '/ar' else '' end || sf_store_of(v.store_url)) from vendors v where v.id = p.vendor_id and sf_store_of(v.store_url) is not null and v.site_removed_at is null),
      'days', coalesce((select d.days from product_lead_days d where d.product_id = p.id), (select v.lead_days from vendors v where v.id = p.vendor_id)),
      'up', sf_up(cat, l, true),
      'related', (select coalesce(jsonb_agg(sf_card(r.id, l) order by r.place), '[]'::jsonb) from (select q.id, row_number() over (order by coalesce(q.total_sales, 0) desc, q.id desc) as place from products q left join sf_products x on x.product_id = q.id where q.lang = own and q.status = 'publish' and q.trashed_at is null and q.permalink is not null and (own = l or q.translation_ids->>'ar' is null) and q.id <> p.id and cat = any (q.category_ids) and coalesce(q.stock_status, 'instock') <> 'outofstock' and coalesce(x.catalog_visibility, 'visible') in ('visible', 'catalog') order by 2 limit 8) r),
      'title', coalesce(m.seo_title, p.name || case l when 'ar' then ' - ابتكر كلوب' else ' - Ibtekr club' end), 'description', coalesce(m.seo_description, left(trim(regexp_replace(regexp_replace(coalesce(m.short_description, ''), '<[^>]*>', ' ', 'g'), '\s+', ' ', 'g')), 300)), 'index', true);
end $$;

create or replace function public.sf_words(lang text) returns jsonb language sql stable security definer set search_path = public set jit = off as $$
  with l as (select case when $1 = 'ar' then 'ar' else 'en' end as l)
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'tags', coalesce(to_jsonb(m.tags), '[]'::jsonb), 'cats', coalesce((select jsonb_agg(coalesce(u.name, t.name) order by t.term_id) from sf_terms t left join sf_terms u on p.lang <> l.l and u.taxonomy = t.taxonomy and u.lang = l.l and u.term_id = t.twin_id where t.taxonomy = 'product_cat' and t.lang = p.lang and t.term_id = any (p.category_ids)), '[]'::jsonb)) order by coalesce(p.total_sales, 0) desc, p.id desc), '[]'::jsonb)
    from products p left join sf_products m on m.product_id = p.id, l where p.status = 'publish' and p.trashed_at is null and p.permalink is not null and (p.lang = l.l or (l.l = 'ar' and p.lang = 'en' and p.translation_ids->>'ar' is null)) and coalesce(m.catalog_visibility, 'visible') in ('visible', 'search') $$;
revoke execute on function public.sf_links(), public.sf_site(text), public.sf_page(text), public.sf_list(jsonb), public.sf_product(bigint, text), public.sf_words(text) from public, authenticated;
grant execute on function public.sf_links(), public.sf_site(text), public.sf_page(text), public.sf_list(jsonb), public.sf_product(bigint, text), public.sf_words(text) to anon, service_role;
