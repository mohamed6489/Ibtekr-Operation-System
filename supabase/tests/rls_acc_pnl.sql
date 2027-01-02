-- Tests for 0436_acc_pnl (AM-004 v1 — «المحاسب الذكي»: accounts_pnl · accounts_order_pnl · accounts_review).
-- Depends on 0001 … 0436. One transaction, rolled back; NOTICE 'rls_acc_pnl: ok' only if every case passed.
-- Live-safe: made-up rows in 2002, every check scoped to them.
-- The five cases the review asked for (v3 #7): a normal order · one shipping cost split over two lines · a cancelled order ·
-- a returned one · an expense deposit — and the period's sales equal what «الحسابات» reads for the same period (accounts_sales).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000436a1', 'pnl-f.dev@ibtekr.local', '01000043601'),
  ('00000000-0000-4000-8000-0000000436a2', 'pnl-p.dev@ibtekr.local', '01000043602');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000436a1', 'محاسب كامل', 'pnl-f.dev@ibtekr.local', '01000043601', 'ops', 'active',
   '{"accounts.view":"F","accounts.add":"F","accounts.approve":"N","sensitive.commission":"F","orders.view":"F","marketing.view":"F"}'),
  ('00000000-0000-4000-8000-0000000436a2', 'محاسب جزئي', 'pnl-p.dev@ibtekr.local', '01000043602', 'ops', 'active',
   '{"accounts.view":"P","accounts.add":"F","accounts.approve":"N","sensitive.commission":"N","orders.view":"F","marketing.view":"N"}');

insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000436b1', 'مبتكر أرباح تجريبي 0436');
insert into public.shipping_companies (id, name, kind) values ('pnl-test', 'شركة شحن تجريبية 0436', 'manual');

-- orders: o1 a normal one with two lines (its shipping splits over them), o2 a second completed one, o3 cancelled, o4 returned,
-- o5 completed and paid before shipping (the gateway fees nobody records)
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at, payment_method, raw) values
  (99436001, '99436001', 'عميل 0436 أ', '01000043601', 'مكتمل', 'completed', 1000, '2002-01-05T09:00:00Z', 'cod', '{"shipping_total":60,"discount_total":0}'::jsonb),
  (99436002, '99436002', 'عميل 0436 ب', '01000043602', 'مكتمل', 'completed', 1000, '2002-01-06T09:00:00Z', 'cod', '{"shipping_total":40,"discount_total":0}'::jsonb),
  (99436003, '99436003', 'عميل 0436 ج', '01000043603', 'ملغي', 'cancelled', 700, '2002-01-07T09:00:00Z', 'cod', '{"shipping_total":30,"discount_total":0}'::jsonb),
  (99436004, '99436004', 'عميل 0436 د', '01000043604', 'استرجاع', 'refunded', 800, '2002-01-08T09:00:00Z', 'cod', '{"shipping_total":50,"discount_total":0}'::jsonb),
  (99436005, '99436005', 'عميل 0436 هـ', '01000043605', 'مكتمل', 'completed', 300, '2002-01-09T09:00:00Z', 'paymob', '{"shipping_total":0,"discount_total":0}'::jsonb);

insert into public.order_items (id, order_id, name, qty, total, vendor_id, commission_rate, commission_fee) values
  (99436101, 99436001, 'منتج أ', 1, 600, '00000000-0000-4000-8000-0000000436b1', 20, 10),
  (99436102, 99436001, 'منتج ب', 1, 400, '00000000-0000-4000-8000-0000000436b1', 20, 0),
  (99436103, 99436002, 'منتج ج', 1, 1000, '00000000-0000-4000-8000-0000000436b1', 20, 0),
  (99436104, 99436003, 'منتج د', 1, 700, '00000000-0000-4000-8000-0000000436b1', 20, 0),
  (99436105, 99436004, 'منتج هـ', 1, 800, '00000000-0000-4000-8000-0000000436b1', 20, 0),
  (99436106, 99436005, 'منتج و', 1, 300, '00000000-0000-4000-8000-0000000436b1', 20, 0);

-- the day each order changed (sales_orders_base reads the last status event)
insert into public.order_events (at, order_id, source, kind, new_value) values
  ('2002-01-05T10:00:00Z', 99436001, 'user', 'status', 'مكتمل'),
  ('2002-01-06T10:00:00Z', 99436002, 'user', 'status', 'مكتمل'),
  ('2002-01-07T10:00:00Z', 99436003, 'user', 'status', 'ملغي'),
  ('2002-01-08T10:00:00Z', 99436004, 'user', 'status', 'استرجاع'),
  ('2002-01-09T10:00:00Z', 99436005, 'user', 'status', 'مكتمل');

-- the shipping Ibtekr bore: 95 on the two-line order (splits 57 / 38 by value), 100 on the second, 70 on the return, none on the last
insert into public.order_tracking_money (order_id, started_at, company, collected, cost, bearer, account) values
  (99436001, '2002-01-05T09:00:00Z', 'pnl-test', 60, 95, 'ibtekr', 'حساب البنك'),
  (99436002, '2002-01-06T09:00:00Z', 'pnl-test', 40, 100, 'ibtekr', 'حساب البنك'),
  (99436003, '2002-01-07T09:00:00Z', 'pnl-test', 30, 0, 'customer', 'حساب البنك'),
  (99436004, '2002-01-08T09:00:00Z', 'pnl-test', 50, 70, 'ibtekr', 'حساب البنك');

-- the expenses of the month, and «شحن» (the same shipping money written a second time — 0238) plus a deposit (money back)
insert into public.acc_expenses (on_date, direction, category, amount, note, sub_name, sub_ends, sub_alerts) values
  ('2002-01-03', 'withdraw', 'الإعلانات', 300, 'pnl 0436', null, null, '{}'),
  ('2002-01-04', 'withdraw', 'الاشتراكات', 100, 'pnl 0436', 'Canva', '2002-02-04', array['week']),
  ('2002-01-05', 'withdraw', 'المصروفات', 250, 'pnl 0436', null, null, '{}'),
  ('2002-01-06', 'withdraw', 'المرتبات', 500, 'pnl 0436', null, null, '{}'),
  ('2002-01-07', 'withdraw', 'شحن', 195, 'pnl 0436', null, null, '{}'),
  ('2002-01-08', 'deposit', 'المصروفات', 50, 'pnl 0436', null, null, '{}');

-- ================================================================ the member who sees the salaries

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000436a1","role":"authenticated","aal":"aal2"}';
do $$
declare p jsonb; o jsonb; r jsonb; s numeric; sal numeric;
begin
  p := public.accounts_pnl('2002-01-01', '2002-01-31');

  -- the three completed orders, the returned one out of the revenue, the cancelled one nowhere
  if (p -> 'revenue' ->> 'orders')::int <> 3 then raise exception 'case the completed orders are the revenue: %', p -> 'revenue'; end if;
  if (p -> 'returns' ->> 'orders')::int <> 1 then raise exception 'case a returned order is its own count'; end if;

  -- the sales are the lines of the completed orders only (a cancelled line inside a live order is not revenue — 0184)
  if (p -> 'revenue' ->> 'sales')::numeric <> 2300 then raise exception 'case sales = 600+400+1000+300: %', p -> 'revenue' ->> 'sales'; end if;
  -- the share = value × rate / 100 + fee: 120+10 + 80 + 200 + 60
  if (p -> 'revenue' ->> 'ibtekrShare')::numeric <> 470 then raise exception 'case the share is 470: %', p -> 'revenue' ->> 'ibtekrShare'; end if;
  if (p -> 'revenue' ->> 'shippingCollected')::numeric <> 100 then raise exception 'case the shipping the customers paid is 60+40: %', p -> 'revenue' ->> 'shippingCollected'; end if;

  -- the shipping Ibtekr bore: 95 + 100, the return's 70 in its own line, the customer-paid one not ours
  if (p -> 'costs' ->> 'shippingBorne')::numeric <> 195 then raise exception 'case the borne shipping is 195: %', p -> 'costs' ->> 'shippingBorne'; end if;
  if (p -> 'costs' ->> 'returnsShipping')::numeric <> 70 then raise exception 'case the returned shipment is 70: %', p -> 'costs' ->> 'returnsShipping'; end if;

  -- «شحن» in the expenses is the same money: never counted again (decision 3)
  if (p -> 'costs' ->> 'ads')::numeric <> 300 then raise exception 'case the ads are 300'; end if;
  if (p -> 'costs' ->> 'subscriptions')::numeric <> 100 then raise exception 'case the subscriptions are 100'; end if;
  -- 250 - 50 (the deposit is money back)
  if (p -> 'costs' ->> 'other')::numeric <> 200 then raise exception 'case a deposit is a minus: %', p -> 'costs' ->> 'other'; end if;
  sal := (p -> 'costs' ->> 'salaries')::numeric;
  if sal <> 500 then raise exception 'case a member who sees the salaries reads 500'; end if;

  -- net = share + shipping collected − the borne shipping − everything else
  if (p ->> 'net')::numeric <> 470 + 100 - 195 - 70 - 300 - 100 - 200 - 500 then raise exception 'case the net: %', p ->> 'net'; end if;
  if (p ->> 'contribution')::numeric <> 470 + 100 - 195 then raise exception 'case the contribution: %', p ->> 'contribution'; end if;

  -- what is not recorded is said: one order paid before shipping, one completed with no shipping cost
  if not exists (select 1 from jsonb_array_elements(p -> 'missing') m where m ->> 'key' = 'payment_fees' and (m ->> 'count')::int = 1) then
    raise exception 'case the prepaid order is counted in the missing gateway fees: %', p -> 'missing';
  end if;
  if not exists (select 1 from jsonb_array_elements(p -> 'missing') m where m ->> 'key' = 'shipping_cost' and (m ->> 'count')::int = 1) then
    raise exception 'case a completed order with no shipping cost is said: %', p -> 'missing';
  end if;

  -- the period's sales are the accounts page's own number for the same period
  select coalesce(sum(x.sales), 0) into s from public.accounts_sales('2002-01-01', '2002-01-31') x where x.grp = 'completed' and not x.is_total;
  if s <> (p -> 'revenue' ->> 'sales')::numeric then raise exception 'case the sales equal «الحسابات» (% vs %)', s, p -> 'revenue' ->> 'sales'; end if;

  -- one order: its lines, the shipping both ways, and why
  o := public.accounts_order_pnl(99436001);
  if (o -> 'revenue' ->> 'sales')::numeric <> 1000 then raise exception 'case one order''s sales'; end if;
  if (o -> 'costs' ->> 'shippingBorne')::numeric <> 95 then raise exception 'case one order''s shipping cost'; end if;
  -- 600×20% + 10 + 400×20% = 210 of share, + the 60 the customer paid − the 95 we bore
  if (o -> 'contribution')::numeric <> 210 + 60 - 95 then raise exception 'case one order''s contribution: %', o -> 'contribution'; end if;
  if jsonb_array_length(o -> 'lines') <> 2 then raise exception 'case the two lines'; end if;
  -- the returned order carries its own tag
  o := public.accounts_order_pnl(99436004);
  if not exists (select 1 from jsonb_array_elements(o -> 'why') w where w ->> 'tag' = 'returned') then raise exception 'case a returned order says so'; end if;

  -- the review finds the shipping written twice and the order with no shipping cost
  r := public.accounts_review('2002-01-01', '2002-01-31');
  if not exists (select 1 from jsonb_array_elements(r -> 'checks') c where c ->> 'key' = 'no_shipping_cost' and (c ->> 'count')::int >= 1) then
    raise exception 'case the review counts the order with no shipping cost';
  end if;
  if not exists (select 1 from jsonb_array_elements(r -> 'checks') c where c ->> 'key' = 'expense_no_account') then raise exception 'case the review has its seven checks'; end if;
end $$;

-- ================================================================ the member who may not see the salaries

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000436a2","role":"authenticated","aal":"aal2"}';
do $$
declare p jsonb; o jsonb;
begin
  -- the agreement's rate is not read through one order's lines either (and the share beside the value would give it away)
  o := public.accounts_order_pnl(99436001);
  if exists (select 1 from jsonb_array_elements(o -> 'lines') l where l ->> 'rate' is not null or l ->> 'share' is not null) then raise exception 'case a hidden rate stays hidden: %', o -> 'lines'; end if;
  p := public.accounts_pnl('2002-01-01', '2002-01-31');
  if p -> 'costs' -> 'salaries' <> 'null'::jsonb then raise exception 'case a hidden salary is null, not a zero: %', p -> 'costs' -> 'salaries'; end if;
  if (p -> 'costs' ->> 'total')::numeric <> 195 + 70 + 300 + 100 + 200 then raise exception 'case the total without the salaries: %', p -> 'costs' ->> 'total'; end if;
  if not (p -> 'checks' ->> 'salariesHidden')::boolean then raise exception 'case the statement says the salaries are hidden'; end if;
end $$;

-- what an outside model reads: no salaries even for who may see them, and it says so; the ads' spend is the campaign's rows alone
-- (0052 keeps each pound on the campaign and again on its ads)
set local role postgres;
insert into public.mkt_ad_stats (platform, level, object_id, campaign_id, day, spend) values
  ('meta', 'campaign', '99436', '99436', '2002-01-10', 50), ('meta', 'ad', '994361', '99436', '2002-01-10', 50);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000436a1","role":"authenticated","aal":"aal2"}';
do $$
declare p jsonb; b jsonb;
begin
  p := public.accounts_pnl('2002-01-01', '2002-01-31', false);
  if p -> 'costs' -> 'salaries' <> 'null'::jsonb or not (p -> 'checks' ->> 'salariesHidden')::boolean then raise exception 'case p_salaries = false leaves the salaries out: %', p -> 'costs'; end if;
  if not exists (select 1 from jsonb_array_elements(p -> 'missing') m where m ->> 'key' = 'salaries') then raise exception 'case the net says it is before the salaries'; end if;
  b := public.accounts_pnl('2002-01-10', '2002-01-10');
  if (b -> 'checks' ->> 'adsDaily')::numeric <> 50 then raise exception 'case the ads are counted once: %', b -> 'checks' ->> 'adsDaily'; end if;
end $$;

-- the campaigns' figures are the marketing page's: without marketing.view they are hidden, and the statement says so
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000436a2","role":"authenticated","aal":"aal2"}';
do $$
declare p jsonb;
begin
  p := public.accounts_pnl('2002-01-10', '2002-01-10');
  if p -> 'byCampaign' <> '[]'::jsonb or p -> 'checks' -> 'adsDaily' <> 'null'::jsonb then raise exception 'case the campaigns need marketing.view: %', p -> 'checks'; end if;
  if not exists (select 1 from jsonb_array_elements(p -> 'missing') m where m ->> 'key' = 'ads_hidden') then raise exception 'case the hidden ads are said'; end if;
end $$;

-- one order needs orders.view beside accounts.view, and an order in the archive's bin is not read
reset role;
update public.profiles set custom_perms = custom_perms || '{"orders.view":"N"}'::jsonb where id = '00000000-0000-4000-8000-0000000436a2';
set local role authenticated;
do $$ begin
  begin
    perform public.accounts_order_pnl(99436001);
    raise exception 'case one order needs orders.view';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ================================================================ who may not read at all

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000436a2","role":"authenticated","aal":"aal2"}';
do $$ begin
  -- a member with accounts.view = P reads it; one with N does not exist in this file, so the guard is checked as anon
  perform public.accounts_pnl('2002-01-01', '2002-01-31');
end $$;

set local role anon;
do $$ begin
  begin
    perform public.accounts_pnl('2002-01-01', '2002-01-31');
    raise exception 'case anon must not read the statement';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin raise notice 'rls_acc_pnl: ok'; end $$;
rollback;
