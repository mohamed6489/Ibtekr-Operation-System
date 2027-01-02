-- 0469: a kit's facts — the pieces at their own prices, each with its maker and that maker's rate from the agreement, and the
-- column only for a maker with no agreement row. A line that is not a kit has no kit.
do $$
declare
  v_a uuid := 'aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-4444-4444-8444-bbbbbbbbbbbb';
  v_kit jsonb;
  v_plain jsonb;
  v_one jsonb;
begin
  insert into public.vendors (id, name, commission_pct) values (v_a, 'Agreement Maker', 5), (v_b, 'Column Maker', 12)
    on conflict (id) do update set commission_pct = excluded.commission_pct;
  insert into public.vendor_rates (vendor_id, rate, since) values (v_a, 20, current_date - 30), (v_a, 18, current_date - 5)
    on conflict (vendor_id, since) do update set rate = excluded.rate;
  -- the column and the agreement disagree on purpose: the copy is stale (or edited), the agreement is 18, and the agreement wins
  update public.vendors set commission_pct = 5 where id = v_a;
  insert into public.products (id, name, vendor_id, price, regular_price, status, translation_ids, stock_status)
  values (5991, 'Kit', v_a, 100, 100, 'publish', '{"ar":5991,"en":5991}'::jsonb, 'instock'),
         (5992, 'Mug', v_a, 60, 80, 'publish', '{"ar":5992,"en":5992}'::jsonb, 'instock'),
         (5993, 'Bag', v_b, 50, 50, 'publish', '{"ar":5993,"en":5993}'::jsonb, 'instock')
    on conflict (id) do nothing;
  insert into public.sf_products (product_id, bundle)
  values (5991, '{"pieces":[{"product":5992,"qty":1},{"product":5993,"qty":2}],"discount":10}'::jsonb)
    on conflict (product_id) do update set bundle = excluded.bundle;

  v_kit := public.shop_kit_of(5991);
  if (v_kit ->> 'discount')::numeric <> 10 then raise exception '0469: the kit''s discount is %', v_kit ->> 'discount'; end if;
  if jsonb_array_length(v_kit -> 'pieces') <> 2 then raise exception '0469: the kit has % pieces', jsonb_array_length(v_kit -> 'pieces'); end if;
  select one into v_one from jsonb_array_elements(v_kit -> 'pieces') as one where (one ->> 'product') = '5992';
  if (v_one ->> 'rate')::numeric <> 18 then raise exception '0469: the rate is % and the agreement''s latest is 18', v_one ->> 'rate'; end if;
  if (v_one ->> 'price')::numeric <> 60 or (v_one ->> 'was')::numeric <> 80 then raise exception '0469: the piece''s own prices are not the row''s'; end if;
  if (v_one ->> 'fee')::numeric <> 0 then raise exception '0469: a standing fee was invented'; end if;
  select one into v_one from jsonb_array_elements(v_kit -> 'pieces') as one where (one ->> 'product') = '5993';
  if (v_one ->> 'rate')::numeric <> 12 then raise exception '0469: a maker with no agreement row did not fall back to the column'; end if;
  if (v_one ->> 'qty')::int <> 2 then raise exception '0469: the bag''s quantity is %', v_one ->> 'qty'; end if;
  if v_one ->> 'vendor' <> v_b::text then raise exception '0469: the piece is not its own maker''s'; end if;

  v_plain := public.shop_kit_of(5992);
  if v_plain is not null then raise exception '0469: a product that is not a kit answered a kit'; end if;
end $$;
