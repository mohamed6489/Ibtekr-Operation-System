-- Tests for 0439_returns_reasons (AM-010 v4 — actions-QUEUE-v1 comment 9): a return with a reason, a cancellation with a reason,
-- an order closed with nothing written, and a member without orders.view — the reasons are read behind that one permission, in the
-- team's own words, and nothing is invented for a case nobody wrote.
-- Depends on 0001 … 0439. One transaction, rolled back; NOTICE 'rls_returns_reasons: ok' only if every case passed.
-- Live-safe: made-up rows; every check is scoped to them.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000439a1', 'returns-ops.dev@ibtekr.local', '01000004391'),
  ('00000000-0000-4000-8000-0000000439a2', 'returns-noorders.dev@ibtekr.local', '01000004392');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000439a1', 'عمليات بتشوف الأوردرات', 'returns-ops.dev@ibtekr.local', '01000004391', 'cs', 'active',
   '{"orders.view":"F"}'),
  ('00000000-0000-4000-8000-0000000439a2', 'من غير أوردرات', 'returns-noorders.dev@ibtekr.local', '01000004392', 'cs', 'active',
   '{"orders.view":"N"}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

-- three made-up orders: one came back with a reason, one was cancelled with a reason, one was cancelled with nothing written
insert into public.orders (id, number, customer_name, customer_phone, status, confirm, total, placed_at) values
  (910439001, 'IB-439001', 'عميل مرتجع', '01000004390', 'قيد الشحن', 'مؤكد بدون عربون', 900, timestamptz '2026-12-10 10:00:00+02'),
  (910439002, 'IB-439002', 'عميل ملغي', '01000004393', 'قيد الانتظار', 'غير مؤكد', 300, timestamptz '2026-12-11 10:00:00+02'),
  (910439003, 'IB-439003', 'عميل ساكت', '01000004394', 'قيد الانتظار', 'غير مؤكد', 200, timestamptz '2026-12-12 10:00:00+02');

update public.orders set status = 'استرجاع',
       ret = '{"reason":"مقاس/لون غلط","date":"2026-12-15","note":"العميل عايز مقاس أكبر"}'
 where id = 910439001;
update public.orders set status = 'ملغي', cancel = '{"reason":"العميل مش بيرد","date":"2026-12-16"}'
 where id = 910439002;
update public.orders set status = 'ملغي' where id = 910439003;

-- one order in two parcels with the same carrier, and a deleted order whose reason is not counted
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000439b1', 'مبتكر ٤٣٩ أ'), ('00000000-0000-4000-8000-0000000439b2', 'مبتكر ٤٣٩ ب');
insert into public.orders (id, number, customer_name, status, confirm, total, placed_at) values
  (910439004, 'IB-439004', 'عميل طردين', 'قيد الشحن', 'مؤكد بدون عربون', 500, timestamptz '2026-12-13 10:00:00+02'),
  (910439005, 'IB-439005', 'عميل ممسوح', 'قيد الانتظار', 'غير مؤكد', 100, timestamptz '2026-12-13 10:00:00+02');
insert into public.order_tracking (order_id, vendor_id, company, stage, started_at) values
  (910439004, '00000000-0000-4000-8000-0000000439b1', 'bosta', 'transit', now()),
  (910439004, '00000000-0000-4000-8000-0000000439b2', 'bosta', 'out', now());
update public.orders set status = 'ملغي', cancel = '{"reason":"سبب أوردر ممسوح","date":"2026-12-16"}' where id = 910439005;
update public.orders set deleted_at = now() where id = 910439005;

select pg_temp.as_member('00000000-0000-4000-8000-0000000439a1');

do $$
declare d jsonb;
begin
  -- the period: each kind counted on its own, and the reason in the words the team wrote
  -- (up to today: an order with nothing written counts on the day its status changed, which is the day the test runs)
  d := public.returns_reasons('2026-12-01', (now() at time zone 'Africa/Cairo')::date);
  if (d #>> '{totals,cancel}')::int <> 1 then raise exception 'case the cancellation is counted failed: %', d -> 'totals'; end if;
  if (d #>> '{totals,refund}')::int <> 1 then raise exception 'case the return is counted failed: %', d -> 'totals'; end if;
  if (d #>> '{cancel,byReason,0,reason}') <> 'العميل مش بيرد' then raise exception 'case the cancellation reason is not the one written failed: %', d -> 'cancel'; end if;
  if (d #>> '{refund,byReason,0,reason}') <> 'مقاس/لون غلط' then raise exception 'case the return reason is not the one written failed: %', d -> 'refund'; end if;
  if (d #>> '{cancel,withoutReason}')::int <> 1 then raise exception 'case the order closed with nothing written is counted failed: %', d -> 'cancel'; end if;
  if not (d #> '{cancel,missingSample}') @> '["IB-439003"]'::jsonb then raise exception 'case the order with no reason is named failed: %', d -> 'cancel'; end if;

  if d::text like '%سبب أوردر ممسوح%' then raise exception 'case a deleted order''s reason is counted failed: %', d -> 'cancel'; end if;

  -- the live counts: an order in two parcels is one order with its carrier
  d := public.orders_counts();
  if (d ->> 'withCarrier')::int <> 1 or (d #>> '{carriers,0,orders}')::int <> 1 then raise exception 'case two parcels of one order count as one failed: %', d; end if;
  if (d #>> '{byStatus,قيد الشحن}')::int <> 1 or (d ->> 'inTransitWithoutCarrier')::int <> 0 then raise exception 'case the live counts by status failed: %', d; end if;

  -- one order: its own reason and the note that came with it, and nothing invented for the silent one
  d := public.returns_reasons(null, null, 910439001);
  if d ->> 'recorded' <> 'true' then raise exception 'case the order with a reason is not recorded failed: %', d; end if;
  if (d #>> '{refund,reason}') <> 'مقاس/لون غلط' or (d #>> '{refund,label}') <> 'سبب الاسترجاع' then raise exception 'case one order''s own reason failed: %', d; end if;
  if (d #>> '{refund,note}') <> 'العميل عايز مقاس أكبر' then raise exception 'case the note written with the reason failed: %', d; end if;
  d := public.returns_reasons(null, null, 910439003);
  if d ->> 'recorded' <> 'false' then raise exception 'case the order with nothing written failed: %', d; end if;
  if (d ->> 'note') <> 'مفيش سبب مسجّل للأوردر ده' then raise exception 'case nothing written is said in words failed: %', d; end if;
  if not (d -> 'missing') @> '["سبب الإلغاء"]'::jsonb then raise exception 'case the missing cancellation reason is named failed: %', d; end if;
  if (d -> 'cancel') <> 'null'::jsonb then raise exception 'case a reason is invented for the silent order failed: %', d; end if;
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000439a2');

do $$
begin
  begin
    perform public.returns_reasons('2026-12-01', '2026-12-31');
    raise exception 'case a member without orders.view read the reasons failed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.returns_reasons(null, null, 910439001);
    raise exception 'case a member without orders.view read one order''s reason failed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.orders_counts();
    raise exception 'case a member without orders.view read the live counts failed';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_returns_reasons: ok'; end $$;
rollback;
