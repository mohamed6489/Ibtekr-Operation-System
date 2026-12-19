-- 0267 (0265 on live is «حساب انستاباي» leaving — this one never names it). Bosta's transfer by period (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-ship-money-pickup.md, decisions 1–6, task أ1):
-- «daily» (every day but Friday) or «weekly» (every Wednesday — as before), in settings «bosta».cashout (the page; notify reads it).
-- A transfer is for the day its reminder starts (`week` keeps its name — now any day, not a Wednesday only): its shipments are the
-- Bosta money delivered from the day after the last recorded transfer through the day before (decision 2 — so a switch between the
-- two in mid-week neither loses nor counts a shipment twice), and the amount to transfer adds what the past transfers left behind in
-- «حساب بوسطة» (decision 6: «حولت» records the amount typed, the difference stays and comes with the next one). Re-runnable.

alter table public.bosta_cashouts drop constraint if exists bosta_cashouts_week_check;
alter table public.bosta_cashouts add column if not exists period_from date;
alter table public.bosta_cashouts add column if not exists period_to date;
update public.bosta_cashouts set period_from = week - 7, period_to = week - 1 where period_to is null;

-- a day's numbers: the period (after the last transfer recorded before the day → the day before), its shipments' net, what the past
-- transfers left in «حساب بوسطة» (carry), the amount to transfer (net + carry) and the transfer of the day if it is recorded
drop function if exists public.bosta_cashout_info(date);
create or replace function public.bosta_cashout_info(p_week date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from date; v_last date; v_to date; v_net numeric; v_n int; v_carry numeric; c public.bosta_cashouts%rowtype;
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
  select coalesce(sum(case when m.direction = 'deposit' then m.amount else -m.amount end), 0), count(*) into v_net, v_n
    from public.order_tracking_money t join public.acc_account_moves m on m.id = t.move_id
   where t.company = 'bosta' and m.voided_at is null and m.on_date <= v_to and (v_from is null or m.on_date >= v_from);
  select coalesce(sum(expected - amount), 0) into v_carry from public.bosta_cashouts where week < p_week;
  return jsonb_build_object('week', p_week, 'from', v_from, 'to', v_to, 'net', v_net, 'carry', v_carry, 'amount', v_net + v_carry, 'shipments', v_n,
    'recorded', case when c.week is null then null else jsonb_build_object('amount', c.amount, 'account', c.account, 'at', c.created_at) end);
end $$;
revoke execute on function public.bosta_cashout_info(date) from public, anon;
grant execute on function public.bosta_cashout_info(date) to authenticated, service_role;

-- «حولت»: one transfer «حساب بوسطة» → the account, once a day of a reminder (any day up to today); the amount typed (decision 6);
-- accounts.add = F. p_open = the opening transfer (decision 5): the whole balance of «حساب بوسطة» now, today, admin only.
drop function if exists public.bosta_cashout_set(date, numeric, text);
create or replace function public.bosta_cashout_set(p_week date, p_amount numeric, p_account text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_amt numeric := round(coalesce(p_amount, 0), 2); v_info jsonb; v_move bigint;
begin
  if coalesce(public.has_perm('accounts.add'), 'N') <> 'F' then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_week is null or p_week > (now() at time zone 'Africa/Cairo')::date then raise exception 'invalid: week' using errcode = '22023'; end if;
  if v_amt <= 0 or v_amt > 1000000000 then raise exception 'invalid: amount' using errcode = '22023'; end if;
  -- the account: a real one other than Bosta's own — the accounts' own checks (acc_account_moves, bosta_cashouts) say which are real, so
  -- this function names none of them (an account that comes or goes changes nothing here)
  if p_account is null or btrim(p_account) = '' or p_account = 'حساب بوسطة' or length(p_account) > 40 then
    raise exception 'invalid: account' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('bosta_cashout'));
  if exists (select 1 from public.bosta_cashouts where week = p_week) then raise exception 'invalid: recorded' using errcode = '23505'; end if;
  if exists (select 1 from public.bosta_cashouts where week > p_week) then raise exception 'invalid: later' using errcode = '22023'; end if;
  v_info := public.bosta_cashout_info(p_week);
  insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
  values ('حساب بوسطة', (now() at time zone 'Africa/Cairo')::date, 'withdraw', v_amt,
    'تحويل بوسطة — شحنات ' || coalesce((v_info->>'from'), 'البداية') || ' لحد ' || (v_info->>'to'), 'account', p_account, auth.uid(), true)
  returning id into v_move;
  insert into public.bosta_cashouts (week, amount, expected, account, move_id, created_by, period_from, period_to)
  values (p_week, v_amt, coalesce((v_info->>'amount')::numeric, 0), p_account, v_move, auth.uid(), (v_info->>'from')::date, (v_info->>'to')::date);
  perform public.log_activity('accounts.bosta.cashout', 'account', p_week::text, null, jsonb_build_object('move', v_move));
  return jsonb_build_object('week', p_week, 'move', v_move);
exception when check_violation then raise exception 'invalid: account' using errcode = '22023';
end $$;
revoke execute on function public.bosta_cashout_set(date, numeric, text) from public, anon;
grant execute on function public.bosta_cashout_set(date, numeric, text) to authenticated, service_role;

-- the opening transfer (decision 5): the whole «حساب بوسطة» balance now → the account, as today's transfer (its period = everything
-- through today — the balance is taken now — and expected = the balance, so nothing is carried; the next period starts tomorrow); the
-- admin, once, only while no transfer is recorded
create or replace function public.bosta_cashout_open(p_account text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_bal numeric; v_today date := (now() at time zone 'Africa/Cairo')::date; v_move bigint;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  -- the account: a real one other than Bosta's own — the accounts' own checks (acc_account_moves, bosta_cashouts) say which are real, so
  -- this function names none of them (an account that comes or goes changes nothing here)
  if p_account is null or btrim(p_account) = '' or p_account = 'حساب بوسطة' or length(p_account) > 40 then
    raise exception 'invalid: account' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('bosta_cashout'));
  if exists (select 1 from public.bosta_cashouts) then raise exception 'invalid: recorded' using errcode = '23505'; end if;
  select round(coalesce(sum(case when direction = 'deposit' then amount else -amount end), 0), 2) into v_bal
    from public.acc_account_moves where account = 'حساب بوسطة' and voided_at is null;
  if v_bal <= 0 then raise exception 'invalid: amount' using errcode = '22023'; end if;
  insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
  values ('حساب بوسطة', v_today, 'withdraw', v_bal, 'تحويل رصيد بوسطة الافتتاحي', 'account', p_account, auth.uid(), true)
  returning id into v_move;
  insert into public.bosta_cashouts (week, amount, expected, account, move_id, created_by, period_from, period_to)
  values (v_today, v_bal, v_bal, p_account, v_move, auth.uid(), null, v_today);
  perform public.log_activity('accounts.bosta.cashout', 'account', v_today::text, null, jsonb_build_object('move', v_move, 'opening', true));
  return jsonb_build_object('week', v_today, 'move', v_move, 'amount', v_bal);
exception when check_violation then raise exception 'invalid: account' using errcode = '22023';
end $$;
revoke execute on function public.bosta_cashout_open(text) from public, anon;
grant execute on function public.bosta_cashout_open(text) to authenticated, service_role;

-- the Wednesday helper stays (other code may call it)
