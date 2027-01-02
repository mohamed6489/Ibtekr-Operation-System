-- 0403: the product page's kit — the same facts `shop_facts` gives the cart (0469), so the page draws the pieces with their prices
-- and makers rather than the raw shape the studio wrote. A product that is not a kit still answers nothing.
do $$
declare
  v_a uuid := 'aaaaaaaa-5555-4555-8555-aaaaaaaaaaaa';
  v_p jsonb;
  v_one jsonb;
begin
  insert into public.vendors (id, name, commission_pct) values (v_a, 'Kit Maker', 7) on conflict (id) do nothing;
  insert into public.vendor_rates (vendor_id, rate, since) values (v_a, 15, current_date - 3)
    on conflict (vendor_id, since) do update set rate = excluded.rate;
  -- the kit is behind the shop's flag (0465): this test is about the page's own answer, so the flag is open
  insert into public.shop_docs (kind, key, live) values ('checkout', '', '{"bundles":true}'::jsonb)
    on conflict (kind, key) do update set live = excluded.live;
  insert into public.products (id, name, vendor_id, price, regular_price, status, permalink, lang, translation_ids,
    stock_status, manage_stock, stock_quantity)
  values (6991, 'Kit', v_a, 100, 120, 'publish', 'https://ibtekr.club/product/kit-6991/', 'ar', '{}'::jsonb, 'instock', true, 4),
         (6992, 'Mug', v_a, 60, 80, 'publish', 'https://ibtekr.club/product/mug-6992/', 'ar', '{}'::jsonb, 'instock', true, 9)
    on conflict (id) do nothing;
  insert into public.sf_products (product_id, bundle)
  values (6991, '{"pieces":[{"product":6992,"qty":2}],"discount":10}'::jsonb)
    on conflict (product_id) do update set bundle = excluded.bundle;

  v_p := public.sf_product(6991, 'ar');
  if v_p is null then raise exception '0403: the product page answered nothing'; end if;
  if jsonb_typeof(v_p -> 'bundle') <> 'object' then raise exception '0403: the kit is % and not a kit', v_p -> 'bundle'; end if;
  v_one := v_p -> 'bundle' -> 'pieces' -> 0;
  if (v_one ->> 'price')::numeric <> 60 then raise exception '0403: the piece''s price is %', v_one ->> 'price'; end if;
  if (v_one ->> 'was')::numeric <> 80 then raise exception '0403: the piece''s list price is %', v_one ->> 'was'; end if;
  if (v_one ->> 'qty')::int <> 2 then raise exception '0403: the kit holds % of it', v_one ->> 'qty'; end if;
  if (v_one ->> 'rate')::numeric <> 15 then raise exception '0403: the rate is % and the agreement says 15', v_one ->> 'rate'; end if;
  if (v_one ->> 'stock')::int <> 9 then raise exception '0403: the counted stock is %', v_one ->> 'stock'; end if;
  if (v_p -> 'bundle' ->> 'discount')::numeric <> 10 then raise exception '0403: the discount is %', v_p -> 'bundle' ->> 'discount'; end if;

  v_p := public.sf_product(6992, 'ar');
  if v_p -> 'bundle' is not null then raise exception '0403: a product that is not a kit answered a kit'; end if;
end $$;
