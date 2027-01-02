-- 0399: the line the shop writes carries its design, and a line with none writes none.
do $$
declare
  v_vendor uuid := '33333333-5555-4555-8666-777777777777';
  v_key uuid := '44444444-6666-4666-8777-888888888888';
  v_design uuid := 'dddddddd-3333-4333-8333-dddddddddddd';
  v_ask jsonb;
  v_one jsonb;
  v_id bigint;
  v_got uuid;
begin
  insert into public.vendors (id, name) values (v_vendor, 'Maker Design') on conflict (id) do nothing;
  insert into public.products (id, name, vendor_id, price, status, translation_ids, manage_stock, stock_quantity,
    backorders, stock_status)
  values (3991, 'Chair', v_vendor, 2650, 'publish', '{"ar":3991,"en":3991}'::jsonb, true, 5, 'no', 'instock')
    on conflict (id) do nothing;
  insert into public.design_products (id, product_id) values ('dddddddd-4444-4444-8444-dddddddddddd', 3991)
    on conflict (product_id) do nothing;
  insert into public.designs (id, design_product_id, token_hash)
  values (v_design, 'dddddddd-4444-4444-8444-dddddddddddd', repeat('b', 64)) on conflict (id) do nothing;

  v_ask := jsonb_build_object(
    'key', v_key, 'ask_hash', repeat('a', 64), 'lang', 'en', 'source', 'store', 'terms', true,
    'phone_tag', 'tag-1', 'token_hash', repeat('c', 64), 'coupons', '[]'::jsonb,
    'lines', jsonb_build_array(jsonb_build_object('at', 0, 'id', 3991, 'variation', null, 'qty', 1,
      'vendor', v_vendor, 'name', 'Chair', 'sku', 'CH-9', 'unit', 2650, 'sum', 2650, 'off', 0,
      'path', '/product/chair/', 'pic', null, 'picked', '[]'::jsonb, 'store', 'Maker Design', 'days', 3,
      'eta', '{"from":"2027-01-10","to":"2027-01-17"}'::jsonb, 'was', null, 'left', 5, 'owner', 'p:3991',
      'design_id', v_design)),
    'person', jsonb_build_object('name', 'سلمى محمود', 'phone', '01012345678'),
    'to', jsonb_build_object('state', 'EG-01', 'area', 'المعادي', 'areaId', '12', 'street', '12 شارع 9', 'mark', ''),
    'pay', jsonb_build_object('kind', 'cod'),
    'quote', jsonb_build_object('sums', jsonb_build_object('goods', 2650, 'off', 0, 'ship', 150, 'total', 2800),
      'deposit', 30, 'pay', jsonb_build_object('words', 'الدفع عند الاستلام')));

  v_one := public.shop_place(v_ask);
  v_id := (v_one->>'order')::bigint;
  select design_id into v_got from public.order_items where order_id = v_id;
  if v_got is distinct from v_design then
    raise exception '0399: the line did not carry its design (got %)', v_got;
  end if;
  raise notice '0399: the design is on the line';
end $$;
