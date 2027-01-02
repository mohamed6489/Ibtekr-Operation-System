-- 0467: a kit opens into one row per piece, each for its own maker, and the rows' money is the kit's money to the piastre.
do $$
declare
  v_a uuid := 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
  v_rows jsonb;
  v_sum numeric;
  v_one jsonb;
  v_qty int;
begin
  insert into public.vendors (id, name) values (v_a, 'Maker A'), (v_b, 'Maker B') on conflict (id) do nothing;
  insert into public.products (id, name, vendor_id, price, status, translation_ids, manage_stock, stock_quantity,
    backorders, stock_status)
  values (4991, 'Kit', v_a, 100, 'publish', '{"ar":4991,"en":4991}'::jsonb, true, 9, 'no', 'instock'),
         (4992, 'Mug', v_a, 60, 'publish', '{"ar":4992,"en":4992}'::jsonb, true, 9, 'no', 'instock'),
         (4993, 'Bag', v_b, 50, 'publish', '{"ar":4993,"en":4993}'::jsonb, true, 9, 'no', 'instock')
    on conflict (id) do nothing;
  insert into public.sf_products (product_id, bundle)
  values (4991, '{"pieces":[{"product":4992,"qty":1},{"product":4993,"qty":1}],"discount":10}'::jsonb)
    on conflict (product_id) do update set bundle = excluded.bundle;

  -- a kit of two pieces at 100: two rows, each its own maker, and the two of them are the kit
  v_rows := public.sf_lines_expand('[{"at":0,"id":4991,"qty":1,"vendor":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","name":"Kit","sku":"K-1","unit":100,"sum":100,"off":0,"owner":"p:4991","design_id":null,"answers":[],"photos":[]}]'::jsonb);
  if jsonb_array_length(v_rows) <> 2 then
    raise exception '0467: a kit of two pieces opened into % rows', jsonb_array_length(v_rows);
  end if;
  select sum((one ->> 'sum')::numeric) into v_sum from jsonb_array_elements(v_rows) as one;
  if v_sum <> 100 then raise exception '0467: the pieces are worth % and the kit is 100', v_sum; end if;
  select one into v_one from jsonb_array_elements(v_rows) as one where (one ->> 'id') = '4993';
  if v_one ->> 'vendor' <> v_b::text then raise exception '0467: the bag did not go to its own maker'; end if;
  if v_one ->> 'owner' <> 'p:4993' then raise exception '0467: the stock lock is not the piece''s own row'; end if;
  if v_one ->> 'name' <> 'Bag' then raise exception '0467: the piece is not named as itself'; end if;
  if (v_one ->> 'bundle')::bigint <> 4991 then raise exception '0467: the row does not say which kit it came from'; end if;
  if v_one -> 'design_id' <> 'null'::jsonb then raise exception '0467: a piece of a kit is not a design'; end if;

  -- two kits in the cart: every piece is two, and the money is two kits
  v_rows := public.sf_lines_expand('[{"at":0,"id":4991,"qty":2,"vendor":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","name":"Kit","sku":"K-1","unit":100,"sum":200,"off":0,"owner":"p:4991","design_id":null,"answers":[],"photos":[]}]'::jsonb);
  select sum((one ->> 'sum')::numeric), max((one ->> 'qty')::int) into v_sum, v_qty from jsonb_array_elements(v_rows) as one;
  if v_sum <> 200 then raise exception '0467: two kits are worth % and the rows say 200', v_sum; end if;
  if v_qty <> 2 then raise exception '0467: a piece of two kits is % pieces', v_qty; end if;

  -- a line that is not a kit comes through as it went in
  v_rows := public.sf_lines_expand('[{"at":3,"id":4992,"qty":1,"vendor":"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","name":"Mug","sku":"M-1","unit":60,"sum":60,"off":0,"owner":"p:4992","design_id":null,"answers":[],"photos":[]}]'::jsonb);
  if jsonb_array_length(v_rows) <> 1 then raise exception '0467: an ordinary line was opened into % rows', jsonb_array_length(v_rows); end if;
  if (v_rows -> 0 ->> 'id')::bigint <> 4992 or (v_rows -> 0 ->> 'sum')::numeric <> 60 then
    raise exception '0467: an ordinary line changed on the way through';
  end if;
end $$;
