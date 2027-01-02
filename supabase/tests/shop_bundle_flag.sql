-- 0465: while the flag is closed a kit is not a product; open, it is.
do $$
declare
  v_vendor uuid := '77777777-aaaa-4999-8999-bbbbbbbbbbbb';
  v_count int;
  v_product jsonb;
begin
  insert into public.vendors (id, name) values (v_vendor, 'Maker Flag') on conflict (id) do nothing;
  insert into public.products (id, name, vendor_id, price, status, permalink, stock_status, lang, translation_ids)
    values (3971, 'A closed kit', v_vendor, 1000, 'publish', 'https://ibtekr.club/product/kit-3971/', 'instock', 'ar',
      '{}'::jsonb) on conflict (id) do nothing;
  insert into public.products (id, name, vendor_id, price, status, permalink, stock_status, lang, translation_ids)
    values (3972, 'A plain one', v_vendor, 500, 'publish', 'https://ibtekr.club/product/plain-3972/', 'instock', 'ar',
      '{}'::jsonb) on conflict (id) do nothing;
  insert into public.sf_products (product_id, bundle) values (3971,
    '{"pieces":[{"product":101,"qty":1}],"discount":5}'::jsonb) on conflict (product_id) do update set bundle = excluded.bundle;
  insert into public.sf_products (product_id) values (3972) on conflict (product_id) do nothing;

  -- closed by default: no row for the kit, and the product's page says nothing
  if public.sf_bundles_on() then raise exception '0465: the kit is open with no flag written'; end if;
  select count(*) into v_count from public.sf_open('ar', array[3971]);
  if v_count <> 0 then raise exception '0465: a closed kit is still a row'; end if;
  if public.sf_product(3971, 'ar') is not null then raise exception '0465: a closed kit has a page'; end if;
  select count(*) into v_count from public.sf_open('ar', array[3972]);
  if v_count <> 1 then raise exception '0465: the plain product went with it'; end if;

  -- opened by the shop's own document
  insert into public.shop_docs (kind, key, live) values ('checkout', '', '{"bundles":true}'::jsonb)
    on conflict (kind, key) do update set live = excluded.live;
  if not public.sf_bundles_on() then raise exception '0465: the flag was written and not read'; end if;
  select count(*) into v_count from public.sf_open('ar', array[3971]);
  if v_count <> 1 then raise exception '0465: the kit did not come back when it was opened'; end if;
  v_product := public.sf_product(3971, 'ar');
  if v_product is null or v_product -> 'bundle' is null then raise exception '0465: the open kit has no bundle on its page'; end if;

  raise notice '0465: the kit is behind the flag';
end $$;
