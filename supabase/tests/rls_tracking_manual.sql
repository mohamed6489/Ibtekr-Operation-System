-- Tests for 0238 (the shipping plan task 4 — Safwat 7 Dec, decisions 10, 11): «شحن مع…» opens a manual company's shipment at
-- «مستني المندوب» (orders.status = F only; an open shipment, a done / archived order or a Bosta / off company is refused or skipped);
-- the stage moves by a member on a manual company only; the delivered shipment's money is recorded once (accounts.add = F): the
-- collection a deposit in the account, «ابتكر» paid = an expense «شحن» on the same account (0143 links it); «شحن» is a base expense
-- kind; the money table is in data_wipe_map «orders». Depends on 0001 … 0238. One transaction, rolled back; NOTICE
-- 'rls_tracking_manual: ok' only if every case passed. Live-safe: made-up members, a made-up company and orders far from the site's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000238a01', 'man-ops.dev@ibtekr.local', '0100238a01'),
  ('00000000-0000-4000-8000-000000238a02', 'man-view.dev@ibtekr.local', '0100238a02'),
  ('00000000-0000-4000-8000-000000238a03', 'man-acc.dev@ibtekr.local', '0100238a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000238a01', 'عمليات شحن', 'man-ops.dev@ibtekr.local', '0100238a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F","accounts.add":"N","accounts.view":"N"}'),
  ('00000000-0000-4000-8000-000000238a02', 'مشاهد أوردرات', 'man-view.dev@ibtekr.local', '0100238a02', 'viewer', 'active', '{"orders.view":"F","orders.status":"N","accounts.add":"N"}'),
  ('00000000-0000-4000-8000-000000238a03', 'حسابات شحن', 'man-acc.dev@ibtekr.local', '0100238a03', 'accounts', 'active', '{"orders.view":"P","orders.status":"N","accounts.view":"F","accounts.add":"F"}');
insert into public.shipping_companies (id, name, kind, account, active) values
  ('t238uber', 'أوبر تجربة 238', 'manual', 'محفظة إلكترونية', true),
  ('t238off', 'شركة موقوفة 238', 'manual', 'حساب البنك', false);
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (923801, '923801', 'عميل يدوي', '01000238001', 'جاري التنفيذ', 'processing', 'cod', 900, 200, now()),
  (923802, '923802', 'عميل بوسطة', '01000238002', 'قيد الشحن', 'processing', 'cod', 500, 0, now()),
  (923803, '923803', 'عميل مكتمل', '01000238003', 'مكتمل', 'completed', 'cod', 300, 0, now()),
  (923804, '923804', 'عميل مدفوع', '01000238004', 'جاري التنفيذ', 'processing', 'bacs', 400, 0, now());
update public.orders set bosta_tracking = '7023802', bosta_state = 'Pickup requested' where id = 923802;

do $$ begin
  if not public.acc_expense_kind_ok('شحن') then raise exception 'case «شحن» is a base kind failed'; end if;
  if (select count(*) from public.data_wipe_map() where section = 'orders' and tbl = 'order_tracking_money') <> 1 then raise exception 'case wipe map failed'; end if;
end $$;

set local role authenticated;

-- the viewer (orders.status N) can do none of it
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000238a02","role":"authenticated"}';
do $$ begin
  begin perform public.tracking_manual_open(array[923801]::bigint[], 't238uber', null); raise exception 'case viewer opens failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ops opens: 923801 opened; Bosta's 923802 (open) and the completed 923803 skipped; an off / Bosta company refused
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000238a01","role":"authenticated"}';
do $$
declare j jsonb; r record;
begin
  j := public.tracking_manual_open(array[923801, 923802, 923803, 923804]::bigint[], 't238uber', 'المندوب أحمد');
  if j->'opened' <> '[923801, 923804]'::jsonb then raise exception 'case opened failed: %', j; end if;
  if not (j->'skipped' @> '[{"id":923802,"why":"open"},{"id":923803,"why":"status"}]'::jsonb) then raise exception 'case skipped failed: %', j; end if;
  select * into r from public.order_tracking where order_id = 923801;
  if r.company <> 't238uber' or r.stage <> 'waiting' or r.note <> 'المندوب أحمد' or r.finished_at is not null then raise exception 'case the row failed: %', row_to_json(r); end if;
  begin perform public.tracking_manual_open(array[923801]::bigint[], 't238off', null); raise exception 'case an off company failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_manual_open(array[923801]::bigint[], 'bosta', null); raise exception 'case Bosta by hand failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_manual_open(array[923801]::bigint[], 't238uber', '<b>'); raise exception 'case a note with < > failed';
  exception when invalid_parameter_value then null; end;
  -- the stage: Bosta's is Bosta's
  begin perform public.tracking_stage_set(923802, 'delivered', null); raise exception 'case Bosta''s stage by hand failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_stage_set(923801, 'nope', null); raise exception 'case a made-up stage failed';
  exception when invalid_parameter_value then null; end;
  j := public.tracking_stage_set(923801, 'out', null);
  if (j->>'money')::boolean or (j->>'done')::boolean then raise exception 'case out is not done failed: %', j; end if;
  j := public.tracking_stage_set(923801, 'delivered', null);
  if not (j->>'done')::boolean or not (j->>'money')::boolean then raise exception 'case delivered asks for money failed: %', j; end if;
  if (select finished_at from public.order_tracking where order_id = 923801) is null then raise exception 'case delivered is finished failed'; end if;
  if (select count(*) from public.order_tracking_events where order_id = 923801 and source = 'member') <> 3 then raise exception 'case the events failed'; end if;
  -- ops has no accounts.add: no money
  begin perform public.tracking_money_set(923801, 50, 'ibtekr', 'محفظة إلكترونية', 700); raise exception 'case ops writes money failed';
  exception when insufficient_privilege then null; end;
  -- a member never writes the money row itself
  begin insert into public.order_tracking_money (order_id, started_at, company, bearer, account) values (923801, now(), 't238uber', 'ibtekr', 'حساب البنك');
    raise exception 'case a member inserts money failed';
  exception when insufficient_privilege then null; end;
end $$;

-- accounts records the money once
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000238a03","role":"authenticated"}';
do $$
declare j jsonb; v_move bigint; v_exp bigint; r record;
begin
  j := public.tracking_money_info(923801);
  if (j->>'collected')::numeric <> 700 or j->>'account' <> 'محفظة إلكترونية' or (j->>'recorded')::boolean then raise exception 'case info failed: %', j; end if;
  if (public.tracking_money_info(923804)->>'collected')::numeric <> 0 then raise exception 'case a paid order collects nothing failed'; end if;
  begin perform public.tracking_money_set(923804, 30, 'customer', 'حساب البنك', 0); raise exception 'case money before delivered failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_money_set(923801, 0, 'ibtekr', 'محفظة إلكترونية', 700); raise exception 'case ibtekr with no cost failed';
  exception when invalid_parameter_value then null; end;
  j := public.tracking_money_set(923801, 60, 'ibtekr', 'محفظة إلكترونية', 700);
  v_move := (j->>'move')::bigint; v_exp := (j->>'expense')::bigint;
  select * into r from public.acc_account_moves where id = v_move;
  if r.account <> 'محفظة إلكترونية' or r.direction <> 'deposit' or r.amount <> 700 then raise exception 'case the deposit failed: %', row_to_json(r); end if;
  select * into r from public.acc_expenses where id = v_exp;
  if r.category <> 'شحن' or r.amount <> 60 or r.account <> 'محفظة إلكترونية' then raise exception 'case the expense failed: %', row_to_json(r); end if;
  if not exists (select 1 from public.acc_account_moves where expense_id = v_exp and voided_at is null and direction = 'withdraw' and amount = 60) then raise exception 'case the expense moves the account failed'; end if;
  begin perform public.tracking_money_set(923801, 60, 'ibtekr', 'محفظة إلكترونية', 700); raise exception 'case twice failed';
  exception when unique_violation then null; end;
  if not (public.tracking_money_info(923801)->>'recorded')::boolean then raise exception 'case info recorded failed'; end if;
end $$;

-- the customer paid: a deposit only; a new shipment after a finished one opens again (and its money is its own)
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000238a01","role":"authenticated"}';
do $$ begin perform public.tracking_stage_set(923804, 'delivered', null); end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000238a03","role":"authenticated"}';
do $$
declare j jsonb;
begin
  j := public.tracking_money_set(923804, 40, 'customer', 'حساب البنك', 0);
  if j->>'expense' is not null or j->>'move' is not null then raise exception 'case customer paid, nothing to collect failed: %', j; end if;
  if not exists (select 1 from public.order_tracking_money where order_id = 923804 and bearer = 'customer' and cost = 40) then raise exception 'case the row failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_tracking_manual: ok'; end $$;
rollback;
