-- 0312 — the filtered and money numbers an assistant is asked for (the live test of the 70 questions, 26 Dec, causes 3 and 4: «مبيعات
-- الشهر ده كام؟» · «صرف الإعلانات امبارح كام؟» · «كام أوردر اتلغى الشهر ده؟»). The owner's answer: counted ON DEMAND, only when the
-- question carries a period or asks for money — the 15-minute tick counts nothing new, and the loop stays exactly as it is.
-- The member's own client calls this (his JWT), so has_perm sees him; a number is told only to whoever reads its page in full.
-- the expenses as the accounts page totals them (block 02 categoryTotals): a deposit takes away, voided and recovered (0250) rows are out,
-- and «المرتبات» only for accounts.view F
create or replace function public.ai_agent_expenses(p_from date, p_to date)
returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when e.direction = 'deposit' then -e.amount else e.amount end), 0) from public.acc_expenses e
  where e.voided_at is null and e.recovered_at is null and e.on_date between p_from and p_to
    and (e.category <> 'المرتبات' or public.has_perm('accounts.view') = 'F')
$$;
revoke execute on function public.ai_agent_expenses(date, date) from public, anon, authenticated;
grant execute on function public.ai_agent_expenses(date, date) to service_role;

create or replace function public.ai_agent_number(p_metric text, p_from date default null, p_to date default null, p_vendor uuid default null)
returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v_to date := coalesce(p_to, (now() at time zone 'Africa/Cairo')::date);
  v_from date := coalesce(p_from, v_to);
  n numeric;
begin
  if v_to < v_from or v_to - v_from > 3700 then raise exception 'the range is from <= to, at most ten years' using errcode = '22023'; end if;
  case p_metric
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
revoke execute on function public.ai_agent_number(text, date, date, uuid) from public, anon;
grant execute on function public.ai_agent_number(text, date, date, uuid) to authenticated, service_role;
