-- P5 (the owner's review of bdc1276a, the cart's lines): a line of the cart belongs to a variant, not to a position in a list.
-- The design keeps one row for each of its variants, keyed by the variant's own id, with the price the server worked out and signed.
-- A press of «أضف للسلة» writes them in one call under a lock, so two presses at once make one set; a variant that was deleted
-- leaves the cart with its row.

alter table public.designs
  add column if not exists variant_key text,
  add column if not exists price integer,
  add column if not exists cart_at timestamptz;

comment on column public.designs.variant_key is 'the variant this row is (v1, v2 …): the row stays with its variant whatever the order or the count';
comment on column public.designs.price is 'the line''s price in EGP, worked out here from the product and the choices and signed to the store';
comment on column public.designs.cart_at is 'when this row was written for the cart; a row whose variant is gone is dropped on the next press';

create index if not exists designs_variant_group_idx on public.designs (variant_group) where variant_group is not null;

-- The rows of one design's cart, written together and once: the caller names the variants and their documents, the function locks the
-- design's own row, keeps the rows of the variants it was given (updating their documents), and deletes the rows of the variants that
-- are gone. It answers the rows in the design's own order.
create or replace function public.design_cart_rows(p_id uuid, p_hash text, p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d public.designs;
  g uuid;
  one jsonb;
  kept uuid[] := '{}';
  row_id uuid;
  out_rows jsonb := '[]'::jsonb;
begin
  if p_id is null or p_hash is null or p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    return jsonb_build_object('ok', false, 'reason', 'args');
  end if;
  select * into d from public.designs x where x.id = p_id and x.token_hash = p_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if d.locked_at is not null then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  g := coalesce(d.variant_group, d.id);
  for one in select * from jsonb_array_elements(p_rows) loop
    if one->>'key' is null then continue; end if;
    select x.id into row_id from public.designs x
      where x.variant_group = g and x.variant_key = one->>'key' and x.id <> d.id
        and x.order_id is null and x.locked_at is null -- a row that was ordered is the order's: a new press makes a new row
      limit 1;
    if row_id is null then
      -- the row's own token is made by the function and its hash comes with it: a row is opened through its edit link, and the hash
      -- is here so no row exists without one
      insert into public.designs (design_product_id, variation_id, variant_group, variant_key, lang, token_hash, area_id, status,
                                  doc, doc_version, confirmed_version, confirmed_at, price, cart_at, lines)
      values (d.design_product_id, nullif(one->>'variation', '')::bigint, g, one->>'key', d.lang,
              one->>'hash', d.area_id, 'in_cart', one->'doc', 1, 1, now(),
              nullif(one->>'price', '')::integer, now(), '[]'::jsonb)
      returning id into row_id;
    else
      update public.designs x
         set doc = one->'doc', doc_version = x.doc_version + 1, confirmed_version = x.doc_version + 1, confirmed_at = now(),
             price = nullif(one->>'price', '')::integer, cart_at = now(), status = 'in_cart', updated_at = now()
       where x.id = row_id;
    end if;
    kept := kept || row_id;
    out_rows := out_rows || jsonb_build_object('id', row_id, 'key', one->>'key', 'price', nullif(one->>'price', '')::integer);
  end loop;
  -- the variants that are no longer in the design leave the cart: their rows go, unless they are already an order's
  delete from public.designs x -- (only the rows this function made: a design the customer started in the same group is not one)
   where x.variant_group = g and x.id <> d.id and x.variant_key is not null
     and x.order_id is null and x.locked_at is null and not (x.id = any(kept));
  -- the customer's own design stays the source of every row (its document is all the variants at once): it joins the group, and it
  -- carries no variant_key of its own, so it is never mistaken for one of the lines
  update public.designs x set variant_group = g, updated_at = now() where x.id = d.id;
  return jsonb_build_object('ok', true, 'group', g, 'rows', out_rows);
end $$;

revoke execute on function public.design_cart_rows(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.design_cart_rows(uuid, text, jsonb) to service_role;
