-- SF-005 · test v3 (SQL) · on b16bfc7f · 2026-12-29 · its place in the repository: supabase/tests/sf_mirror.sql, in place of the package's own
-- The storefront's mirror (0450) with the very statements the functions send (json_populate_recordset is what PostgREST makes of an upsert):
--   * a product of either language has its row under its own number, a twin or not; one with no row, or whose row is of another version, is
--     due — the lowest number first, p_limit at a time — and a row written at its version leaves the list, so the list ends;
--   * one in the trash is never due, and one the site no longer knows stops after a row of its number and version alone;
--   * the same row again is the same one row; the lists keep their order; a variation of a product that is not here is refused, and one
--     whose product has no row in the mirror yet is not;
--   * a brand has one number in both languages and a row in each; a word that left goes from its own language only;
--   * a product deleted takes its rows with it; nothing here signals the open pages (0104);
--   * the member and anon read nothing and cannot call the function: the server's only; the three tables are in the wipe map.
-- Depends on 0001 … 0450. One transaction, rolled back; NOTICE 'sf_mirror: ok' only if every case passed. Live-safe: made-up numbers, below
-- every real one (so they are the first in the list).
begin;

insert into public.products (id, name, lang, type, status, woo_modified_at, trashed_at, raw) values
  (-9, 'Lamp', 'en', 'variable', 'publish', '2026-12-01 10:00+00', null, '{"date_modified_gmt":"2026-12-01T10:00:00"}'),
  (-8, 'أباجورة', 'ar', 'variable', 'publish', '2026-12-01 10:00+00', null, '{"date_modified_gmt":"2026-12-01T10:00:00"}'),
  (-7, 'لوحده بالعربي', 'ar', 'simple', 'publish', '2026-12-01 10:00+00', null, '{"date_modified_gmt":"2026-12-01T10:00:00"}'),
  (-6, 'In the trash', 'en', 'simple', 'trash', '2026-12-01 10:00+00', now(), '{"date_modified_gmt":"2026-12-01T10:00:00"}'),
  (-5, 'Gone from the site', 'en', 'simple', 'publish', '2026-12-01 10:00+00', null, '{"date_modified_gmt":"2026-12-01T10:00:00"}');

create or replace function pg_temp.due(p_limit int) returns bigint[] language sql as $$ select coalesce(array_agg(d order by n) filter (where d < 0), '{}') from public.sf_mirror_due(p_limit) with ordinality t(d, n) $$;
create or replace function pg_temp.is(what text, got anyelement, want anyelement) returns void language plpgsql as $$ begin if got is distinct from want then raise exception 'case % failed: % instead of %', what, got, want; end if; end $$;

-- ---- 1. who is due: both languages, a twin or not, the lowest number first, p_limit at a time; never one in the trash
select pg_temp.is('the first two that are due', pg_temp.due(2), '{-9,-8}'::bigint[]);
select pg_temp.is('everyone but the one in the trash', pg_temp.due(4), '{-9,-8,-7,-5}'::bigint[]);

-- ---- 2. the rows as the functions send them → they leave the list, and the list ends
insert into public.sf_products (product_id, short_description, description, seo_title, seo_description, chosen_categories, tags, shipping_class, attributes, default_attributes, has_addons, catalog_visibility, sold_individually, woo_modified_at, updated_at)
select product_id, short_description, description, seo_title, seo_description, chosen_categories, tags, shipping_class, attributes, default_attributes, has_addons, catalog_visibility, sold_individually, woo_modified_at, updated_at
  from json_populate_recordset(null::public.sf_products, '[
  {"product_id":-9,"short_description":"<p>Short</p>","description":"<h2>Long</h2>","seo_title":null,"seo_description":null,"chosen_categories":[4144,4110],"tags":["Boho","Rattan"],"shipping_class":"heavy","attributes":[{"slug":"pa_color","name":"Color","values":["Beige","Black"],"variation":true},{"slug":"pa_size","name":"Size","values":["H 180"],"variation":false}],"default_attributes":{"pa_color":"black"},"has_addons":true,"catalog_visibility":"search","sold_individually":true,"woo_modified_at":"2026-12-01T10:00:00.000Z","updated_at":"2026-12-29T08:00:00.000Z"},
  {"product_id":-8,"short_description":"<p>قصير</p>","description":"<p>طويل</p>","seo_title":null,"seo_description":null,"chosen_categories":[4145],"tags":[],"shipping_class":null,"attributes":[],"default_attributes":{},"has_addons":false,"catalog_visibility":"visible","sold_individually":false,"woo_modified_at":"2026-12-01T10:00:00.000Z","updated_at":"2026-12-29T08:00:00.000Z"}]')
on conflict (product_id) do update set short_description = excluded.short_description, description = excluded.description, chosen_categories = excluded.chosen_categories, woo_modified_at = excluded.woo_modified_at, updated_at = excluded.updated_at;
select pg_temp.is('the two written are not due, the next two are', pg_temp.due(2), '{-7,-5}'::bigint[]);
do $$ declare r public.sf_products; begin
  select * into r from public.sf_products where product_id = -9;
  perform pg_temp.is('the chosen categories in their order', r.chosen_categories, '{4144,4110}'::bigint[]); perform pg_temp.is('the tags', r.tags, '{Boho,Rattan}'::text[]);
  perform pg_temp.is('the attributes in their order', r.attributes -> 1 ->> 'slug', 'pa_size'); perform pg_temp.is('both descriptions', r.short_description || r.description, '<p>Short</p><h2>Long</h2>');
end $$;
-- one the site no longer knows: a row of its number and version alone, and it is asked for no more
insert into public.sf_products (product_id, woo_modified_at) values (-7, '2026-12-01 10:00+00'), (-5, '2026-12-01 10:00+00') on conflict (product_id) do update set woo_modified_at = excluded.woo_modified_at;
select pg_temp.is('the list ends', pg_temp.due(1000), '{}'::bigint[]);

-- ---- 3. a newer version → that one alone is due again; the same row again is one row, with its new words
update public.products set woo_modified_at = '2026-12-02 10:00+00', raw = '{"date_modified_gmt":"2026-12-02T10:00:00"}' where id = -8;
select pg_temp.is('a newer version is due', pg_temp.due(1000), '{-8}'::bigint[]);
insert into public.sf_products (product_id, short_description, woo_modified_at) values (-8, '<p>جديد</p>', '2026-12-02 10:00+00') on conflict (product_id) do update set short_description = excluded.short_description, woo_modified_at = excluded.woo_modified_at;
select pg_temp.is('and written it is not', pg_temp.due(1000), '{}'::bigint[]);
select pg_temp.is('one row a product', (select count(*)::int from public.sf_products where product_id = -8 and short_description = '<p>جديد</p>' and description = '<p>طويل</p>'), 1);

-- ---- 4. variations: the statement as sent, a price of one row alone, one that left deleted, a product that is not here refused
insert into public.sf_variations (variation_id, product_id, sku, regular_price, sale_price, price, manage_stock, stock_quantity, stock_status, image_url, options, woo_modified_at, updated_at)
select variation_id, product_id, sku, regular_price, sale_price, price, manage_stock, stock_quantity, stock_status, image_url, options, woo_modified_at, updated_at from json_populate_recordset(null::public.sf_variations, '[
  {"variation_id":-101,"product_id":-9,"sku":"V-1","regular_price":100,"sale_price":90,"price":90,"manage_stock":true,"stock_quantity":4,"stock_status":"instock","image_url":"https://woo.test/v1.webp","options":{"pa_color":"Beige"},"woo_modified_at":"2026-12-01T10:00:00.000Z","updated_at":"2026-12-29T08:00:00.000Z"},
  {"variation_id":-102,"product_id":-9,"sku":null,"regular_price":100.5,"sale_price":null,"price":100.5,"manage_stock":null,"stock_quantity":null,"stock_status":"outofstock","image_url":null,"options":{"pa_color":"Black"},"woo_modified_at":null,"updated_at":"2026-12-29T08:00:00.000Z"}]')
on conflict (variation_id) do update set price = excluded.price, updated_at = excluded.updated_at;
insert into public.sf_variations (variation_id, product_id, sku, price, options, updated_at) values (-101, -9, 'V-1', 80, '{"pa_color":"Beige"}', '2026-12-29 09:00+00') on conflict (variation_id) do update set price = excluded.price, updated_at = excluded.updated_at;
select pg_temp.is('its price is its own row', (select array_agg(price order by variation_id desc) from public.sf_variations where product_id = -9), '{80,100.50}'::numeric[]);
delete from public.sf_variations where variation_id = any ('{-102}'::bigint[]);
select pg_temp.is('one that left is deleted', (select array_agg(variation_id) from public.sf_variations where product_id = -9), '{-101}'::bigint[]);
do $$ begin insert into public.sf_variations (variation_id, product_id) values (-199, -999); raise exception 'case a variation whose product is not here is refused failed'; exception when foreign_key_violation then null; end $$;
delete from public.sf_products where product_id = -7;
insert into public.sf_variations (variation_id, product_id) values (-103, -7); -- its product is in `products` and has no row in the mirror yet
do $$ begin if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'sf_variations' and indexdef ~ '\(product_id') then raise exception 'case an index for a product''s variations failed'; end if; end $$;

-- ---- 5. words: a brand of one number has a row in each language, the same word again is one row, a word leaves its own language only
insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id, twin_id, updated_at)
select taxonomy, term_id, lang, name, slug, parent_id, twin_id, updated_at from json_populate_recordset(null::public.sf_terms, '[
  {"taxonomy":"product_brand","term_id":990004353,"lang":"en","name":"Home","slug":"home-brand","parent_id":null,"twin_id":null,"updated_at":"2026-12-29T08:00:00.000Z"},
  {"taxonomy":"product_brand","term_id":990004353,"lang":"ar","name":"Home","slug":"home-brand","parent_id":null,"twin_id":null,"updated_at":"2026-12-29T08:00:00.000Z"},
  {"taxonomy":"pa_color","term_id":990000023,"lang":"en","name":"Beige","slug":"beige","parent_id":null,"twin_id":990000024,"updated_at":"2026-12-29T08:00:00.000Z"},
  {"taxonomy":"pa_color","term_id":990000024,"lang":"ar","name":"بيج","slug":"%d8%a8%d9%8a%d8%ac","parent_id":null,"twin_id":990000023,"updated_at":"2026-12-29T08:00:00.000Z"}]')
on conflict (taxonomy, term_id, lang) do update set name = excluded.name, slug = excluded.slug, parent_id = excluded.parent_id, twin_id = excluded.twin_id, updated_at = excluded.updated_at;
insert into public.sf_terms (taxonomy, term_id, lang, name, slug) values ('pa_color', 990000023, 'en', 'Beige', 'beige-2') on conflict (taxonomy, term_id, lang) do update set name = excluded.name, slug = excluded.slug;
delete from public.sf_terms where taxonomy = 'product_brand' and lang = 'ar' and term_id = any ('{990004353}'::bigint[]);
select pg_temp.is('the words', (select array_agg(lang || ' ' || slug order by taxonomy, term_id) from public.sf_terms where term_id > 990000000), '{"en beige-2","ar %d8%a8%d9%8a%d8%ac","en home-brand"}'::text[]);
do $$ begin insert into public.sf_terms (taxonomy, term_id, lang, name, slug) values ('pa_color', 990000025, 'fr', 'Rouge', 'rouge'); raise exception 'case a language other than ar and en is refused failed'; exception when check_violation then null; end $$;

-- ---- 6. a product deleted takes its rows; nothing on the three tables signals the open pages
delete from public.products where id in (-9, -7);
select pg_temp.is('a product deleted takes its rows', (select count(*)::int from public.sf_products where product_id in (-9, -7)) + (select count(*)::int from public.sf_variations where product_id in (-9, -7)), 0);
select pg_temp.is('no signal', (select count(*)::int from pg_trigger where not tgisinternal and tgrelid in ('public.sf_products'::regclass, 'public.sf_variations'::regclass, 'public.sf_terms'::regclass)), 0);

-- ---- 7. the member and anon: nothing; the server: the tables and the function
do $$ declare r text; t text; begin
  foreach r in array '{anon,authenticated}'::text[] loop
    foreach t in array '{sf_products,sf_variations,sf_terms}'::text[] loop
      if has_table_privilege(r, 'public.' || t, 'select, insert, update, delete') or has_any_column_privilege(r, 'public.' || t, 'select, insert, update') then raise exception 'case % has nothing on % failed', r, t; end if;
    end loop;
    if has_function_privilege(r, 'public.sf_mirror_due(int)', 'execute') then raise exception 'case % cannot call sf_mirror_due failed', r; end if;
  end loop;
  foreach t in array '{sf_products,sf_variations,sf_terms}'::text[] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'case row level security on % failed', t; end if;
    if not (has_table_privilege('service_role', 'public.' || t, 'select') and has_table_privilege('service_role', 'public.' || t, 'insert') and has_table_privilege('service_role', 'public.' || t, 'update') and has_table_privilege('service_role', 'public.' || t, 'delete')) then raise exception 'case the server writes % failed', t; end if;
    perform pg_temp.is('the wipe map holds ' || t, (select count(*)::int from public.data_wipe_map() m where m.section = 'products' and m.tbl = t), 1);
  end loop;
  if not has_function_privilege('service_role', 'public.sf_mirror_due(int)', 'execute') then raise exception 'case the server calls sf_mirror_due failed'; end if;
end $$;

do $$ begin raise notice 'sf_mirror: ok'; end $$;
rollback;
