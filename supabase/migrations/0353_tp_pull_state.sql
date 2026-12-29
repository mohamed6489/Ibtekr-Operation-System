-- 0353 — «الطرف التالت»: where a pull of a shop's products got to (T2, 28 Dec — docs/superpowers/plans/2026-12-28-third-party.md, T2).
-- The pull walks the shop page by page with its own cursor; this row is the bookmark, so a run that is cut in the middle starts where it
-- stopped instead of at the first page (the same idea as woo-sync's cursor). One row per shop.
--   store      tp_stores.key ('amazon' · 'noon' · 'jumia' · 'etsy')
--   cursor     the shop's own cursor / offset of the next page
--   page       how many pages were walked in the last run
--   done       the last run reached the end of the shop's list
--   last_run   when the last run started; count = how many rows it read
-- Read and written by the server only (service_role): the page reads the result through tp_state / tp_products_list, never this row.
-- Re-runnable. No policy for a member and no grant to authenticated: the bookmark is the server's, and a member has no reason to move it.

create table if not exists public.tp_pull_state (
  store text primary key check (store in ('amazon', 'noon', 'jumia', 'etsy')),
  cursor text check (cursor is null or char_length(cursor) <= 500),
  page int not null default 0 check (page >= 0),
  done boolean not null default false,
  last_run timestamptz,
  cycle_at timestamptz, -- when the cycle the cursor belongs to started (a run that resumes keeps it — review T2-v2 H3)
  "count" int not null default 0 check ("count" >= 0),
  updated_at timestamptz not null default now()
);
alter table public.tp_pull_state enable row level security;
revoke all on public.tp_pull_state from anon, authenticated;
grant all on public.tp_pull_state to service_role;

-- ---------------------------------------------------------------- what a pulled row carries
-- A pull keeps the shop's own row (channel_ref: Jumia's variation id, or the product's id when it has no variations), the variation it
-- matched (variation_id: a variation's SKU is that variation, never the parent product — CLAUDE.md and §2.6 of the brief), and the image
-- the «قارن» popup shows beside ours (channel_image). A row the pull could not match has no product of ours at all: «مش لاقيينه».
alter table public.tp_products add column if not exists channel_ref text;
alter table public.tp_products add column if not exists channel_image text;
alter table public.tp_products add column if not exists variation_id text;
alter table public.tp_products drop constraint if exists tp_products_channel_ref_check;
alter table public.tp_products add constraint tp_products_channel_ref_check check (channel_ref is null or char_length(channel_ref) <= 80);
alter table public.tp_products drop constraint if exists tp_products_channel_image_check;
alter table public.tp_products add constraint tp_products_channel_image_check check (channel_image is null or char_length(channel_image) <= 500);
alter table public.tp_products drop constraint if exists tp_products_variation_id_check;
alter table public.tp_products add constraint tp_products_variation_id_check check (variation_id is null or char_length(variation_id) <= 80);
alter table public.tp_products alter column product_id drop not null;
-- a row the pull matched to nothing was matched by no way at all: its method is «none». 0329's check knew only the four ways a link is
-- made, and refused every page with an unmatched row in it (review T2-v1 — tried on Postgres 16, 23514)
alter table public.tp_products drop constraint if exists tp_products_method_check;
alter table public.tp_products add constraint tp_products_method_check check (method in ('sku', 'barcode', 'name', 'manual', 'none'));
-- a pulled row is kept by the shop's own row (channel_ref), and one product of ours may sit on more than one row of the shop — its
-- variations matched by name, or the same product listed twice — so only the manager's own link (no shop row) is one per (product,
-- variation). The ref index is not partial: the pull's upsert is ON CONFLICT (store_id, channel_ref), the way PostgREST sends it, and
-- Postgres infers no partial index from that (42P10); a manual row has no ref, and nulls never meet in a unique index
-- (review T2-v1 — both were tried on Postgres 16: the partial index refused the upsert, and two rows of one product refused the page).
alter table public.tp_products drop constraint if exists tp_products_store_id_product_id_key;
drop index if exists public.tp_products_link_uniq;
create unique index tp_products_link_uniq on public.tp_products (store_id, product_id, coalesce(variation_id, ''))
  where product_id is not null and channel_ref is null;
drop index if exists public.tp_products_ref_uniq;
create unique index tp_products_ref_uniq on public.tp_products (store_id, channel_ref);
grant select (channel_ref, channel_image, variation_id) on public.tp_products to authenticated;

-- the manager's link is the manual one (no shop row, no variation): an update of the manual row that is there, else a new row — a
-- pulled row of the same product is the shop's and stays as the pull wrote it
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
  update public.tp_products set channel_sku = coalesce(nullif(p_sku, ''), channel_sku), asin = coalesce(nullif(p_asin, ''), asin),
    barcode = coalesce(nullif(p_barcode, ''), barcode), channel_name = coalesce(nullif(p_name, ''), channel_name), method = m,
    state = case when m = 'name' then 'review' else 'matched' end, updated_at = now()
    where store_id = sid and product_id = p_product and variation_id is null and channel_ref is null -- the manual row, never a pulled one
    returning jsonb_build_object('product_id', product_id, 'state', state, 'method', method) into v;
  if v is null then
    insert into public.tp_products (store_id, product_id, channel_sku, asin, barcode, channel_name, method, state, updated_at)
      values (sid, p_product, nullif(p_sku, ''), nullif(p_asin, ''), nullif(p_barcode, ''), nullif(p_name, ''), m,
        case when m = 'name' then 'review' else 'matched' end, now())
      returning jsonb_build_object('product_id', product_id, 'state', state, 'method', method) into v;
  end if;
  return v;
end $$;
revoke execute on function public.tp_product_link(text, bigint, text, text, text, text, text) from public, anon;
grant execute on function public.tp_product_link(text, bigint, text, text, text, text, text) to authenticated, service_role;

-- (the list the page reads is defined once, after the row's own marks are added: «seen_at» · «gone» · «link_refused» · «confirmed_at» —
-- review T2-v2, the light items 2: one definition in this file, not two)

-- ---------------------------------------------------------------- «امسح كل حاجة»: the bookmark is wiped with the products it bookmarks
-- 0329 put tp_products and tp_prices in the products' section; a wipe that empties them must empty the pull's place too, or the next pull
-- starts from the middle of a list that was emptied. Patched on the live definition, never written from an old copy (0325 · 0329).
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null then raise exception '0353: data_wipe_map is missing'; end if;
  if d not like '%tp_pull_state%' then
    d := replace(d, '(''products'', ''tp_products'')', '(''products'', ''tp_products''), (''products'', ''tp_pull_state'')');
    if d not like '%tp_pull_state%' then raise exception '0353: data_wipe_map has no tp_products to sit next to'; end if;
  end if;
  execute d;
end $$;

-- ---------------------------------------------------------------- v2 (review T2-v1): the row the admin decided on, and the one that left the shop
--   seen_at      when a pull last saw this row of the shop (a row the run did not see is `gone`, never deleted)
--   gone         the shop's list ended and this row was not in it — shown as «اتشال من المتجر», kept
--   link_refused the admin took this row's link off: the pull never links it again until someone links it by hand
--   confirmed_at when a «محتاجة مراجعة» row was confirmed (or linked) by a member — `method = 'manual'` from then on
alter table public.tp_products add column if not exists seen_at timestamptz;
alter table public.tp_products add column if not exists gone boolean not null default false;
alter table public.tp_products add column if not exists link_refused boolean not null default false;
alter table public.tp_products add column if not exists confirmed_at timestamptz;
grant select (seen_at, gone, link_refused, confirmed_at) on public.tp_products to authenticated;
create index if not exists tp_products_seen_idx on public.tp_products (store_id, seen_at);

-- «أكّد المطابقة»: a row the rules put in «محتاجة مراجعة» (a name that agrees) becomes a link the admin decided — manual, by the ref
create or replace function public.tp_product_confirm(p_store text, p_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; sid bigint;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if coalesce(trim(p_ref), '') = '' then raise exception 'invalid: ref' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  update public.tp_products set state = 'matched', method = 'manual', confirmed_at = now(), link_refused = false, updated_at = now()
    where store_id = sid and channel_ref = p_ref and product_id is not null
    returning jsonb_build_object('product_id', product_id, 'variation_id', variation_id, 'state', state, 'method', method) into v;
  if v is null then raise exception 'invalid: ref' using errcode = '22023'; end if;
  return v;
end $$;
revoke execute on function public.tp_product_confirm(text, text) from public, anon;
grant execute on function public.tp_product_confirm(text, text) to authenticated, service_role;

-- «اربط بمنتج»: a row the rules found nothing for («مش لاقيينه») is linked by hand, to a product and — when it is one — its variation
create or replace function public.tp_product_link_ref(p_store text, p_ref text, p_product bigint, p_variation text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; sid bigint;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if coalesce(trim(p_ref), '') = '' then raise exception 'invalid: ref' using errcode = '22023'; end if;
  -- the product is one of our records (review T2-v3): not a variation, not trashed, and not the Arabic copy of an English product — the
  -- page offers only those (IBProductFind on IBProducts.list()), and the server says so too
  if p_product is null or not exists (select 1 from public.products p where p.id = p_product and coalesce(p.type, '') <> 'variation'
      and coalesce(p.status, '') <> 'trash' and p.trashed_at is null
      and not (p.lang = 'ar' and coalesce(p.translation_ids ->> 'en', '') ~ '^[0-9]+$' and (p.translation_ids ->> 'en')::bigint <> p.id
               and exists (select 1 from public.products e where e.id = (p.translation_ids ->> 'en')::bigint)))
    then raise exception 'invalid: product' using errcode = '22023'; end if;
  -- and the variation, when there is one, is a live variation of THIS product (tp_product_variations' own rule)
  if nullif(trim(p_variation), '') is not null and not exists (select 1 from public.products v where v.id::text = trim(p_variation)
      and v.type = 'variation' and v.raw ->> 'parent_id' = p_product::text and coalesce(v.status, '') <> 'trash' and v.trashed_at is null)
    then raise exception 'invalid: variation' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  update public.tp_products set product_id = p_product, variation_id = nullif(trim(p_variation), ''), state = 'matched', method = 'manual',
    confirmed_at = now(), link_refused = false, updated_at = now()
    where store_id = sid and channel_ref = p_ref
    returning jsonb_build_object('product_id', product_id, 'variation_id', variation_id, 'state', state, 'method', method) into v;
  if v is null then raise exception 'invalid: ref' using errcode = '22023'; end if;
  return v;
end $$;
revoke execute on function public.tp_product_link_ref(text, text, bigint, text) from public, anon;
grant execute on function public.tp_product_link_ref(text, text, bigint, text) to authenticated, service_role;

-- «فك» a row the pull wrote: the link comes off, the row says the admin refused it, and the pull leaves it alone from then on
-- (0329's tp_product_unlink deletes every row of the product, which the next pull would bring back linked by its SKU)
create or replace function public.tp_product_unlink_ref(p_store text, p_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; sid bigint;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if coalesce(trim(p_ref), '') = '' then raise exception 'invalid: ref' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  update public.tp_products set product_id = null, variation_id = null, method = 'none', state = 'unmatched', link_refused = true,
    confirmed_at = null, updated_at = now()
    where store_id = sid and channel_ref = p_ref
    returning jsonb_build_object('ref', channel_ref, 'state', state, 'refused', link_refused) into v;
  if v is null then raise exception 'invalid: ref' using errcode = '22023'; end if;
  return v;
end $$;
revoke execute on function public.tp_product_unlink_ref(text, text) from public, anon;
grant execute on function public.tp_product_unlink_ref(text, text) to authenticated, service_role;

-- the list the page reads says the row's own marks too: seen at, gone, refused, confirmed
create or replace function public.tp_products_list(p_store text, p_state text default null, p_q text default null, p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if coalesce(public.has_perm('thirdparty.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(x order by x ->> 'product_name'), '[]'::jsonb) into v from (
    select jsonb_build_object('channel_sku', cp.channel_sku, 'asin', cp.asin, 'barcode', cp.barcode, 'channel_name', cp.channel_name,
        'state', cp.state, 'method', cp.method, 'product_id', cp.product_id, 'variation_id', cp.variation_id,
        'channel_ref', cp.channel_ref, 'channel_image', cp.channel_image,
        'seen_at', cp.seen_at, 'gone', cp.gone, 'link_refused', cp.link_refused, 'confirmed_at', cp.confirmed_at,
        'product_sku', pr.sku, 'product_name', coalesce(pr.name, cp.channel_name), 'product_image', pr.image_url,
        'price', cp.price, 'margin_pct', case when coalesce(public.has_perm('sensitive.commission'), 'N') = 'F' then cp.margin_pct else null end,
        'at', cp.updated_at) x
      from public.tp_products cp
      join public.tp_stores s on s.id = cp.store_id
      left join public.products pr on pr.id = cp.product_id
      where s.key = p_store and (p_state is null or cp.state = p_state)
        and (p_q is null or cp.channel_sku ilike '%' || p_q || '%' or pr.sku ilike '%' || p_q || '%' or pr.name ilike '%' || p_q || '%'
             or cp.channel_name ilike '%' || p_q || '%')
      limit least(greatest(coalesce(p_limit, 200), 1), 1000)) t;
  return v;
end $$;
revoke execute on function public.tp_products_list(text, text, text, int) from public, anon;
grant execute on function public.tp_products_list(text, text, text, int) to authenticated, service_role;

-- ---------------------------------------------------------------- v3 (review T2-v2)
-- H4: «فك» from a product's row in the table is the manager's own link, never the shop's rows. 0329's tp_product_unlink deleted every row
-- of the product — the pulled ones too — and the next pull brought them back linked by their SKU. Patched on the live definition (0329 is
-- on the live site), never written from an old copy.
do $$
declare d text;
begin
  select pg_get_functiondef('public.tp_product_unlink(text, bigint)'::regprocedure) into d;
  if d is null then raise exception '0353: tp_product_unlink is missing'; end if;
  if d not like '%channel_ref is null%' then
    d := replace(d, 'delete from public.tp_products where store_id = sid and product_id = p_product',
      'delete from public.tp_products where store_id = sid and product_id = p_product and channel_ref is null');
    if d not like '%channel_ref is null%' then raise exception '0353: tp_product_unlink has no delete to narrow'; end if;
  end if;
  execute d;
end $$;

-- «اربط بمنتج» needs the variations of a product to pick from — the page never reads `raw` itself (review T2-v2 H7): a variation of ours
-- (type = 'variation', its parent in raw.parent_id) of this product, not trashed, with its SKU and its own attributes
create or replace function public.tp_product_variations(p_product bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if coalesce(public.has_perm('thirdparty.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_product is null then raise exception 'invalid: product' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(x order by x ->> 'sku'), '[]'::jsonb) into v from (
    select jsonb_build_object('id', p.id, 'sku', p.sku, 'name', p.name, 'attrs', p.attrs, 'price', p.price,
        'regular_price', p.regular_price, 'stock_status', p.stock_status, 'image_url', p.image_url) x
      from public.products p
      where p.type = 'variation' and (p.raw ->> 'parent_id')::bigint = p_product
        and p.status <> 'trash' and p.trashed_at is null and (p.lang is null or p.lang <> 'ar')
      limit 500) t;
  return v;
end $$;
revoke execute on function public.tp_product_variations(bigint) from public, anon;
grant execute on function public.tp_product_variations(bigint) to authenticated, service_role;

-- H1 + H2: the pull's page is written by one statement that decides for itself what may be written over. The admin's decisions
-- («أكّد المطابقة» → confirmed_at, «اربط بمنتج» → confirmed_at, «فك» → link_refused) win over every pull, and every row of the page
-- carries every key (a short object would write NULL into the missing ones — 23502, review T2-v2 H2: the whole page was refused).
-- Server only: a member never calls this, and it is not reachable from the API's authenticated role.
create or replace function public.tp_pull_write(p_store text, p_rows jsonb, p_seen timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sid bigint;
begin
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'invalid: rows' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'invalid: rows' using errcode = '22023'; end if;
  select id into sid from public.tp_stores where key = p_store;
  if sid is null then raise exception 'invalid: store' using errcode = '22023'; end if;
  -- the price and the margin are the manager's («السعر» — tp_price_set, 0329): a pull never writes them, on a new row or an old one
  insert into public.tp_products as tp (store_id, channel_ref, channel_sku, channel_name, channel_image, product_id, variation_id,
      method, state, seen_at, gone, updated_at)
    select sid, r.channel_ref, r.channel_sku, r.channel_name, r.channel_image, r.product_id, r.variation_id,
      coalesce(r.method, 'none'), coalesce(r.state, 'unmatched'), coalesce(p_seen, now()), false, now()
      from jsonb_to_recordset(p_rows) as r(channel_ref text, channel_sku text, channel_name text, channel_image text, product_id bigint,
        variation_id text, method text, state text)
      where coalesce(trim(r.channel_ref), '') <> ''
  on conflict (store_id, channel_ref) do update set
    channel_sku = excluded.channel_sku,
    channel_name = excluded.channel_name,
    channel_image = excluded.channel_image,
    seen_at = excluded.seen_at,
    gone = false,
    -- the link columns: the shop's, unless a member decided this row (confirmed or refused)
    product_id = case when tp.confirmed_at is not null or tp.link_refused then tp.product_id else excluded.product_id end,
    variation_id = case when tp.confirmed_at is not null or tp.link_refused then tp.variation_id else excluded.variation_id end,
    method = case when tp.confirmed_at is not null or tp.link_refused then tp.method else excluded.method end,
    state = case when tp.confirmed_at is not null or tp.link_refused then tp.state else excluded.state end,
    updated_at = now();
  -- the page's own count, by the state that was really saved (the refused row counts as «مش لاقيينه», the confirmed as matched)
  return (select coalesce(jsonb_object_agg(t.state, t.n), '{}'::jsonb) from (select state, count(*) n from public.tp_products
    where store_id = sid and channel_ref in (select r.channel_ref from jsonb_to_recordset(p_rows) as r(channel_ref text)) group by state) t);
end $$;
revoke all on function public.tp_pull_write(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.tp_pull_write(text, jsonb, timestamptz) to service_role;

-- H3: the rows the shop's list did not carry in this cycle are «اتشال من المتجر» — and only this cycle's: a row seen in an earlier press
-- of the same cycle (its cursor resumed) is not gone. A cycle with no start written marks nothing.
create or replace function public.tp_pull_gone(p_store text, p_since timestamptz) returns int
language plpgsql security definer set search_path = public as $$
declare sid bigint; n int;
begin
  if p_store not in ('amazon', 'noon', 'jumia', 'etsy') then raise exception 'invalid: store' using errcode = '22023'; end if;
  if p_since is null then return 0; end if;
  select id into sid from public.tp_stores where key = p_store;
  if sid is null then raise exception 'invalid: store' using errcode = '22023'; end if;
  update public.tp_products set gone = true, updated_at = now()
    where store_id = sid and channel_ref is not null and gone = false and (seen_at is null or seen_at < p_since);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.tp_pull_gone(text, timestamptz) from public, anon, authenticated;
grant execute on function public.tp_pull_gone(text, timestamptz) to service_role;
