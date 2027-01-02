-- 0393: the answers an order carries come back with the field's own label in both languages, and with the value untouched.
do $$
declare
  v_vendor uuid := '77777777-8888-4999-8aaa-bbbbbbbbbbbb';
  v_order bigint := 9909602;
  v_view jsonb;
  v_answers jsonb;
  v_status text;
begin
  select system_status into v_status from public.status_map order by sort nulls last limit 1;
  insert into public.vendors (id, name) values (v_vendor, 'Maker Labels') on conflict (id) do nothing;
  insert into public.products (id, name, vendor_id, price, status, translation_ids)
    values (9601, 'سجادة', v_vendor, 2650, 'publish', '{"ar":9601,"en":9601}'::jsonb) on conflict (id) do nothing;
  insert into public.shop_fields (id, kind, is_on, products, label_en, label_ar, required)
    values ('size', 'size', true, array[9601], 'Your size', 'مقاسك', false)
    on conflict (id) do update set label_en = 'Your size', label_ar = 'مقاسك', products = array[9601];
  insert into public.orders (id, number, customer_name, customer_phone, customer_state, customer_city,
    customer_address, payment_method, payment_title, status, woo_status, deposit, total, placed_at, origin)
    values (v_order, '1096002', 'سلمى محمود', '01012345678', 'EG-01', 'المعادي', '12 شارع 9 المعادي الجديدة',
      'cod', 'الدفع عند الاستلام', v_status, 'processing', 30, 2650, now(), 'store')
    on conflict (id) do nothing;
  insert into public.order_items (id, order_id, name, qty, total, product_id,
    answers)
    values (9909603, v_order, 'سجادة', 1, 2650, 9601,
      '[{"field":"size","value":{"length":1200,"width":200}},{"field":"note","value":"على الشمال"}]'::jsonb)
    on conflict (id) do update set answers = excluded.answers;

  v_view := public.shop_order_view(v_order);
  v_answers := v_view->'lines'->0->'answers';
  if jsonb_array_length(v_answers) <> 2 then raise exception '0393: the answers did not come back whole'; end if;
  if v_answers->0->>'field' <> 'size' then raise exception '0393: the order of the answers changed'; end if;
  if v_answers->0->'label'->>'ar' <> 'مقاسك' or v_answers->0->'label'->>'en' <> 'Your size' then
    raise exception '0393: the label is not the field''s own in both languages: %', v_answers->0->'label';
  end if;
  if (v_answers->0->'value'->>'length')::int <> 1200 then raise exception '0393: the value changed'; end if;
  -- a field the shop no longer has still says something a page can draw
  if v_answers->1->'label'->>'en' <> 'note' then raise exception '0393: a missing label is not the field name'; end if;
  raise notice 'ok 0393 · each answer carries its field''s two labels, and a field with no row falls back to its name';
end $$;

-- 0463: the order's photos for its own thanks page — the token's hash, and an order younger than thirty days.
do $$
declare
  v_order bigint := 9909602;
  v_hash text := repeat('f', 64);
  v_upload uuid;
  v_rows jsonb;
begin
  update public.shop_orders set token_hash = v_hash where order_id = v_order;
  insert into public.shop_uploads (token_hash, path, product_id, field, mime, bytes, state, tag, order_id, made_at)
    values (repeat('e', 64), 'new/thanks.png', 9601, 'photo', 'image/png', 100, 'ready', 'device:x', v_order, now())
    on conflict (token_hash) do update set order_id = v_order, state = 'ready'
    returning id into v_upload;
  v_rows := public.shop_photos_thanks(v_order, v_hash);
  if jsonb_array_length(v_rows) <> 1 then raise exception '0463: the photo did not come back for its own order'; end if;
  if v_rows->0->>'id' <> v_upload::text then raise exception '0463: a different photo came back'; end if;
  if public.shop_photos_thanks(v_order, repeat('0', 64)) is not null then
    raise exception '0463: a wrong hash still answered';
  end if;
  if public.shop_photos_thanks(v_order + 1, v_hash) is not null then
    raise exception '0463: another order answered with this hash';
  end if;
  raise notice 'ok 0463 · an order''s photos answer to its own hash and nothing else';
end $$;

-- 0463: the same photos by session, and only for the number the session belongs to.
do $$
declare
  v_order bigint := 9909602;
  v_phone text := '01012345678';
  v_hash text := repeat('c', 64);
  v_rows jsonb;
begin
  delete from public.shop_sessions where phone = public.norm_phone(v_phone);
  insert into public.shop_sessions (token_hash, phone, ends_at)
    values (v_hash, public.norm_phone(v_phone), now() + interval '30 days');
  v_rows := public.shop_photos_mine(v_hash, '1096002');
  if jsonb_array_length(v_rows) <> 1 then raise exception '0463: the session did not get its own order''s photo'; end if;
  if public.shop_photos_mine(repeat('d', 64), '1096002') is not null then
    raise exception '0463: a session that is nobody still answered';
  end if;
  if public.shop_photos_mine(v_hash, '1099999') is not null then
    raise exception '0463: another order answered to this session';
  end if;
  raise notice 'ok 0394b · an account reads its own order''s photos, and nothing else';
end $$;
