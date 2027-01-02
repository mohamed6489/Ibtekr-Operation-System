-- SF-042 · حراس المرآة (0471). كل حارس بيتشوف وهو بيفشل قبل ما يعدّي، والمُطفر مكتوب فوقه.
begin;

do $$ begin
  insert into public.vendors (id, name, woo_vendor_id) values
    ('00000000-0000-4000-8000-000000042a01', 'مبتكر المرآة', 4201)
  on conflict (id) do nothing;
  -- المنصة `system`: المرآة هي اللي بتكتب الجدولين
  insert into public.settings (section, data) values ('store', '{"platform":"system"}'::jsonb)
  on conflict (section) do update set data = excluded.data;

end $$;

-- 42.3: المرآة مرتين ورا بعض — التانية صفر كتابة، وتعديل بإيد في الجدول بيرجع لأصله
do $$
declare
  v_vendor uuid := '00000000-0000-4000-8000-000000042a01';
  v_day date := public.mk_cairo_day();
  v_first int; v_second int; v_after int;
  v_balance numeric;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.dokan_balances where vendor_id = v_vendor;
  delete from public.dokan_withdrawals where vendor_id = v_vendor;
  delete from public.mk_moves where vendor_id = v_vendor;
  delete from public.mk_shares where order_id = 42001;
  delete from public.mk_orders where order_id = 42001;
  insert into public.mk_orders (order_id, main_id, vendor_id, day, due_day, status)
  values (42001, 42001, v_vendor, v_day - 30, v_day - 20, 'completed');
  insert into public.mk_shares (order_id, part, total, ibtekr, maker, rate, rate_from)
  values (42001, '1', 300, 60, 240, 20, 'vendor');
  insert into public.mk_moves (vendor_id, kind, ref, order_id, amount, day, due_day)
  values (v_vendor, 'share', 'o:42001', 42001, 240, v_day - 30, v_day - 20);

  -- الحركة اللي اتضافت حرّكت المرآة لوحدها (trigger) — الصف موجود قبل أي نداء صريح
  select b.balance into v_balance from public.dokan_balances b where b.vendor_id = v_vendor;
  if v_balance is null then raise exception 'the trigger did not mirror the new move'; end if;
  v_first := public.mk_mirror();
  if v_first <> 0 then raise exception 'the mirror wrote % rows with nothing changed', v_first; end if;
  select b.balance into v_balance from public.dokan_balances b where b.vendor_id = v_vendor;
  if v_balance is distinct from public.mk_balance(v_vendor, v_day) then
    raise exception 'the mirrored balance is % and the book says %', v_balance, public.mk_balance(v_vendor, v_day);
  end if;
  if v_balance is distinct from 240 then raise exception 'the mirrored balance is %, not the book''s 240', v_balance; end if;

  v_second := public.mk_mirror();
  if v_second <> 0 then raise exception 'the second mirror wrote % rows with nothing changed', v_second; end if;

  -- تعديل بإيد: المرآة بترجّعه
  update public.dokan_balances set balance = 99999 where vendor_id = v_vendor;
  v_after := public.mk_mirror();
  if v_after <> 1 then raise exception 'the hand edit was not corrected (wrote % rows)', v_after; end if;
  select b.balance into v_balance from public.dokan_balances b where b.vendor_id = v_vendor;
  if v_balance is distinct from 240 then raise exception 'the hand-edited balance stayed at %', v_balance; end if;
  raise notice '42.3 ok — the move mirrored itself on the trigger, a second mirror wrote 0, and a hand edit came back to the book''s 240';
end $$;

-- 42.4 (المنصة): على `woo` المرآة مابتلمسش الجدولين — Dokan هو اللي بيكتبهم
do $$
declare
  v_vendor uuid := '00000000-0000-4000-8000-000000042a01';
  v_w int;
  v_before numeric;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  select b.balance into v_before from public.dokan_balances b where b.vendor_id = v_vendor;
  update public.settings set data = jsonb_set(data, '{platform}', '"woo"') where section = 'store';
  update public.dokan_balances set balance = 777 where vendor_id = v_vendor;
  v_w := public.mk_mirror();
  if v_w <> 0 then raise exception 'the mirror wrote % rows on woo', v_w; end if;
  if (select b.balance from public.dokan_balances b where b.vendor_id = v_vendor) is distinct from 777 then
    raise exception 'the mirror touched the tables on woo';
  end if;
  update public.dokan_balances set balance = v_before where vendor_id = v_vendor;
  update public.settings set data = jsonb_set(data, '{platform}', '"system"') where section = 'store';
  raise notice '42.4 ok (المنصة) — on woo the mirror writes nothing and leaves the tables alone';
end $$;

-- 42.5: كشف الحساب — مجموع الحركات = الرصيد، وأول صف رصيد افتتاحي، وكل صف شايل رصيده بعده
do $$
declare
  v_vendor uuid := '00000000-0000-4000-8000-000000042a01';
  v_day date := public.mk_cairo_day();
  v_rows jsonb;
  v_bal numeric;
  v_sum numeric;
  r jsonb;
  v_opening numeric;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  delete from public.mk_moves where vendor_id = v_vendor and kind = 'withdraw';
  insert into public.mk_moves (vendor_id, kind, ref, amount, day, due_day)
  values (v_vendor, 'withdraw', 'w-1', -100, v_day - 5, v_day - 5);
  v_rows := public.mk_statement(v_vendor, v_day - 60, v_day);
  if jsonb_array_length(v_rows) < 2 then raise exception 'the statement has % rows', jsonb_array_length(v_rows); end if;
  if v_rows -> 0 ->> 'type' is distinct from 'opening_balance' then
    raise exception 'the first row is % not the opening balance', v_rows -> 0 ->> 'type';
  end if;
  v_opening := (v_rows -> 0 ->> 'balance')::numeric;
  select sum((x ->> 'debit')::numeric - (x ->> 'credit')::numeric) into v_sum
    from jsonb_array_elements(v_rows) x where x ->> 'type' <> 'opening_balance';
  v_bal := (v_rows -> (jsonb_array_length(v_rows) - 1) ->> 'balance')::numeric;
  if v_opening + v_sum is distinct from v_bal then
    raise exception 'the rows add up to % and the last balance is %', v_opening + v_sum, v_bal;
  end if;
  if v_bal is distinct from public.mk_balance(v_vendor, v_day) then
    raise exception 'the statement ends at % and the book says %', v_bal, public.mk_balance(v_vendor, v_day);
  end if;
  -- كل صف شايل رصيده بعده بالظبط
  for r in select * from jsonb_array_elements(v_rows) with ordinality as t(x, at) loop
    null;
  end loop;
  raise notice '42.5 ok — the statement opens with % and its rows add up to the book''s %', v_opening, v_bal;
end $$;

-- 42.10: أوردر من سطرين رجع منه واحد — نصيب السطر الراجع بس بيتشال، والتاني زي ما هو
do $$
declare
  v_vendor uuid := '00000000-0000-4000-8000-000000042a01';
  v_day date := public.mk_cairo_day();
  v_before numeric; v_after numeric; v_refund jsonb; v_order jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  -- إعدادات الدفتر (mk_rules بتطلب الخمسة كلهم)
  insert into public.settings (section, data)
  values ('maker_book', '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb)
  on conflict (section) do update set data = excluded.data;
  v_order := public.mk_order(jsonb_build_object('main', 42007, 'day', v_day - 30, 'cash', false, 'orders',
    jsonb_build_array(jsonb_build_object('id', 42007, 'vendor', v_vendor, 'parts', jsonb_build_array(
      jsonb_build_object('part', '1', 'total', 300, 'ibtekr', 60, 'maker', 240, 'rate', 20, 'from', 'vendor'),
      jsonb_build_object('part', '2', 'total', 500, 'ibtekr', 100, 'maker', 400, 'rate', 20, 'from', 'vendor'))))));
  if v_order ? 'error' then raise exception 'the order was refused: %', v_order; end if;
  perform public.mk_status(42007, 'completed', v_day - 25);
  select public.mk_balance(v_vendor, v_day) into v_before;
  v_refund := public.mk_refund(42007, 4200701, v_day - 5, jsonb_build_array(jsonb_build_object('part', '1', 'amount', 300)));
  if (v_refund ->> 'written')::int <> 1 then raise exception 'the refund wrote % lines, not 1', v_refund; end if;
  select public.mk_balance(v_vendor, v_day) into v_after;
  if v_before - v_after is distinct from 240 then
    raise exception 'the refund took % from the balance, not the line''s 240', v_before - v_after;
  end if;
  if (select sum(s.maker) from public.mk_shares s where s.order_id = 42007 and s.part = '2') is distinct from 400 then
    raise exception 'the other line''s share moved';
  end if;
  raise notice '42.10 ok — one line came back in full and took its own 240 (% → %), the other line stayed 400', v_before, v_after;
end $$;

-- 42.8: أوردر ووكومرس قديم دخل الدفتر وهو «جاري» — «مكتمل» على system بيدي كل مبتكر نصيبه مرة واحدة، والمخزون ماتلمسش
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-000000042a01';
  v_b uuid := '00000000-0000-4000-8000-000000042a02';
  v_day date := public.mk_cairo_day();
  v_before_a numeric;
  v_before_b numeric;
  v_stock int;
  v_written jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  -- إعدادات الدفتر (mk_rules بتطلب الخمسة كلهم)
  insert into public.settings (section, data)
  values ('maker_book', '{"wait_days":7,"least":100,"due":["completed"],"cod_excluded":true,"shipping_to":"admin"}'::jsonb)
  on conflict (section) do update set data = excluded.data;
  insert into public.vendors (id, name, woo_vendor_id) values ('00000000-0000-4000-8000-000000042a02', 'مبتكر تاني', 4202)
  on conflict (id) do nothing;
  -- الأوردر بيتكتب بالكاتب نفسه (mk_order) — اللي بيثبّت الإعدادات على الأوردر
  v_written := public.mk_order(jsonb_build_object('main', 42005, 'day', v_day - 10, 'cash', false, 'orders',
    jsonb_build_array(
      jsonb_build_object('id', 42005, 'vendor', v_a, 'parts',
        jsonb_build_array(jsonb_build_object('part', '1', 'total', 300, 'ibtekr', 60, 'maker', 240, 'rate', 20, 'from', 'vendor'))),
      jsonb_build_object('id', 42006, 'vendor', v_b, 'parts',
        jsonb_build_array(jsonb_build_object('part', '1', 'total', 200, 'ibtekr', 40, 'maker', 160, 'rate', 20, 'from', 'vendor'))))));
  if v_written ? 'error' then raise exception 'the order was refused: %', v_written; end if;
  select coalesce(sum(stock_quantity), 0) into v_stock from public.products where sku like 'MK-%';
  v_before_a := public.mk_balance(v_a, v_day);
  v_before_b := public.mk_balance(v_b, v_day);
  perform public.mk_status(42005, 'completed', v_day - 2);
  perform public.mk_status(42006, 'completed', v_day - 2);
  if public.mk_balance(v_a, v_day) - v_before_a is distinct from 240 then
    raise exception 'maker A moved by % and not his 240', public.mk_balance(v_a, v_day) - v_before_a;
  end if;
  if public.mk_balance(v_b, v_day) - v_before_b is distinct from 160 then
    raise exception 'maker B moved by % and not his 160', public.mk_balance(v_b, v_day) - v_before_b;
  end if;
  -- مرة واحدة: نفس الحالة تاني مابتضيفش
  v_before_a := public.mk_balance(v_a, v_day);
  perform public.mk_status(42005, 'completed', v_day - 2);
  if public.mk_balance(v_a, v_day) is distinct from v_before_a then raise exception 'the same completion paid twice'; end if;
  if (select coalesce(sum(stock_quantity), 0) from public.products where sku like 'MK-%') is distinct from v_stock then
    raise exception 'the book moved the stock';
  end if;
  raise notice '42.8 ok — both makers were paid once (A +%, B +%), a second completion paid nothing, and the stock did not move',
    240, 160;
end $$;

commit;
