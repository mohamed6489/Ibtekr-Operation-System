-- 0466 · SF-037 §3: a kit is one price in the cart and one line per piece in the order, and the pieces' prices must add up
-- to the kit's price to the piastre — always, whatever the discount and however many pieces. The rule, stated once here:
--   · every piece's weight is its own price × its quantity, in piastres
--   · each piece takes floor(kit price × its weight / the sum of the weights), so nothing is invented
--   · what the floors leave over is given out one piastre at a time, largest weight first, and the lower product id wins a
--     tie — deterministic, so a test can say what the answer is
--   · each piece's discount is its weight minus its share, so sum(shares) = kit price and sum(discounts) = the kit's
--     discount, exactly, and no share can go below zero (a kit priced at 0 gives every piece 0)
create or replace function public.sf_bundle_split(p_pieces jsonb, p_price numeric) returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  v_total numeric := 0;
  v_left bigint;
  v_rows jsonb := '[]'::jsonb;
  v_out jsonb := '[]'::jsonb;
  v_row record;
  v_price bigint := round(coalesce(p_price, 0) * 100)::bigint;
  v_weight bigint;
  v_share bigint;
  v_extra bigint := 0;
begin
  if jsonb_typeof(p_pieces) <> 'array' or jsonb_array_length(p_pieces) = 0 then
    raise exception 'shop: a kit with no pieces has no split' using errcode = 'P0001';
  end if;
  if v_price < 0 then raise exception 'shop: a kit below zero' using errcode = 'P0001'; end if;

  -- the weights, in piastres
  for v_row in
    select (one ->> 'product')::bigint as product,
           case when (one ->> 'variation') ~ '^[0-9]{1,18}$' then (one ->> 'variation')::bigint end as variation,
           greatest(1, coalesce((one ->> 'qty')::int, 1)) as qty,
           greatest(0, round(coalesce((one ->> 'unit')::numeric, 0) * 100))::bigint as unit
      from jsonb_array_elements(p_pieces) as one
  loop
    v_weight := v_row.unit * v_row.qty;
    v_total := v_total + v_weight;
    v_rows := v_rows || jsonb_build_object('product', v_row.product, 'variation', v_row.variation,
      'qty', v_row.qty, 'unit', v_row.unit, 'weight', v_weight);
  end loop;
  if v_total <= 0 then
    raise exception 'shop: the pieces of a kit are worth nothing, so there is nothing to split' using errcode = 'P0001';
  end if;
  if v_price > v_total then
    raise exception 'shop: a kit priced above its pieces' using errcode = 'P0001';
  end if;

  -- every piece takes its floor, and the pieces are ordered the way the remainder is given out
  for v_row in
    select one ->> 'product' as product, (one ->> 'variation')::bigint as variation, (one ->> 'qty')::int as qty,
           (one ->> 'unit')::bigint as unit, (one ->> 'weight')::bigint as weight,
           floor(v_price::numeric * (one ->> 'weight')::bigint / v_total)::bigint as share
      from jsonb_array_elements(v_rows) as one
     order by (one ->> 'weight')::bigint desc, (one ->> 'product')::bigint asc
  loop
    v_out := v_out || jsonb_build_object('product', v_row.product, 'variation', v_row.variation, 'qty', v_row.qty,
      'unit', v_row.unit, 'share', v_row.share, 'off', v_row.weight - v_row.share);
    v_extra := v_extra + v_row.share;
  end loop;

  -- what the floors left over, one piastre at a time, largest weight first
  v_left := v_price - v_extra;
  if v_left < 0 or v_left >= jsonb_array_length(v_out) then
    raise exception 'shop: the split left % piastres for % pieces', v_left, jsonb_array_length(v_out)
      using errcode = 'P0001';
  end if;
  for v_row in
    select (one ->> 'product') as product,
           row_number() over (order by (one ->> 'weight')::bigint desc, (one ->> 'product')::bigint asc) as at
      from jsonb_array_elements(v_out) as one
  loop
    if v_row.at <= v_left then
      v_out := jsonb_set(v_out, array[(v_row.at - 1)::text],
        (select jsonb_set(jsonb_set(one, '{share}', to_jsonb((one ->> 'share')::bigint + 1)),
                          '{off}', to_jsonb((one ->> 'off')::bigint - 1))
           from jsonb_array_elements(v_out) with ordinality as t(one, i) where t.i = v_row.at));
    end if;
  end loop;
  return v_out;
end $$;
comment on function public.sf_bundle_split(jsonb, numeric) is
  'توزيع سعر الطقم على قطعه بالقرش (SF-037): floor لكل قطعة، والباقي جنيه جنيه للأكبر وزنًا، والتعادل للأصغر رقمًا. مجموع الحصص = سعر الطقم بالظبط.';
revoke execute on function public.sf_bundle_split(jsonb, numeric) from public, anon, authenticated;
grant execute on function public.sf_bundle_split(jsonb, numeric) to anon, service_role;
