-- «الرد الآلي» — المحرك ب: القرايات (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4 — 4a, decisions 19–23)
--
-- ar_customer_orders(customer) — a customer's own last orders, by his number (cs_customers.phone = norm_phone(orders.customer_phone) —
-- the same key the customers' register uses), for the auto-reply's answers about «my order». The server only (`service_role`): it reads
-- before any message goes out, never for a member. No phone, no address, no name in what it returns — the order's own facts.
create or replace function public.ar_customer_orders(p_customer uuid)
returns table (id bigint, number text, status text, status_custom text, confirm text, confirm_at date, deposit numeric, total numeric,
               placed_at timestamptz, archived boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.number, o.status, o.status_custom, o.confirm, o.confirm_at, o.deposit, o.total, o.placed_at, o.archived_at is not null
  from public.cs_customers c
  join public.orders o on c.phone is not null and c.phone <> '' and public.norm_phone(o.customer_phone) = c.phone
  where c.id = p_customer and c.merged_into is null and o.deleted_at is null
  order by o.placed_at desc nulls last
  limit 20
$$;
revoke execute on function public.ar_customer_orders(uuid) from public, anon, authenticated;
grant execute on function public.ar_customer_orders(uuid) to service_role;
