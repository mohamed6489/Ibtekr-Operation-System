-- 0465 · SF-037 37.4: the kit behind the shop's own flag. `shop_docs('checkout')` carries `bundles`; while it is not
-- true, a product that is a kit is not a product at all — it is out of the product's page, the lists, the words and the
-- cards, because every one of them reads its rows through `sf_open`. The body is 0451's own, taken whole; the one added
-- line is the flag. Brief: brief-SF-037-v1.md §3.
create or replace function public.sf_bundles_on() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select case when jsonb_typeof(d.live -> 'bundles') = 'boolean'
                               then (d.live ->> 'bundles')::boolean else false end
                     from public.shop_docs d where d.kind = 'checkout' and d.key = ''), false)
$$;
comment on function public.sf_bundles_on() is 'الطقم مفتوح للبيع؟ (SF-037 37.4) — من shop_docs(''checkout'')، والمقفول = مقفول. STABLE عمدًا: sf_open بينده عليها في WHERE، فالمستند بيتقرا مرة واحدة للاستعلام مش مرة لكل منتج.';
revoke execute on function public.sf_bundles_on() from public, anon, authenticated;
grant execute on function public.sf_bundles_on() to anon, service_role;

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
     -- SF-037 37.4: a kit is sold only while the shop's flag is open; closed, it is not a product at all
     and (m.bundle is null or public.sf_bundles_on())
     and (p_ids is null or p.id = any (p_ids))
     and (p.lang = p_lang or (p_lang = 'ar' and p.lang = 'en' and coalesce(p.translation_ids->>'ar', '') = ''))
$$;
