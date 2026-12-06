-- Tests for 0225 (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4 — 4a): «الرد الآلي» reads a customer's own orders.
--   * ar_customer_orders(customer): his orders by his number — not another's, not a deleted one, none for a merged customer;
--   * the server only: no member (authenticated) runs it.
-- Depends on 0001 … 0225. One transaction, rolled back; NOTICE 'rls_autoreply_reads: ok' only if every case passed. Live-safe: made-up orders.

begin;

insert into public.orders (id, number, customer_name, customer_phone, status, placed_at, total, deposit) values
  (922501, '922501', 'عميل الرد الآلي', '01055522501', 'جاري التنفيذ', now() - interval '2 days', 4200, 500),
  (922502, '922502', 'عميل الرد الآلي', '+201055522501', 'مكتمل', now() - interval '20 days', 1000, 0),
  (922503, '922503', 'عميل تاني', '01055522599', 'جاري التنفيذ', now() - interval '1 day', 900, 0),
  (922504, '922504', 'عميل الرد الآلي', '01055522501', 'ملغي', now() - interval '3 days', 700, 0);
update public.orders set deleted_at = now(), delete_reason = 'اختبار' where id = 922504;

do $$
declare c uuid; n int; o uuid;
begin
  select id into c from public.cs_customers where phone = public.norm_phone('01055522501');
  if c is null then raise exception 'case the orders made the customer failed'; end if;
  select count(*) into n from public.ar_customer_orders(c);
  if n <> 2 then raise exception 'case his two orders (one by +20) failed: %', n; end if;
  if exists (select 1 from public.ar_customer_orders(c) where number in ('922503', '922504')) then raise exception 'case never another''s or a deleted one failed'; end if;
  if (select number from public.ar_customer_orders(c) limit 1) <> '922501' then raise exception 'case the newest first failed'; end if;
  -- a merged customer: nothing (his orders are the one he was merged into)
  select id into o from public.cs_customers where phone = public.norm_phone('01055522599');
  update public.cs_customers set merged_into = o where id = c;
  if exists (select 1 from public.ar_customer_orders(c)) then raise exception 'case a merged customer reads nothing failed'; end if;
  -- the server only
  if has_function_privilege('authenticated', 'public.ar_customer_orders(uuid)', 'execute') then raise exception 'case no member runs it failed'; end if;
  if has_function_privilege('anon', 'public.ar_customer_orders(uuid)', 'execute') then raise exception 'case anon never runs it failed'; end if;
  if not has_function_privilege('service_role', 'public.ar_customer_orders(uuid)', 'execute') then raise exception 'case the server runs it failed'; end if;
  raise notice 'rls_autoreply_reads: ok';
end $$;

rollback;
