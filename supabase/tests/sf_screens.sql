-- SF-014 · test v1 · on 3c62fdc94e49 · 2026-12-30 · its place in the repository: supabase/tests/sf_screens.sql
-- What the screens' data and the closed door are held to (brief-SF-014-v1.md §2, §3, §5):
--   * the door: a call from inside the database passes, one with no key or a wrong key is refused, and the right key passes;
--   * `shop_keys` and `shop_mode` and `sf_reviews` and `sf_term_seed` are the server's alone, and no row of `shop_mode` is a trial shop;
--   * a term that arrives after the migration takes its colour, its note and its picture sizes, and what someone wrote is not touched;
--   * the hash of a key is the same text twice, and never the key itself.
-- One transaction, rolled back; NOTICE 'sf_screens: ok' only if every case passed.
begin;

create function pg_temp.eq(got anyelement, want anyelement, say text) returns void language plpgsql as $$
begin
  if got is distinct from want then
    raise exception E'sf_screens: %\n  got  %\n  want %', say, got, want;
  end if;
end $$;

-- ---------------------------------------------------------------- 14.12 · the door
do $$ begin
  perform pg_temp.eq(public.sf_door(), true, '14.12 a call from inside the database passes');
end $$;

-- a call from outside with no key at all
set local request.headers = '{"accept":"*/*"}';
do $$ begin
  perform pg_temp.eq(public.sf_door(), false, '14.12 headers and no key is refused');
end $$;

-- the key of the shop, and the wrong one
insert into public.shop_keys (name, hash) values ('read', public.sf_sha('k-1'));
set local request.headers = '{"x-store-read":"k-2"}';
do $$ begin
  perform pg_temp.eq(public.sf_door(), false, '14.12 a wrong key is refused');
end $$;

set local request.headers = '{"x-store-read":"k-1"}';
do $$ begin
  perform pg_temp.eq(public.sf_door(), true, '14.12 the right key passes');
end $$;

-- headers that are not JSON at all
set local request.headers = 'not json';
do $$ begin
  perform pg_temp.eq(public.sf_door(), false, '14.12 headers that are not JSON are refused');
end $$;
reset request.headers;

-- a key that is not the one the shop keeps
do $$ begin
  perform pg_temp.eq(public.sf_sha('k-1'), public.sf_sha('k-1'), '14.12 the hash of a key is the same text twice');
  if public.sf_sha('k-1') = 'k-1' then
    raise exception 'sf_screens: 14.12 the key is kept as it is';
  end if;
end $$;

-- ---------------------------------------------------------------- 14.13 · the trial shop, and who reads the tables
do $$ begin
  perform pg_temp.eq((select count(*) from public.shop_mode), 0::bigint, '14.13 a shop_mode with no row');
  perform pg_temp.eq(coalesce((select live from public.shop_mode limit 1), false), false, '14.13 no row is a trial shop');
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['shop_keys', 'shop_mode', 'sf_reviews', 'sf_term_seed'] loop
    if has_table_privilege('anon', 'public.' || t, 'select') then
      raise exception 'sf_screens: 14.13 anon reads %', t;
    end if;
    if has_table_privilege('authenticated', 'public.' || t, 'select') then
      raise exception 'sf_screens: 14.13 a member reads %', t;
    end if;
    if not has_table_privilege('service_role', 'public.' || t, 'select') then
      raise exception 'sf_screens: 14.13 the server cannot read %', t;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- 14.15 · a term that arrives after the migration
insert into public.sf_term_seed (taxonomy, slug, lang, color, note, image_set)
values ('product_cat', 'mirror', 'en', '#D2C3A4', 'Cairo and Giza only', '400x457 190x217');

insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id, twin_id)
values ('product_cat', 900001, 'en', 'Mirror', 'mirror', null, null);

do $$ begin
  perform pg_temp.eq((select color from public.sf_terms where term_id = 900001), '#D2C3A4', '14.15 the colour of a new term');
  perform pg_temp.eq((select note from public.sf_terms where term_id = 900001), 'Cairo and Giza only', '14.15 the note of a new term');
  perform pg_temp.eq((select image_set from public.sf_terms where term_id = 900001), '400x457 190x217', '14.15 the picture sizes of a new term');
end $$;

-- what someone wrote is not touched by the seed
update public.sf_terms set color = '#000000' where term_id = 900001;
update public.sf_terms set name = 'Mirrors' where term_id = 900001;
do $$ begin
  perform pg_temp.eq((select color from public.sf_terms where term_id = 900001), '#000000', '14.15 a colour someone wrote stays');
end $$;

-- a term nobody seeded is left as it is
insert into public.sf_terms (taxonomy, term_id, lang, name, slug) values ('product_cat', 900002, 'en', 'Shelf', 'shelf');
do $$ begin
  perform pg_temp.eq((select color from public.sf_terms where term_id = 900002), null::text, '14.15 a term with no seed');
end $$;

-- ---------------------------------------------------------------- 14.9 · what a review keeps
do $$ begin
  perform pg_temp.eq((select count(*) from information_schema.columns where table_name = 'sf_reviews' and column_name in ('email', 'mail', 'author_email')), 0::bigint, '14.9 no email column on a review');
end $$;

do $$ begin
  insert into public.sf_reviews (id, product_id, rating, words, name, day)
  values (900001, (select coalesce(min(id), 900001) from public.products), 5, 'Lovely', 'Mona', date '2026-12-01');
exception when foreign_key_violation then
  raise notice 'sf_screens: no product to hang a review on — the row is not tried';
end $$;

do $$ begin
  begin
    insert into public.sf_reviews (id, product_id, rating) values (900002, 900001, 6);
    raise exception 'sf_screens: 14.9 a rating of six went in';
  exception when check_violation then
    null; -- what should happen
  end;
end $$;

-- ---------------------------------------------------------------- 14.15 · the colours of the filter
do $$ begin
  perform pg_temp.eq((select count(distinct slug) from public.sf_term_seed where taxonomy = 'pa_color'), 16::bigint,
    '14.15 sixteen colours in the seed');
  perform pg_temp.eq((select count(*) from public.sf_term_seed where taxonomy = 'pa_color' and lang = 'ar'), 16::bigint,
    '14.15 a colour has a name in each language');
  perform pg_temp.eq((select count(*) from public.sf_term_seed where taxonomy = 'pa_color' and coalesce(color, '') = ''), 0::bigint,
    '14.15 every colour has a swatch');
  perform pg_temp.eq((select color from public.sf_term_seed where taxonomy = 'pa_color' and slug = 'brown' and lang = 'ar'),
    '#5C4A3C'::text, '14.15 the brown of the Arabic page is its own shade');
  perform pg_temp.eq((select color from public.sf_term_seed where taxonomy = 'pa_color' and slug = 'multicolor' and lang = 'en'),
    '/wp-content/uploads/2024/11/multi-color.svg'::text, '14.15 a colour that is a picture is a picture');
end $$;

-- ---------------------------------------------------------------- 14.13 · what sf_site says now
do $$
declare
  site jsonb := public.sf_site('en');
  arabic jsonb := public.sf_site('ar');
begin
  perform pg_temp.eq(site->'live', 'false'::jsonb, '14.13 a shop with no mode row is not live');
  perform pg_temp.eq(jsonb_typeof(site->'eta'), 'object', '14.13 the delivery days are there');
  perform pg_temp.eq(site->'eta'->'ship', '3'::jsonb, '14.13 the delivery days with no settings row are the engine''s own');
  perform pg_temp.eq(site->'eta'->'off', '[5]'::jsonb, '14.13 the closed day is Friday');
  perform pg_temp.eq(jsonb_array_length(site->'popular'), 8, '14.13 eight popular categories');
  perform pg_temp.eq(jsonb_array_length(arabic->'popular'), 8, '14.13 eight popular categories in Arabic');
  perform pg_temp.eq(jsonb_typeof(site->'synonyms'), 'array', '14.13 the synonyms are a list');
  perform pg_temp.eq(jsonb_array_length(site->'synonyms'), 25, '14.13 twenty five groups of synonyms');
  perform pg_temp.eq(site->'same'->'color'->>'grey', 'gray', '14.13 grey is kept as gray');
  perform pg_temp.eq(arabic->'same'->'color'->>'ابيض', 'أبيض', '14.13 the Arabic spelling is the one kept');
  perform pg_temp.eq(site->'list'->>'per', '24', '14.13 twenty four to a page');
  perform pg_temp.eq(site->'contact'->'phone', 'null'::jsonb, '14.13 no contact yet');
  perform pg_temp.eq(site->'banner', 'null'::jsonb, '14.13 no banner yet');
  perform pg_temp.eq((select jsonb_agg(x->>'key' order by i) from jsonb_array_elements(site->'facets') with ordinality q(x, i)),
    '["color","style","product_brand"]'::jsonb, '14.13 the three groups of the filter');
end $$;

-- a swatch comes from the term's own colour, in the page's language
insert into public.sf_terms (taxonomy, term_id, lang, name, slug, color) values
  ('pa_color', 910001, 'en', 'Red', 'red', '#DD3333'),
  ('pa_color', 910002, 'ar', 'احمر', 'احمر', '#AA1111');
do $$
begin
  perform pg_temp.eq(public.sf_site('en')->'swatches'->'color'->>'red', '#DD3333', '14.13 the English swatch');
  perform pg_temp.eq(public.sf_site('ar')->'swatches'->'color'->>'احمر', '#AA1111', '14.13 the Arabic swatch');
end $$;

-- the shop turned live is a live shop
insert into public.shop_mode (one, live, site, ops) values (true, true, 'ibtekr.club', 'ops.ibtekr.club');
do $$ begin
  perform pg_temp.eq(public.sf_site('en')->'live', 'true'::jsonb, '14.13 a live shop says so');
end $$;


-- ---------------------------------------------------------------- 14.4 · 14.5 · the filters and the shop's categories
create function pg_temp.thing(i bigint, n text, s text, cats bigint[], colour text) returns void language plpgsql as $$
begin
  insert into public.products (id, lang, name, sku, type, status, permalink, price, regular_price, stock_status,
                               manage_stock, stock_quantity, low_stock_amount, total_sales, category_ids, brand_ids,
                               image_url, photos, translation_ids, woo_modified_at, raw)
  values (i, 'en', n, 'SKU-' || i, 'simple', 'publish', 'https://ibtekr.club/product/' || s || '/', 100, null,
          'instock', true, 77, 76, 1, cats, '{}', 'https://ibtekr.club/wp-content/uploads/' || i || '.webp',
          jsonb_build_array('https://ibtekr.club/wp-content/uploads/' || i || '.webp'),
          jsonb_build_object('en', i), '2026-12-01 10:00+00', '{}');
  insert into public.sf_products (product_id, short_description, description, chosen_categories, tags, attributes,
                                  default_attributes, has_addons, catalog_visibility, sold_individually, woo_modified_at)
  values (i, '<p>Short of <strong>' || n || '</strong></p>', '<h2>Long</h2>', cats[1:1], '{}',
          case when colour is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object(
            'slug', 'pa_color', 'name', 'Color', 'values', jsonb_build_array(colour), 'variation', false)) end,
          '{}', false, 'visible', false, '2026-12-01 10:00+00');
end $$;

insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id) values
  ('product_cat', 940001, 'en', 'Pots', 'pots', null), ('product_cat', 940002, 'en', 'Empty Things', 'empty-things', null),
  ('product_cat', 940003, 'en', 'Uncategorized', 'uncategorized', null), ('product_cat', 940004, 'en', 'Lamps', 'lamps', null),
  ('pa_color', 940011, 'en', 'Grey', 'grey', null), ('pa_color', 940012, 'en', 'Gray', 'gray', null);
insert into public.woo_categories (id, name, menu_order, image_url) values
  (940001, 'Pots', 1, 'https://ibtekr.club/wp-content/uploads/pots.webp'), (940002, 'Empty Things', 2, null),
  (940003, 'Uncategorized', 3, null), (940004, 'Lamps', 0, null)
on conflict (id) do nothing;
select pg_temp.thing(940101, 'A Grey Pot', 'a-grey-pot', '{940001}', 'Grey'),
       pg_temp.thing(940102, 'A Gray Pot', 'a-gray-pot', '{940001}', 'Gray'),
       pg_temp.thing(940103, 'A Loose Thing', 'a-loose-thing', '{940003}', null),
       pg_temp.thing(940104, 'A Lamp', 'a-lamp', '{940004}', null);
do $$
declare r jsonb; v jsonb;
begin
  r := public.sf_list('{"kind":"shop","lang":"en"}');
  perform pg_temp.eq((select jsonb_agg(x->>'slug' order by (x->>'count')::int desc, x->>'slug')
                        from jsonb_array_elements(r#>'{groups,0,values}') x where x->>'slug' in ('grey', 'gray')),
                     '["gray"]'::jsonb, '14.4 grey and gray are one line');
  perform pg_temp.eq((select x->'count' from jsonb_array_elements(r#>'{groups,0,values}') x where x->>'slug' = 'gray'),
                     '2'::jsonb, '14.4 and the two products behind it are counted twice, not three times');
  perform pg_temp.eq(public.sf_list('{"kind":"shop","lang":"en","filters":{"terms":{"color":["grey"]}}}')->'total',
                     '2'::jsonb, '14.4 choosing either spelling brings both products');
  perform pg_temp.eq((select jsonb_agg(x->>'label') from jsonb_array_elements(r->'children') x),
                     '["Lamps","Pots"]'::jsonb, '14.5 the shop''s categories in their own order, the empty one and Uncategorized gone');
  perform pg_temp.eq((select jsonb_agg(x->>'to') from jsonb_array_elements(r->'children') x),
                     '["/product-category/lamps/","/product-category/pots/"]'::jsonb, '14.5 and their addresses');
  perform pg_temp.eq((select x->'count' from jsonb_array_elements(r->'children') x where x->>'label' = 'Pots'),
                     '2'::jsonb, '14.5 the count of a category that has something');
  perform pg_temp.eq((select x->'image' from jsonb_array_elements(r->'children') x where x->>'label' = 'Pots'),
                     '"https://ibtekr.club/wp-content/uploads/pots.webp"'::jsonb, '14.5 and its picture');
end $$;


-- the reviews of a product: the hidden one is not read, and the newest twenty only
insert into public.sf_reviews (id, product_id, rating, words, name, day, hidden_at) values
  (950001, 940101, 5, 'A good pot', 'Mona', '2026-12-01', null),
  (950002, 940101, 3, 'It came late', 'Ali', '2026-12-02', null),
  (950003, 940101, 1, 'Never again', 'Sami', '2026-12-03', now()),
  (950004, 940101, 4, 'Better than the picture', 'Nour', '2026-12-04', null);
insert into public.sf_reviews (id, product_id, rating, words, name, day)
select 960000 + i, 940101, 4, 'Again ' || i, 'Buyer ' || i, '2026-11-01'::date + i from generate_series(1, 25) i;
do $$
declare r jsonb;
begin
  r := public.sf_product(940101, 'en')->'reviews';
  perform pg_temp.eq(r->>'count', '28', '14.9 the count of the reviews that are shown');
  perform pg_temp.eq(jsonb_array_length(r->'items'), 20, '14.9 twenty of them at most');
  perform pg_temp.eq((select count(*) from jsonb_array_elements(r->'items') x where x->>'words' = 'Never again'),
                     0::bigint, '14.9 the hidden one is not read');
  perform pg_temp.eq((select x->'name' from jsonb_array_elements(r->'items') x where x->>'words' = 'Better than the picture'),
                     '"Nour"'::jsonb, '14.9 and the newest come first, with the name that was kept');
  perform pg_temp.eq(public.sf_product(940104, 'en')->'reviews', 'null'::jsonb, '14.9 a product with no reviews says so');
end $$;


-- ---------------------------------------------------------------- 14.6 · the home's products block
insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id) values
  ('product_cat', 4151, 'en', 'Decor Summer', 'decor-summer', null);
select pg_temp.thing(970000 + i, 'Summer Thing ' || i, 'summer-thing-' || i, '{4151}', null) from generate_series(1, 9) i;
update public.products set total_sales = id - 970000 where id between 970001 and 970009;
do $$
declare before_blocks jsonb; r jsonb; ids jsonb;
begin
  select blocks into before_blocks from public.sf_pages where path = '/';
  r := public.sf_page('/');
  ids := (select jsonb_agg(x->>'id') from jsonb_array_elements(
            (select l->'items' from jsonb_array_elements(r#>'{blocks}') b,
                    jsonb_array_elements(b->'lists') l
              where b->>'kind' = 'products' and l->>'to' = '/product-category/best-seller/decor-summer/' limit 1)) x);
  perform pg_temp.eq(jsonb_array_length(ids), 8, '14.6 eight cards, as the block asked');
  perform pg_temp.eq(ids->>0, '970009', '14.6 the most sold first');
  update public.products set total_sales = 500 where id = 970001;
  r := public.sf_page('/');
  ids := (select jsonb_agg(x->>'id') from jsonb_array_elements(
            (select l->'items' from jsonb_array_elements(r#>'{blocks}') b,
                    jsonb_array_elements(b->'lists') l
              where b->>'kind' = 'products' and l->>'to' = '/product-category/best-seller/decor-summer/' limit 1)) x);
  perform pg_temp.eq(ids->>0, '970001', '14.6 the block follows what sells, with nothing written');
  perform pg_temp.eq(jsonb_array_length(ids), 8, '14.6 and it is still eight');
  perform pg_temp.eq((select blocks from public.sf_pages where path = '/'), before_blocks, '14.6 the stored block is the ask, untouched');
  perform pg_temp.eq(to_jsonb((select b->'lists'->0 ? 'items' from jsonb_array_elements(before_blocks) b
                                where b->>'kind' = 'products' limit 1)), 'false'::jsonb, '14.6 no products are kept in the page');
end $$;


-- ---------------------------------------------------------------- 14.7 · 14.8 · the cards, and a broken question
select pg_temp.thing(970011, 'Twin Thing', 'twin-thing', '{4151}', null), pg_temp.thing(970012, 'Twin Thing Ar', 'twin-thing-ar', '{4151}', null);
update public.products set lang = 'ar', translation_ids = '{"ar":970012,"en":970011}' where id = 970012;
update public.products set translation_ids = '{"en":970011,"ar":970012}' where id = 970011;
do $$
declare r jsonb; bad jsonb;
begin
  -- 14.7
  r := public.sf_cards(array[970003, 970001, 970002], 'en');
  perform pg_temp.eq((select jsonb_agg(x->>'id') from jsonb_array_elements(r) x), '["970003","970001","970002"]'::jsonb, '14.7 the cards keep the order they were asked in');
  perform pg_temp.eq((select jsonb_agg(x->'asked') from jsonb_array_elements(r) x), '[970003,970001,970002]'::jsonb, '14.7 and each says the number it was asked by');
  perform pg_temp.eq(public.sf_cards(array[970011], 'ar')->0->>'id', '970012', '14.7 a number of the other language answers with its twin');
  perform pg_temp.eq(public.sf_cards(array[970011], 'ar')->0->'asked', '970011'::jsonb, '14.7 and asked is the number that was asked');
  perform pg_temp.eq(jsonb_array_length(public.sf_cards((select array_agg(970000 + (g % 9) + 1)
                                                          from generate_series(1, 45) g), 'en')), 40, '14.7 forty cards at most');
  perform pg_temp.eq(public.sf_cards('{}'::bigint[], 'en'), '[]'::jsonb, '14.7 nothing asked, nothing back');
  perform pg_temp.eq(public.sf_cards(array[999999], 'en'), '[]'::jsonb, '14.7 a number that is not there is left out, with no error');

  -- 14.8: عشرين سؤال مكسور على كل دالة، من غير ولا خطأ
  foreach bad in array array['null', '{}', '[]', '"x"', '0', '{"kind":5}', '{"kind":null}', '{"kind":"category"}',
      '{"kind":"category","id":"x"}', '{"kind":"category","id":-1}', '{"kind":"nothing","id":1}', '{"lang":"zz"}',
      '{"page":-5}', '{"page":"x"}', '{"per":0}', '{"per":9999}', '{"filters":"x"}', '{"filters":{"terms":{"color":"x"}}}',
      '{"filters":{"terms":{"nope":["x"]}},"sort":"nope"}', '{"ids":"x","kind":"search"}']::jsonb[] loop
    perform public.sf_list(bad);
    perform public.sf_cards(case when jsonb_typeof(bad->'id') = 'number' then array[(bad->>'id')::bigint] else '{}'::bigint[] end, bad->>'lang');
    perform public.sf_product(case when jsonb_typeof(bad->'id') = 'number' then (bad->>'id')::bigint end, bad->>'lang');
    perform public.sf_page(bad::text);
    perform public.sf_words(bad->>'lang');
    perform public.sf_site(bad->>'lang');
  end loop;
  perform public.sf_links();
  perform pg_temp.eq(true, true, '14.8 twenty broken questions on every function, and not one error');
end $$;

do $$ begin raise notice 'sf_screens: ok'; end $$;
rollback;
