-- Tests for 0184_sales_cancelled_lines (Safwat 30 Nov): accounts_sales counts a product whose status is «ملغي» in «cancelled»
-- whatever its order's status — a maker's rows by his lines, the total rows' sales by the lines and their orders by the order's
-- own status. Depends on 0001 … 0193 (0193 — the groups by the day the order moved to its status; these orders have no log and
-- no site date, so their day is the order's own, and «in progress» is NOW whatever the period — checked on the maker's rows).
-- One transaction, rolled back; NOTICE 'rls_sales_cancelled_lines: ok' only if every case passed. Live-safe: made-up orders
-- (99_184_…) in 2002, a made-up maker and member; nothing else is read or written.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000184a01', 'sc-acc.dev@ibtekr.local', '0100184a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000184a01', 'حسابات المبيعات', 'sc-acc.dev@ibtekr.local', '0100184a01', 'ops', 'active', '{"accounts.view":"F","sensitive.commission":"F"}');

insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000001840a1', 'مبتكر مبيعات تجريبي 0184');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at) values
  (99184001, '99184001', 'عميل تجريبي', '01000184001', 'مكتمل', 'completed', 1400, '2002-01-10T09:00:00Z'),
  (99184002, '99184002', 'عميل تجريبي', '01000184002', 'قيد الشحن', 'in-shipping', 800, '2002-01-11T09:00:00Z'),
  (99184003, '99184003', 'عميل تجريبي', '01000184003', 'ملغي', 'cancelled', 300, '2002-01-12T09:00:00Z');
insert into public.order_items (id, order_id, name, qty, total, vendor_id, commission_rate, commission_fee, status) values
  (99184101, 99184001, 'اتباع', 1, 1000, '00000000-0000-4000-8000-0000001840a1', 25, 10, 'تم الشحن للعميل'),
  (99184102, 99184001, 'اتلغى', 1, 400, '00000000-0000-4000-8000-0000001840a1', 25, 0, 'ملغي'),
  (99184103, 99184002, 'اتلغى', 1, 600, '00000000-0000-4000-8000-0000001840a1', 10, 0, 'ملغي'),
  (99184104, 99184002, 'ماشي', 1, 200, '00000000-0000-4000-8000-0000001840a1', 10, 0, 'قيد التنفيذ'),
  (99184105, 99184003, 'أوردر ملغي', 1, 300, '00000000-0000-4000-8000-0000001840a1', 10, 0, '');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000184a01","role":"authenticated"}';
do $$ declare r record; begin
  -- the maker: the completed order's sale is its kept product only; his cancelled products go to «cancelled» with the cancelled order
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where vendor_id = '00000000-0000-4000-8000-0000001840a1' and grp = 'completed' and not is_total;
  if r.orders <> 1 or r.sales <> 1000 or r.share <> 260 then
    raise exception 'case maker completed: 1 order, 1000, share 260 — no cancelled product (got %, %, %) failed', r.orders, r.sales, r.share;
  end if;
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where vendor_id = '00000000-0000-4000-8000-0000001840a1' and grp = 'in_progress' and not is_total;
  if r.orders <> 1 or r.sales <> 200 or r.share <> 20 then
    raise exception 'case maker in progress: 1 order, 200, share 20 (got %, %, %) failed', r.orders, r.sales, r.share;
  end if;
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where vendor_id = '00000000-0000-4000-8000-0000001840a1' and grp = 'cancelled' and not is_total;
  if r.orders <> 3 or r.sales <> 1300 or r.share <> 190 then
    raise exception 'case maker cancelled: his 3 orders with a cancelled product, 400 + 600 + 300 = 1300, share 100 + 60 + 30 = 190 (got %, %, %) failed', r.orders, r.sales, r.share;
  end if;
  -- the totals: the orders by their own status, the money by the products
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where is_total and grp = 'completed';
  if r.orders <> 1 or r.sales <> 1000 then raise exception 'case total completed: 1 order, 1000 (got %, %) failed', r.orders, r.sales; end if;
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where is_total and grp = 'in_progress';
  if r.orders < 1 or r.sales < 200 then raise exception 'case total in progress (now, whatever the period): holds the open order, 200 at least (got %, %) failed', r.orders, r.sales; end if;
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where is_total and grp = 'cancelled';
  if r.orders <> 1 or r.sales <> 1300 or r.share <> 190 then
    raise exception 'case total cancelled: 1 cancelled order, 1300 of cancelled products, share 190 (got %, %, %) failed', r.orders, r.sales, r.share;
  end if;
  if (select count(*) from public.accounts_sales('2002-01-01', '2002-01-31') where is_total and grp in ('completed', 'cancelled', 'refunded', 'failed', 'placed')) <> 3
     or (select count(*) from public.accounts_sales('2002-01-01', '2002-01-31') where is_total) <> (select count(distinct grp) from public.accounts_sales('2002-01-01', '2002-01-31') where is_total) then
    raise exception 'case one total row per group (completed, cancelled and the orders of the period — nothing refunded or failed) failed';
  end if;
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where is_total and grp = 'placed';
  if r.orders <> 3 or r.sales <> 2500 then raise exception 'case total placed: the 3 orders of the period, all their products 2500 (got %, %) failed', r.orders, r.sales; end if;
end $$;
reset role;

-- a completed order whose every product was cancelled is still one completed order, with nothing sold
update public.order_items set status = 'ملغي' where id = 99184101;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000184a01","role":"authenticated"}';
do $$ declare r record; begin
  select * into r from public.accounts_sales('2002-01-01', '2002-01-31') where is_total and grp = 'completed';
  if r.orders <> 1 or r.sales <> 0 or r.share <> 0 then
    raise exception 'case a completed order of cancelled products: 1 order, 0 sold (got %, %, %) failed', r.orders, r.sales, r.share;
  end if;
  if exists (select 1 from public.accounts_sales('2002-01-01', '2002-01-31') where vendor_id = '00000000-0000-4000-8000-0000001840a1' and grp = 'completed') then
    raise exception 'case the maker has no completed sale left failed';
  end if;
end $$;
reset role;

do $$ begin raise notice 'rls_sales_cancelled_lines: ok'; end $$;
rollback;
