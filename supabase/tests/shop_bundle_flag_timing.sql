-- 0465 timing: the same list asked over a catalogue where every product carries a kit, with the flag closed and open.
-- The point is that the flag costs one document read per statement, not one per row: the numbers are printed, not asserted.
do $$
declare
  v_i int;
  v_start timestamptz;
  v_off numeric;
  v_on numeric;
  v_rows int;
begin
  insert into public.vendors (id, name) values ('77777777-bbbb-4999-8999-bbbbbbbbbbbb', 'Maker Timing')
    on conflict (id) do nothing;
  for v_i in 1..300 loop
    insert into public.products (id, name, vendor_id, price, status, permalink, stock_status, lang, translation_ids)
      values (700000 + v_i, 'Piece ' || v_i, '77777777-bbbb-4999-8999-bbbbbbbbbbbb', 100 + v_i, 'publish',
        'https://ibtekr.club/product/p-' || (700000 + v_i) || '/', 'instock', 'ar', '{}'::jsonb)
      on conflict (id) do nothing;
    insert into public.sf_products (product_id, bundle)
      values (700000 + v_i, '{"pieces":[{"product":101,"qty":1}],"discount":5}'::jsonb)
      on conflict (product_id) do nothing;
  end loop;

  delete from public.shop_docs where kind = 'checkout' and key = '';
  perform public.sf_list('{"lang":"ar","kind":"shop"}'::jsonb); -- one warm call each, so the numbers are the query and not the cache
  v_start := clock_timestamp();
  v_rows := jsonb_array_length(public.sf_list('{"lang":"ar","kind":"shop"}'::jsonb) -> 'items');
  v_off := extract(milliseconds from clock_timestamp() - v_start);

  insert into public.shop_docs (kind, key, live) values ('checkout', '', '{"bundles":true}'::jsonb)
    on conflict (kind, key) do update set live = excluded.live;
  perform public.sf_list('{"lang":"ar","kind":"shop"}'::jsonb);
  v_start := clock_timestamp();
  perform public.sf_list('{"lang":"ar","kind":"shop"}'::jsonb);
  v_on := extract(milliseconds from clock_timestamp() - v_start);

  raise notice '0465 timing: flag closed % ms (% rows), flag open % ms — one document read per statement, not per row',
    round(v_off, 2), v_rows, round(v_on, 2);
end $$;
