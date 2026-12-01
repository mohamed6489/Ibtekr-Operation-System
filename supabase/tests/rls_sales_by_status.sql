-- Tests for 0193_sales_by_status (Safwat 1 Dec [#9, #10, #11] — dec1-requests phase 2): the sales groups each on its own
-- (completed · refunded · cancelled · failed · in_progress · on_hold · placed), a period group counted on the day the order MOVED
-- to its status (the system's log, else the site's completion / last-modified date), «in progress» and «on hold» = now whatever
-- the day, a cancelled product in «cancelled» on its own day, and accounts_sales_orders for the table «أوردرات الفترة».
-- Depends on 0001 … 0193. One transaction, rolled back; NOTICE 'rls_sales_by_status: ok' only if every case passed.
-- Live-safe: made-up orders (99_193_…) in 2003 (and two open ones), a made-up maker and members; a period group of 2003 holds
-- nothing else, and the «now» groups are checked on the made-up maker's own rows.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000193a01', 'ss-acc.dev@ibtekr.local', '0100193a01'),
  ('00000000-0000-4000-8000-000000193a02', 'ss-acc2.dev@ibtekr.local', '0100193a02'),
  ('00000000-0000-4000-8000-000000193a03', 'ss-none.dev@ibtekr.local', '0100193a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000193a01', 'حسابات بالأوردرات', 'ss-acc.dev@ibtekr.local', '0100193a01', 'ops', 'active', '{"accounts.view":"F","sensitive.commission":"F","orders.view":"F"}'),
  ('00000000-0000-4000-8000-000000193a02', 'حسابات من غير الأوردرات', 'ss-acc2.dev@ibtekr.local', '0100193a02', 'viewer', 'active', '{"accounts.view":"F","orders.view":"N"}'),
  ('00000000-0000-4000-8000-000000193a03', 'من غير حسابات', 'ss-none.dev@ibtekr.local', '0100193a03', 'viewer', 'active', '{"accounts.view":"N"}');

insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000001930a1', 'مبتكر مبيعات تجريبي 0193');
-- A: arrived already completed — the site's completion date (10 Feb) is its day, not the order's (5 Jan)
-- B: completed here (the log, set to 3 Mar below); one of its products was cancelled
-- C: completed in January, refunded in February (the log) — it leaves January's completed
-- D: arrived cancelled — the site's last-modified date (20 Feb)
-- E: arrived failed — the site's last-modified date (9 Jan)
-- F: in progress now (placed in 2001) · G: on hold now (placed in 2001) · H: «قيد الانتظار» (in no group but «placed»)
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at, woo_updated_at, raw) values
  (99193001, '99193001', 'عميل أ', '01000193001', 'مكتمل', 'completed', 1050, '2003-01-05T09:00:00Z', '2003-02-12T09:00:00Z', '{"date_completed_gmt":"2003-02-10T10:00:00","shipping_total":"50.00","discount_total":"20.00","coupon_lines":[{"id":1,"code":"WELCOME","discount":"20.00"}]}'),
  (99193002, '99193002', 'عميل ب', '01000193002', 'جاري التنفيذ', 'processing', 900, '2003-01-06T09:00:00Z', null, null),
  (99193003, '99193003', 'عميل ج', '01000193003', 'جاري التنفيذ', 'processing', 700, '2003-01-07T09:00:00Z', null, null),
  (99193004, '99193004', 'عميل د', '01000193004', 'ملغي', 'cancelled', 300, '2003-01-08T09:00:00Z', '2003-02-20T08:00:00Z', null),
  (99193005, '99193005', 'عميل هـ', '01000193005', 'فشل', 'failed', 250, '2003-01-09T09:00:00Z', '2003-01-09T12:00:00Z', null),
  (99193006, '99193006', 'عميل و', '01000193006', 'قيد الشحن', 'in-shipping', 400, '2001-06-01T09:00:00Z', null, null),
  (99193007, '99193007', 'عميل ز', '01000193007', 'معلّق', 'on-hold', 150, '2001-06-02T09:00:00Z', null, null),
  (99193008, '99193008', 'عميل ح', '01000193008', 'قيد الانتظار', 'pending', 80, '2003-02-01T09:00:00Z', null, null);
insert into public.order_items (id, order_id, name, qty, total, vendor_id, commission_rate, commission_fee, status) values
  (99193101, 99193001, 'منتج أ', 1, 1000, '00000000-0000-4000-8000-0000001930a1', 25, 10, 'تم الشحن للعميل'),
  (99193102, 99193002, 'منتج ب', 1, 800, '00000000-0000-4000-8000-0000001930a1', 20, 0, 'تم الشحن للعميل'),
  (99193103, 99193002, 'منتج ب الملغي', 1, 100, '00000000-0000-4000-8000-0000001930a1', 20, 0, 'ملغي'),
  (99193104, 99193003, 'منتج ج', 1, 700, '00000000-0000-4000-8000-0000001930a1', 10, 0, 'تم الشحن للعميل'),
  (99193105, 99193004, 'منتج د', 1, 300, '00000000-0000-4000-8000-0000001930a1', 10, 0, ''),
  (99193106, 99193005, 'منتج هـ', 1, 250, '00000000-0000-4000-8000-0000001930a1', 10, 0, 'مؤكد'),
  (99193107, 99193006, 'منتج و', 1, 400, '00000000-0000-4000-8000-0000001930a1', 10, 0, 'قيد التنفيذ'),
  (99193108, 99193007, 'منتج ز', 1, 150, '00000000-0000-4000-8000-0000001930a1', 10, 0, 'مؤكد'),
  (99193109, 99193008, 'منتج ح', 1, 80, '00000000-0000-4000-8000-0000001930a1', 10, 0, '');

-- the moves the system logs (order_events by the trigger), each put on its made-up day
update public.orders set status = 'مكتمل', woo_status = 'completed' where id = 99193002;
update public.order_events set at = '2003-03-03T12:00:00Z' where order_id = 99193002 and kind = 'status' and new_value = 'مكتمل';
update public.orders set status = 'مكتمل', woo_status = 'completed' where id = 99193003;
update public.order_events set at = '2003-01-20T12:00:00Z' where order_id = 99193003 and kind = 'status' and new_value = 'مكتمل';
update public.orders set status = 'استرجاع', woo_status = 'refunded' where id = 99193003;
update public.order_events set at = '2003-02-15T12:00:00Z' where order_id = 99193003 and kind = 'status' and new_value = 'استرجاع';

do $$ begin
  if (select count(*) from public.order_events where order_id in (99193002, 99193003) and kind = 'status' and item_id is null) <> 3 then
    raise exception 'case the status log: one row per move (3) failed';
  end if;
  if exists (select 1 from public.order_events where order_id in (99193002, 99193003) and kind = 'status' and source <> 'woo') then
    raise exception 'case a server-side write (no member) is logged as «woo» failed';
  end if;
  -- the base: each order's group, day and where the day came from
  if (select grp || ' ' || changed_on || ' ' || date_src from public.sales_orders_base() where id = 99193001) <> 'completed 2003-02-10 site_completed' then raise exception 'case base A: the site''s completion date failed (%)', (select grp || ' ' || changed_on || ' ' || date_src from public.sales_orders_base() where id = 99193001); end if;
  if (select grp || ' ' || changed_on || ' ' || date_src from public.sales_orders_base() where id = 99193002) <> 'completed 2003-03-03 log' then raise exception 'case base B: the system''s log failed'; end if;
  if (select grp || ' ' || changed_on || ' ' || date_src from public.sales_orders_base() where id = 99193003) <> 'refunded 2003-02-15 log' then raise exception 'case base C: the last move (refunded) failed'; end if;
  if (select grp || ' ' || changed_on || ' ' || date_src from public.sales_orders_base() where id = 99193004) <> 'cancelled 2003-02-20 site_modified' then raise exception 'case base D: the site''s last-modified date failed'; end if;
  if (select grp || ' ' || changed_on || ' ' || date_src from public.sales_orders_base() where id = 99193005) <> 'failed 2003-01-09 site_modified' then raise exception 'case base E failed'; end if;
  if (select grp from public.sales_orders_base() where id = 99193006) <> 'in_progress' or (select grp from public.sales_orders_base() where id = 99193007) <> 'on_hold' or (select grp from public.sales_orders_base() where id = 99193008) is not null then
    raise exception 'case base F / G / H: in progress, on hold, no group failed';
  end if;
  if public.site_gmt('2003-02-10T10:00:00') <> '2003-02-10T10:00:00Z'::timestamptz or public.site_gmt('nope') is not null or public.site_gmt('') is not null or public.site_gmt(null) is not null then
    raise exception 'case site_gmt: a GMT text or null, never an error failed';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000193a01","role":"authenticated"}';
do $$ declare r record; j jsonb; v uuid := '00000000-0000-4000-8000-0000001930a1'; begin
  -- January 2003: nothing completed (A's day is in February, B's in March, C was refunded later); E failed; five orders placed
  if exists (select 1 from public.accounts_sales('2003-01-01', '2003-01-31') where grp in ('completed', 'refunded', 'cancelled')) then
    raise exception 'case January: no completed / refunded / cancelled row (an order refunded later leaves the month it was completed in) failed';
  end if;
  select * into r from public.accounts_sales('2003-01-01', '2003-01-31') where is_total and grp = 'failed';
  if r.orders <> 1 or r.sales <> 250 or r.share <> 25 then raise exception 'case January failed: 1 order, 250, share 25 (got %, %, %) failed', r.orders, r.sales, r.share; end if;
  select * into r from public.accounts_sales('2003-01-01', '2003-01-31') where is_total and grp = 'placed';
  if r.orders <> 5 or r.sales <> 3150 then raise exception 'case January placed: the 5 orders placed in the month, all their products = 3150 (got %, %) failed', r.orders, r.sales; end if;
  -- February: A completed (the site's date), C refunded, D cancelled — each in its own group; H placed
  select * into r from public.accounts_sales('2003-02-01', '2003-02-28') where is_total and grp = 'completed';
  if r.orders <> 1 or r.sales <> 1000 or r.share <> 260 then raise exception 'case February completed: A — 1 order, 1000, share 260 (got %, %, %) failed', r.orders, r.sales, r.share; end if;
  select * into r from public.accounts_sales('2003-02-01', '2003-02-28') where is_total and grp = 'refunded';
  if r.orders <> 1 or r.sales <> 700 or r.share <> 70 then raise exception 'case February refunded: C on its own — 1 order, 700, share 70 (got %, %, %) failed', r.orders, r.sales, r.share; end if;
  select * into r from public.accounts_sales('2003-02-01', '2003-02-28') where is_total and grp = 'cancelled';
  if r.orders <> 1 or r.sales <> 300 or r.share <> 30 then raise exception 'case February cancelled: D on its own — 1 order, 300, share 30 (got %, %, %) failed', r.orders, r.sales, r.share; end if;
  if exists (select 1 from public.accounts_sales('2003-02-01', '2003-02-28') where grp = 'failed') then raise exception 'case February: no failed row failed'; end if;
  select * into r from public.accounts_sales('2003-02-01', '2003-02-28') where is_total and grp = 'placed';
  if r.orders <> 1 or r.sales <> 80 then raise exception 'case February placed: H (waiting for payment) is an order of the period (got %, %) failed', r.orders, r.sales; end if;
  -- March: B completed by the system's log — its kept product only; its cancelled product is «cancelled» on B's day, with no cancelled order
  select * into r from public.accounts_sales('2003-03-01', '2003-03-31') where is_total and grp = 'completed';
  if r.orders <> 1 or r.sales <> 800 or r.share <> 160 then raise exception 'case March completed: B — 1 order, 800 (no cancelled product), share 160 (got %, %, %) failed', r.orders, r.sales, r.share; end if;
  select * into r from public.accounts_sales('2003-03-01', '2003-03-31') where is_total and grp = 'cancelled';
  if r.orders <> 0 or r.sales <> 100 or r.share <> 20 then raise exception 'case March cancelled: no cancelled order, B''s cancelled product 100, share 20 (got %, %, %) failed', r.orders, r.sales, r.share; end if;
  -- the maker's own rows follow his products
  select * into r from public.accounts_sales('2003-03-01', '2003-03-31') where vendor_id = v and grp = 'cancelled' and not is_total;
  if r.orders <> 1 or r.sales <> 100 then raise exception 'case March the maker''s cancelled product (got %, %) failed', r.orders, r.sales; end if;
  -- «in progress» and «on hold» are NOW: the same whatever the period (a day in 1999 holds them too)
  select * into r from public.accounts_sales('1999-01-01', '1999-01-02') where vendor_id = v and grp = 'in_progress' and not is_total;
  if r.orders <> 1 or r.sales <> 400 or r.share <> 40 then raise exception 'case in progress now: F — 1 order, 400, share 40 whatever the period (got %, %, %) failed', r.orders, r.sales, r.share; end if;
  select * into r from public.accounts_sales('1999-01-01', '1999-01-02') where vendor_id = v and grp = 'on_hold' and not is_total;
  if r.orders <> 1 or r.sales <> 150 then raise exception 'case on hold now: G — 1 order, 150 whatever the period (got %, %) failed', r.orders, r.sales; end if;
  if (select min(orders) from public.accounts_sales('1999-01-01', '1999-01-02') where is_total and grp in ('in_progress', 'on_hold')) < 1 then raise exception 'case the «now» totals hold the open orders failed'; end if;
  if exists (select 1 from public.accounts_sales('1999-01-01', '1999-01-02') where vendor_id = v and grp not in ('in_progress', 'on_hold')) then raise exception 'case 1999: the maker has only his «now» rows failed'; end if;
  -- the whole of 2003: one total row a group, nothing twice
  if (select count(*) from public.accounts_sales('2003-01-01', '2003-12-31') where is_total and grp in ('completed', 'refunded', 'cancelled', 'failed', 'placed')) <> 5 then raise exception 'case one total row per period group failed'; end if;
  select * into r from public.accounts_sales('2003-01-01', '2003-12-31') where is_total and grp = 'completed';
  if r.orders <> 2 or r.sales <> 1800 then raise exception 'case 2003 completed: A + B = 2 orders, 1800 (got %, %) failed', r.orders, r.sales; end if;

  -- the orders of a group (the table «أوردرات الفترة»)
  j := public.accounts_sales_orders('2003-02-01', '2003-02-28', 'completed');
  if jsonb_array_length(j) <> 1 or (j -> 0 ->> 'number') <> '99193001' or (j -> 0 ->> 'placed') <> '2003-01-05' or (j -> 0 ->> 'changed') <> '2003-02-10' or (j -> 0 ->> 'src') <> 'site_completed' then
    raise exception 'case orders completed in February: A with its own day and the day it was completed (%) failed', j;
  end if;
  if (j -> 0 ->> 'customer') <> 'عميل أ' or (j -> 0 -> 'makers') <> '["مبتكر مبيعات تجريبي 0193"]'::jsonb or (j -> 0 ->> 'status') <> 'مكتمل' then raise exception 'case A: customer, makers, status failed (%)', j -> 0; end if;
  if (j -> 0 ->> 'total')::numeric <> 1050 or (j -> 0 ->> 'shipping')::numeric <> 50 or (j -> 0 ->> 'discount')::numeric <> 20 or (j -> 0 -> 'coupons') <> '["WELCOME"]'::jsonb then raise exception 'case A: total, shipping, discount, coupons failed (%)', j -> 0; end if;
  if (j -> 0 ->> 'sales')::numeric <> 1000 or (j -> 0 ->> 'share')::numeric <> 260 or (j -> 0 ->> 'makers_share')::numeric <> 740 then raise exception 'case A: the sale 1000, Ibtekr 260, the makers 740 failed (%)', j -> 0; end if;
  if (j -> 0) ? 'customer_phone' or (j -> 0) ? 'phone' or (j -> 0) ? 'address' or j::text like '%0100019300%' then raise exception 'case no phone or address in the rows failed'; end if;
  j := public.accounts_sales_orders('2003-01-01', '2003-01-31', 'placed');
  if jsonb_array_length(j) <> 5 or (j -> 0 ->> 'number') <> '99193005' then raise exception 'case orders placed in January: 5, the newest first (%) failed', jsonb_array_length(j); end if;
  if jsonb_array_length(public.accounts_sales_orders('2003-01-01', '2003-01-31')) <> 5 then raise exception 'case the default group is «placed» failed'; end if;
  j := public.accounts_sales_orders('2003-03-01', '2003-03-31', 'completed');
  if jsonb_array_length(j) <> 1 or (j -> 0 ->> 'sales')::numeric <> 800 or (j -> 0 ->> 'src') <> 'log' then raise exception 'case B: its sale leaves the cancelled product out, the day from the log failed (%)', j; end if;
  if jsonb_array_length(public.accounts_sales_orders('2003-02-01', '2003-02-28', 'refunded')) <> 1 or jsonb_array_length(public.accounts_sales_orders('2003-02-01', '2003-02-28', 'cancelled')) <> 1
     or jsonb_array_length(public.accounts_sales_orders('2003-01-01', '2003-01-31', 'failed')) <> 1 or jsonb_array_length(public.accounts_sales_orders('2003-01-01', '2003-01-31', 'completed')) <> 0 then
    raise exception 'case the orders of refunded / cancelled / failed / nothing completed in January failed';
  end if;
  if not exists (select 1 from jsonb_array_elements(public.accounts_sales_orders('1999-01-01', '1999-01-02', 'in_progress')) e where e ->> 'number' = '99193006')
     or not exists (select 1 from jsonb_array_elements(public.accounts_sales_orders('1999-01-01', '1999-01-02', 'on_hold')) e where e ->> 'number' = '99193007') then
    raise exception 'case the «now» lists hold the open orders whatever the period failed';
  end if;
  begin
    perform public.accounts_sales_orders('2003-01-01', '2003-01-31', 'nope');
    raise exception 'case an unknown group is refused failed';
  exception when sqlstate '22023' then null; end;
  begin
    perform public.accounts_sales_orders('2003-02-01', '2003-01-01', 'placed');
    raise exception 'case a backwards range is refused failed';
  exception when sqlstate '22023' then null; end;
  -- the base is not the API's
  begin
    perform 1 from public.sales_orders_base() limit 1;
    raise exception 'case sales_orders_base is internal failed';
  exception when insufficient_privilege then null; end;
end $$;

-- a member of the accounts who may not see the orders: the rows without the customer's name
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000193a02","role":"authenticated"}';
do $$ declare j jsonb; begin
  j := public.accounts_sales_orders('2003-02-01', '2003-02-28', 'completed');
  if jsonb_array_length(j) <> 1 or (j -> 0 ->> 'customer') is not null or j::text like '%عميل أ%' then raise exception 'case no orders.view: no customer name (%) failed', j -> 0 ->> 'customer'; end if;
  -- … and no agreement rate behind his back (the lines here carry the site's rate, so the share is the same)
  if (j -> 0 ->> 'share')::numeric <> 260 then raise exception 'case the site''s rate on the line is the share for everyone failed'; end if;
end $$;

-- no accounts.view: both refused
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000193a03","role":"authenticated"}';
do $$ begin
  begin
    perform public.accounts_sales('2003-01-01', '2003-01-31');
    raise exception 'case accounts_sales needs accounts.view failed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.accounts_sales_orders('2003-01-01', '2003-01-31', 'placed');
    raise exception 'case accounts_sales_orders needs accounts.view failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- a product cancelled later inside an order that is still open: «cancelled» on the day it was cancelled (the log), out of «in progress»
update public.order_items set status = 'ملغي' where id = 99193107;
update public.order_events set at = '2003-05-05T12:00:00Z' where item_id = 99193107 and kind = 'item_status' and new_value = 'ملغي';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000193a01","role":"authenticated"}';
do $$ declare r record; v uuid := '00000000-0000-4000-8000-0000001930a1'; begin
  select * into r from public.accounts_sales('2003-05-01', '2003-05-31') where vendor_id = v and grp = 'cancelled' and not is_total;
  if r.orders <> 1 or r.sales <> 400 then raise exception 'case a product cancelled in May inside an open order: «cancelled» in May (got %, %) failed', r.orders, r.sales; end if;
  if exists (select 1 from public.accounts_sales('2003-05-01', '2003-05-31') where vendor_id = v and grp = 'in_progress') then raise exception 'case its order has nothing in progress left for the maker failed'; end if;
  if exists (select 1 from public.accounts_sales('2003-04-01', '2003-04-30') where vendor_id = v and grp = 'cancelled') then raise exception 'case not cancelled in April failed'; end if;
end $$;
reset role;

-- a row of the log the sync wrote LATE is no day of a move: the site's own date wins when it is more than 30 days older than
-- the row; a member's press, a pull tagged 'sync', a row inside the window and an order the site deleted at that moment keep
-- the log's day (orders in 2004: placed 5 Jan, the row written on 1 Jul)
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at, woo_updated_at, raw) values
  (99193011, '99193011', 'عميل قديم ١', '01000193011', 'جاري التنفيذ', 'processing', 500, '2004-01-05T09:00:00Z', '2004-01-06T09:00:00Z', null),
  (99193012, '99193012', 'عميل قديم ٢', '01000193012', 'جاري التنفيذ', 'processing', 600, '2004-01-05T09:00:00Z', '2004-01-06T09:00:00Z', null),
  (99193013, '99193013', 'عميل قديم ٣', '01000193013', 'جاري التنفيذ', 'processing', 700, '2004-01-05T09:00:00Z', '2004-01-06T09:00:00Z', null),
  (99193014, '99193014', 'عميل قديم ٤', '01000193014', 'جاري التنفيذ', 'processing', 800, '2004-01-05T09:00:00Z', '2004-06-20T09:00:00Z', null),
  (99193015, '99193015', 'عميل قديم ٥', '01000193015', 'جاري التنفيذ', 'processing', 900, '2004-01-05T09:00:00Z', '2004-01-06T09:00:00Z', '{"date_completed_gmt":"2004-02-02T10:00:00"}'),
  (99193016, '99193016', 'عميل قديم ٦', '01000193016', 'جاري التنفيذ', 'processing', 950, '2004-01-05T09:00:00Z', '2004-01-06T09:00:00Z', null),
  (99193017, '99193017', 'عميل قديم ٧', '01000193017', 'مكتمل', 'completed', 1300, '2004-01-05T09:00:00Z', '2004-03-02T09:00:00Z', '{"date_completed_gmt":"2004-03-01T10:00:00"}');
insert into public.sub_orders (id, order_id, vendor_id, woo_order_id, woo_status, total, raw) values
  (99193901, 99193017, '00000000-0000-4000-8000-0000001930a1', 99193901, 'cancelled', 300, '{"date_modified_gmt":"2004-02-10T08:00:00"}');
insert into public.order_items (id, order_id, sub_order_id, name, qty, total, vendor_id, commission_rate, commission_fee, status) values
  (99193111, 99193011, null, 'قديم ١', 1, 500, '00000000-0000-4000-8000-0000001930a1', 10, 0, ''),
  (99193112, 99193012, null, 'قديم ٢', 1, 600, '00000000-0000-4000-8000-0000001930a1', 10, 0, ''),
  (99193113, 99193013, null, 'قديم ٣', 1, 700, '00000000-0000-4000-8000-0000001930a1', 10, 0, ''),
  (99193114, 99193014, null, 'قديم ٤', 1, 800, '00000000-0000-4000-8000-0000001930a1', 10, 0, ''),
  (99193115, 99193015, null, 'قديم ٥', 1, 900, '00000000-0000-4000-8000-0000001930a1', 10, 0, ''),
  (99193116, 99193016, null, 'قديم ٦', 1, 950, '00000000-0000-4000-8000-0000001930a1', 10, 0, ''),
  (99193117, 99193017, 99193901, 'اتلغى على الموقع من زمان', 1, 300, '00000000-0000-4000-8000-0000001930a1', 10, 0, 'مؤكد'),
  (99193118, 99193017, null, 'اتلغى هنا', 1, 400, '00000000-0000-4000-8000-0000001930a1', 10, 0, 'مؤكد'),
  (99193119, 99193017, null, 'اتباع', 1, 600, '00000000-0000-4000-8000-0000001930a1', 10, 0, 'تم الشحن للعميل');
update public.orders set status = 'ملغي', woo_status = 'cancelled' where id in (99193011, 99193012, 99193013, 99193014, 99193016);
update public.orders set status = 'مكتمل', woo_status = 'completed' where id = 99193015;
update public.order_items set status = 'ملغي' where id in (99193117, 99193118);
-- (the claims of the member above are still set in this transaction, so the trigger named him: these rows are the sync's)
update public.order_events set at = '2004-07-01T12:00:00Z', source = 'woo', actor = null
 where order_id between 99193011 and 99193017 and ((kind = 'status' and item_id is null) or (kind = 'item_status' and item_id in (99193117, 99193118)));
update public.order_events set source = 'user' where order_id = 99193012 and kind = 'status' and item_id is null;
update public.order_events set source = 'sync' where order_id = 99193013 and kind = 'status' and item_id is null;
update public.orders set deleted_at = '2004-07-01T12:00:30Z' where id = 99193016;

do $$ declare got text; begin
  select string_agg(b.id || ' ' || b.grp || ' ' || b.changed_on || ' ' || b.date_src, ' | ' order by b.id) into got
  from public.sales_orders_base() b where b.id between 99193011 and 99193016;
  if got <> '99193011 cancelled 2004-01-06 site_modified | 99193012 cancelled 2004-07-01 log | 99193013 cancelled 2004-07-01 log | '
            || '99193014 cancelled 2004-07-01 log | 99193015 completed 2004-02-02 site_completed | 99193016 cancelled 2004-07-01 log' then
    raise exception 'case a late row of the sync takes the site''s date; a member, a tagged pull, the window and a site delete keep the log (%) failed', got;
  end if;
  if public.sales_log_window() <> interval '30 days' then raise exception 'case the window is 30 days failed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000193a01","role":"authenticated"}';
do $$ declare r record; v uuid := '00000000-0000-4000-8000-0000001930a1'; begin
  -- January 2004: the old order the sync aligned in July is January's cancellation, not July's
  select * into r from public.accounts_sales('2004-01-01', '2004-01-31') where is_total and grp = 'cancelled';
  if r.orders <> 1 or r.sales <> 500 then raise exception 'case January 2004 cancelled: the late-aligned old order only (got %, %) failed', r.orders, r.sales; end if;
  -- July 2004: the member's, the tagged pull's, the one inside the window, the site's delete — and the product cancelled here (no site date)
  select * into r from public.accounts_sales('2004-07-01', '2004-07-31') where is_total and grp = 'cancelled';
  if r.orders <> 4 or r.sales <> 600 + 700 + 800 + 950 + 400 then raise exception 'case July 2004 cancelled: 4 orders + the product cancelled here = 3450 (got %, %) failed', r.orders, r.sales; end if;
  -- February 2004: the order completed on the site, and the product whose sub-order the site cancelled on 10 Feb
  select * into r from public.accounts_sales('2004-02-01', '2004-02-29') where is_total and grp = 'completed';
  if r.orders <> 1 or r.sales <> 900 then raise exception 'case February 2004 completed: by the site''s completion date (got %, %) failed', r.orders, r.sales; end if;
  select * into r from public.accounts_sales('2004-02-01', '2004-02-29') where vendor_id = v and grp = 'cancelled' and not is_total;
  if r.orders <> 1 or r.sales <> 300 then raise exception 'case February 2004: the product of the sub-order the site cancelled long before the row (got %, %) failed', r.orders, r.sales; end if;
  -- March 2004: the completed order keeps its sold product only
  select * into r from public.accounts_sales('2004-03-01', '2004-03-31') where is_total and grp = 'completed';
  if r.orders <> 1 or r.sales <> 600 then raise exception 'case March 2004 completed: 600 — neither cancelled product (got %, %) failed', r.orders, r.sales; end if;
  -- the list says where each day came from, and marks the removed order
  if (select e ->> 'src' from jsonb_array_elements(public.accounts_sales_orders('2004-01-01', '2004-01-31', 'cancelled')) e) <> 'site_modified' then raise exception 'case the list: src of the old order failed'; end if;
  if not exists (select 1 from jsonb_array_elements(public.accounts_sales_orders('2004-07-01', '2004-07-31', 'cancelled')) e where e ->> 'number' = '99193016' and (e ->> 'deleted')::boolean)
     or exists (select 1 from jsonb_array_elements(public.accounts_sales_orders('2004-07-01', '2004-07-31', 'cancelled')) e where e ->> 'number' <> '99193016' and (e ->> 'deleted')::boolean) then
    raise exception 'case the list marks the removed order only failed';
  end if;
  -- «placed» takes every product of the order, the cancelled ones too — the same in the totals and in the list
  select * into r from public.accounts_sales('2004-01-01', '2004-01-31') where is_total and grp = 'placed';
  if r.orders <> 7 or r.sales <> 500 + 600 + 700 + 800 + 900 + 950 + 1300 then raise exception 'case January 2004 placed: 7 orders, every product = 5750 (got %, %) failed', r.orders, r.sales; end if;
  if (select sum((e ->> 'sales')::numeric) from jsonb_array_elements(public.accounts_sales_orders('2004-01-01', '2004-01-31', 'placed')) e) <> 5750 then
    raise exception 'case the list of «placed» sums to the total row failed';
  end if;
end $$;
reset role;

do $$ begin raise notice 'rls_sales_by_status: ok'; end $$;
rollback;
