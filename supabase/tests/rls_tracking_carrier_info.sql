-- Tests for 0286 (decision 40 in the shipping plan — Safwat 22 Dec, the tracking table like Bosta's): the carrier's own info on a
-- shipment (size, package, handling, weight, attempts, promised days, cash, its times) — the server writes it; a member who sees the orders reads it, one
-- who does not reads nothing; no member writes it; the checks hold. Depends on 0001 … 0286. One transaction, rolled back; NOTICE
-- 'rls_tracking_carrier_info: ok' only if every case passed. Live-safe: made-up members and an order id far from the site's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000286a01', 'trk-info-ops.dev@ibtekr.local', '0100286a01'),
  ('00000000-0000-4000-8000-000000286a02', 'trk-info-none.dev@ibtekr.local', '0100286a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000286a01', 'عمليات شحن', 'trk-info-ops.dev@ibtekr.local', '0100286a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F"}'),
  ('00000000-0000-4000-8000-000000286a02', 'من غير أوردرات', 'trk-info-none.dev@ibtekr.local', '0100286a02', 'viewer', 'active', '{"orders.view":"N"}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (928601, '928601', 'عميل بوسطة', '01000286001', 'قيد الشحن', 'processing', 'cod', 2576, 0, now());
-- the system's send writes the tracking (0142 / 0144) → 0236's trigger opens the shipment
update public.orders set bosta_tracking = '7028601', bosta_state = 'Received at warehouse', bosta_delivery = 'dlv928601' where id = 928601;

do $$
declare r record;
begin
  -- the pull writes the carrier's info (service role in the function; the owner here)
  update public.order_tracking set pkg_size = 'SMALL', pkg_type = 'Small', pkg_handling = 'Light', pkg_weight = 1, attempts = 1, promise_at = '2026-12-24T21:59:59Z',
    promise_max_at = '2026-12-26T21:59:59Z', promise_late = false, carrier_cod = 2576, carrier_created_at = '2026-12-20T09:55:12Z',
    carrier_updated_at = '2026-12-22T18:59:00Z', area_city = 'جنوب سيناء', area_zone = 'شرم الشيخ', info_at = now() where order_id = 928601;
  select * into r from public.order_tracking where order_id = 928601;
  if r.pkg_size <> 'SMALL' or r.attempts <> 1 or r.pkg_weight <> 1 or r.pkg_handling <> 'Light' or r.carrier_cod <> 2576 or r.promise_late then raise exception 'case the server writes the info failed: %', row_to_json(r); end if;
  -- the checks
  begin
    update public.order_tracking set attempts = -1 where order_id = 928601;
    raise exception 'case attempts below 0 failed';
  exception when check_violation then null;
  end;
  begin
    update public.order_tracking set pkg_weight = -1 where order_id = 928601;
    raise exception 'case a weight below 0 failed';
  exception when check_violation then null;
  end;
  begin
    update public.order_tracking set pkg_handling = repeat('x', 41) where order_id = 928601;
    raise exception 'case a long handling word failed';
  exception when check_violation then null;
  end;
  begin
    update public.order_tracking set pkg_size = repeat('x', 41) where order_id = 928601;
    raise exception 'case a long size word failed';
  exception when check_violation then null;
  end;
  begin
    update public.order_tracking set area_zone = repeat('ز', 121) where order_id = 928601;
    raise exception 'case a long area failed';
  exception when check_violation then null;
  end;
  begin
    update public.order_tracking set pkg_type = '' where order_id = 928601;
    raise exception 'case an empty package word failed';
  exception when check_violation then null;
  end;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000286a01","role":"authenticated"}';
do $$
declare r record;
begin
  select pkg_size, pkg_type, pkg_handling, pkg_weight, attempts, promise_at, promise_max_at, promise_late, carrier_cod, carrier_created_at, carrier_updated_at, area_city, area_zone, info_at
    into r from public.order_tracking where order_id = 928601;
  if r is null or r.pkg_type <> 'Small' or r.pkg_handling <> 'Light' or r.promise_max_at <> '2026-12-26T21:59:59Z'::timestamptz or r.area_city <> 'جنوب سيناء' then raise exception 'case orders.view reads the info failed'; end if;
  begin
    update public.order_tracking set attempts = 3 where order_id = 928601;
    raise exception 'case a member writes the info failed';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000286a02","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.order_tracking where order_id = 928601;
  if n <> 0 then raise exception 'case no orders.view reads nothing failed (%)', n; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_tracking_carrier_info: ok'; end $$;
rollback;
