-- Tests for 0183_notify_manual (Safwat 30 Nov): «تاريخ تبليغ المبتكر» (order_items.expected_at) is only what a member writes — the
-- order's confirmation no longer fills it (0103 stopped): confirming, moving the confirmation date and a line reaching a confirmed
-- order leave it as it is; a date written by hand stays and is still recorded. Depends on 0001 … 0183.
-- One transaction, rolled back; NOTICE 'rls_notify_manual: ok' only if every case passed. Live-safe: made-up orders (99_183_…),
-- a made-up member; nothing else is read or written.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000183a01', 'nm-ops.dev@ibtekr.local', '0100183a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000183a01', 'عمليات التبليغ', 'nm-ops.dev@ibtekr.local', '0100183a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F","orders.edit":"F"}');

insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at) values
  (99183001, '99183001', 'عميل التبليغ', '01000183001', 'جاري التنفيذ', 'processing', 900, '2026-11-10T10:00:00Z'),
  (99183002, '99183002', 'عميل تاني', '01000183002', 'جاري التنفيذ', 'processing', 300, '2026-11-10T10:00:00Z');
insert into public.order_items (id, order_id, name, qty, total, removed, pulled, status, expected_at) values
  (99183101, 99183001, 'من غير تاريخ', 1, 300, false, false, '', null),
  (99183102, 99183001, 'اتبلّغ', 1, 300, false, false, 'قيد التنفيذ', '2026-11-01');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

-- the two 0103 triggers and their functions are gone
do $$ begin
  if exists (select 1 from pg_trigger where tgname in ('orders_notify_from_confirm', 'order_items_notify_default') and not tgisinternal) then
    raise exception 'case the 0103 triggers are gone failed';
  end if;
  if to_regprocedure('public.orders_notify_from_confirm()') is not null or to_regprocedure('public.order_items_notify_default()') is not null then
    raise exception 'case the 0103 functions are gone failed';
  end if;
end $$;

-- the member confirms on 11 Nov: the line with no date stays without one, the told one keeps its day
select pg_temp.as_member('00000000-0000-4000-8000-000000183a01');
do $$ begin
  update public.orders set confirm = 'مؤكد بدون عربون', confirm_at = '2026-11-11' where id = 99183001;
end $$;
reset role;
do $$ begin
  if (select expected_at from public.order_items where id = 99183101) is not null then raise exception 'case confirming fills no notify date failed'; end if;
  if (select expected_at from public.order_items where id = 99183102) is distinct from date '2026-11-01' then raise exception 'case a told line keeps its day failed'; end if;
  if exists (select 1 from public.order_events where item_id = 99183101 and kind = 'item_expected_at') then
    raise exception 'case confirming records no notify change failed';
  end if;
end $$;

-- the confirmation date moves to 12 Nov: nothing follows
select pg_temp.as_member('00000000-0000-4000-8000-000000183a01');
do $$ begin
  update public.orders set confirm_at = '2026-11-12' where id = 99183001;
end $$;
reset role;
do $$ begin
  if (select expected_at from public.order_items where id = 99183101) is not null then raise exception 'case a moved confirmation fills no notify date failed'; end if;
  if (select expected_at from public.order_items where id = 99183102) is distinct from date '2026-11-01' then raise exception 'case a moved confirmation moves no told line failed'; end if;
end $$;

-- the maker is told on 13 Nov: the member writes it, it is kept and recorded with the member
select pg_temp.as_member('00000000-0000-4000-8000-000000183a01');
do $$ begin
  update public.order_items set expected_at = '2026-11-13' where id = 99183101;
end $$;
reset role;
do $$ begin
  if (select expected_at from public.order_items where id = 99183101) is distinct from date '2026-11-13' then raise exception 'case the notify date written by hand failed'; end if;
  if not exists (select 1 from public.order_events where item_id = 99183101 and kind = 'item_expected_at' and new_value = '2026-11-13'
                   and actor = '00000000-0000-4000-8000-000000183a01' and source = 'user') then
    raise exception 'case the notify date written by hand is recorded failed';
  end if;
end $$;

-- the server: confirming another order and a line reaching a confirmed order (the sync, «إضافة منتج») fill nothing
set local role service_role;
do $$ begin
  update public.orders set confirm = 'مؤكد بدون عربون', confirm_at = '2026-11-13' where id = 99183002;
  insert into public.order_items (id, order_id, name, qty, total, removed, status) values (99183201, 99183002, 'سطر جديد', 1, 200, false, '');
  if (select expected_at from public.order_items where id = 99183201) is not null then raise exception 'case a new line of a confirmed order has no notify date failed'; end if;
  insert into public.order_items (id, order_id, name, qty, total, removed, status, expected_at) values (99183202, 99183002, 'بتاريخه', 1, 200, false, '', '2026-11-05');
  if (select expected_at from public.order_items where id = 99183202) is distinct from date '2026-11-05' then raise exception 'case a new line with its own date keeps it failed'; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_notify_manual: ok'; end $$;
rollback;
