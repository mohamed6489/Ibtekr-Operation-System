-- 0467 · SF-037 37.5: a kit is one line in the cart and one line per piece in the order, each for its own maker, and the
-- pieces' money is the kit's money to the piastre (0466's split). `sf_lines_expand` is the one place that opens a cart's lines
-- into the rows an order is written from; `shop_place` below is 0399's own body, taken whole, with every count, stock lock,
-- vendor and item row read from the expanded list instead of the cart's. A line that is not a kit comes through untouched, so
-- nothing about an ordinary order changes. Brief: brief-SF-037-v1.md §3.
create or replace function public.sf_lines_expand(p_lines jsonb) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_line jsonb;
  v_bundle jsonb;
  v_pieces jsonb;
  v_split jsonb;
  v_one jsonb;
  v_kit bigint;
  v_maker uuid;
  v_name text;
  v_sku text;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'shop: lines that are not a list' using errcode = '22023';
  end if;
  for v_line in select l.value from jsonb_array_elements(p_lines) l order by (l.value->>'at')::int loop
    select sp.bundle into v_bundle from public.sf_products sp where sp.product_id = (v_line->>'id')::bigint;
    if jsonb_typeof(v_bundle -> 'pieces') = 'array' and jsonb_array_length(v_bundle -> 'pieces') > 0 then
      v_kit := (v_line ->> 'id')::bigint;
      -- the pieces as the split wants them: each one's own price, and the cart's own quantity of the kit
      select coalesce(jsonb_agg(jsonb_build_object('product', (one ->> 'product')::bigint,
               'variation', case when (one ->> 'variation') ~ '^[0-9]{1,18}$' then (one ->> 'variation')::bigint end,
               'qty', greatest(1, coalesce((one ->> 'qty')::int, 1)) * greatest(1, coalesce((v_line ->> 'qty')::int, 1)),
               'unit', coalesce(pr.price, 0))), '[]'::jsonb)
        into v_pieces
        from jsonb_array_elements(v_bundle -> 'pieces') as one
        left join public.products pr on pr.id = (one ->> 'product')::bigint;
      v_split := public.sf_bundle_split(v_pieces, coalesce((v_line ->> 'sum')::numeric, 0));
      for v_one in select s.value from jsonb_array_elements(v_split) s loop
        select pr.vendor_id, pr.name, pr.sku into v_maker, v_name, v_sku
          from public.products pr where pr.id = (v_one ->> 'product')::bigint;
        v_out := v_out || (v_line || jsonb_build_object(
          'id', (v_one ->> 'product')::bigint,
          'variation', v_one -> 'variation',
          'qty', (v_one ->> 'qty')::int,
          'unit', round((v_one ->> 'share')::numeric / 100 / greatest(1, (v_one ->> 'qty')::int), 2),
          'sum', round((v_one ->> 'share')::numeric / 100, 2),
          'off', round((v_one ->> 'off')::numeric / 100, 2),
          'vendor', coalesce(v_maker::text, v_line ->> 'vendor'),
          'name', coalesce(v_name, v_line ->> 'name'),
          'sku', coalesce(v_sku, v_line ->> 'sku'),
          -- the stock lock is per maker's own row: the piece's group, not the kit's
          'owner', 'p:' || (v_one ->> 'product'),
          -- a kit's piece is not a design: the design rides a single product, and a kit has no page to make one on
          'design_id', null, 'answers', '[]'::jsonb, 'photos', '[]'::jsonb,
          'bundle', v_kit));
      end loop;
    else
      v_out := v_out || v_line;
    end if;
  end loop;
  return v_out;
end $$;
comment on function public.sf_lines_expand(jsonb) is
  'سطور السلة بعد فتح الطقم (SF-037): سطر لكل قطعة لمبتكرها، ومجموع السطور = سعر الطقم بالظبط. السطر اللي مش طقم بيعدي زي ما هو.';
revoke execute on function public.sf_lines_expand(jsonb) from public, anon, authenticated;
grant execute on function public.sf_lines_expand(jsonb) to anon, service_role;
