-- SF-034 · الأوردر: المفتاح والأرقام. بيتشغّل على قاعدة فيها كل الـ migrations.
\echo 34.1 المفتاح ضغطة واحدة

do $$
declare k uuid := '11111111-2222-4333-8444-555555555555'; other uuid := '99999999-8888-4777-8666-555555555555';
begin
  if public.shop_order_of_key(k) is not null then
    raise exception 'a key nobody used came back with an order';
  end if;
  if not public.shop_key_take(k) then
    raise exception 'the first press did not take the key';
  end if;
  if public.shop_key_take(k) then
    raise exception 'the same key was taken twice at the same moment';
  end if;
  if not public.shop_key_take(other) then
    raise exception 'another key could not be taken while the first was held';
  end if;
  if not public.shop_key_free(k) then
    raise exception 'the key was not let go';
  end if;
  if not public.shop_key_take(k) then
    raise exception 'a key that was let go could not be taken again';
  end if;
  update public.shop_key_holds set at = now() - interval '31 seconds' where key = k;
  if not public.shop_key_take(k) then
    raise exception 'a key held for more than thirty seconds was not taken over';
  end if;
  if public.shop_key_free(k) is not true then
    raise exception 'the second let-go did not happen';
  end if;
  if public.shop_order_of_key(null) is not null then
    raise exception 'a null key found an order';
  end if;
  raise notice 'ok 34.1 · one press holds the key, the same key waits, a failed press lets it go, and a stale hold is taken over';
end $$;

\echo 34.2 الأرقام

do $$
declare a jsonb; b jsonb;
begin
  a := public.shop_numbers(2, 3);
  b := public.shop_numbers(0, 1);
  if coalesce((a->>'order')::bigint, -1) < 10000000 then
    raise exception 'the order number is %, below 10,000,000', a->>'order';
  end if;
  if jsonb_array_length(a->'subs') <> 2 or jsonb_array_length(a->'lines') <> 3 then
    raise exception 'asked for 2 subs and 3 lines, got % and %', jsonb_array_length(a->'subs'), jsonb_array_length(a->'lines');
  end if;
  if jsonb_array_length(b->'subs') <> 0 then
    raise exception 'no subs were asked for and % came back', jsonb_array_length(b->'subs');
  end if;
  if coalesce((b->>'order')::bigint, -1) <= (a->>'order')::bigint then
    raise exception 'the second order number is not above the first';
  end if;
  if coalesce((a->'lines'->>2)::bigint, -1) < 1000000000000 then
    raise exception 'the line number is %, below 1,000,000,000,000', a->'lines'->>2;
  end if;
  if has_function_privilege('anon', 'public.shop_numbers(int,int)', 'execute') then
    raise exception 'a visitor can take order numbers';
  end if;
  raise notice 'ok 34.2 · the numbers are reserved before the write, they only go up, and only the server asks for them';
end $$;

\echo 34.16 اللي الزبون بيشوفه
do $$
declare
  v_status text;
  v_hash text := encode(sha256('a-token'::bytea), 'hex');
  v_id bigint := 20000001;
  v_keys text[];
  v_view jsonb;
  v_asked jsonb;
  v_other bigint := 20000002;
begin
  select system_status into v_status from public.status_map order by sort nulls last limit 1;
  insert into public.orders (id, number, customer_name, customer_phone, customer_state, customer_city,
    customer_address, payment_method, payment_title, status, woo_status, deposit, total, placed_at, origin)
  values (v_id, v_id::text, 'سلمى محمود', '01012345678', 'EG-01', 'المعادي', '12 شارع 9 المعادي الجديدة',
    'cod', 'الدفع عند الاستلام', v_status, 'processing', 30, 2650, now(), 'store');
  insert into public.shop_orders (order_id, key, ask_hash, token_hash, sums, lang, source, phone_tag)
  values (v_id, '22222222-3333-4444-8555-666666666666', repeat('a', 64), v_hash,
    '{"sums":{"goods":2500,"off":0,"ship":150},"eta":{"from":"2027-01-10","to":"2027-01-17"}}'::jsonb,
    'ar', 'store', 'tag-1');
  insert into public.order_items (id, order_id, product_id, name, qty, total, unit_price, discount)
  values (2000000000001, v_id, 105, 'لمبة', 2, 2650, 2650, 0);

  if public.shop_thanks(v_id, repeat('b', 64)) is not null then
    raise exception 'a wrong token opened the thanks page';
  end if;
  if public.shop_thanks(v_other, v_hash) is not null then
    raise exception 'another order''s number opened this one';
  end if;
  update public.orders set placed_at = now() - interval '31 days' where id = v_id;
  if public.shop_thanks(v_id, v_hash) is not null then
    raise exception 'an order older than thirty days opened the thanks page';
  end if;
  update public.orders set placed_at = now() where id = v_id;
  if (public.shop_thanks(v_id, v_hash)->>'fresh')::boolean is not true then
    raise exception 'the first thanks was not fresh';
  end if;
  if (public.shop_thanks(v_id, v_hash)->>'fresh')::boolean is not false then
    raise exception 'the second thanks was fresh again';
  end if;

  v_view := public.shop_order_view(v_id);
  select array_agg(k order by k) into v_keys from jsonb_object_keys(v_view) k;
  if v_keys <> array['at', 'deposit', 'eta', 'first', 'lines', 'number', 'parts', 'pay', 'ship', 'status',
                     'sums', 'to'] then
    raise exception 'the view carries keys it should not: %', v_keys;
  end if;
  if v_view->'to'->>'phone' <> '01•••••5678' then
    raise exception 'the phone is not masked: %', v_view->'to'->>'phone';
  end if;
  if position('المعادي الجديدة' in v_view->'to'->>'street') > 0 then
    raise exception 'the street came out whole: %', v_view->'to'->>'street';
  end if;
  if coalesce((v_view->'sums'->>'total')::numeric, -1) <> 2650 then
    raise exception 'the total is not the order''s own: %', v_view->'sums'->>'total';
  end if;
  update public.order_items set removed = true where id = 2000000000001;
  update public.orders set total = 0 where id = v_id;
  if (public.shop_order_view(v_id)->'sums'->>'total')::numeric <> 0 then
    raise exception 'the total did not follow the live rows after a line was removed';
  end if;
  if jsonb_array_length(public.shop_order_view(v_id)->'lines') <> 0 then
    raise exception 'a removed line is still in the view';
  end if;
  delete from public.order_items where order_id = v_id;
  delete from public.shop_orders where order_id = v_id;
  delete from public.orders where id = v_id;
  v_asked := public.shop_thanks(v_id, v_hash);
  if v_asked is not null then
    raise exception 'a deleted order still opened the thanks page';
  end if;
  raise notice 'ok 34.16 · the thanks page answers only its own live order, once fresh, and the view masks and follows the rows';
end $$;

\echo 34.3 ضغطة واحدة، أوردر واحد
do $$
declare
  v_vendor uuid := '33333333-4444-4555-8666-777777777777';
  v_key uuid := '44444444-5555-4666-8777-888888888888';
  v_ask jsonb;
  v_other jsonb;
  v_one jsonb;
  v_two jsonb;
  v_id bigint;
  v_n int;
  v_left int;
  v_failed boolean := false;
  v_back jsonb;
  v_item bigint;
  v_cancel text;
  v_alert_before bigint;
  v_qty jsonb;
  v_off jsonb;
begin
  insert into public.vendors (id, name) values (v_vendor, 'Maker One');
  insert into public.products (id, name, vendor_id, price, status, translation_ids, manage_stock, stock_quantity,
    backorders, stock_status)
  values (9001, 'Chair', v_vendor, 2650, 'publish', '{"ar":9002,"en":9001}'::jsonb, true, 5, 'no', 'instock'),
         (9002, 'كرسي', v_vendor, 2650, 'publish', '{"ar":9002,"en":9001}'::jsonb, true, 5, 'no', 'instock');
  insert into public.shop_coupons (code, kind, amount, uses) values ('TEN', 'cart', 530, 10);

  v_ask := jsonb_build_object(
    'key', v_key, 'ask_hash', repeat('a', 64), 'lang', 'en', 'source', 'store', 'terms', true,
    'phone_tag', 'tag-1', 'token_hash', repeat('c', 64), 'coupons', '["TEN"]'::jsonb,
    'lines', jsonb_build_array(jsonb_build_object('at', 0, 'id', 9001, 'variation', null, 'qty', 2,
      'vendor', v_vendor, 'name', 'Chair', 'sku', 'CH-1', 'unit', 2650, 'sum', 5300, 'off', 0,
      'path', '/product/chair/', 'pic', null, 'picked', '[]'::jsonb, 'store', 'Maker One', 'days', 3,
      'eta', '{"from":"2027-01-10","to":"2027-01-17"}'::jsonb, 'was', null, 'left', 5, 'owner', 'p:9001')),
    'person', jsonb_build_object('name', 'سلمى محمود', 'phone', '01012345678'),
    'to', jsonb_build_object('state', 'EG-01', 'area', 'المعادي', 'areaId', '12', 'street', '12 شارع 9',
      'mark', ''),
    'pay', jsonb_build_object('kind', 'cod'),
    'quote', jsonb_build_object('sums', jsonb_build_object('goods', 5300, 'off', 530, 'ship', 150,
      'total', 4920), 'deposit', 30, 'pay', jsonb_build_object('words', 'الدفع عند الاستلام')));

  v_one := public.shop_place(v_ask);
  v_id := (v_one->>'order')::bigint;
  if v_one ? 'error' then raise exception 'the first press was refused: %', v_one; end if;
  if (select total from public.orders where id = v_id) <> 4920 then
    raise exception 'the order total is not the quote''s';
  end if;
  if (select deposit from public.orders where id = v_id) <> 1476 then
    raise exception 'the deposit is not thirty percent of the total';
  end if;
  if (select origin from public.orders where id = v_id) <> 'store' then
    raise exception 'the order did not say it is the shop''s';
  end if;
  select count(*) into v_n from public.order_items where order_id = v_id;
  if v_n <> 1 then raise exception 'the order has % lines, not one', v_n; end if;
  if (select qty from public.order_items where order_id = v_id) <> 2 then
    raise exception 'the line quantity is not two';
  end if;
  select stock_quantity into v_left from public.products where id = 9001;
  if v_left <> 3 then raise exception 'the english row has % left, not three', v_left; end if;
  select stock_quantity into v_left from public.products where id = 9002;
  if v_left <> 3 then raise exception 'the arabic row has % left, not three', v_left; end if;
  if (select used from public.shop_coupons where code = 'TEN') <> 1 then
    raise exception 'the coupon was not counted once';
  end if;
  if (select count(*) from public.shop_coupon_uses where order_id = v_id::text) <> 1 then
    raise exception 'the coupon use was not written';
  end if;

  v_two := public.shop_place(v_ask);
  -- الضغطة التانية مابتعملش أوردر: بترجع again ومعاها رقم الأوردر اللي موجود، ومن غير order
  if coalesce((v_two->>'again')::boolean, false) is not true then
    raise exception 'the same press did not answer again: %', v_two;
  end if;
  if v_two ? 'order' then
    raise exception 'the same press made a second order: %', v_two;
  end if;
  if (select count(*) from public.orders where customer_phone = '01012345678') <> 1 then
    raise exception 'a repeated press wrote a second order';
  end if;

  v_other := jsonb_set(v_ask, '{ask_hash}', to_jsonb(repeat('b', 64)));
  v_other := jsonb_set(v_other, '{token_hash}', to_jsonb(repeat('d', 64)));
  if (public.shop_place(v_other)->>'error') <> 'twice' then
    raise exception 'the same key with another cart was not refused as twice';
  end if;

  v_other := jsonb_set(jsonb_set(jsonb_set(v_ask, '{key}', to_jsonb('55555555-6666-4777-8888-999999999999'::uuid)),
                       '{lines,0,qty}', '4'::jsonb), '{token_hash}', to_jsonb(repeat('e', 64)));
  begin
    perform public.shop_place(v_other);
  exception when check_violation then v_failed := true;
  end;
  if not v_failed then raise exception 'an order past the last pieces was written'; end if;
  if (select count(*) from public.orders) <> 1 then
    raise exception 'a refused order left a row behind';
  end if;
  raise notice 'ok 34.3 · one press, one order: the key, the stock in both languages, the coupon, and the total';

  select system_status into v_cancel from public.status_map
   where woo_status = 'cancelled' or system_status like 'ملغي%' order by sort nulls last limit 1;
  select id into v_item from public.order_items where order_id = v_id;
  v_back := public.shop_stock_back(v_id, array[v_item]);
  if jsonb_array_length(v_back) <> 1 then raise exception 'the stock did not come back: %', v_back; end if;
  select stock_quantity into v_left from public.products where id = 9001;
  if v_left <> 5 then raise exception 'the english row came back to %, not five', v_left; end if;
  select stock_quantity into v_left from public.products where id = 9002;
  if v_left <> 5 then raise exception 'the arabic row came back to %, not five', v_left; end if;
  if jsonb_array_length(public.shop_stock_back(v_id, array[v_item])) <> 0 then
    raise exception 'the same stock came back twice';
  end if;
  v_back := public.shop_stock_back(v_id, array[v_item], false);
  if jsonb_array_length(v_back) <> 1 then raise exception 'the stock was not taken again: %', v_back; end if;
  select stock_quantity into v_left from public.products where id = 9002;
  if v_left <> 3 then raise exception 'the arabic row has % after the order came back, not three', v_left; end if;
  raise notice 'ok 34.12 · the stock comes back once and is taken again once, in both languages';

  update public.orders set status = v_cancel where id = v_id;
  select stock_quantity into v_left from public.products where id = 9002;
  if v_left <> 5 then raise exception 'cancelling did not bring the stock back: %', v_left; end if;
  if (select used from public.shop_coupons where code = 'TEN') <> 0 then
    raise exception 'cancelling did not give the coupon back';
  end if;
  if (select hub_next from public.orders where id = v_id) <> 'release' then
    raise exception 'cancelling did not ask the hub to release';
  end if;
  update public.orders set status = 'جاري التنفيذ' where id = v_id;
  select stock_quantity into v_left from public.products where id = 9001;
  if v_left <> 3 then raise exception 'coming back did not take the stock again: %', v_left; end if;
  if (select used from public.shop_coupons where code = 'TEN') <> 1 then
    raise exception 'coming back did not take the coupon again';
  end if;
  raise notice 'ok 34.12 · cancelling and coming back move the stock and the coupon once each, and the hub is told';

  v_alert_before := (select count(*) from public.alerts where kind = 'store');
  v_qty := public.shop_line_qty(v_item, 3);
  if coalesce((v_qty->>'qty')::int, -1) <> 3 then raise exception 'the quantity did not change: %', v_qty; end if;
  if (select coalesce(qty_set, qty) from public.order_items where id = v_item) <> 3 then
    raise exception 'qty_set was not written';
  end if;
  if (select total from public.orders where id = v_id) <> 7570 then
    raise exception 'the order total did not follow the line: %', (select total from public.orders where id = v_id);
  end if;
  select stock_quantity into v_left from public.products where id = 9001;
  if v_left <> 2 then raise exception 'the english row has % after the change, not two', v_left; end if;
  if (select (taken->0->>'qty')::int from public.shop_orders where order_id = v_id) <> 3 then
    raise exception 'taken did not follow the quantity';
  end if;
  if (select count(*) from public.alerts where kind = 'store') <> v_alert_before + 1 then
    raise exception 'the maker''s share was not flagged';
  end if;
  raise notice 'ok 35.11 · a line''s quantity moves the order, the stock, taken, and flags the share';

  v_off := public.shop_lines_off(v_id, array[v_item]);
  if jsonb_array_length(v_off->'removed') <> 1 then raise exception 'the line was not removed: %', v_off; end if;
  if (select removed from public.order_items where id = v_item) is not true then
    raise exception 'removed was not written';
  end if;
  if (select dropped_at from public.order_items where id = v_item) is null then
    raise exception 'dropped_at was not written';
  end if;
  if (select total from public.orders where id = v_id) <> 0 then
    raise exception 'the total did not drop with the line: %', (select total from public.orders where id = v_id);
  end if;
  select stock_quantity into v_left from public.products where id = 9001;
  if v_left <> 5 then raise exception 'the stock did not come back: %', v_left; end if;
  if jsonb_array_length(public.shop_lines_off(v_id, array[v_item])->'removed') <> 0 then
    raise exception 'the same line was removed twice';
  end if;
  raise notice 'ok 35.11 · removing a line drops the total, brings the stock back once, and marks the line';
  delete from public.shop_coupon_uses;
  delete from public.order_items;
  delete from public.shop_orders;
  delete from public.orders;
  delete from public.shop_coupons;
  delete from public.products;
  delete from public.vendors;
end $$;
