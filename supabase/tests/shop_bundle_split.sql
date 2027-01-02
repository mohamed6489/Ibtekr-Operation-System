-- 0466: the split, across the range — four pieces at 2,650 with 10% off, one piece, a kit at 0%, and one that does not divide.
do $$
declare
  v_out jsonb;
  v_sum bigint;
  v_off bigint;
  v_neg int;
  v_pieces jsonb := '[{"product":11,"qty":1,"unit":2650},{"product":12,"qty":1,"unit":2650},{"product":13,"qty":1,"unit":2650},{"product":14,"qty":1,"unit":2650}]'::jsonb;
begin
  -- 10% off four pieces of 2,650: the kit is 9,540, and the four shares add up to it
  v_out := public.sf_bundle_split(v_pieces, 9540);
  select sum((one ->> 'share')::bigint), sum((one ->> 'off')::bigint),
         count(*) filter (where (one ->> 'share')::bigint < 0)
    into v_sum, v_off, v_neg from jsonb_array_elements(v_out) as one;
  if v_sum <> 954000 then raise exception '0466: the shares add to % piastres, not 954000', v_sum; end if;
  if v_off <> 106000 then raise exception '0466: the discount adds to % piastres, not 106000', v_off; end if;
  if v_neg <> 0 then raise exception '0466: a share went below zero'; end if;

  -- one piece: the whole kit is that piece
  v_out := public.sf_bundle_split('[{"product":11,"qty":2,"unit":1000}]'::jsonb, 1500);
  if (v_out -> 0 ->> 'share')::bigint <> 150000 then raise exception '0466: a one-piece kit is not the kit'; end if;

  -- 0%: every piece keeps its own price
  v_out := public.sf_bundle_split('[{"product":11,"qty":1,"unit":700},{"product":12,"qty":1,"unit":300}]'::jsonb, 1000);
  select sum((one ->> 'share')::bigint), sum((one ->> 'off')::bigint) into v_sum, v_off
    from jsonb_array_elements(v_out) as one;
  if v_sum <> 100000 or v_off <> 0 then raise exception '0466: a kit at 0%% changed a price'; end if;

  -- one that does not divide: 1,000 over three equal pieces leaves one piastre, and it lands on the lowest product id
  v_out := public.sf_bundle_split('[{"product":31,"qty":1,"unit":100},{"product":32,"qty":1,"unit":100},{"product":33,"qty":1,"unit":100}]'::jsonb, 2.00);
  select sum((one ->> 'share')::bigint) into v_sum from jsonb_array_elements(v_out) as one;
  if v_sum <> 200 then raise exception '0466: the remainder went missing: % piastres', v_sum; end if;
  if (select (one ->> 'share')::bigint from jsonb_array_elements(v_out) as one where (one ->> 'product') = '31') <> 67 then
    raise exception '0466: the extra piastre did not go to the lowest product id';
  end if;

  -- a kit priced above its pieces is refused, not split
  begin
    perform public.sf_bundle_split('[{"product":11,"qty":1,"unit":100}]'::jsonb, 200);
    raise exception '0466: a kit above its pieces was accepted';
  exception when others then
    if position('above its pieces' in sqlerrm) = 0 then raise; end if;
  end;

  raise notice '0466: the split is exact';
end $$;
