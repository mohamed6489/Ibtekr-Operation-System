-- Tests for 0329 («الطرف التالت» — brief-bundles-thirdparty-seller-28-dec.md §2.2): the four shops are read by thirdparty.view, the
-- commission rates by sensitive.commission as well, and every write goes through the RPCs under thirdparty.manage — a member who
-- cannot manage is refused by the server, not only by a hidden button. The «المتجر» column is checked at the table. Depends on 0329.
-- v2 (review H1, rule D13): the four numbers that are money on tp_products (commission_pct, margin_pct, maker_price, price_by)
-- are not readable as columns at all — a member with thirdparty.view and without sensitive.commission gets 42501 — and tp_state /
-- tp_store / tp_products_list hand back null instead of the number, while the admin still sees all of it.
-- One transaction, rolled back; NOTICE 'rls_thirdparty: ok' only if every case passed. Live-safe: made-up members far from the team's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000329a01', 'tp-viewer.dev@ibtekr.local', '0100329a01'),
  ('00000000-0000-4000-8000-000000329a02', 'tp-manager.dev@ibtekr.local', '0100329a02'),
  ('00000000-0000-4000-8000-000000329a03', 'tp-none.dev@ibtekr.local', '0100329a03'),
  ('00000000-0000-4000-8000-000000329a04', 'tp-manager-nocomm.dev@ibtekr.local', '0100329a04'),
  ('00000000-0000-4000-8000-000000329a05', 'tp-admin.dev@ibtekr.local', '0100329a05');
-- the viewer: the third party only; the manager: it and the commission; the third: nothing (role «مشاهد» — «العمليات والشحن» sees the
-- third party since 0329, so the third member cannot be on it)
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000329a01', 'طرف تالت عرض', 'tp-viewer.dev@ibtekr.local', '0100329a01', 'ops', 'active', '{"thirdparty.view":"F","thirdparty.manage":"N"}'),
  ('00000000-0000-4000-8000-000000329a02', 'طرف تالت إدارة', 'tp-manager.dev@ibtekr.local', '0100329a02', 'ops', 'active', '{"thirdparty.view":"F","thirdparty.manage":"F","sensitive.commission":"F"}'),
  ('00000000-0000-4000-8000-000000329a03', 'طرف تالت مفيش', 'tp-none.dev@ibtekr.local', '0100329a03', 'viewer', 'active', '{}'),
  ('00000000-0000-4000-8000-000000329a04', 'طرف تالت إدارة من غير عمولة', 'tp-manager-nocomm.dev@ibtekr.local', '0100329a04', 'ops', 'active', '{"thirdparty.view":"F","thirdparty.manage":"F"}'),
  ('00000000-0000-4000-8000-000000329a05', 'طرف تالت أدمن', 'tp-admin.dev@ibtekr.local', '0100329a05', 'admin', 'active', '{}');

-- a rate the manager will overwrite, and a product of ours to link (tp_products references products)
insert into public.tp_rates (store_id, category_id, pct, since)
  select id, null, 15, '2026-12-01' from public.tp_stores where key = 'amazon';
insert into public.products (id, sku, name, status, lang) values (990329001, 'IBTTP0329', 'منتج طرف تالت 0329', 'publish', 'ar');
insert into public.products (id, sku, name, status, lang) values (990329002, 'IBTTP0329B', 'منتج طرف تالت 0329 ب', 'publish', 'ar');
-- a linked product that already carries its numbers, so the money columns have something to hide
insert into public.tp_products (store_id, product_id, channel_sku, state, price, commission_pct, margin_pct, maker_price)
  select id, 990329002, 'AMZ-0329-B', 'matched', 1500, 18, 20, 900 from public.tp_stores where key = 'amazon';

-- ------------------------------------------------------------------ 1 · no thirdparty.view: nothing at all
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000329a03","role":"authenticated"}';

do $$ begin
  if (select count(*) from public.tp_stores) <> 0 then raise exception 'case a member without the permission reads a shop failed'; end if;
  if (select count(product_id) from public.tp_products) <> 0 then raise exception 'case a member without the permission reads a product failed'; end if;
  begin
    perform public.tp_state();
    raise exception 'case tp_state without the permission failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ------------------------------------------------------------------ 2 · thirdparty.view alone: the shops, not the rates
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000329a01","role":"authenticated"}';

do $$ begin
  if (select count(*) from public.tp_stores) < 4 then raise exception 'case a viewer reads the four shops failed'; end if;
  if (select count(*) from public.tp_rates) <> 0 then raise exception 'case the commission needs sensitive.commission failed'; end if;
  begin
    perform public.tp_rate_set('amazon', null, 20, '2026-12-28');
    raise exception 'case a viewer writes a rate failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.tp_product_link('amazon', 990329001, 'IBT1', null, null, 'manual', null);
    raise exception 'case a viewer links a product failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.tp_status_push('amazon', 1, 'Unshipped');
    raise exception 'case a viewer pushes a status failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.tp_price_set('amazon', 990329002, 1500, 18, 20, 900);
    raise exception 'case a viewer sets a price failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ------------------------------------------------------------------ 2b · H1: the money columns are refused as columns, and the functions hand back null
do $$ begin
  begin
    perform commission_pct from public.tp_products;
    raise exception 'case a viewer reads commission_pct failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform margin_pct from public.tp_products;
    raise exception 'case a viewer reads margin_pct failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform maker_price from public.tp_products;
    raise exception 'case a viewer reads maker_price failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform price_by from public.tp_products;
    raise exception 'case a viewer reads price_by failed';
  exception when insufficient_privilege then null;
  end;
  -- the rest of the row still reads: the product id and the price on the shop
  if (select count(product_id) from public.tp_products where price is not null) < 1 then
    raise exception 'case a viewer reads product_id and price failed';
  end if;
  if exists (select 1 from jsonb_array_elements(public.tp_state() -> 'stores') s where s ->> 'rate' is not null) then
    raise exception 'case tp_state hides the rate failed';
  end if;
  if jsonb_array_length(public.tp_store('amazon') -> 'rates') <> 0 then
    raise exception 'case tp_store hides the rates failed';
  end if;
  if exists (select 1 from jsonb_array_elements(public.tp_products_list('amazon')) x where x ->> 'margin_pct' is not null) then
    raise exception 'case tp_products_list hides the margin failed';
  end if;
end $$;

-- ------------------------------------------------------------------ 2c · H1-5: manage is not enough for a price — the commission is what it is computed from
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000329a04","role":"authenticated"}';

do $$ begin
  begin
    perform public.tp_price_set('amazon', 990329002, 1500, 18, 20, 900);
    raise exception 'case a manager without the commission sets a price failed';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.tp_prices where product_id = 990329002) then
    raise exception 'case a manager without the commission wrote a price row failed';
  end if;
end $$;

-- ------------------------------------------------------------------ 3 · the manager: reads the rates and writes through the RPCs
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000329a02","role":"authenticated"}';

do $$ declare v jsonb; begin
  if (select count(*) from public.tp_rates) < 1 then raise exception 'case the manager reads the rates failed'; end if;
  perform public.tp_rate_set('amazon', null, 18, '2026-12-28');
  if (select pct from public.tp_rates where store_id = (select id from public.tp_stores where key = 'amazon') and category_id is null order by since desc limit 1) <> 18 then
    raise exception 'case the manager writes a rate failed';
  end if;
  perform public.tp_product_link('amazon', 990329001, 'IBT1', 'B0X', null, 'manual', 'كيس');
  if not exists (select 1 from public.tp_products where product_id = 990329001 and channel_sku = 'IBT1') then raise exception 'case the manager links a product failed'; end if;
  perform public.tp_product_unlink('amazon', 990329001);
  if exists (select 1 from public.tp_products where product_id = 990329001) then raise exception 'case the manager unlinks a product failed'; end if;
  -- H1-6: the same store check the other functions have
  begin
    perform public.tp_product_unlink('ebay', 990329002);
    raise exception 'case tp_product_unlink without a known store failed';
  exception when invalid_parameter_value then null;
  end;
  -- H1-5 with the commission in hand: the price goes through and its numbers come back from the function
  v := public.tp_price_set('amazon', 990329002, 1500, 18, 20, 900);
  if v ->> 'commission_pct' <> '18.00' then raise exception 'case the manager sets a price failed'; end if;
  -- and the manager reads the numbers the viewer could not
  if not exists (select 1 from jsonb_array_elements(public.tp_state() -> 'stores') s where s ->> 'key' = 'amazon' and s ->> 'rate' is not null) then
    raise exception 'case the manager reads the rate from tp_state failed';
  end if;
  if jsonb_array_length(public.tp_store('amazon') -> 'rates') < 1 then raise exception 'case the manager reads the rates from tp_store failed'; end if;
  if not exists (select 1 from jsonb_array_elements(public.tp_products_list('amazon')) x where x ->> 'margin_pct' is not null) then
    raise exception 'case the manager reads the margin from tp_products_list failed';
  end if;
end $$;

-- ------------------------------------------------------------------ 3b · the admin sees all of it, from tp_prices and from the functions
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000329a05","role":"authenticated"}';

do $$ begin
  -- the numbers live in tp_prices for whoever has the commission, and the table's own columns stay shut for everyone (D13)
  if (select commission_pct from public.tp_prices where product_id = 990329002 order by at desc limit 1) <> 18 then
    raise exception 'case the admin reads commission_pct failed';
  end if;
  if (select maker_price from public.tp_prices where product_id = 990329002 order by at desc limit 1) <> 900 then
    raise exception 'case the admin reads maker_price failed';
  end if;
  begin
    perform commission_pct from public.tp_products;
    raise exception 'case the admin reads commission_pct off the table failed';
  exception when insufficient_privilege then null;
  end;
  if not exists (select 1 from jsonb_array_elements(public.tp_state() -> 'stores') s where s ->> 'key' = 'amazon' and s ->> 'rate' is not null) then
    raise exception 'case the admin reads the rate from tp_state failed';
  end if;
  if jsonb_array_length(public.tp_store('amazon') -> 'rates') < 1 then raise exception 'case the admin reads the rates from tp_store failed'; end if;
  if not exists (select 1 from jsonb_array_elements(public.tp_products_list('amazon')) x where x ->> 'margin_pct' is not null) then
    raise exception 'case the admin reads the margin from tp_products_list failed';
  end if;
end $$;

-- ------------------------------------------------------------------ 4 · «المتجر» is one of five values, and orders_screen carries it
reset role;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'orders_sold_on_chk') then raise exception 'case the sold_on check is missing failed'; end if;
  if not exists (
    select 1 from pg_proc p where p.proname = 'orders_screen'
      and pg_get_functiondef(p.oid) like '%v.sold_on%'
  ) then raise exception 'case orders_screen names sold_on failed'; end if;
end $$;

do $$ begin raise notice 'rls_thirdparty: ok'; end $$;
rollback;
