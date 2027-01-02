-- 0396: the product's page says whether it carries a design and which kit it is sold as.
do $$
declare
  v_vendor uuid := '77777777-9999-4999-8999-bbbbbbbbbbbb';
  v_product jsonb;
begin
  insert into public.vendors (id, name) values (v_vendor, 'Maker Types') on conflict (id) do nothing;
  insert into public.products (id, name, vendor_id, price, status, permalink, stock_status, lang, translation_ids)
    values (3961, 'A kit', v_vendor, 1000, 'publish', 'https://ibtekr.club/product/kit-3961/', 'instock', 'ar',
      '{}'::jsonb) on conflict (id) do nothing;
  insert into public.sf_products (product_id, bundle) values (3961,
    '{"pieces":[{"product":101,"qty":1},{"product":102,"qty":2}],"discount":10}'::jsonb)
    on conflict (product_id) do update set bundle = excluded.bundle;
  -- the kit is behind the shop's flag (0465): this test is about the product's answer, so the flag is open
  insert into public.shop_docs (kind, key, live) values ('checkout', '', '{"bundles":true}'::jsonb)
    on conflict (kind, key) do update set live = excluded.live;
  insert into public.design_products (product_id) values (3961) on conflict (product_id) do nothing;
  update public.design_products set active = true where product_id = 3961;

  v_product := public.sf_product(3961, 'ar');
  if v_product is null then raise exception '0396: the product did not come back'; end if;
  if (v_product ->> 'design')::boolean is not true then raise exception '0396: the design was not named'; end if;
  if v_product -> 'bundle' is null then raise exception '0396: the kit was not named'; end if;
  if (v_product -> 'bundle' ->> 'discount') <> '10' then raise exception '0396: the kit came back changed'; end if;

  -- the same product with neither: false and null, not missing
  delete from public.design_products where product_id = 3961;
  update public.sf_products set bundle = null where product_id = 3961;
  v_product := public.sf_product(3961, 'ar');
  if v_product is null then raise exception '0396: the plain product did not come back'; end if;
  if (v_product ->> 'design')::boolean is not false then raise exception '0396: a plain product says it has a design'; end if;
  if v_product -> 'bundle' <> 'null'::jsonb then raise exception '0396: a plain product carries a kit'; end if;

  raise notice '0396: the design and the kit are on the product';
end $$;
