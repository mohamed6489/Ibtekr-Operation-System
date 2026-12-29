-- 0329 — «الطرف التالت»: the shops beside the site (Safwat 27–28 Dec — brief-bundles-thirdparty-seller-28-dec.md §2.2 and
-- bundles-thirdparty-code-map.md, his own decisions there). Additive and re-runnable. Applied to the live project before the merge.
--   orders.sold_on — «المتجر»: site (the default) · amazon · noon · jumia · etsy. Written by the server (an order's mirror row and the
--     pull), read by the member. NOT order_source_kind (the traffic source — untouched). The column is sold_on, never store: order_items.store
--     (the packing answer) and store_cfg()/IBSettings.store() (our own shop's platform) already own that word (code map §9).
--   tp_stores — the four shops, one row each: its key, the state (connected · needs_link · errors · unsupported), «إيقاف مؤقت», the last
--     sync and its last error, and the shop's settings (status_map: our status → the shop's own word; image: the photo requirements).
--   tp_rates — the commission, per shop × main category, with its `since` (like vendor_rates). The category's own row beats the shop's
--     default (category_id null). Read with sensitive.commission = F, written by tp_rate_set.
--   tp_products — the matching: one of our products ↔ one row of the shop (its SKU, its ASIN, its barcode, how it was matched, and the
--     price it sells for there with the numbers it was computed from). state: matched · review (a name alone) · unmatched.
--   tp_prices — the product's price record on each shop (who computed it, from which commission and margin, when). «سجل المنتج».
--   tp_orders — the shop's own order id ↔ our order (the mirror order), its address on the shop and its last known status. The unique
--     (store_id, external_id) is the dedupe: Noon repeats its events, and the same order must not become two.
--   tp_pushes — «غيّر الحالة على المنصة» as a queued request (who asked, which word) — the server sends it and records the answer; until
--     it answers, the order stays open here (decision 12: the platform wins, never a recorded close it did not confirm).
--   tp_state() · tp_store(key) · tp_products_list(key, state, q, limit) — reads (thirdparty.view).
--   tp_rate_set · tp_product_link · tp_product_unlink · tp_price_set · tp_status_push — writes (thirdparty.manage; the rate needs
--     sensitive.commission too). The column that names a shop is store_id (tp_stores.id), never `channel`: CHANNELS already means the
--     messaging channels in this system (code map §9).
--   thirdparty.view / thirdparty.manage: «الإدارة» و«العمليات والشحن» عرض وإدارة، والباقي من غير (T1's proposal — Safwat's answer changes
--     the row before the merge, not the function).
--   app_secret_name_ok: amazon · noon · jumia · etsy join the names a Vault key may carry (the cards live in «الإعدادات › الربط بالمنصات»).
--   data_wipe_map: tp_products/tp_prices sit in the products' section, tp_orders/tp_pushes in the orders' section (no new section — code
--     map §7). tp_stores/tp_rates are settings, in no wipe section.
-- No platform is called from here: the keys are the Vault's, and the pull / push are the server's (T2 / T3).

-- ---------------------------------------------------------------- «المتجر» on the order
alter table public.orders add column if not exists sold_on text not null default 'site';
alter table public.orders drop constraint if exists orders_sold_on_chk;
alter table public.orders add constraint orders_sold_on_chk check (sold_on in ('site', 'amazon', 'noon', 'jumia', 'etsy'));
create index if not exists orders_sold_on_idx on public.orders (sold_on, placed_at desc);
-- orders_v is security invoker: every column it names needs the reader's column grant, or every member's read of it fails
-- (permission denied for table orders). Members read it; the server reads and writes it (the pull, T2/T3)
grant select (sold_on) on public.orders to authenticated;
grant select (sold_on), insert (sold_on), update (sold_on) on public.orders to service_role;

-- 0304's columns, in the same order; only sold_on is added
create or replace view public.orders_v with (security_invoker = true) as
 SELECT o.id, o.number, o.customer_name, coalesce(ph.phone, o.customer_phone_masked) AS customer_phone, o.customer_city, o.customer_address,
    o.payment_method, o.payment_title, o.status, o.woo_status, o.confirm, o.confirm_at, o.confirm_note, o.deposit, o.total, o.currency,
    o.note, o.customer_note, o.placed_at, o.woo_updated_at, o.cancel, o.ret, o.synced_at, o.created_at, o.updated_at, o.customer_state,
    o.bosta_tracking, o.bosta_state, o.bosta_delivery, o.bosta_cod, o.bosta_cod_error, o.bosta_district, o.archived_at, o.came_back,
    o.bosta_rate, o.bosta_rate_state, o.bosta_rate_trend, o.bosta_rate_at, o.sold_on
   FROM public.orders o
   LEFT JOIN public.order_phones ph ON ph.order_id = o.id
  WHERE o.deleted_at IS NULL;
grant select on public.orders_v to authenticated;

-- ---------------------------------------------------------------- orders_screen: the same body as 0300 with sold_on added
-- The columns are written by name in three places (the screen, the archive and a refetch) — 0300's own warning. Only the one column is
-- added; nothing else in the function changes.
create or replace function public.orders_screen(p_from timestamptz default null, p_old boolean default false, p_ids bigint[] default null)
returns json
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with ord as materialized (
    select x.* from (
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at, v.sold_on
         from public.orders_v v
        where p_ids is null and v.placed_at >= p_from
        order by v.placed_at desc, v.id desc
        limit 5000)
      union all
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at, v.sold_on
         from public.orders_v v
        where p_ids is null and coalesce(p_old, false) and v.placed_at < p_from and v.archived_at is not null
        order by v.placed_at desc, v.id desc
        limit 5000)
      union all
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at, v.sold_on
         from public.orders_v v
        where p_ids is not null and v.id = any (p_ids)
        limit 500)
    ) x
  ), it as materialized (
    select i.id, i.order_id, i.sub_order_id, i.product_id, i.sku, i.name, i.qty, i.total, i.vendor_id, i.status, i.expected_at, i.comment,
           i.ready_at, i.waybill, i.pulled, i.ret, i.store, i.removed, i.commission_rate, i.commission_fee, i.special, i.special_total,
           i.note_files
      from public.order_items i
     where i.order_id in (select o.id from ord o)
  ), su as (
    select s.id, s.order_id, s.vendor_id, s.woo_order_id, s.woo_status
      from public.sub_orders s
     where s.order_id in (select o.id from ord o)
  ), cu as (
    select r.id, r.status_custom
      from public.orders r
     where r.id in (select o.id from ord o) and r.status_custom is not null
  ), pr as (
    select p.sku, p.image_url, p.permalink, p.lang
      from public.products p
     where p.sku in (select distinct i.sku from it i where not i.removed and i.sku is not null)
  ), ld as (
    select l.product_id, l.days
      from public.product_lead_days l
     where l.product_id in (select distinct i.product_id from it i where i.product_id is not null)
  ), sh as (
    select s.order_id, round(sum(coalesce(s.amount, 0))::numeric, 2) as amount
      from public.order_shipments s
     where s.payer = 'customer' and s.order_id in (select o.id from ord o)
     group by s.order_id
  )
  select json_build_object(
    'orders',   coalesce((select json_agg(o order by o.placed_at desc, o.id desc) from ord o), '[]'::json),
    'items',    coalesce((select json_agg(i order by i.id) from it i), '[]'::json),
    'subs',     coalesce((select json_agg(s order by s.id) from su s), '[]'::json),
    'customs',  coalesce((select json_agg(c order by c.id) from cu c), '[]'::json),
    'products', coalesce((select json_agg(p) from pr p), '[]'::json),
    'leads',    coalesce((select json_agg(l) from ld l), '[]'::json),
    'ships',    coalesce((select json_agg(h order by h.order_id) from sh h), '[]'::json),
    'vendors',  coalesce((select json_agg(json_build_object('id', v.id, 'name', v.name, 'lead_days', v.lead_days) order by v.id)
                            from public.vendors v
                           where p_ids is null
                              or v.id in (select i.vendor_id from it i where i.vendor_id is not null
                                          union select s.vendor_id from su s where s.vendor_id is not null)), '[]'::json),
    'statuses', case when p_ids is null then coalesce((select json_agg(json_build_object('system_status', m.system_status, 'woo_status', m.woo_status,
                                                        'direction', m.direction, 'sort', m.sort, 'base', m.base) order by m.sort)
                                                        from public.status_map m), '[]'::json) end,
    'states',   case when p_ids is null then coalesce((select json_agg(json_build_object('code', w.code, 'name', w.name) order by w.code)
                                                        from public.woo_states w), '[]'::json) end,
    'archived', case when p_ids is null then (select count(*) from public.orders_v a where a.archived_at is not null) end
  );
$$;

comment on function public.orders_screen(timestamptz, boolean, bigint[]) is
  'The orders page in one request (0300 — usage plan decision 24): orders_v rows (placed from p_from on, and with p_old the archived ones before it — or the orders p_ids names), their lines, sub-orders, added statuses, product pictures, making days and customer shipping charges, with vendors, statuses, states and the archive''s count. Security invoker: the member''s own RLS and column grants.';

revoke execute on function public.orders_screen(timestamptz, boolean, bigint[]) from public, anon;
grant execute on function public.orders_screen(timestamptz, boolean, bigint[]) to authenticated, service_role;

-- ---------------------------------------------------------------- the four shops
create table if not exists public.tp_stores (
  id bigint generated always as identity primary key,
  key text not null unique check (key in ('amazon', 'noon', 'jumia', 'etsy')),
  state text not null default 'needs_link' check (state in ('connected', 'needs_link', 'errors', 'unsupported')),
  paused boolean not null default false,
  last_sync_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and length(settings::text) <= 8000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
insert into public.tp_stores (key, state, settings) values
  ('amazon', 'needs_link', '{"status_map": {"قيد الانتظار": "Pending", "جاري التنفيذ": "Unshipped", "جاهز للشحن": "Unshipped", "قيد الشحن": "Shipped", "مكتمل": "Shipped", "ملغي": "Canceled", "فشل": "Canceled"}}'::jsonb),
  ('noon', 'needs_link', '{}'::jsonb), ('jumia', 'needs_link', '{}'::jsonb), ('etsy', 'needs_link', '{}'::jsonb)
on conflict (key) do nothing;
alter table public.tp_stores enable row level security;
drop policy if exists tp_stores_select on public.tp_stores;
create policy tp_stores_select on public.tp_stores for select to authenticated using ((select public.has_perm('thirdparty.view')) <> 'N');
revoke all on public.tp_stores from anon, authenticated;
grant select on public.tp_stores to authenticated;
grant select, insert, update, delete on public.tp_stores to service_role;

create table if not exists public.tp_rates (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.tp_stores(id) on delete cascade,
  category_id bigint, -- null = the whole shop; else a main category (woo_categories)
  pct numeric(5, 2) not null check (pct >= 0 and pct < 100),
  since date not null default current_date,
  set_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (store_id, category_id, since)
);
create index if not exists tp_rates_lookup_idx on public.tp_rates (store_id, category_id, since desc);
alter table public.tp_rates enable row level security;
drop policy if exists tp_rates_select on public.tp_rates;
create policy tp_rates_select on public.tp_rates for select to authenticated
  using ((select public.has_perm('thirdparty.view')) <> 'N' and (select public.has_perm('sensitive.commission')) = 'F');
revoke all on public.tp_rates from anon, authenticated;
grant select on public.tp_rates to authenticated;
grant select, insert, update, delete on public.tp_rates to service_role;

create table if not exists public.tp_products (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.tp_stores(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  channel_sku text check (channel_sku is null or char_length(channel_sku) <= 80),
  asin text check (asin is null or char_length(asin) <= 40),
  barcode text check (barcode is null or char_length(barcode) <= 40),
  channel_name text check (channel_name is null or char_length(channel_name) <= 300),
  method text not null default 'manual' check (method in ('sku', 'barcode', 'name', 'manual')),
  state text not null default 'matched' check (state in ('matched', 'review', 'unmatched')),
  price numeric(12, 2) check (price is null or price > 0),
  commission_pct numeric(5, 2) check (commission_pct is null or (commission_pct >= 0 and commission_pct < 100)),
  margin_pct numeric(5, 2) check (margin_pct is null or (margin_pct >= 0 and margin_pct < 100)),
  maker_price numeric(12, 2) check (maker_price is null or maker_price >= 0),
  price_at timestamptz,
  price_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, product_id)
);
create index if not exists tp_products_state_idx on public.tp_products (store_id, state);
alter table public.tp_products enable row level security;
drop policy if exists tp_products_select on public.tp_products;
create policy tp_products_select on public.tp_products for select to authenticated using ((select public.has_perm('thirdparty.view')) <> 'N');
revoke all on public.tp_products from anon, authenticated;
-- the four numbers that are money never reach a member without sensitive.commission (review H1, rule D13): the table's grant is a
-- column list, and the commission and the margin are read from the functions only — and those hide them too
grant select (id, store_id, product_id, channel_sku, asin, barcode, channel_name, method, state, price, price_at, created_at, updated_at)
  on public.tp_products to authenticated;
grant select, insert, update, delete on public.tp_products to service_role;

create table if not exists public.tp_prices (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.tp_stores(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  price numeric(12, 2) not null check (price > 0),
  commission_pct numeric(5, 2),
  margin_pct numeric(5, 2),
  maker_price numeric(12, 2),
  set_by uuid references public.profiles(id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists tp_prices_product_idx on public.tp_prices (product_id, at desc);
alter table public.tp_prices enable row level security;
drop policy if exists tp_prices_select on public.tp_prices;
create policy tp_prices_select on public.tp_prices for select to authenticated
  using ((select public.has_perm('thirdparty.view')) <> 'N' and (select public.has_perm('sensitive.commission')) = 'F');
revoke all on public.tp_prices from anon, authenticated;
grant select on public.tp_prices to authenticated;
grant select, insert, update, delete on public.tp_prices to service_role;

create table if not exists public.tp_orders (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.tp_stores(id) on delete cascade,
  external_id text not null check (char_length(external_id) between 1 and 120),
  order_id bigint references public.orders(id) on delete set null,
  url text check (url is null or (url ~ '^https://' and char_length(url) <= 500)),
  status_platform text check (status_platform is null or char_length(status_platform) <= 60),
  status_ours text check (status_ours is null or char_length(status_ours) <= 60),
  fault text check (fault is null or char_length(fault) <= 300),
  ship_by timestamptz, -- the platform's own ship-by date: it, not our making days, decides a late platform order (brief §2.9.6)
  at timestamptz not null default now(),
  unique (store_id, external_id)
);
create index if not exists tp_orders_order_idx on public.tp_orders (order_id);
alter table public.tp_orders enable row level security;
drop policy if exists tp_orders_select on public.tp_orders;
create policy tp_orders_select on public.tp_orders for select to authenticated using ((select public.has_perm('orders.view')) <> 'N');
revoke all on public.tp_orders from anon, authenticated;
grant select on public.tp_orders to authenticated;
grant select, insert, update, delete on public.tp_orders to service_role;

create table if not exists public.tp_pushes (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.tp_stores(id) on delete cascade,
  order_id bigint not null references public.orders(id) on delete cascade,
  status text not null check (char_length(status) between 1 and 60),
  state text not null default 'queued' check (state in ('queued', 'sent', 'refused')),
  answer text check (answer is null or char_length(answer) <= 300),
  asked_by uuid references public.profiles(id) on delete set null,
  at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists tp_pushes_todo_idx on public.tp_pushes (id) where state = 'queued';
alter table public.tp_pushes enable row level security;
drop policy if exists tp_pushes_select on public.tp_pushes;
create policy tp_pushes_select on public.tp_pushes for select to authenticated using ((select public.has_perm('orders.view')) <> 'N');
revoke all on public.tp_pushes from anon, authenticated;
grant select on public.tp_pushes to authenticated;
grant select, insert, update, delete on public.tp_pushes to service_role;

-- ---------------------------------------------------------------- the reads
-- every function takes the shop's key (amazon · noon · jumia · etsy) and resolves store_id itself: the page never sees an id it did not read
create or replace function public.tp_state() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if coalesce(public.has_perm('thirdparty.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object('at', now(),
    'stores', coalesce((select jsonb_agg(jsonb_build_object('key', c.key, 'state', c.state, 'paused', c.paused, 'last_sync_at', c.last_sync_at,
        'last_error', c.last_error, 'products', (select count(*) from public.tp_products p where p.store_id = c.id),
        'review', (select count(*) from public.tp_products p where p.store_id = c.id and p.state <> 'matched'),
        'orders', (select count(*) from public.tp_orders o where o.store_id = c.id),
        'rate', case when coalesce(public.has_perm('sensitive.commission'), 'N') = 'F'
          then (select r.pct from public.tp_rates r where r.store_id = c.id and r.category_id is null order by r.since desc limit 1) else null end) order by c.key)
      from public.tp_stores c), '[]'::jsonb),
    'kpis', jsonb_build_object(
      'stores_connected', (select count(*) from public.tp_stores where state = 'connected'),
      'orders_30', (select count(*) from public.orders o where o.sold_on <> 'site' and o.placed_at >= now() - interval '30 days'),
      'products', (select count(*) from public.tp_products),
      'review', (select count(*) from public.tp_products where state <> 'matched'),
      'faults', (select count(*) from public.tp_orders where fault is not null)))
    into v;
  return v;
end $$;
revoke execute on function public.tp_state() from public, anon;
grant execute on function public.tp_state() to authenticated, service_role;

create or replace function public.tp_store(p_store text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if coalesce(public.has_perm('thirdparty.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  select jsonb_build_object('key', c.key, 'state', c.state, 'paused', c.paused, 'last_sync_at', c.last_sync_at, 'last_error', c.last_error,
    'settings', case when coalesce(public.has_perm('sensitive.commission'), 'N') = 'F' then c.settings else '{}'::jsonb end,
    'rates', case when coalesce(public.has_perm('sensitive.commission'), 'N') = 'F'
      then coalesce((select jsonb_agg(jsonb_build_object('category_id', r.category_id, 'pct', r.pct, 'since', r.since) order by r.since desc)
        from public.tp_rates r where r.store_id = c.id), '[]'::jsonb) else '[]'::jsonb end,
    'counts', jsonb_build_object('products', (select count(*) from public.tp_products p where p.store_id = c.id),
      'review', (select count(*) from public.tp_products p where p.store_id = c.id and p.state <> 'matched'),
      'orders', (select count(*) from public.tp_orders o where o.store_id = c.id),
      'faults', (select count(*) from public.tp_orders o where o.store_id = c.id and o.fault is not null)))
    into v from public.tp_stores c where c.key = p_store;
  return coalesce(v, '{}'::jsonb);
end $$;
revoke execute on function public.tp_store(text) from public, anon;
grant execute on function public.tp_store(text) to authenticated, service_role;

create or replace function public.tp_products_list(p_store text, p_state text default null, p_q text default null, p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if coalesce(public.has_perm('thirdparty.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(x order by x ->> 'product_name'), '[]'::jsonb) into v from (
    select jsonb_build_object('channel_sku', cp.channel_sku, 'asin', cp.asin, 'barcode', cp.barcode, 'channel_name', cp.channel_name,
        'state', cp.state, 'method', cp.method, 'product_id', cp.product_id, 'product_sku', pr.sku, 'product_name', pr.name,
        'product_image', pr.image_url, 'price', cp.price, 'margin_pct', case when coalesce(public.has_perm('sensitive.commission'), 'N') = 'F' then cp.margin_pct else null end, 'at', cp.updated_at) x
      from public.tp_products cp
      join public.tp_stores s on s.id = cp.store_id
      join public.products pr on pr.id = cp.product_id
      where s.key = p_store and (p_state is null or cp.state = p_state)
        and (p_q is null or cp.channel_sku ilike '%' || p_q || '%' or pr.sku ilike '%' || p_q || '%' or pr.name ilike '%' || p_q || '%')
      limit least(greatest(coalesce(p_limit, 200), 1), 1000)) t;
  return v;
end $$;
revoke execute on function public.tp_products_list(text, text, text, int) from public, anon;
grant execute on function public.tp_products_list(text, text, text, int) to authenticated, service_role;

-- ---------------------------------------------------------------- the writes (thirdparty.manage; the rate needs sensitive.commission too)
create or replace function public.tp_rate_set(p_store text, p_category bigint, p_pct numeric, p_since date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; sid bigint;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(public.has_perm('sensitive.commission'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if p_pct is null or p_pct < 0 or p_pct >= 100 then raise exception 'invalid: pct' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  insert into public.tp_rates (store_id, category_id, pct, since, set_by)
    values (sid, p_category, p_pct, coalesce(p_since, current_date), auth.uid())
    on conflict (store_id, category_id, since) do update set pct = excluded.pct, set_by = excluded.set_by
    returning jsonb_build_object('category_id', category_id, 'pct', pct, 'since', since) into v;
  update public.tp_stores set updated_at = now(), updated_by = auth.uid() where id = sid;
  return v;
end $$;
revoke execute on function public.tp_rate_set(text, bigint, numeric, date) from public, anon;
grant execute on function public.tp_rate_set(text, bigint, numeric, date) to authenticated, service_role;

create or replace function public.tp_product_link(p_store text, p_product bigint, p_sku text default null, p_asin text default null,
  p_barcode text default null, p_method text default 'manual', p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; sid bigint; m text := coalesce(nullif(p_method, ''), 'manual');
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if m not in ('sku', 'barcode', 'name', 'manual') then raise exception 'invalid: method' using errcode = '22023'; end if;
  if not exists (select 1 from public.products where id = p_product) then raise exception 'invalid: product' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  insert into public.tp_products (store_id, product_id, channel_sku, asin, barcode, channel_name, method, state, updated_at)
    values (sid, p_product, nullif(p_sku, ''), nullif(p_asin, ''), nullif(p_barcode, ''), nullif(p_name, ''), m,
      case when m = 'name' then 'review' else 'matched' end, now())
    on conflict (store_id, product_id) do update set channel_sku = coalesce(excluded.channel_sku, public.tp_products.channel_sku),
      asin = coalesce(excluded.asin, public.tp_products.asin), barcode = coalesce(excluded.barcode, public.tp_products.barcode),
      channel_name = coalesce(excluded.channel_name, public.tp_products.channel_name), method = excluded.method,
      state = excluded.state, updated_at = now()
    returning jsonb_build_object('product_id', product_id, 'state', state, 'method', method) into v;
  return v;
end $$;
revoke execute on function public.tp_product_link(text, bigint, text, text, text, text, text) from public, anon;
grant execute on function public.tp_product_link(text, bigint, text, text, text, text, text) to authenticated, service_role;

create or replace function public.tp_product_unlink(p_store text, p_product bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; sid bigint;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  delete from public.tp_products where store_id = sid and product_id = p_product;
  get diagnostics n = row_count;
  return jsonb_build_object('removed', n);
end $$;
revoke execute on function public.tp_product_unlink(text, bigint) from public, anon;
grant execute on function public.tp_product_unlink(text, bigint) to authenticated, service_role;

-- the price on the shop, kept with the numbers it came from (the product's record). The rules are the file's (IBThirdPartyRules):
-- this function only refuses what cannot be true, so a wrong number can never sit in the record as if it were computed.
create or replace function public.tp_price_set(p_store text, p_product bigint, p_price numeric, p_commission numeric default null,
  p_margin numeric default null, p_maker numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; sid bigint;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  -- the price on the shop is computed from the commission: without it there is nothing to compute with (review H1-5)
  if coalesce(public.has_perm('sensitive.commission'), 'N') <> 'F' then raise exception 'forbidden: commission' using errcode = '42501'; end if;
  if p_price is null or p_price <= 0 then raise exception 'invalid: price' using errcode = '22023'; end if;
  if p_commission is not null and (p_commission < 0 or p_commission >= 100) then raise exception 'invalid: commission' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  if not exists (select 1 from public.tp_products where store_id = sid and product_id = p_product) then raise exception 'invalid: not linked' using errcode = '22023'; end if;
  insert into public.tp_prices (store_id, product_id, price, commission_pct, margin_pct, maker_price, set_by)
    values (sid, p_product, p_price, p_commission, p_margin, p_maker, auth.uid());
  update public.tp_products set price = p_price, commission_pct = p_commission, margin_pct = p_margin, maker_price = p_maker,
    price_at = now(), price_by = auth.uid(), updated_at = now() where store_id = sid and product_id = p_product
    returning jsonb_build_object('price', price, 'margin_pct', margin_pct, 'commission_pct', commission_pct) into v;
  return v;
end $$;
revoke execute on function public.tp_price_set(text, bigint, numeric, numeric, numeric, numeric) from public, anon;
grant execute on function public.tp_price_set(text, bigint, numeric, numeric, numeric, numeric) to authenticated, service_role;

-- «غيّر الحالة على المنصة»: queued, never sent from here. The server (T4) sends it and writes the answer; the order stays open here
-- until the shop's own status comes back (decision 12).
create or replace function public.tp_status_push(p_store text, p_order bigint, p_status text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; sid bigint;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if coalesce(trim(p_status), '') = '' then raise exception 'invalid: status' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  if not exists (select 1 from public.tp_orders o where o.store_id = sid and o.order_id = p_order) then raise exception 'invalid: no store order' using errcode = '22023'; end if;
  if exists (select 1 from public.orders o where o.id = p_order and o.archived_at is not null) then raise exception 'invalid: archived' using errcode = '22023'; end if;
  insert into public.tp_pushes (store_id, order_id, status, asked_by) values (sid, p_order, trim(p_status), auth.uid())
    returning jsonb_build_object('id', id, 'state', state) into v;
  return v;
end $$;
revoke execute on function public.tp_status_push(text, bigint, text) from public, anon;
grant execute on function public.tp_status_push(text, bigint, text) to authenticated, service_role;

-- ---------------------------------------------------------------- the live signal (the page reloads itself; code map §7)
do $$
declare t text;
begin
  foreach t in array array['tp_stores', 'tp_rates', 'tp_products', 'tp_prices', 'tp_orders', 'tp_pushes'] loop
    execute format('drop trigger if exists %I_live on public.%I', t, t);
    execute format('create trigger %I_live after insert or update or delete on public.%I for each statement execute function public.live_changed(%L)', t, t, 'thirdparty');
  end loop;
end $$;

-- ---------------------------------------------------------------- the permissions
-- «الإدارة» and «العمليات والشحن» see and manage; everyone else has nothing (T1's proposal — Safwat's answer changes this row).
update public.roles r set permissions = d.perms || r.permissions
from (values
  ('admin', '{"thirdparty.view":"F","thirdparty.manage":"F"}'::jsonb),
  ('ops',   '{"thirdparty.view":"F","thirdparty.manage":"F"}'::jsonb)
) as d(id, perms)
where r.id = d.id;

-- ---------------------------------------------------------------- Etsy's OAuth state (settings-admin etsy_start / etsy_callback)
-- the link's state and PKCE verifier sit in cs_oauth_states like the ads' links: 'etsy' joins the live check as it stands (0214's
-- definition, read from the project 28 Dec), and nothing else in it changes
alter table public.cs_oauth_states drop constraint if exists cs_oauth_states_channel_check;
alter table public.cs_oauth_states add constraint cs_oauth_states_channel_check
  check (channel = any (array['messenger', 'instagram', 'ads_tiktok', 'ads_google', 'etsy']) or channel ~ '^wa[1-9][0-9]?$');

-- ---------------------------------------------------------------- the four Vault names (the cards are «الإعدادات › الربط بالمنصات»)
-- 0324's list (the newest — Google Search Console's 'gsc' is in it) with the four shops added; nothing else changes
create or replace function public.app_secret_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name in ('woo', 'anthropic', 'openai', 'gemini', 'elevenlabs', 'higgsfield', 'magnific_api', 'resend',
                    'airtable', 'sheets', 'paymob', 'bosta', 'n8n', 'github', 'figma', 'shopify', 'youtube', 'serpapi', 'fal', 'runway', 'kling',
                    'azure', 'cloudflare', 'gsc', 'amazon', 'noon', 'jumia', 'etsy')
      or p_name ~ '^(mcp|custom)_[a-z0-9][a-z0-9_]{0,39}$'
$$;
revoke execute on function public.app_secret_name_ok(text) from public, anon;

-- ---------------------------------------------------------------- «امسح كل حاجة»: the tables sit in the existing sections (no new section)
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null then raise exception '0329: data_wipe_map is missing'; end if;
  if d not like '%tp_products%' then
    d := replace(d, '(''products'', ''product_commissions'')', '(''products'', ''product_commissions''), (''products'', ''tp_products''), (''products'', ''tp_prices'')');
    if d not like '%tp_products%' then raise exception '0329: data_wipe_map has no product_commissions to sit next to'; end if;
  end if;
  if d not like '%tp_orders%' then
    d := replace(d, '(''orders'', ''order_events'')', '(''orders'', ''order_events''), (''orders'', ''tp_orders''), (''orders'', ''tp_pushes'')');
    if d not like '%tp_orders%' then raise exception '0329: data_wipe_map has no order_events to sit next to'; end if;
  end if;
  execute d;
end $$;
