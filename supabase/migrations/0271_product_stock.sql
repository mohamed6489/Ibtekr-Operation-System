-- 0271 (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-product-stock.md, stage 1): the products page's «المخزون» from the real
-- stock. Ibtekr works to order by default; a product has pieces ready only when they are in the hub («متاح للبيع» lots — the maker's
-- «أمانة» or «ملك ابتكر») or the maker says he has some ready («قطع جاهزة عند المبتكر» — typed by the team, per SKU).
--   product_stock: one row per SKU the team set something on — maker_ready (the maker's ready pieces), and for stage 2 site_sync
--     (the stock speaks on the site) and when_out (what the site shows when it runs out: back to on-demand, or out of stock).
--     Members read it with products.view; it is written through product_stock_set only (products.edit F or the admin).
--   product_stock_list(): per SKU — the hub's available pieces by owner (on hand − held for orders, «متاح للبيع» lots still open) and
--     the row above. security definer: counts only (no lot, no order, no cost), so products.view is enough without inventory.view.

create table if not exists public.product_stock (
  sku text primary key check (char_length(btrim(sku)) between 1 and 80),
  maker_ready int not null default 0 check (maker_ready between 0 and 9999),
  site_sync boolean not null default false,
  when_out text not null default 'demand' check (when_out in ('demand', 'out')),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
alter table public.product_stock enable row level security;
drop policy if exists product_stock_select on public.product_stock;
create policy product_stock_select on public.product_stock for select to authenticated using (public.has_perm('products.view') <> 'N');
revoke all on public.product_stock from anon;
grant select on public.product_stock to authenticated;
grant select, insert, update, delete on public.product_stock to service_role;

-- the write: one call for one or more SKUs (a Variable product's variations together); a null argument keeps what is there
create or replace function public.product_stock_set(p_skus text[], p_maker int default null, p_sync boolean default null, p_when text default null)
returns int language plpgsql security definer set search_path = public as $$
declare s text; n int := 0;
begin
  if not (public.is_admin() or coalesce(public.has_perm('products.edit'), 'N') = 'F') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_skus is null or cardinality(p_skus) = 0 or cardinality(p_skus) > 100 then raise exception 'invalid: skus' using errcode = '22023'; end if;
  if p_maker is not null and (p_maker < 0 or p_maker > 9999) then raise exception 'invalid: maker' using errcode = '22023'; end if;
  if p_when is not null and p_when not in ('demand', 'out') then raise exception 'invalid: when' using errcode = '22023'; end if;
  foreach s in array p_skus loop
    s := btrim(coalesce(s, ''));
    if char_length(s) < 1 or char_length(s) > 80 then raise exception 'invalid: sku' using errcode = '22023'; end if;
    insert into public.product_stock as t (sku, maker_ready, site_sync, when_out, updated_at, updated_by)
    values (s, coalesce(p_maker, 0), coalesce(p_sync, false), coalesce(p_when, 'demand'), now(), auth.uid())
    on conflict (sku) do update set maker_ready = coalesce(p_maker, t.maker_ready), site_sync = coalesce(p_sync, t.site_sync),
      when_out = coalesce(p_when, t.when_out), updated_at = now(), updated_by = auth.uid()
    where true;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.product_stock_set(text[], int, boolean, text) from public, anon;
grant execute on function public.product_stock_set(text[], int, boolean, text) to authenticated, service_role;

-- the read: every SKU that has hub pieces or a row above
create or replace function public.product_stock_list()
returns table (sku text, hub_mine int, hub_trust int, hub_held int, maker_ready int, site_sync boolean, when_out text)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.has_perm('products.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  with lot as (
    select l.sku, l.mode,
      public.inv_lot_on_hand(l.id) as on_hand,
      coalesce((select sum(case m.type when 'reserve' then m.qty when 'release' then -m.qty when 'ship' then -m.qty else 0 end) from public.inv_moves m where m.lot_id = l.id), 0)::int as held
    from public.inv_lots l
    where l.closed_at is null and l.reason = 'متاح للبيع' and l.sku is not null and btrim(l.sku) <> ''
  ), hub as (
    select lot.sku,
      sum(case when lot.mode = 'ملك ابتكر' then greatest(lot.on_hand - greatest(lot.held, 0), 0) else 0 end)::int as mine,
      sum(case when lot.mode is distinct from 'ملك ابتكر' then greatest(lot.on_hand - greatest(lot.held, 0), 0) else 0 end)::int as trust,
      sum(greatest(lot.held, 0))::int as held
    from lot group by lot.sku
  )
  select coalesce(h.sku, p.sku), coalesce(h.mine, 0), coalesce(h.trust, 0), coalesce(h.held, 0), coalesce(p.maker_ready, 0), coalesce(p.site_sync, false), coalesce(p.when_out, 'demand')
    from hub h full join public.product_stock p on p.sku = h.sku
   where coalesce(h.mine, 0) + coalesce(h.trust, 0) + coalesce(h.held, 0) + coalesce(p.maker_ready, 0) > 0 or coalesce(p.site_sync, false);
end $$;
revoke execute on function public.product_stock_list() from public, anon;
grant execute on function public.product_stock_list() to authenticated, service_role;

-- the live signal: a change here reads the products page again (0104's «products» group — inventory moves already signal «inventory»)
drop trigger if exists product_stock_live on public.product_stock;
create trigger product_stock_live after insert or update or delete on public.product_stock for each statement execute function public.live_changed('products');

-- «امسح كل حاجة»: the table belongs to «المنتجات» (the current data_wipe_map, with this table added — not a copy of an older body)
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if position('''product_stock''' in d) = 0 then
    d := replace(d, '(''products'', ''products''),', '(''products'', ''products''), (''products'', ''product_stock''),');
    if position('''product_stock''' in d) = 0 then raise exception 'data_wipe_map: the products section was not found'; end if;
    execute d;
  end if;
end $$;
