-- 0469 · SF-037 §3: a kit's own facts, for the price and the stock the shop works out at the call. `shop_facts` is 0462's
-- body whole, with one key added to every line: `bundle` — the kit's discount and its pieces, each with its own price, stock,
-- maker and Ibtekr rate, and `null` for a line that is not a kit. `shop_kit_of` is the one place that reads `sf_products.bundle`.
--
-- The rate is the **agreement** (`public.vendor_rates`, the latest row whose `since` has come), and only when a maker has no row
-- there does it fall back to `vendors.commission_pct` — the column a trigger keeps as today's copy. The agreement is the thing
-- that can be pointed at in a dispute, and a column that anyone with the row can edit is not. `fee` is 0: the shop keeps no
-- standing per-maker fee (a line's fee is history, `order_items.commission_fee`, written when the order is placed).
-- If the ruling is the other way, the one change is the `coalesce` order in `shop_kit_of`.
create or replace function public.shop_kit_of(p_product bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when jsonb_typeof(sp.bundle -> 'pieces') = 'array' and jsonb_array_length(sp.bundle -> 'pieces') > 0 then
    jsonb_build_object(
      'discount', coalesce((sp.bundle ->> 'discount')::numeric, 0),
      'pieces', coalesce((
        select jsonb_agg(jsonb_build_object(
            'product', (pc ->> 'product')::bigint,
            'variation', case when (pc ->> 'variation') ~ '^[0-9]{1,18}$' then (pc ->> 'variation')::bigint end,
            'qty', greatest(1, coalesce((pc ->> 'qty')::int, 1)),
            'name', pr.name,
            'pic', pr.image_url,
            'price', coalesce(pr.price, 0),
            'was', pr.regular_price,
            -- what the bundle rules take: a quantity when the piece is counted, and the shop's own out-of-stock word beside it
            'stock', case when coalesce(pr.manage_stock, false) then pr.stock_quantity else null end,
            'out', coalesce(pr.stock_status = 'outofstock', false),
            'vendor', pr.vendor_id,
            'rate', coalesce(
              (select vr.rate from public.vendor_rates vr
                where vr.vendor_id = pr.vendor_id and vr.since <= current_date
                order by vr.since desc limit 1),
              v.commission_pct),
            'fee', 0)
          order by (pc ->> 'product')::bigint)
          from jsonb_array_elements(sp.bundle -> 'pieces') as pc
          left join public.products pr on pr.id = (pc ->> 'product')::bigint
          left join public.vendors v on v.id = pr.vendor_id), '[]'::jsonb))
  end
  from public.sf_products sp where sp.product_id = p_product
$$;
comment on function public.shop_kit_of(bigint) is
  'طقم المنتج زي ما البيع محتاجه (SF-037): الخصم والقطع بسعرها ومخزونها ومبتكرها ونسبة إبتكر من الاتفاق (vendor_rates) — واللي مالهوش صف في الاتفاق من العمود commission_pct. مش طقم = null.';
revoke execute on function public.shop_kit_of(bigint) from public, anon, authenticated;
grant execute on function public.shop_kit_of(bigint) to service_role;

