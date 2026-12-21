-- 0279 (Safwat 21 Dec — «بوسطة عندي رصيدها غلط … مكتوب انها رصيدها 9 الاف علي السيستم و لما بفتح بوسطة نفسها هيا مش كده»;
-- docs/superpowers/plans/2026-12-15-ship-money-pickup.md decision 13). «حساب بوسطة» follows Bosta's own wallet:
--  1. a Bosta shipment that comes back (stage «returned») = Bosta's fees for it out of «حساب بوسطة» (Bosta charges a returned parcel too;
--     the money ran from 12 Dec with deliveries only). Its collection is never counted (nothing was collected).
--  2. every pickup Bosta's courier picked up on the account (ours or one made on Bosta itself) = the pickup fee out of «حساب بوسطة», once
--     a pickup (bosta_pickup_fees) — the fee from settings «bosta».pickup_fee (70 when not set; Bosta's own number on its statement).
--  Both only from bosta_fees_from() on: everything before was set right by hand on 21 Dec from Bosta's statement.
--  3. the amount of a Bosta transfer (bosta_cashout_info) = all of «حساب بوسطة» through the day before (every move — shipments, returns,
--     pickups, a correction by hand) − every transfer recorded before the day; «net» stays the period's shipments and «carry» the rest.
--     The old carry (sum of expected − amount) counted a leftover again after the next transfer had already paid it.
-- Re-runnable. data_wipe_map: the live one + bosta_pickup_fees in «accounts» (before the account moves it points at).

create or replace function public.bosta_fees_from() returns timestamptz
language sql immutable set search_path = public as $$ select timestamptz '2026-12-22 00:00:00 Africa/Cairo' $$;
revoke execute on function public.bosta_fees_from() from public, anon;
grant execute on function public.bosta_fees_from() to authenticated, service_role;

-- ---------------------------------------------------------------- 1. returned shipments: Bosta's fees
-- the Bosta shipments whose money is not recorded yet: delivered (from 12 Dec) or returned (from bosta_fees_from)
create or replace function public.tracking_bosta_due(p_limit integer) returns table (order_id bigint, delivery_id text)
language sql stable security definer set search_path = public as $$
  select t.order_id, t.delivery_id from public.order_tracking t
   where t.company = 'bosta' and t.vendor_id is null and t.delivery_id is not null
     and ((t.stage = 'delivered' and t.finished_at >= public.tracking_bosta_money_from())
       or (t.stage = 'returned' and t.finished_at >= public.bosta_fees_from()))
     and not exists (select 1 from public.order_tracking_money m where m.order_id = t.order_id and m.started_at = t.started_at)
   order by t.finished_at asc
   limit greatest(1, least(coalesce(p_limit, 10), 50))
$$;
revoke execute on function public.tracking_bosta_due(integer) from public, anon, authenticated;
grant execute on function public.tracking_bosta_due(integer) to service_role;

-- one Bosta shipment's money (Bosta's numbers): delivered = collection − fees; returned = the fees only (the collection is never counted)
create or replace function public.tracking_bosta_money(p_order bigint, p_cod numeric, p_fees numeric) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_t public.order_tracking%rowtype; v_cod numeric := round(coalesce(p_cod, -1), 2); v_fees numeric := round(coalesce(p_fees, -1), 2);
  v_net numeric; v_move bigint; v_id bigint; v_day date; v_back boolean; v_from timestamptz;
begin
  if v_cod < 0 or v_cod > 1000000000 then raise exception 'invalid: cod' using errcode = '22023'; end if;
  if v_fees < 0 or v_fees > 1000000 then raise exception 'invalid: fees' using errcode = '22023'; end if;
  select * into v_t from public.order_tracking where order_id = p_order and vendor_id is null for update;
  if not found then return jsonb_build_object('skipped', 'missing'); end if;
  if v_t.company is distinct from 'bosta' then return jsonb_build_object('skipped', 'carrier'); end if;
  v_back := v_t.stage = 'returned';
  if v_t.stage is distinct from 'delivered' and not v_back then return jsonb_build_object('skipped', 'stage'); end if;
  v_from := public.tracking_bosta_money_from();
  if v_back then v_from := public.bosta_fees_from(); end if;
  if v_t.finished_at is null or v_t.finished_at < v_from then return jsonb_build_object('skipped', 'before'); end if;
  if exists (select 1 from public.order_tracking_money where order_id = p_order and started_at = v_t.started_at) then
    return jsonb_build_object('skipped', 'recorded');
  end if;
  if v_back then v_cod := 0; end if;
  v_net := v_cod - v_fees;
  v_day := (v_t.finished_at at time zone 'Africa/Cairo')::date;
  if v_net <> 0 then
    insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
    values ('حساب بوسطة', v_day, case when v_net > 0 then 'deposit' else 'withdraw' end, abs(v_net),
      case when v_back then 'مصاريف بوسطة على مرتجع أوردر IB-' || p_order::text || ' — ' || v_fees::text
           else 'صافي شحنة أوردر IB-' || p_order::text || ' — تحصيل ' || v_cod::text || ' − مصاريف بوسطة ' || v_fees::text end,
      'other', 'بوسطة', null, true)
    returning id into v_move;
  end if;
  insert into public.order_tracking_money (order_id, started_at, company, collected, cost, bearer, account, move_id, expense_id, created_by)
  values (p_order, v_t.started_at, 'bosta', v_cod, v_fees, 'ibtekr', 'حساب بوسطة', v_move, null, null)
  returning id into v_id;
  insert into public.activity_log (action, entity, entity_id, new_value)
  values ('order.tracking.money', 'order', p_order::text, jsonb_build_object('source', 'bosta', 'move', v_move, 'returned', v_back));
  return jsonb_build_object('recorded', v_id, 'move', v_move, 'net', v_net);
end $$;
revoke execute on function public.tracking_bosta_money(bigint, numeric, numeric) from public, anon, authenticated;
grant execute on function public.tracking_bosta_money(bigint, numeric, numeric) to service_role;

-- ---------------------------------------------------------------- 2. pickup fees
create table if not exists public.bosta_pickup_fees (
  pickup_id text primary key check (pickup_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  day date not null,
  amount numeric(12,2) not null check (amount >= 0 and amount <= 100000),
  move_id bigint references public.acc_account_moves (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.bosta_pickup_fees enable row level security;
drop policy if exists bosta_pickup_fees_read on public.bosta_pickup_fees;
create policy bosta_pickup_fees_read on public.bosta_pickup_fees for select to authenticated
  using (coalesce(public.has_perm('accounts.view'), 'N') <> 'N');
revoke all on public.bosta_pickup_fees from public, anon, authenticated;
grant select on public.bosta_pickup_fees to authenticated;
grant all on public.bosta_pickup_fees to service_role;

-- a pickup Bosta's courier picked up (its id on Bosta and its day, Cairo) → the fee out of «حساب بوسطة», once a pickup; server only
create or replace function public.bosta_pickup_fee(p_pickup text, p_day date) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_fee numeric; v_move bigint; v_raw text;
begin
  if p_pickup is null or p_pickup !~ '^[A-Za-z0-9_-]{1,40}$' then raise exception 'invalid: pickup' using errcode = '22023'; end if;
  if p_day is null or p_day < (public.bosta_fees_from() at time zone 'Africa/Cairo')::date then return jsonb_build_object('skipped', 'before'); end if;
  if p_day > (now() at time zone 'Africa/Cairo')::date + 1 then return jsonb_build_object('skipped', 'future'); end if;
  perform pg_advisory_xact_lock(hashtext('bosta_pickup_fee:' || p_pickup));
  if exists (select 1 from public.bosta_pickup_fees where pickup_id = p_pickup) then return jsonb_build_object('skipped', 'recorded'); end if;
  select s.data->>'pickup_fee' into v_raw from public.settings s where s.section = 'bosta';
  v_fee := case when v_raw ~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' then v_raw::numeric else 70 end;
  if v_fee > 0 then
    insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
    values ('حساب بوسطة', least(p_day, (now() at time zone 'Africa/Cairo')::date), 'withdraw', v_fee,
      'رسوم استلام بيك أب بوسطة — ' || to_char(p_day, 'DD/MM'), 'other', 'بوسطة', null, true)
    returning id into v_move;
  end if;
  insert into public.bosta_pickup_fees (pickup_id, day, amount, move_id) values (p_pickup, p_day, v_fee, v_move);
  return jsonb_build_object('recorded', p_pickup, 'move', v_move, 'amount', v_fee);
end $$;
revoke execute on function public.bosta_pickup_fee(text, date) from public, anon, authenticated;
grant execute on function public.bosta_pickup_fee(text, date) to service_role;

-- ---------------------------------------------------------------- 3. the transfer's amount = the account itself
create or replace function public.bosta_cashout_info(p_week date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from date; v_last date; v_to date; v_net numeric; v_n int; v_all numeric; v_sent numeric; c public.bosta_cashouts%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or coalesce(public.has_perm('accounts.view'), 'N') = 'N') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_week is null then raise exception 'invalid: week' using errcode = '22023'; end if;
  select * into c from public.bosta_cashouts where week = p_week;
  if c.week is not null then
    v_from := c.period_from; v_to := c.period_to;
  else
    select max(period_to) into v_last from public.bosta_cashouts where week < p_week;
    v_from := case when v_last is null then null else v_last + 1 end; v_to := p_week - 1;
  end if;
  -- the period's shipments (what the reminder says)
  select coalesce(sum(case when m.direction = 'deposit' then m.amount else -m.amount end), 0), count(*) into v_net, v_n
    from public.order_tracking_money t join public.acc_account_moves m on m.id = t.move_id
   where t.company = 'bosta' and m.voided_at is null and m.on_date <= v_to and (v_from is null or m.on_date >= v_from);
  -- all of «حساب بوسطة» through the day before, the transfers' own moves left out (they are counted below by their rows)
  select coalesce(sum(case when m.direction = 'deposit' then m.amount else -m.amount end), 0) into v_all
    from public.acc_account_moves m
   where m.account = 'حساب بوسطة' and m.voided_at is null and m.on_date <= v_to
     and not exists (select 1 from public.bosta_cashouts b where b.move_id = m.id);
  select coalesce(sum(amount), 0) into v_sent from public.bosta_cashouts where week < p_week;
  return jsonb_build_object('week', p_week, 'from', v_from, 'to', v_to, 'net', v_net, 'carry', round(v_all - v_sent - v_net, 2),
    'amount', round(v_all - v_sent, 2), 'shipments', v_n,
    'recorded', case when c.week is null then null else jsonb_build_object('amount', c.amount, 'account', c.account, 'at', c.created_at) end);
end $$;
revoke execute on function public.bosta_cashout_info(date) from public, anon;
grant execute on function public.bosta_cashout_info(date) to authenticated, service_role;

-- ---------------------------------------------------------------- data_wipe_map: + bosta_pickup_fees («accounts»), from the live one
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%bosta_pickup_fees%' then return; end if;
  d := replace(d, '(''accounts'', ''bosta_cashouts'')', '(''accounts'', ''bosta_pickup_fees''), (''accounts'', ''bosta_cashouts'')');
  if d not like '%bosta_pickup_fees%' then raise exception '0279: data_wipe_map has no bosta_cashouts to sit next to'; end if;
  execute d;
end $$;
