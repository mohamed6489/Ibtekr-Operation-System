-- The made-up shop of tools/storefront/real: small, written in the system's own tables the way the mirror writes them,
-- with one product for every road a customer can take. Made-up names and numbers only. The shop's settings (shipping,
-- checkout) are the migrations' own; what is set here is what a person sets on the live system: the makers' rates, the
-- book's settings, and the platform, which is the one of the day of the move.
--
--   101 lamp        plain, 450, five pieces, Maker One               105 name sign   needs a name and a photo
--   102 macrame     750 instead of 900, made to order, Maker Two     106 stool       sold out
--   103 vase        a colour and a size: four prices, own stock      107 last bowl   600, one piece left, Maker Two
--   104 rug         made to measure, 1,235 a metre                   108 big sofa    9,000, furniture shipping
--   201–204         the Arabic pages of 101–104

insert into public.settings (section, data) values
  ('store', '{"platform":"system"}'),
  ('maker_book', '{"wait_days":14,"least":100,"due":["completed"],"cod_excluded":false,"shipping_to":"admin"}')
on conflict (section) do update set data = public.settings.data || excluded.data;
insert into public.site_rates (since, rate, flat) values ('2026-01-01', 35, 0);

-- ------------------------------------------------------------ the team, and the makers
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000ad01', 'admin@real.test');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-00000000ad01', 'Admin', 'admin@real.test', 'admin', 'active', '{}');
insert into public.vendors (id, woo_vendor_id, name, store_url, lead_days) values
  ('11111111-1111-4111-8111-111111111111', 501, 'Maker One', 'https://ibtekr.club/store/maker-one/', 9),
  ('22222222-2222-4222-8222-222222222222', 502, 'Maker Two', 'https://ibtekr.club/store/maker-two/', 14);
insert into public.vendor_rates (vendor_id, rate, since, commission_type) values
  ('11111111-1111-4111-8111-111111111111', 30, '2026-01-01', 'fixed'),
  ('22222222-2222-4222-8222-222222222222', 40, '2026-01-01', 'fixed');

-- ------------------------------------------------------------ the words: categories, colours, sizes, in both languages
insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id, twin_id) values
  ('product_cat', 10, 'en', 'Decor', 'decor', null, 20), ('product_cat', 20, 'ar', 'ديكور', 'decor-ar', null, 10),
  ('product_cat', 11, 'en', 'Lighting', 'lighting', 10, 21), ('product_cat', 21, 'ar', 'إضاءة', 'lighting-ar', 20, 11),
  ('product_cat', 12, 'en', 'Furniture', 'furniture', null, 22),
  ('product_cat', 22, 'ar', 'أثاث', 'furniture-ar', null, 12),
  ('pa_color', 40, 'en', 'Beige', 'beige', null, 50), ('pa_color', 50, 'ar', 'بيج', 'beige-ar', null, 40),
  ('pa_color', 41, 'en', 'Black', 'black', null, 51), ('pa_color', 51, 'ar', 'أسود', 'black-ar', null, 41),
  ('pa_size', 85, 'en', 'Small', 'small', null, 95), ('pa_size', 95, 'ar', 'صغير', 'small-ar', null, 85),
  ('pa_size', 86, 'en', 'Large', 'large', null, 96), ('pa_size', 96, 'ar', 'كبير', 'large-ar', null, 86);
insert into public.woo_categories (id, name, slug, parent_id, menu_order, ar_id) values
  (10, 'Decor', 'decor', null, 1, 20), (11, 'Lighting', 'lighting', 10, 2, 21),
  (12, 'Furniture', 'furniture', null, 3, 22), (20, 'ديكور', 'decor-ar', null, 1, null),
  (21, 'إضاءة', 'lighting-ar', 20, 2, null), (22, 'أثاث', 'furniture-ar', null, 3, null);

-- ------------------------------------------------------------ the products
/* One product, in both of its tables. `x`: type · stock (null = made to order) · out · class · twin · choose (the
   attributes a variation is chosen by, with their words). */
create function pg_temp.item(
  i bigint, l text, n text, s text, cats bigint[], maker uuid, now_price numeric, was numeric, x jsonb default '{}'
) returns void language sql as $$
  with about as (
    select 'https://ibtekr.club/' || case l when 'ar' then 'ar/' else '' end || 'product/' || s || '/' as url,
           'https://ibtekr.club/wp-content/uploads/real-' || i % 100 || '.webp' as picture,
           case l when 'ar' then 'en' else 'ar' end as other, (x ->> 'twin')::bigint as twin
  )
  insert into public.products (id, lang, name, sku, type, status, permalink, price, regular_price, sale_price,
                               stock_status, manage_stock, stock_quantity, backorders, total_sales, category_ids,
                               brand_ids, vendor_id, image_url, image_count, translation_ids, woo_modified_at)
  select i, l, n, 'SKU-' || i % 100, coalesce(x ->> 'type', 'simple'), 'publish', url, now_price, was,
         case when now_price < was then now_price end, case when x ? 'out' then 'outofstock' else 'instock' end,
         x ? 'stock', (x ->> 'stock')::int, 'no', i % 7, cats, '{}', maker, picture, 1,
         jsonb_strip_nulls(jsonb_build_object(l, i, other, twin)), '2026-12-01 10:00+00'
    from about;
  insert into public.sf_products (product_id, short_description, description, chosen_categories, shipping_class,
                                  attributes, default_attributes, catalog_visibility)
  values (i, '<p>' || n || ', made by hand.</p>', '<h2>' || n || '</h2><p>The long words.</p>', cats[1:1],
          x ->> 'class', coalesce((select jsonb_agg(jsonb_build_object('slug', k, 'name', k, 'values', v,
                                                                       'variation', true) order by k)
                                     from jsonb_each(x -> 'choose') e(k, v)), '[]'), '{}', 'visible');
$$;
do $$
declare
  one uuid := '11111111-1111-4111-8111-111111111111';
  two uuid := '22222222-2222-4222-8222-222222222222';
  in_english jsonb := '{"pa_color":["Beige","Black"],"pa_size":["Small","Large"]}';
  in_arabic jsonb := '{"pa_color":["بيج","أسود"],"pa_size":["صغير","كبير"]}';
begin
  perform pg_temp.item(101, 'en', 'Lamp', 'lamp', '{11}', one, 450, 450, '{"stock":5,"twin":201}');
  perform pg_temp.item(201, 'ar', 'أباجورة', 'lamp-ar', '{21}', one, 450, 450, '{"stock":5,"twin":101}');
  perform pg_temp.item(102, 'en', 'Macrame', 'macrame', '{10}', two, 750, 900, '{"twin":202}');
  perform pg_temp.item(202, 'ar', 'مكرمية', 'macrame-ar', '{20}', two, 750, 900, '{"twin":102}');
  perform pg_temp.item(103, 'en', 'Vase', 'vase', '{10}', one, 100, 900,
                       jsonb_build_object('type', 'variable', 'twin', 203, 'choose', in_english));
  perform pg_temp.item(203, 'ar', 'فازة', 'vase-ar', '{20}', one, 100, 900,
                       jsonb_build_object('type', 'variable', 'twin', 103, 'choose', in_arabic));
  perform pg_temp.item(104, 'en', 'Rug', 'rug', '{10}', two, 2000, 2000, '{"twin":204}');
  perform pg_temp.item(204, 'ar', 'سجادة', 'rug-ar', '{20}', two, 2000, 2000, '{"twin":104}');
  perform pg_temp.item(105, 'en', 'Name Sign', 'name-sign', '{10}', one, 300, 300);
  perform pg_temp.item(106, 'en', 'Stool', 'stool', '{12}', two, 800, 800, '{"stock":0,"out":true}');
  perform pg_temp.item(107, 'en', 'Last Bowl', 'last-bowl', '{10}', two, 600, 600, '{"stock":1}');
  perform pg_temp.item(108, 'en', 'Big Sofa', 'big-sofa', '{12}', two, 9000, 9000, '{"class":"furniture"}');
end $$;

/* The four choices of the vase, on both of its pages: the same SKU is the same piece on the shelf. */
with choice (n, sku, price, kept, color, size, color_ar, size_ar) as (values
  (1, 'VASE-BS', 100, 3, 'Beige', 'Small', 'بيج', 'صغير'), (2, 'VASE-BL', 900, 2, 'Beige', 'Large', 'بيج', 'كبير'),
  (3, 'VASE-KS', 120, 0, 'Black', 'Small', 'أسود', 'صغير'), (4, 'VASE-KL', 950, null, 'Black', 'Large', 'أسود', 'كبير')
), page (product, arabic) as (values (103, false), (203, true))
insert into public.sf_variations (variation_id, product_id, sku, price, regular_price, manage_stock, stock_quantity,
                                  stock_status, options)
select product * 10 + n, product, sku, price, price, kept is not null, kept,
       case when kept = 0 then 'outofstock' else 'instock' end,
       case when arabic then jsonb_build_object('pa_color', color_ar, 'pa_size', size_ar)
            else jsonb_build_object('pa_color', color, 'pa_size', size) end
  from choice cross join page;

-- ------------------------------------------------------------ what is written on a product, and the codes
update public.shop_fields set products = '{104,204}', categories = null where id = 'size';
update public.shop_fields set products = '{105}', categories = null where id in ('name', 'photo');
insert into public.shop_coupons (code, kind, amount, uses_each, ends_at, categories) values
  ('TEN', 'percent', 10, null, null, null), ('ONCE', 'cart', 50, 1, null, null),
  ('OLD', 'percent', 50, null, '2026-06-01', null), ('LIGHT', 'percent', 20, null, null, '{11,21}');

-- ------------------------------------------------------------ a trial's own table (contract §13): it has no migration
create table public.shop_trial_codes (phone text primary key, code text not null);
alter table public.shop_trial_codes enable row level security;
revoke all on public.shop_trial_codes from anon, authenticated;
grant select on public.shop_trial_codes to service_role;
