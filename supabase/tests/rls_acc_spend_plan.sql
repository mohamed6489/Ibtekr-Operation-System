-- Tests for 0438_acc_spend_plan (AM-004 v2 — «خطة الصرف» ونقطة التعادل).
-- Depends on 0001 … 0438. One transaction, rolled back; NOTICE 'rls_acc_spend_plan: ok' only if every case passed.
-- Live-safe: made-up rows in 2002-11, every check scoped to them.
-- The case the review wrote by hand (v3 #5): 10 orders whose contribution is 2,000, 300 returned / lost / pickup, 3,400 of fixed
-- cost → one order is (2,000 − 300) ÷ 10 = 170, and the break-even is 3,400 ÷ 170 = 20 orders. The plan is built on the average
-- of the complete months before the asked period (v3 #6), so the data sits in 2002-11 and the period asked is 2002-12.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000438a1', 'plan-f.dev@ibtekr.local', '01000043801'),
  ('00000000-0000-4000-8000-0000000438a2', 'plan-p.dev@ibtekr.local', '01000043802');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000438a1', 'خطة كامل', 'plan-f.dev@ibtekr.local', '01000043801', 'ops', 'active',
   '{"accounts.view":"F","accounts.add":"F","accounts.approve":"N","sensitive.commission":"F"}'),
  ('00000000-0000-4000-8000-0000000438a2', 'خطة جزئي', 'plan-p.dev@ibtekr.local', '01000043802', 'ops', 'active',
   '{"accounts.view":"P","accounts.add":"F","accounts.approve":"N","sensitive.commission":"N"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000438b1', 'مبتكر خطة تجريبي 0438');

-- 10 completed orders in 2002-11, each 1,000 with a 20% rate → 200 of share, 2,000 together
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at, payment_method, raw)
select 99438000 + g, (99438000 + g)::text, 'عميل خطة ' || g, '01000438' || lpad(g::text, 3, '0'), 'مكتمل', 'completed', 1000,
       timestamptz '2002-11-05 09:00:00+02', 'cod', '{"shipping_total":0,"discount_total":0}'::jsonb
from generate_series(1, 10) g;
insert into public.order_items (id, order_id, name, qty, total, vendor_id, commission_rate, commission_fee)
select 99438200 + g, 99438000 + g, 'منتج خطة', 1, 1000, '00000000-0000-4000-8000-0000000438b1', 20, 0 from generate_series(1, 10) g;
insert into public.order_events (at, order_id, source, kind, new_value)
select timestamptz '2002-11-06 10:00:00+02', 99438000 + g, 'user', 'status', 'مكتمل' from generate_series(1, 10) g;

-- 3,400 fixed (2,400 salaries + 1,000 ads) and 300 of per-order costs (200 a loss + 100 pickup)
insert into public.acc_expenses (on_date, direction, category, amount, note) values
  ('2002-11-02', 'withdraw', 'المرتبات', 2400, 'plan 0438'),
  ('2002-11-03', 'withdraw', 'الإعلانات', 1000, 'plan 0438');
insert into public.acc_bad_debts (on_date, kind, reason, amount) values ('2002-11-07', 'writeoff', 'فقد المنتج', 200);
insert into public.bosta_pickup_fees (pickup_id, day, amount) values ('plan0438', '2002-11-08', 100);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000438a1","role":"authenticated","aal":"aal2"}';
do $$
declare p jsonb; be jsonb; plan jsonb; tot jsonb;
begin
  p := public.accounts_spend_plan('2002-12-01', '2002-12-31', 30);

  -- the three months the plan is built on, said by their names (v3 #6)
  if p -> 'break_even' ->> 'from' is distinct from '2002-09' or p -> 'break_even' ->> 'to' is distinct from '2002-11' then
    raise exception 'case the months of the plan: %', p -> 'break_even';
  end if;
  if (p -> 'break_even' ->> 'months')::int <> 1 then raise exception 'case one month has rows, the other two are empty: %', p -> 'break_even' ->> 'months'; end if;

  be := p -> 'break_even';
  -- the cover is the fixed lines only (v3 #5): the returned / lost / pickup money is not in it
  if (be ->> 'coverTotal')::numeric <> 3400 then raise exception 'case the cover is 2,400 + 1,000 = 3,400: %', be ->> 'coverTotal'; end if;
  if (be ->> 'perOrderCosts')::numeric <> 300 then raise exception 'case the per-order costs are 200 + 100 = 300: %', be ->> 'perOrderCosts'; end if;

  -- the reviewer's example, exactly: (2,000 − 300) ÷ 10 = 170 an order, and 3,400 ÷ 170 = 20 orders
  if (be -> 'margin' ->> 'perOrder')::numeric <> 170 then raise exception 'case one order is 170: %', be -> 'margin' ->> 'perOrder'; end if;
  if (be ->> 'orders')::numeric <> 20 then raise exception 'case the break-even is 20 orders: %', be ->> 'orders'; end if;
  if (be -> 'margin' ->> 'contribution')::numeric <> 1700 then raise exception 'case the contribution after the per-order costs is 1,700'; end if;
  if (be -> 'margin' ->> 'sales')::numeric <> 10000 then raise exception 'case the sales of the month are 10,000'; end if;
  if (be ->> 'sales')::numeric <> 20000 then raise exception 'case the break-even in money is 3,400 ÷ 0.17 = 20,000: %', be ->> 'sales'; end if;
  if (be ->> 'above')::numeric <> -10000 then raise exception 'case where the month stands against it: %', be ->> 'above'; end if;
  if (be ->> 'profit')::numeric <> -1700 then raise exception 'case the month loses 1,700: %', be ->> 'profit'; end if;

  -- the plan itself: every line off the average of the months with rows, rounded to 10 (v3 #6)
  plan := p -> 'plan';
  if (plan -> 'totals' ->> 'inflowBasis')::numeric <> 2000 then raise exception 'case the inflow it compares with is the share, 2,000'; end if;
  if plan -> 'totals' ->> 'inflowBasisMonths' is distinct from '2002-09 – 2002-11' then raise exception 'case the months of the inflow: %', plan -> 'totals' ->> 'inflowBasisMonths'; end if;
  if not exists (select 1 from jsonb_array_elements(plan -> 'lines') l where l ->> 'key' = 'salaries' and (l ->> 'amount')::numeric = 2400) then
    raise exception 'case the salaries line is 2,400: %', plan -> 'lines';
  end if;
  if not exists (select 1 from jsonb_array_elements(plan -> 'lines') l where l ->> 'key' = 'الإعلانات' and (l ->> 'amount')::numeric = 1000 and l ->> 'rule' = 'avg_months') then
    raise exception 'case the ads line is 1,000 off the average: %', plan -> 'lines';
  end if;
  -- 3,400 fixed + 300 per-order + nothing else, and it does not cover the 2,000 that came in
  tot := plan -> 'totals';
  if (tot ->> 'plannedOutflow')::numeric <> 3700 then raise exception 'case the plan spends 3,700: %', tot ->> 'plannedOutflow'; end if;
  if (tot ->> 'covers')::boolean then raise exception 'case 2,000 does not cover 3,700'; end if;
  if (tot ->> 'cutNeeded')::numeric <> 1700 then raise exception 'case the cut needed is 1,700: %', tot ->> 'cutNeeded'; end if;

  -- the statement of the asked period is there too, empty and not guessed
  if (p -> 'actual' -> 'now' ->> 'orders')::int <> 0 then raise exception 'case the asked period has no orders'; end if;
  if (p -> 'break_even' ->> 'partial')::boolean then raise exception 'case a member who sees the salaries is not partial'; end if;
end $$;

-- ================================================================ a member who may not see the salaries: partial, never a zero cover

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000438a2","role":"authenticated","aal":"aal2"}';
do $$
declare p jsonb;
begin
  p := public.accounts_spend_plan('2002-12-01', '2002-12-31', 30);
  if not (p -> 'break_even' ->> 'partial')::boolean then raise exception 'case the salaries are out of the cover, so it says partial'; end if;
  if (p -> 'break_even' ->> 'coverTotal')::numeric <> 1000 then raise exception 'case the cover without the salaries is 1,000: %', p -> 'break_even' ->> 'coverTotal'; end if;
  if not exists (select 1 from jsonb_array_elements(p -> 'missing') m where m::text like '%المرتبات%') then raise exception 'case the missing list says the salaries are hidden: %', p -> 'missing'; end if;
end $$;

-- ================================================================ who may not read it

set local role anon;
do $$ begin
  begin
    perform public.accounts_spend_plan('2002-12-01', '2002-12-31', 30);
    raise exception 'case anon must not read the plan';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin raise notice 'rls_acc_spend_plan: ok'; end $$;
rollback;
