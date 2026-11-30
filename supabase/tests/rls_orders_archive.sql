-- Tests for 0182 (the orders archive — docs/superpowers/plans/2026-11-30-orders-archive.md): orders_archive moves only «مكتمل» /
-- «ملغي» / «استرجاع» / «فشل» and moves nothing when one of the list is another status (the answer names it); orders.status = F only;
-- an archived order and its lines are read-only for a member (directly or through an RPC) until taken out; the site's sync reopening
-- it takes it out by itself, a closed status keeps it in; orders_v shows archived_at. One transaction, rolled back; NOTICE
-- 'rls_orders_archive: ok' if every case passed.
begin;
insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000182a01', 'archive-ops.dev@ibtekr.local', '0100182a01'),
  ('00000000-0000-4000-8000-000000182a02', 'archive-view.dev@ibtekr.local', '0100182a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000182a01', 'عمليات الأرشيف', 'archive-ops.dev@ibtekr.local', '0100182a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F","orders.edit":"F"}'),
  ('00000000-0000-4000-8000-000000182a02', 'مشاهد الأرشيف', 'archive-view.dev@ibtekr.local', '0100182a02', 'viewer', 'active', '{"orders.view":"F","orders.status":"P","orders.edit":"F"}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (918201, '918201', 'أ', '01000182001', 'مكتمل', 'completed', 'cod', 100, 0, now()),
  (918202, '918202', 'ب', '01000182002', 'ملغي', 'cancelled', 'cod', 100, 0, now()),
  (918203, '918203', 'ج', '01000182003', 'جاري التنفيذ', 'processing', 'cod', 100, 0, now()),
  (918204, '918204', 'د', '01000182004', 'فشل', 'failed', 'cod', 100, 0, now()),
  (918205, '918205', 'هـ', '01000182005', 'استرجاع', 'refunded', 'cod', 100, 0, now());
insert into public.order_items (id, order_id, name, total) values (918201, 918201, 'سطر أ', 100);

-- the viewer (orders.status P) archives nothing
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000182a02","role":"authenticated"}';
do $$ begin
  begin
    perform public.orders_archive(array[918201]::bigint[], true);
    raise exception 'case orders.status = F only failed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000182a01","role":"authenticated"}';
do $$
declare r jsonb;
begin
  -- decision 3: a processing order in the list → nothing moves, the answer names it with its status
  r := public.orders_archive(array[918201, 918203]::bigint[], true);
  if (r->>'archived')::int <> 0 or jsonb_array_length(r->'blocked') <> 1 or (r->'blocked'->0->>'id')::bigint <> 918203 or r->'blocked'->0->>'status' <> 'جاري التنفيذ' then
    raise exception 'case a status the archive does not take blocks the whole move failed: %', r;
  end if;
  if exists (select 1 from public.orders_v where id = 918201 and archived_at is not null) then
    raise exception 'case nothing moved when one was blocked failed';
  end if;
  -- the four closed statuses go in
  r := public.orders_archive(array[918201, 918202, 918204, 918205]::bigint[], true);
  if (r->>'archived')::int <> 4 then raise exception 'case the closed statuses go in failed: %', r; end if;
  if (select count(*) from public.orders_v where id in (918201, 918202, 918204, 918205) and archived_at is not null) <> 4 then
    raise exception 'case orders_v shows archived_at failed';
  end if;
  -- read-only while archived: the order, its lines, an RPC on it
  begin
    update public.orders set note = 'تعليق' where id = 918201;
    raise exception 'case an archived order is read-only failed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.order_items set comment = 'تعليق' where id = 918201;
    raise exception 'case an archived order''s lines are read-only failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.order_delete(918202, 'مكرر');
    raise exception 'case an RPC is refused on an archived order failed';
  exception when insufficient_privilege then null;
  end;
  -- out again: the order is the team's to change
  r := public.orders_archive(array[918201]::bigint[], false);
  if (r->>'restored')::int <> 1 then raise exception 'case taken out of the archive failed: %', r; end if;
  update public.orders set note = 'تعليق' where id = 918201;
end $$;
reset role;

-- the site's sync (the service key, no member): reopened → out by itself; another closed status → stays in
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ begin
  update public.orders set status = 'جاري التنفيذ', woo_status = 'processing' where id = 918202;
  if (select archived_at from public.orders where id = 918202) is not null then
    raise exception 'case the site reopening an order takes it out failed';
  end if;
  update public.orders set status = 'استرجاع', woo_status = 'refunded' where id = 918204;
  if (select archived_at from public.orders where id = 918204) is null then
    raise exception 'case a closed status keeps the order in the archive failed';
  end if;
  if (select archived_by from public.orders where id = 918205) <> '00000000-0000-4000-8000-000000182a01' then
    raise exception 'case archived_by is the member failed';
  end if;
  if (select note from public.orders where id = 918201) <> 'تعليق' then
    raise exception 'case the order taken out is writable again failed';
  end if;
  raise notice 'rls_orders_archive: ok';
end $$;
rollback;
