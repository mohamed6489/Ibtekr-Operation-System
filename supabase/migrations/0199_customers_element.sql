-- 0199 — the customers' element on Safwat's drawing (2 Dec — docs/superpowers/plans/2026-12-02-customers-element.md):
-- «القنوات» (where his orders came from too) · «طريقة الدفع» · «حالة التأكيد» in the reports, the customers' register and a segment.
--
--   1. order_pay_kind / order_source_kind — how an order was paid and where it came from, as the kinds the drawing names
--   2. cs_customers_more() — per customer, what his orders say of him: the payment kinds, the confirmations, the sources.
--      Kinds only (never a number, a phone or an address); cs.view to call it, and the orders' facts need orders.view — as
--      cs_customers_list (0034) hides its order figures without it
--   3. cs_filters_ok — the customers' eleven shared filters in the shapes of the drawing (a segment's conditions —
--      cs_segments.filters; a report keeps its customers as parts, their typed states in the states' own words); what was
--      kept before the drawing (orders [from, to], total [n], the stars one by one, «messenger») still passes
-- Re-runnable. Nothing is written to any table.

-- ---------------------------------------------------------------- 1. the kinds
-- the payment method of an order (orders.payment_method — WooCommerce's gateway id) as the drawing's kinds
create or replace function public.order_pay_kind(p_method text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_method is null or btrim(p_method) = '' then null
    when lower(p_method) = 'cod' then 'cod'
    when lower(p_method) like '%souhoola%' then 'souhoola'
    when lower(p_method) like '%installment%' then 'installments'
    when lower(p_method) like '%-uig-%' or lower(p_method) like '%wallet%' then 'wallet'
    when lower(p_method) like 'paymob%' or lower(p_method) like '%card%' or lower(p_method) like '%migs%' then 'card'
    else 'other' end;
$$;

-- where an order came from (the columns the trigger of 0052 reads from WooCommerce's order attribution) as the drawing's channels.
-- An organic search is «organic» whatever the engine; a Meta catalogue ad («Meta / Facebook Catalog Feed / Instagram») is «facebook»;
-- a direct visit and an order whose source is not known are «site».
create or replace function public.order_source_kind(p_type text, p_source text, p_platform text) returns text
language sql immutable set search_path = public as $$
  with x as (select lower(replace(coalesce(p_source, ''), '+', ' ')) as s, lower(coalesce(p_type, '')) as t, lower(coalesce(p_platform, '')) as pf)
  select case
    when t = 'organic' then 'organic'
    when s like '%tiktok%' or pf = 'tiktok' then 'tiktok'
    when s like '%snap%' then 'snapchat'
    when s in ('x', 'twitter', 't.co', 'x.com') or s like '%twitter%' then 'x'
    when s like '%whatsapp%' or s like 'wa.me%' then 'whatsapp'
    when (s = 'ig' or s like '%instagram%') and s not like '%facebook%' then 'instagram'
    when s like '%facebook%' or s ~ '^(fb|meta)([^a-z]|$)' or pf = 'meta' then 'facebook'
    when s like '%google%' or pf = 'google' then 'google'
    else 'site' end
  from x;
$$;
revoke execute on function public.order_pay_kind(text), public.order_source_kind(text, text, text) from public, anon;
grant execute on function public.order_pay_kind(text), public.order_source_kind(text, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------- 2. what a customer's orders say of him
create or replace function public.cs_customers_more()
returns table (id uuid, payments text[], confirms text[], sources text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.has_perm('cs.view'), 'N') = 'N' then
    raise exception 'cs.view is needed' using errcode = '42501';
  end if;
  -- the orders' facts need orders.view: without it nothing is said of anyone
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' then return; end if;
  return query
  with o as (
    select public.norm_phone(x.customer_phone) as phone,
           array_agg(distinct public.order_pay_kind(x.payment_method)) filter (where public.order_pay_kind(x.payment_method) is not null) as payments,
           array_agg(distinct case when x.confirm = 'مؤكد بعربون' then 'deposit' else 'nodeposit' end) filter (where x.confirm in ('مؤكد بعربون', 'مؤكد بدون عربون')) as confirms,
           array_agg(distinct public.order_source_kind(x.attr_type, x.utm_source, x.ad_platform)) as sources
    from public.orders x
    where x.deleted_at is null and x.customer_phone is not null
    group by 1)
  select c.id, coalesce(o.payments, '{}'::text[]), coalesce(o.confirms, '{}'::text[]), coalesce(o.sources, '{}'::text[])
  from public.cs_customers c
  join o on o.phone = c.phone
  where c.merged_into is null and c.phone is not null;
end $$;
revoke execute on function public.cs_customers_more() from public, anon;
grant execute on function public.cs_customers_more() to authenticated, service_role;

-- ---------------------------------------------------------------- 3. the shared filters' shapes
create or replace function public.cs_filters_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare k text; v jsonb;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'object' then return false; end if;
  for k, v in select * from jsonb_each(p) loop
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 12 then return false; end if;
    if k = 'moods' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('سعيد', 'متوسط', 'متضايق')) then return false; end if;
    elsif k = 'stars' then -- the three ranges of the drawing; the stars one by one were kept before it
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('1-3', '3-4', '4-5', '1', '2', '3', '4', '5')) then return false; end if;
    elsif k = 'team' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('1-3', '3-4', '4-5')) then return false; end if;
    elsif k = 'stages' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('استفسار', 'مهتم', 'عميل', 'عميل متكرر', 'VIP')) then return false; end if;
    elsif k = 'chans' then -- «messenger» was kept before the drawing (it reads as facebook)
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('x', 'snapchat', 'facebook', 'instagram', 'tiktok', 'google', 'organic', 'whatsapp', 'site', 'messenger')) then return false; end if;
    elsif k = 'pay' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('cod', 'card', 'souhoola', 'installments', 'wallet')) then return false; end if;
    elsif k = 'confirm' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('deposit', 'nodeposit')) then return false; end if;
    elsif k = 'orders' then -- «أكبر من» / «أصغر من» a number typed; before the drawing: [from, to]
      if exists (select 1 from jsonb_array_elements_text(v) t where t !~ '^(gt|lt):[0-9]{1,6}$')
         and (jsonb_array_length(v) <> 2 or exists (select 1 from jsonb_array_elements_text(v) t where t <> '' and t !~ '^[0-9]{1,6}$')) then return false; end if;
    elsif k = 'total' then -- the same two on the money; before the drawing: [n] (more than n)
      if exists (select 1 from jsonb_array_elements_text(v) t where t !~ '^(gt|lt):[0-9]{1,9}(\.[0-9]{1,2})?$')
         and (jsonb_array_length(v) <> 1 or exists (select 1 from jsonb_array_elements_text(v) t where t !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$')) then return false; end if;
    elsif k in ('last_order', 'last_active') then -- «عدد الأيام قبل» N · «خلال مدة محددة»: one of the system's periods or from..to
      if exists (select 1 from jsonb_array_elements_text(v) t where t !~ '^before:[0-9]{1,4}$'
           and t !~ '^within:(today|yesterday|last7|last14|last28|last30|last60|last90|thisWeek|lastWeek|thisMonth|lastMonth)$'
           and (t !~ '^within:([0-9]{4}-[0-9]{2}-[0-9]{2})?\.\.([0-9]{4}-[0-9]{2}-[0-9]{2})?$' or t = 'within:..')) then return false; end if;
    else return false;
    end if;
  end loop;
  return true;
exception when others then return false;
end $$;
revoke execute on function public.cs_filters_ok(jsonb) from public, anon;
grant execute on function public.cs_filters_ok(jsonb) to authenticated, service_role;
