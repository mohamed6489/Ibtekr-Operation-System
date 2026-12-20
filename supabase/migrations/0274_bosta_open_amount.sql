-- 0274 (Safwat 20 Dec — «البوب اللي فيه مش صح عايزه يجيبلي الرصيد و اقدر اكتب اتحول كام بالظبط من الرصيد ولا كل الرصيد»;
-- docs/superpowers/plans/2026-12-15-ship-money-pickup.md decision 7): the opening Bosta transfer takes the amount typed — the whole
-- «حساب بوسطة» balance or part of it. The row keeps expected = the balance and amount = the typed one, so what stays in «حساب بوسطة»
-- comes with the next transfer (decision 6 — the carry is sum(expected - amount)). And bosta_balance(): the balance the popup shows.
-- Re-runnable.

-- the «حساب بوسطة» balance now (accounts.view ≠ N): deposits − withdrawals, not voided
create or replace function public.bosta_balance() returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v numeric;
begin
  if auth.uid() is null or coalesce(public.has_perm('accounts.view'), 'N') = 'N' then raise exception 'not allowed' using errcode = '42501'; end if;
  select round(coalesce(sum(case when direction = 'deposit' then amount else -amount end), 0), 2) into v
    from public.acc_account_moves where account = 'حساب بوسطة' and voided_at is null;
  return v;
end $$;
revoke execute on function public.bosta_balance() from public, anon;
grant execute on function public.bosta_balance() to authenticated, service_role;

-- the opening transfer (decision 5, now with an amount): p_amount null = the whole balance; otherwise 0 < amount ≤ the balance.
-- The admin, once, only while no transfer is recorded
drop function if exists public.bosta_cashout_open(text);
create or replace function public.bosta_cashout_open(p_account text, p_amount numeric default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_bal numeric; v_amt numeric; v_today date := (now() at time zone 'Africa/Cairo')::date; v_move bigint;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  -- the account: a real one other than Bosta's own — the accounts' own checks (acc_account_moves, bosta_cashouts) say which are real, so
  -- this function names none of them (an account that comes or goes changes nothing here)
  if p_account is null or btrim(p_account) = '' or p_account = 'حساب بوسطة' or length(p_account) > 40 then
    raise exception 'invalid: account' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('bosta_cashout'));
  if exists (select 1 from public.bosta_cashouts where true) then raise exception 'invalid: recorded' using errcode = '23505'; end if;
  select round(coalesce(sum(case when direction = 'deposit' then amount else -amount end), 0), 2) into v_bal
    from public.acc_account_moves where account = 'حساب بوسطة' and voided_at is null;
  if v_bal <= 0 then raise exception 'invalid: balance' using errcode = '22023'; end if;
  v_amt := case when p_amount is null then v_bal else round(p_amount, 2) end;
  if v_amt <= 0 or v_amt > v_bal then raise exception 'invalid: amount' using errcode = '22023'; end if;
  insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
  values ('حساب بوسطة', v_today, 'withdraw', v_amt, 'تحويل رصيد بوسطة الافتتاحي', 'account', p_account, auth.uid(), true)
  returning id into v_move;
  insert into public.bosta_cashouts (week, amount, expected, account, move_id, created_by, period_from, period_to)
  values (v_today, v_amt, v_bal, p_account, v_move, auth.uid(), null, v_today);
  perform public.log_activity('accounts.bosta.cashout', 'account', v_today::text, null, jsonb_build_object('move', v_move, 'opening', true));
  return jsonb_build_object('week', v_today, 'move', v_move, 'amount', v_amt, 'balance', v_bal, 'left', v_bal - v_amt);
exception when check_violation then raise exception 'invalid: account' using errcode = '22023';
end $$;
revoke execute on function public.bosta_cashout_open(text, numeric) from public, anon;
grant execute on function public.bosta_cashout_open(text, numeric) to authenticated, service_role;
