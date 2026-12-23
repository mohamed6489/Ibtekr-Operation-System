-- Tests for 0236 (the shipping plan task 1 — Safwat 7 Dec): a Bosta tracking number reaching an order opens its tracking row with the
-- stage from Bosta's word (bosta_stage_of), once; a finished stage marks it finished; the row and its events are read with orders.view
-- and written by the server only (a member can neither insert nor update); the hook token is the server's (no member can read it or
-- try one); the two tables are in data_wipe_map «orders». Depends on 0001 … 0236. One transaction, rolled back; NOTICE
-- 'rls_order_tracking: ok' only if every case passed. Live-safe: a made-up member and orders with ids far from the site's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000236a01', 'track-ops.dev@ibtekr.local', '0100236a01'),
  ('00000000-0000-4000-8000-000000236a02', 'track-none.dev@ibtekr.local', '0100236a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000236a01', 'عمليات تتبع', 'track-ops.dev@ibtekr.local', '0100236a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F"}'),
  ('00000000-0000-4000-8000-000000236a02', 'من غير أوردرات', 'track-none.dev@ibtekr.local', '0100236a02', 'viewer', 'active', '{"orders.view":"N"}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (923601, '923601', 'عميل تتبع', '01000236001', 'جاري التنفيذ', 'processing', 'cod', 800, 0, now()),
  (923602, '923602', 'عميل اتسلّم', '01000236002', 'قيد الشحن', 'processing', 'cod', 500, 0, now()),
  (923603, '923603', 'عميل من غير بوسطة', '01000236003', 'جاري التنفيذ', 'processing', 'cod', 300, 0, now());
-- the system's send writes the tracking after the insert (0142 / 0144)
update public.orders set bosta_tracking = '7023601', bosta_state = 'Pickup requested', bosta_delivery = 'dlv923601' where id = 923601;
update public.orders set bosta_tracking = '7023602', bosta_state = 'Delivered', bosta_delivery = 'dlv923602' where id = 923602;

do $$
declare r record; n int;
begin
  select * into r from public.order_tracking where order_id = 923601;
  if r is null or r.company <> 'bosta' or r.stage <> 'waiting' or r.delivery_id <> 'dlv923601' or r.finished_at is not null then raise exception 'case open row (waiting) failed: %', row_to_json(r); end if;
  select * into r from public.order_tracking where order_id = 923602;
  if r.stage <> 'delivered' or r.finished_at is null then raise exception 'case a delivered shipment is finished failed'; end if;
  if exists (select 1 from public.order_tracking where order_id = 923603) then raise exception 'case no tracking = no row failed'; end if;
  -- the same number again → no second row, one event each
  update public.orders set bosta_state = 'Pickup requested' where id = 923601;
  select count(*) into n from public.order_tracking_events where order_id = 923601;
  if n <> 1 then raise exception 'case one event a number failed (%)', n; end if;
  -- the word map (the page's copy is compared in tests/functions/bosta.test.mjs)
  if public.bosta_stage_of('Out for delivery') <> 'out' or public.bosta_stage_of(' RETURNED TO BUSINESS ') <> 'returned' or public.bosta_stage_of('nope') is not null then raise exception 'case bosta_stage_of failed'; end if;
  -- 0293 (decision 42): Bosta's «Picked up» (state 41) is the courier carrying it to the customer; «Picked up from business» is the pickup from us
  if public.bosta_stage_of('Picked up') <> 'out' or public.bosta_stage_of(' picked up from business ') <> 'picked' then raise exception 'case picked up = out failed'; end if;
  -- 0293: the delivery's type, a short word or nothing
  update public.order_tracking set carrier_type = 'Return to Origin' where order_id = 923601;
  begin
    update public.order_tracking set carrier_type = repeat('x', 41) where order_id = 923601;
    raise exception 'case carrier_type length failed';
  exception when check_violation then null;
  end;
  if (select count(*) from public.data_wipe_map() where section = 'orders' and tbl in ('order_tracking', 'order_tracking_events')) <> 2 then raise exception 'case wipe map failed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000236a01","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.order_tracking where order_id in (923601, 923602);
  if n <> 2 then raise exception 'case orders.view reads the rows failed (%)', n; end if;
  select count(*) into n from public.order_tracking_events where order_id in (923601, 923602);
  if n <> 2 then raise exception 'case orders.view reads the events failed (%)', n; end if;
  begin
    update public.order_tracking set stage = 'delivered' where order_id = 923601;
    raise exception 'case a member writes the row failed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.order_tracking (order_id, company) values (923603, 'uber');
    raise exception 'case a member inserts a row failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bosta_hook_token();
    raise exception 'case the token is the server''s failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bosta_hook_matches(repeat('a', 64));
    raise exception 'case a member tries a token failed';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000236a02","role":"authenticated"}';
do $$
begin
  if exists (select 1 from public.order_tracking where order_id in (923601, 923602)) then raise exception 'case orders.view N sees nothing failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_order_tracking: ok'; end $$;
rollback;
