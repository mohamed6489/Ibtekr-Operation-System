-- 0313 — the money standing in an account (the live test of the 70 questions, المحاسب 3 — «رصيد حساب البنك كام؟»; Instinct's package 6):
-- ai_agent_number gains a fifth argument, p_account, and a «bank_balance» branch. The function is dropped and made again in the same
-- transaction: two versions side by side would make the client's named call ambiguous. Every branch of 0312 stays as it is.
--   bank_balance = the accounts page's own sum (block 02 deriveAccounts — opening 0, every move): deposit − withdraw, the voided ones out,
--   on_date up to the day. A balance is what stands, not what moved. accounts.view ≠ N reads the moves on the page (0019), so the same.
drop function if exists public.ai_agent_number(text, date, date, uuid);
create or replace function public.ai_agent_number(p_metric text, p_from date default null, p_to date default null, p_vendor uuid default null, p_account text default null)
returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v_to date := coalesce(p_to, (now() at time zone 'Africa/Cairo')::date);
  v_from date := coalesce(p_from, v_to);
  n numeric;
begin
  if v_to < v_from or v_to - v_from > 3700 then raise exception 'the range is from <= to, at most ten years' using errcode = '22023'; end if;
  if p_account is not null and p_account not in ('حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن') then
    raise exception 'unknown account %', p_account using errcode = '22023'; end if;
  case p_metric
    when 'bank_balance' then
      if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then raise exception 'accounts.view is needed' using errcode = '42501'; end if;
      select coalesce(sum(case when m.direction = 'deposit' then m.amount else -m.amount end), 0) into n
        from public.acc_account_moves m
       where m.voided_at is null and m.on_date <= v_to and (p_account is null or m.account = p_account);
    when 'sales' then
      if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then raise exception 'accounts.view is needed' using errcode = '42501'; end if;
      select coalesce(sum(x.sales), 0) into n from public.accounts_sales(v_from, v_to) x where x.is_total and x.grp = 'completed';
    when 'share' then
      if coalesce(public.has_perm('sensitive.commission'), 'N') <> 'F' then raise exception 'sensitive.commission is needed' using errcode = '42501'; end if;
      select coalesce(sum(x.share), 0) into n from public.accounts_sales(v_from, v_to) x where x.is_total and x.grp = 'completed';
    when 'expenses' then
      if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then raise exception 'accounts.view is needed' using errcode = '42501'; end if;
      n := public.ai_agent_expenses(v_from, v_to);
    when 'net' then -- the accounts page's own net: Ibtekr's share of the completed sales − the expenses (block 28, «صافي الفترة»);
      -- net + expenses = the share, so the net is told only to whoever may be told the share
      if coalesce(public.has_perm('accounts.view'), 'N') = 'N' or coalesce(public.has_perm('sensitive.commission'), 'N') <> 'F' then
        raise exception 'accounts.view and sensitive.commission are needed' using errcode = '42501'; end if;
      select coalesce(sum(x.share), 0) into n from public.accounts_sales(v_from, v_to) x where x.is_total and x.grp = 'completed';
      n := n - public.ai_agent_expenses(v_from, v_to);
    when 'ads_spend' then
      if coalesce(public.has_perm('marketing.view'), 'N') <> 'F' then raise exception 'marketing.view in full is needed' using errcode = '42501'; end if; -- a company-wide total, never for P
      select coalesce(sum(s.spend), 0) into n from public.mkt_ad_stats s where s.level = 'campaign' and s.day between v_from and v_to;
    when 'orders_cancelled' then
      if coalesce(public.has_perm('orders.view'), 'N') <> 'F' then raise exception 'orders.view in full is needed' using errcode = '42501'; end if; -- a company-wide total, never for P
      -- the accounts page's «ملغي» group (0193 / 0244): cancelled inside the period by the day it went cancelled, a shipment that came
      -- back is «مرتجع» and not here, a deleted order still counts with its status
      select count(*) into n from public.sales_orders_base() b
      where b.grp = 'cancelled' and b.changed_on between v_from and v_to
        and (p_vendor is null or exists (select 1 from public.order_items i where i.order_id = b.id and not i.removed and i.vendor_id = p_vendor));
    else raise exception 'unknown metric %', p_metric using errcode = '22023';
  end case;
  return n;
end $$;
revoke execute on function public.ai_agent_number(text, date, date, uuid, text) from public, anon;
grant execute on function public.ai_agent_number(text, date, date, uuid, text) to authenticated, service_role;
