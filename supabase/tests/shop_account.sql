\echo 36.2 أوردرات وعناوين صاحب الجلسة

do $$
declare
  v_a text := repeat('a1', 32);
  v_b text := repeat('b2', 32);
  v_id bigint;
  v_list jsonb;
  v_view jsonb;
  v_status text;
begin
  select system_status into v_status from public.status_map order by sort nulls last limit 1;
  -- عميل بتليفون، وجلسة ليه وجلسة لواحد تاني
  perform public.shop_session_new(jsonb_build_object('token_hash', v_a, 'phone', '01012340000'));
  perform public.shop_session_new(jsonb_build_object('token_hash', v_b, 'phone', '01099990000'));
  insert into public.orders (id, number, status, customer_name, customer_phone, customer_state, customer_city,
    customer_address, total, woo_status, placed_at, payment_method, payment_title, origin)
  values (900001, '900001', v_status, 'سلمى محمود', '01012340000', 'EG-01', 'القاهرة', '12 شارع النيل', 1500, 'مكتمل',
    now(), 'cod', 'الدفع عند الاستلام', 'store')
  returning id into v_id;
  insert into public.shop_orders (order_id, key, ask_hash, sums)
  values (v_id, gen_random_uuid(), repeat('c', 64), '{"sums":{"goods":1500,"off":0,"ship":0},"eta":"3 أيام"}');

  v_list := public.shop_my_orders(v_a, 1);
  if jsonb_array_length(v_list) <> 1 then raise exception 'the owner saw % orders', jsonb_array_length(v_list); end if;
  if jsonb_array_length(public.shop_my_orders(v_b, 1)) <> 0 then raise exception 'a stranger saw an order'; end if;
  v_view := public.shop_my_order(v_a, '900001');
  if v_view->>'number' <> '900001' then raise exception 'the owner could not open his order'; end if;
  if public.shop_my_order(v_b, '900001') is not null then raise exception 'a stranger opened the order'; end if;
  if public.shop_my_order(v_a, 'IB-900001') is null then raise exception 'the IB- prefix was not taken off'; end if;
  raise notice 'ok 36.2 · orders belong to the session''s phone, and a stranger sees nothing';
end $$;

\echo 36.2b العناوين: 10 لكل رقم، والأساسي واحد

do $$
declare
  v_a text := repeat('a1', 32);
  v_list jsonb;
  v_first uuid;
  v_i int;
begin
  v_list := public.shop_address_save(v_a, '{"name":"سلمى","street":"12 شارع النيل","state":"EG-01"}');
  if jsonb_array_length(v_list) <> 1 or (v_list->0->>'first')::boolean is not true then
    raise exception 'the first address was not the first one: %', v_list;
  end if;
  v_first := (v_list->0->>'id')::uuid;
  for v_i in 2..10 loop
    v_list := public.shop_address_save(v_a, jsonb_build_object('name', 'بيت ' || v_i, 'street', v_i || ' شارع'));
  end loop;
  if jsonb_array_length(v_list) <> 10 then raise exception 'ten addresses did not fit'; end if;
  begin
    perform public.shop_address_save(v_a, '{"name":"11","street":"11 شارع"}');
    raise exception 'an eleventh address was taken';
  exception when sqlstate '22023' then null;
  end;
  v_list := public.shop_address_drop(v_a, v_first);
  if jsonb_array_length(v_list) <> 9 then raise exception 'the drop did not take one'; end if;
  if (select count(*) from public.shop_addresses a where a.phone = '01012340000' and a.is_first) <> 1 then
    raise exception 'no first address after dropping the first one';
  end if;
  raise notice 'ok 36.2b · ten at most, one first, and the newest takes over when the first goes';
end $$;

\echo 36.3 التتبع

do $$
declare
  v_keys text;
begin
  if public.shop_track('900001', '01012340000') is null then raise exception 'the right pair did not answer'; end if;
  if public.shop_track('900001', '01099990000') is not null then raise exception 'a wrong phone answered'; end if;
  if public.shop_track('999999', '01012340000') is not null then raise exception 'a wrong number answered'; end if;
  if public.shop_track('999999', '01099990000') is not null then raise exception 'two wrongs answered'; end if;
  select string_agg(k, ',' order by k) into v_keys from jsonb_object_keys(public.shop_track('IB-900001', '01012340000')) k;
  if v_keys <> 'eta,ship,status' then raise exception 'the track answer carries more than three keys: %', v_keys; end if;
  raise notice 'ok 36.3 · the number and the phone together, and the answer is status, eta and ship only';
end $$;

\echo 36.5 أوردر عمره 91 يوم

do $$
declare
  v_a text := repeat('a1', 32);
  v_view jsonb;
begin
  insert into public.order_items (id, order_id, product_id, name, qty, total, unit_price, discount, answers, store)
  values (9000000000001, 900001, 105, 'لمبة', 1, 1500, 1500, 0, '[{"q":"لون؟","a":"أحمر"}]'::jsonb,
    '{"pic":"https://example.test/a.jpg","picked":["أحمر"]}'::jsonb);
  update public.orders set placed_at = now() - interval '91 days' where number = '900001';
  v_view := public.shop_my_order(v_a, '900001');
  if v_view is null then raise exception 'a 91-day-old order did not open for its owner'; end if;
  if v_view->>'first' is not null then raise exception 'the name of a 91-day-old order was not masked'; end if;
  if coalesce(v_view->'to'->>'name', '') <> '' or coalesce(v_view->'to'->>'street', '') <> '' then
    raise exception 'the address of a 91-day-old order was not masked: %', v_view->'to';
  end if;
  if coalesce(v_view->'to'->>'phone', '') !~ '•' then raise exception 'the phone of a 91-day-old order was not masked'; end if;
  if (v_view->'lines'->0) ? 'answers' or (v_view->'lines'->0) ? 'pic' then
    raise exception 'a 91-day-old order still carried its answers or its picture';
  end if;
  raise notice 'ok 36.5 · a 91-day-old order opens for its owner with the five fields covered';
end $$;

-- 36.1b: المبالغ بتجمع للإجمالي، لأوردر جديد (صف shop_orders) ولأوردر قديم (مالوش صف)
do $$
declare v_new jsonb; v_old jsonb; v_sums jsonb; v_bad int := 0;
begin
  insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, payment_title,
    payment_method, placed_at, origin)
  values (990100, '990100', 'منى محمد', '01012345099',
    (select system_status from public.status_map order by sort nulls last limit 1), 'processing', 250,
    'الدفع عند الاستلام', 'cod', now() - interval '5 days', 'woo')
  on conflict (id) do nothing;
  insert into public.order_items (id, order_id, name, qty, total)
  values (9901001, 990100, 'سجادة', 1, 200) on conflict (id) do nothing;
  v_old := public.shop_order_view(990100);
  select jsonb_build_object('goods', 200, 'off', 0, 'ship', 50, 'total', 250) into v_sums;
  -- القديم: المنتجات من سطوره، والتوصيل بيكمّل الإجمالي
  if coalesce((v_old->'sums'->>'goods')::numeric, -1) <> 200 then v_bad := v_bad + 1; end if;
  if coalesce((v_old->'sums'->>'total')::numeric, -1) <> 250 then v_bad := v_bad + 1; end if;
  if (v_old->'sums'->>'goods')::numeric - (v_old->'sums'->>'off')::numeric
     + coalesce((v_old->'sums'->>'ship')::numeric, -1) <> (v_old->'sums'->>'total')::numeric then v_bad := v_bad + 1; end if;
  -- الجديد: الأرقام من shop_orders زي ما هي
  select public.shop_order_view(o.id) into v_new from public.orders o
    join public.shop_orders s on s.order_id = o.id order by o.id desc limit 1;
  if v_new is not null then
    if (v_new->'sums'->>'goods')::numeric - (v_new->'sums'->>'off')::numeric
       + coalesce((v_new->'sums'->>'ship')::numeric, -1) <> (v_new->'sums'->>'total')::numeric then v_bad := v_bad + 1; end if;
  end if;
  if v_bad <> 0 then raise exception '36.1b: the parts do not add to the total (% times)', v_bad; end if;
  raise notice 'ok 36.1b · the money adds up: goods − off + ship = total, for an old order and a new one';
end $$;
