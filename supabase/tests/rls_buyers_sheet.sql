-- Tests for 0441_buyers_sheet (AM-012 v2 — answer-AM-012-v1, note 11): the buyers' sheet is read behind the customers' and the
-- orders' permissions (cs.view + orders.view), and a member without the phone's own permission reads it masked.
-- Depends on 0001 … 0441. One transaction, rolled back; NOTICE 'rls_buyers_sheet: ok' only if every case passed.
-- Live-safe: made-up rows; every check is scoped to them.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000443a1', 'buyers-cs.dev@ibtekr.local', '01000004431'),
  ('00000000-0000-4000-8000-0000000443a2', 'buyers-admin.dev@ibtekr.local', '01000004432'),
  ('00000000-0000-4000-8000-0000000443a3', 'buyers-noorders.dev@ibtekr.local', '01000004433'),
  ('00000000-0000-4000-8000-0000000443a4', 'buyers-nocs.dev@ibtekr.local', '01000004434');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000443a1', 'خدمة عملاء من غير أرقام', 'buyers-cs.dev@ibtekr.local', '01000004431', 'cs', 'active',
   '{"cs.view":"F","orders.view":"F","sensitive.customer_phone":"N"}'),
  ('00000000-0000-4000-8000-0000000443a2', 'من عنده أرقام العملاء', 'buyers-admin.dev@ibtekr.local', '01000004432', 'cs', 'active',
   '{"cs.view":"F","orders.view":"F","sensitive.customer_phone":"F"}'),
  ('00000000-0000-4000-8000-0000000443a3', 'خدمة عملاء من غير أوردرات', 'buyers-noorders.dev@ibtekr.local', '01000004433', 'cs', 'active',
   '{"cs.view":"F","orders.view":"N","sensitive.customer_phone":"F"}'),
  ('00000000-0000-4000-8000-0000000443a4', 'من غير خدمة عملاء', 'buyers-nocs.dev@ibtekr.local', '01000004434', 'cs', 'active',
   '{"cs.view":"N","orders.view":"F","sensitive.customer_phone":"F"}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

-- two made-up buyers: one with a deposit, one without — and an old order that makes the first «اشترى قبل كده»
insert into public.cs_customers (phone, name) values ('01000004430', 'عميل الشيت');
insert into public.orders (id, number, customer_name, customer_phone, status, confirm, deposit, total, placed_at) values
  (910443001, 'IB-443001', 'عميل الشيت', '01000004430', 'مكتمل', 'مؤكد بعربون', 200, 1000, timestamptz '2026-12-02 10:00:00+02'),
  (910443002, 'IB-443002', 'عميل تاني', '01000004435', 'قيد الشحن', 'مؤكد بدون عربون', 0, 500, timestamptz '2026-12-03 10:00:00+02'),
  (910443003, 'IB-443003', 'عميل الشيت', '01000004430', 'مكتمل', 'مؤكد بعربون', 100, 400, timestamptz '2025-06-01 10:00:00+02');

select pg_temp.as_member('00000000-0000-4000-8000-0000000443a1');

do $$
declare d jsonb; row0 jsonb;
begin
  -- a member without sensitive.customer_phone reads the sheet, and every row's phone is masked
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', null, 500);
  if (d ->> 'phoneShown') <> 'masked' then raise exception 'the sheet did not say the phone is masked'; end if;
  if jsonb_array_length(d -> 'rows') <> 2 then raise exception 'the sheet did not read the period''s two orders (read %)', jsonb_array_length(d -> 'rows'); end if;
  for row0 in select * from jsonb_array_elements(d -> 'rows') loop
    if (row0 ->> 'phone') is not null and (row0 ->> 'phone') !~ '•' then raise exception 'a member without the phone''s permission read a full number: %', row0 ->> 'phone'; end if;
  end loop;
  -- and he cannot find the hidden digits by searching for them
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', '0004430', 500);
  if exists (select 1 from jsonb_array_elements(d -> 'rows') r where (r ->> 'order') = 'IB-443001') then raise exception 'a masked phone was found by its digits'; end if;
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', null, 500);
  -- «اشترى قبل كده» comes from the order count, not from the period
  if not exists (select 1 from jsonb_array_elements(d -> 'rows') r where (r ->> 'order') = 'IB-443001' and (r ->> 'buyer') = 'repeat') then
    raise exception 'the buyer with an order before the period is not marked repeat'; end if;
  -- the deposit filter keeps its own state only
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'deposit', 'all', null, 500);
  if jsonb_array_length(d -> 'rows') <> 1 or (d -> 'rows' -> 0 ->> 'order') <> 'IB-443001' then raise exception 'the deposit filter read the wrong rows'; end if;
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'nodeposit', 'all', null, 500);
  if jsonb_array_length(d -> 'rows') <> 1 or (d -> 'rows' -> 0 ->> 'order') <> 'IB-443002' then raise exception 'the no-deposit filter read the wrong rows'; end if;
  -- a cancelled order is not a purchase
  update public.orders set status = 'ملغي' where id = 910443002;
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', null, 500);
  if jsonb_array_length(d -> 'rows') <> 1 then raise exception 'a cancelled order was counted as a purchase'; end if;
  update public.orders set status = 'قيد الشحن' where id = 910443002;
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000443a2');

do $$
declare d jsonb; row0 jsonb; v_full boolean := false;
begin
  -- the member with sensitive.customer_phone reads the numbers whole
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', null, 500);
  if (d ->> 'phoneShown') <> 'full' then raise exception 'the sheet did not say the phone is whole'; end if;
  for row0 in select * from jsonb_array_elements(d -> 'rows') loop
    if (row0 ->> 'order') = 'IB-443001' and (row0 ->> 'phone') = '01000004430' then v_full := true; end if;
  end loop;
  d := public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', '01000004430', 500);
  if jsonb_array_length(d -> 'rows') <> 1 then raise exception 'the member with the phone''s permission could not search by it'; end if;
  if not v_full then raise exception 'the member with the phone''s permission did not read the number whole'; end if;
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000443a3');

do $$
begin
  -- without orders.view the sheet is refused (it is the orders' screen, not the customers' alone)
  begin
    perform public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', null, 500);
    raise exception 'a member without orders.view read the sheet';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000443a4');

do $$
begin
  -- without cs.view too
  begin
    perform public.customers_buyers('2026-12-01', '2026-12-31', 'all', 'all', null, 500);
    raise exception 'a member without cs.view read the sheet';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_buyers_sheet: ok'; end $$;
rollback;
