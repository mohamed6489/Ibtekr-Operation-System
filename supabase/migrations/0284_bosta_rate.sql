-- 0284 — «نسبة نجاح استلام العميل من بوسطة» (Safwat 22 Dec: «عايز اضيف نسبة نجاح استلام العميل من بوسطة … في الاوردارات اضيفها جمب
-- طريقة الدفع و في خدمة العملاء تتضاف تحت التقييم»; docs/superpowers/plans/2026-12-22-bosta-rate.md). Re-runnable.
--
-- The number is Bosta's own: the request the site's Bosta plugin sends at checkout (bosta-woocommerce 4.5.7, consignee/ranking —
-- woo-sync `bosta_rates` / `bosta_rate` send the same). Safwat's rules (the plan's decisions 1–4):
--   · an order takes the customer's rate when it comes, and keeps it (orders.bosta_rate*) — «كل أوردر بنسبته»;
--   · the customer's own row (cs_customers.bosta_rate*) is the latest: a new order of the same phone asks Bosta again, and when the
--     rate went up or down the arrow says so (bosta_rate_trend) on the new order and on the customer;
--   · a customer the screens open with no rate (no order since this went live) is asked once.
-- The server alone writes (bosta_rates_put — the first run that answers for an order wins, so two runs never undo an arrow); members
-- read an order's through orders_v and the customers' through cs_customers_bosta() (cs.view) — never a phone.
-- A new order pokes woo-sync (bosta_rate_poke — one call every 5 seconds at most, the way 0276 pokes notify); the 30-minute Bosta pull
-- (bosta_track) runs the same step, so an order a poke missed waits half an hour at most.
-- Depends on 0007 (orders), 0008 (sync_secret), 0034 (cs_customers), 0244 (orders_v).

-- ---------------------------------------------------------------- the columns
-- state: rated (a number) · new (Bosta has no history for the phone — «جديد على بوسطة») · none (no Egyptian mobile on the order) ·
-- failed (Bosta did not answer after its tries). trend: up / down against the customer's previous rate, null for the first / the same.
alter table public.orders
  add column if not exists bosta_rate numeric(5,2),
  add column if not exists bosta_rate_state text,
  add column if not exists bosta_rate_trend text,
  add column if not exists bosta_rate_at timestamptz,
  add column if not exists bosta_rate_tries smallint not null default 0;
alter table public.orders drop constraint if exists orders_bosta_rate_ck;
alter table public.orders add constraint orders_bosta_rate_ck check (
  (bosta_rate is null or bosta_rate between 0 and 100)
  and (bosta_rate_state is null or bosta_rate_state in ('rated', 'new', 'none', 'failed'))
  and (bosta_rate_trend is null or bosta_rate_trend in ('up', 'down'))
  and bosta_rate_tries between 0 and 20);

alter table public.cs_customers
  add column if not exists bosta_rate numeric(5,2),
  add column if not exists bosta_rate_state text,
  add column if not exists bosta_rate_trend text,
  add column if not exists bosta_rate_at timestamptz;
alter table public.cs_customers drop constraint if exists cs_customers_bosta_rate_ck;
alter table public.cs_customers add constraint cs_customers_bosta_rate_ck check (
  (bosta_rate is null or bosta_rate between 0 and 100)
  and (bosta_rate_state is null or bosta_rate_state in ('rated', 'new', 'none', 'failed'))
  and (bosta_rate_trend is null or bosta_rate_trend in ('up', 'down')));

-- members read the order's rate (orders_v below); nobody but the server writes it — the orders guard (0007) already refuses a member's
-- change of any synced column, and there is no update grant on these
grant select (bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at) on public.orders to authenticated;
grant select (bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at, bosta_rate_tries),
      update (bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at, bosta_rate_tries) on public.orders to service_role;
grant select (bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at),
      update (bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at) on public.cs_customers to service_role;

-- the orders still waiting for their rate (the run reads these, oldest first)
create index if not exists orders_bosta_rate_due on public.orders (placed_at)
  where bosta_rate_at is null and deleted_at is null and archived_at is null;

-- ---------------------------------------------------------------- the screens
-- the orders page reads the order's rate (0244's view + the four at the end)
create or replace view public.orders_v with (security_invoker = true) as
 SELECT id, number, customer_name, order_customer_phone(id) AS customer_phone, customer_city, customer_address, payment_method, payment_title,
    status, woo_status, confirm, confirm_at, confirm_note, deposit, total, currency, note, customer_note, placed_at, woo_updated_at,
    cancel, ret, synced_at, created_at, updated_at, customer_state, bosta_tracking, bosta_state, bosta_delivery, bosta_cod, bosta_cod_error,
    bosta_district, archived_at, came_back, bosta_rate, bosta_rate_state, bosta_rate_trend, bosta_rate_at
   FROM orders o
  WHERE deleted_at IS NULL;
grant select on public.orders_v to authenticated;

-- «خدمة العملاء» reads the customers' latest (cs.view — the same people cs_customers_list answers); the rate only, never the phone
create or replace function public.cs_customers_bosta()
returns table (id uuid, rate numeric, state text, trend text, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.has_perm('cs.view'), 'N') = 'N' then
    raise exception 'cs.view is needed' using errcode = '42501';
  end if;
  return query
  select c.id, c.bosta_rate, c.bosta_rate_state, c.bosta_rate_trend, c.bosta_rate_at
  from public.cs_customers c
  where c.merged_into is null and c.bosta_rate_at is not null;
end $$;
revoke execute on function public.cs_customers_bosta() from public, anon;
grant execute on function public.cs_customers_bosta() to authenticated, service_role;

-- ---------------------------------------------------------------- the server's write
-- p_orders: [{ id, rate, state, trend, at, tries }] — a row whose try failed and is not the last carries tries only (state / at null);
-- p_customers: [{ phone (norm_phone) | id, rate, state, trend, at, order_id }] — order_id = the order that decided it (written only when
-- this very call wrote that order), null = the one ask of a customer with no rate, by its id (written only while it still has none).
-- A merged customer's phone writes the customer it was merged into. One statement each: one live signal for the orders page.
create or replace function public.bosta_rates_put(p_orders jsonb default '[]'::jsonb, p_customers jsonb default '[]'::jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_orders bigint[]; v_customers integer := 0;
begin
  with x as (
    select * from jsonb_to_recordset(coalesce(p_orders, '[]'::jsonb)) as r(id bigint, rate numeric, state text, trend text, at timestamptz, tries smallint)
  ), u as (
    update public.orders o
       set bosta_rate = x.rate, bosta_rate_state = x.state, bosta_rate_trend = x.trend, bosta_rate_at = x.at,
           bosta_rate_tries = coalesce(x.tries, o.bosta_rate_tries)
      from x
     where o.id = x.id and o.bosta_rate_at is null
    returning o.id
  )
  select coalesce(array_agg(u.id), '{}'::bigint[]) into v_orders from u;

  with y as (
    select * from jsonb_to_recordset(coalesce(p_customers, '[]'::jsonb)) as r(id uuid, phone text, rate numeric, state text, trend text, at timestamptz, order_id bigint)
  ), t as (
    select distinct on (coalesce(m.merged_into, m.id)) coalesce(m.merged_into, m.id) as target, y.rate, y.state, y.trend, y.at, y.order_id
    from y join public.cs_customers m on (y.id is not null and m.id = y.id) or (y.id is null and m.phone = y.phone)
    where y.order_id is null or y.order_id = any (v_orders)
    order by coalesce(m.merged_into, m.id), y.at desc nulls last
  )
  update public.cs_customers c
     set bosta_rate = t.rate, bosta_rate_state = t.state, bosta_rate_trend = t.trend, bosta_rate_at = t.at
    from t
   where c.id = t.target and (t.order_id is not null or c.bosta_rate_at is null);
  get diagnostics v_customers = row_count;
  return jsonb_build_object('orders', coalesce(array_length(v_orders, 1), 0), 'customers', v_customers);
end $$;
revoke execute on function public.bosta_rates_put(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.bosta_rates_put(jsonb, jsonb) to service_role;

-- ---------------------------------------------------------------- the poke: a new order asks for its rate now
-- Nothing of the order is sent — only the action. One call every 5 seconds at most (sync_state «bosta_rate_poke»): a sync writing 50
-- orders pokes once, and the run reads every order still waiting. A missing pg_net / Vault (a plain Postgres, the tests) is no error:
-- the order waits for the 30-minute pull.
create or replace function public.bosta_rate_poke() returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_secret text; v_go boolean;
begin
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  insert into public.sync_state (key, value, updated_at) values ('bosta_rate_poke', '{}'::jsonb, now()) on conflict (key) do nothing;
  update public.sync_state set value = jsonb_build_object('at', now()), updated_at = now()
   where key = 'bosta_rate_poke'
     and (coalesce(value ->> 'at', '') = '' or (value ->> 'at')::timestamptz < now() - interval '5 seconds')
  returning true into v_go;
  if not coalesce(v_go, false) then return; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sync_secret';
  if v_secret is null or v_secret = '' then return; end if;
  perform net.http_post(
    url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Sync-Secret', v_secret),
    body := jsonb_build_object('action', 'bosta_rates'),
    timeout_milliseconds := 60000);
exception when others then return; -- a poke that could not be made is never an error of the order's write
end $$;
revoke execute on function public.bosta_rate_poke() from public, anon, authenticated;
grant execute on function public.bosta_rate_poke() to service_role;

create or replace function public.orders_bosta_rate_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.bosta_rate_poke(); return null; end $$;
revoke execute on function public.orders_bosta_rate_poke() from public, anon, authenticated;
drop trigger if exists orders_bosta_rate_poke on public.orders;
create trigger orders_bosta_rate_poke after insert on public.orders for each statement execute function public.orders_bosta_rate_poke();
