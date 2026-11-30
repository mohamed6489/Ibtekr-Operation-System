-- 0184: a cancelled product is no sale (Safwat 30 Nov — «صلحه ماشي» to «أصلّح حساب accounts_sales اللي بيعدّ المنتجات الملغية في
-- الأوردرات المكتملة؟ الفرق 7,834 ج.م في 5 أوردرات»; docs/superpowers/plans/2026-11-30-sales-cancelled-lines.md). accounts_sales
-- (0019 decision 4) put every line of an order in its order's group, so a product cancelled inside a completed order (its
-- sub-order cancelled on the site — 0094 sets the line «ملغي») counted as a completed sale with Ibtekr's share on it: 7,834 EGP
-- over 5 completed orders, and 2,418 EGP in one order «قيد الشحن», on 30 Nov. Now a line whose status is «ملغي» counts in the
-- group «cancelled» (its value and share), whatever its order's status:
-- * a maker's rows: by his lines' group (a maker whose product was cancelled in a completed order has that order under
--   «cancelled», not under «completed»);
-- * the total rows: the sales and share by the lines' group, the orders by the order's own status (a completed order with a
--   cancelled product is still one completed order; its cancelled product's value is in «cancelled»).
-- Same signature and security as 0019 (accounts.view <> N; a maker's agreement rate for the admin or sensitive.commission = F
-- only). Re-runnable. Depends on 0019, 0094.

create or replace function public.accounts_sales(p_from date, p_to date)
returns table (vendor_id uuid, grp text, orders bigint, sales numeric, share numeric, is_total boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F'; -- review: the agreement stays theirs
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700 then
    raise exception 'the range is from <= to, at most ten years' using errcode = '22023';
  end if;
  return query
  with o as (
    select x.id,
           case when x.status = 'مكتمل' then 'completed'
                when x.status in ('جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن') then 'in_progress'
                when x.status in ('ملغي', 'استرجاع', 'فشل') then 'cancelled' end as g,
           (x.placed_at at time zone 'Africa/Cairo')::date as d
    from public.orders x
    where (x.placed_at at time zone 'Africa/Cairo')::date between p_from and p_to
  ), l as (
    select i.vendor_id as v,
           case when i.status = 'ملغي' then 'cancelled' else o.g end as g, -- a cancelled product is no sale
           o.g as og, o.id as order_id, i.total,
           coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= o.d order by r.since desc, r.id desc limit 1) end,
                    0) as rate,
           coalesce(i.commission_fee, 0) as fee
    from o join public.order_items i on i.order_id = o.id and not i.removed
    where o.g is not null
  ), money as (
    select l.g, round(sum(l.total), 2) as total_sales, round(sum(l.total * l.rate / 100 + l.fee), 2) as total_share
    from l group by l.g
  ), counted as ( -- a parent order once, under its own status, even when several makers share it
    select l.og as g, count(distinct l.order_id) as n
    from l group by l.og
  )
  select l.v, l.g, count(distinct l.order_id), round(sum(l.total), 2), round(sum(l.total * l.rate / 100 + l.fee), 2), false
  from l group by l.v, l.g
  union all -- one total row per group
  select null::uuid, coalesce(m.g, c.g), coalesce(c.n, 0), coalesce(m.total_sales, 0), coalesce(m.total_share, 0), true
  from money m full join counted c on c.g = m.g;
end $$;
revoke execute on function public.accounts_sales(date, date) from public, anon;
grant execute on function public.accounts_sales(date, date) to authenticated, service_role;
