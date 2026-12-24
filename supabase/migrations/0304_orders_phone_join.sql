-- 0304 — the orders' phone without a function on every row (usage plan decision 29, 24 Dec — docs/superpowers/plans/2026-12-14-usage-architecture.md).
-- orders_v gave the phone through order_customer_phone(id) (0007): a SECURITY DEFINER plpgsql function on every row that asks has_perm
-- twice and reads the order again — ≈ 25 buffers and ≈ 0.5 ms a row. The orders page's one request (orders_screen, 0300 — 1,740
-- orders on live) spent ≈ 0.85 s of its ≈ 1 s there (its real calls ≈ 1.85 s on average), and every other orders_v read paid the same
-- per row. The same rule, read by joins the database plans once:
--   · orders.customer_phone_masked — mask_phone(customer_phone), kept by a trigger on every write of the phone; the members read it
--     (it is what every member without sensitive.customer_phone = F saw already);
--   · order_phones — the full phone, one row per order kept by a trigger, readable only with orders.view and
--     sensitive.customer_phone = F (its policy asks has_perm once per statement);
--   · orders_v — the full phone where the reader may read it, else the masked one.
-- Who reads what does not change: orders.view still opens the rows (orders_select), F reads the full phone, any other level the
-- masked one; the raw column stays closed to the members (no filter on it, no oracle — 0007's header), and order_customer_phone stays.
-- The server reads orders directly as before (orders_v is the members' view; service_role, which bypasses RLS, reads the full phone
-- through it now instead of null — no function reads it).

-- ---------------------------------------------------------------- the masked phone on the order

alter table public.orders add column if not exists customer_phone_masked text;

create or replace function public.orders_phone_mask() returns trigger
language plpgsql set search_path = public as $$
begin
  new.customer_phone_masked := public.mask_phone(new.customer_phone);
  return new;
end $$;
revoke execute on function public.orders_phone_mask() from public, anon, authenticated;

create or replace trigger orders_phone_mask before insert or update of customer_phone, customer_phone_masked on public.orders
  for each row execute function public.orders_phone_mask();

update public.orders set customer_phone_masked = public.mask_phone(customer_phone)
 where customer_phone_masked is distinct from public.mask_phone(customer_phone);

grant select (customer_phone_masked) on public.orders to authenticated, service_role;

-- ---------------------------------------------------------------- the full phone, for sensitive.customer_phone = F

create table if not exists public.order_phones (
  order_id bigint primary key references public.orders (id) on delete cascade,
  phone text
);
alter table public.order_phones enable row level security;
revoke all on public.order_phones from anon, authenticated;
grant select on public.order_phones to authenticated, service_role;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'order_phones' and policyname = 'order_phones_select') then
    create policy order_phones_select on public.order_phones for select to authenticated
      using ((select public.has_perm('orders.view')) <> 'N' and (select public.has_perm('sensitive.customer_phone')) = 'F');
  end if;
end $$;

create or replace function public.orders_phone_copy() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.order_phones (order_id, phone) values (new.id, new.customer_phone)
  on conflict (order_id) do update set phone = excluded.phone where public.order_phones.phone is distinct from excluded.phone;
  return null;
end $$;
revoke execute on function public.orders_phone_copy() from public, anon, authenticated;

create or replace trigger orders_phone_copy after insert or update of customer_phone on public.orders
  for each row execute function public.orders_phone_copy();

insert into public.order_phones (order_id, phone)
select o.id, o.customer_phone from public.orders o
on conflict (order_id) do update set phone = excluded.phone where public.order_phones.phone is distinct from excluded.phone;

-- ---------------------------------------------------------------- the view

-- 0284's columns, in the same order; only customer_phone is read differently
create or replace view public.orders_v with (security_invoker = true) as
 SELECT o.id, o.number, o.customer_name, coalesce(ph.phone, o.customer_phone_masked) AS customer_phone, o.customer_city, o.customer_address,
    o.payment_method, o.payment_title, o.status, o.woo_status, o.confirm, o.confirm_at, o.confirm_note, o.deposit, o.total, o.currency,
    o.note, o.customer_note, o.placed_at, o.woo_updated_at, o.cancel, o.ret, o.synced_at, o.created_at, o.updated_at, o.customer_state,
    o.bosta_tracking, o.bosta_state, o.bosta_delivery, o.bosta_cod, o.bosta_cod_error, o.bosta_district, o.archived_at, o.came_back,
    o.bosta_rate, o.bosta_rate_state, o.bosta_rate_trend, o.bosta_rate_at
   FROM public.orders o
   LEFT JOIN public.order_phones ph ON ph.order_id = o.id
  WHERE o.deleted_at IS NULL;
grant select on public.orders_v to authenticated;
