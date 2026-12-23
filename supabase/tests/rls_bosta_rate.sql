-- Tests for 0284 (Safwat 22 Dec — «نسبة نجاح استلام العميل من بوسطة»): an order keeps the rate it took when it came, the customer holds the
-- latest, the server alone writes them (bosta_rates_put — the first writer of an order wins, the customer follows only an order this
-- very call wrote or the one ask of a customer with none), members read the order's through orders_v and the customers' through
-- cs_customers_bosta() (cs.view) — never a phone. Depends on 0001 … 0284. One transaction, rolled back; NOTICE 'rls_bosta_rate: ok' only
-- if every case passed. Live-safe: made-up members, orders and phones far from the site's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000284a01', 'bosta-rate-cs.dev@ibtekr.local', '0100284a01'),
  ('00000000-0000-4000-8000-000000284a02', 'bosta-rate-nocs.dev@ibtekr.local', '0100284a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000284a01', 'خدمة وأوردرات', 'bosta-rate-cs.dev@ibtekr.local', '0100284a01', 'ops', 'active', '{"cs.view":"F","orders.view":"F"}'),
  ('00000000-0000-4000-8000-000000284a02', 'أوردرات من غير خدمة', 'bosta-rate-nocs.dev@ibtekr.local', '0100284a02', 'ops', 'active', '{"cs.view":"N","orders.view":"F"}');
-- two orders of one customer (the order's trigger makes the customer from the phone), one order of another
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (928401, '928401', 'عميلة النسبة', '01002840001', 'جاري التنفيذ', 'processing', 'cod', 900, 0, now() - interval '2 days'),
  (928402, '928402', 'عميلة النسبة', '01002840001', 'جاري التنفيذ', 'processing', 'cod', 500, 0, now()),
  (928403, '928403', 'عميل تاني', '01002840002', 'جاري التنفيذ', 'processing', 'cod', 300, 0, now());

do $$
declare r jsonb; c1 uuid; c2 uuid;
begin
  select id into c1 from public.cs_customers where phone = '01002840001';
  select id into c2 from public.cs_customers where phone = '01002840002';
  if c1 is null or c2 is null then raise exception 'case the orders made their customers failed'; end if;
  -- a new order waits (at null, no tries)
  if (select bosta_rate_at from public.orders where id = 928401) is not null or (select bosta_rate_tries from public.orders where id = 928401) <> 0 then
    raise exception 'case a new order waits for its rate failed';
  end if;

  -- the first order: 90%, the customer follows (its order was written by this call)
  r := public.bosta_rates_put(
    jsonb_build_array(jsonb_build_object('id', 928401, 'rate', 90, 'state', 'rated', 'trend', null, 'at', now(), 'tries', 1)),
    jsonb_build_array(jsonb_build_object('phone', '01002840001', 'rate', 90, 'state', 'rated', 'trend', null, 'at', now(), 'order_id', 928401)));
  if (r ->> 'orders')::int <> 1 or (r ->> 'customers')::int <> 1 then raise exception 'case the first write failed: %', r; end if;
  if (select bosta_rate from public.cs_customers where id = c1) <> 90 then raise exception 'case the customer takes its order''s rate failed'; end if;

  -- a second run for the same order never writes it again, nor the customer through it (the first writer wins)
  r := public.bosta_rates_put(
    jsonb_build_array(jsonb_build_object('id', 928401, 'rate', 10, 'state', 'rated', 'trend', 'down', 'at', now(), 'tries', 1)),
    jsonb_build_array(jsonb_build_object('phone', '01002840001', 'rate', 10, 'state', 'rated', 'trend', 'down', 'at', now(), 'order_id', 928401)));
  if (r ->> 'orders')::int <> 0 or (r ->> 'customers')::int <> 0 then raise exception 'case a second run writes nothing failed: %', r; end if;
  if (select bosta_rate from public.orders where id = 928401) <> 90 then raise exception 'case the order keeps its rate failed'; end if;

  -- the customer's next order: 60% and the arrow down — the old order keeps 90 («كل أوردر بنسبته»), the customer moves to 60 ↓
  perform public.bosta_rates_put(
    jsonb_build_array(jsonb_build_object('id', 928402, 'rate', 60, 'state', 'rated', 'trend', 'down', 'at', now(), 'tries', 1)),
    jsonb_build_array(jsonb_build_object('phone', '01002840001', 'rate', 60, 'state', 'rated', 'trend', 'down', 'at', now(), 'order_id', 928402)));
  if (select bosta_rate from public.orders where id = 928401) <> 90 or (select bosta_rate_trend from public.orders where id = 928402) is distinct from 'down'
     or (select bosta_rate from public.cs_customers where id = c1) <> 60 or (select bosta_rate_trend from public.cs_customers where id = c1) is distinct from 'down' then
    raise exception 'case each order keeps its rate and the customer the latest failed';
  end if;

  -- a try Bosta did not answer counts and leaves the order waiting
  perform public.bosta_rates_put(jsonb_build_array(jsonb_build_object('id', 928403, 'tries', 2)), '[]'::jsonb);
  if (select bosta_rate_at from public.orders where id = 928403) is not null or (select bosta_rate_tries from public.orders where id = 928403) <> 2 then
    raise exception 'case a failed try counts failed';
  end if;

  -- the one ask of a customer with none (no order id — by the customer's id): written; asked again (by phone): not written over
  perform public.bosta_rates_put('[]'::jsonb, jsonb_build_array(jsonb_build_object('id', c2, 'rate', null, 'state', 'new', 'trend', null, 'at', now(), 'order_id', null)));
  if (select bosta_rate_state from public.cs_customers where id = c2) is distinct from 'new' then raise exception 'case the one ask writes a customer with none failed'; end if;
  r := public.bosta_rates_put('[]'::jsonb, jsonb_build_array(jsonb_build_object('phone', '01002840002', 'rate', 40, 'state', 'rated', 'trend', null, 'at', now(), 'order_id', null)));
  if (r ->> 'customers')::int <> 0 or (select bosta_rate_state from public.cs_customers where id = c2) is distinct from 'new' then
    raise exception 'case a second ask never writes over failed';
  end if;

  -- the shapes the columns take
  begin
    perform public.bosta_rates_put(jsonb_build_array(jsonb_build_object('id', 928403, 'rate', 140, 'state', 'rated', 'at', now(), 'tries', 1)), '[]'::jsonb);
    raise exception 'case a rate above 100 is refused failed';
  exception when check_violation then null;
  end;
  begin
    perform public.bosta_rates_put(jsonb_build_array(jsonb_build_object('id', 928403, 'state', 'good', 'at', now(), 'tries', 1)), '[]'::jsonb);
    raise exception 'case an unknown state is refused failed';
  exception when check_violation then null;
  end;
end $$;

-- a member with orders and cs
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000284a01","role":"authenticated"}';
do $$ begin
  if (select bosta_rate from public.orders_v where id = 928401) <> 90 or (select bosta_rate_state from public.orders_v where id = 928402) is distinct from 'rated'
     or (select bosta_rate_trend from public.orders_v where id = 928402) is distinct from 'down' or (select bosta_rate_at from public.orders_v where id = 928402) is null then
    raise exception 'case a member reads the order''s rate on orders_v failed';
  end if;
  begin
    update public.orders set bosta_rate = 1 where id = 928401;
    raise exception 'case the order''s rate is the server''s failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bosta_rates_put('[]'::jsonb, '[]'::jsonb);
    raise exception 'case bosta_rates_put is the server''s failed';
  exception when insufficient_privilege then null;
  end;
end $$;
-- the customers' latest: two rows here (the rated one and the new one), the rate and the arrow — never a phone
do $$
declare n integer; t text;
begin
  select count(*) into n from public.cs_customers_bosta() b where b.state in ('rated', 'new') and b.at is not null;
  if n < 2 then raise exception 'case cs.view reads the customers'' rates failed (%)', n; end if;
  select b.trend into t from public.cs_customers_bosta() b where b.rate = 60;
  if t is distinct from 'down' then raise exception 'case the customer''s arrow is read failed'; end if;
end $$;

-- a member without cs.view: no customers' rates
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000284a02","role":"authenticated"}';
do $$ begin
  begin
    perform * from public.cs_customers_bosta();
    raise exception 'case cs_customers_bosta needs cs.view failed';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
-- the poke on a plain Postgres (no pg_net / Vault): no error, the order's write goes on
do $$ begin
  perform public.bosta_rate_poke();
  insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at)
  values (928404, '928404', 'عميل رابع', '01002840004', 'جاري التنفيذ', 'processing', 'cod', 100, 0, now());
end $$;

do $$ begin raise notice 'rls_bosta_rate: ok'; end $$;
rollback;
