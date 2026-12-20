-- 0273 (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-product-stock.md, stage 2): the real stock speaks on the site, per product.
--   product_stock gets the site side: which site entity a SKU is (product_id, and variation_id for a variation of a Variable product),
--     since when it speaks (sync_since), what the site had before the first write (site_before — put back when the switch goes off),
--     what was written last (pushed / pushed_at) and the last failure (push_error / tried_at). Written by product_stock_sync_set (the
--     person) and by woo-sync stock_push (the server).
--   product_stock_takes: every live order line that took a ready piece — from the hub first (src hub: pending until the line is pulled
--     from the hub, which holds the piece, or the order goes out), then from the maker's ready pieces (src maker: maker_ready goes down
--     at once and comes back when the line or the order is cancelled). The server writes it (triggers); products.view reads it.
--   The site's figure = the hub's available pieces − the hub takes still pending + the maker's ready pieces (product_stock_due()).
--   Nothing is written on the site from here: woo-sync stock_push does it (WOO_PUSH_ENABLED), by a cron that runs when something is due.

alter table public.product_stock add column if not exists product_id bigint;
alter table public.product_stock add column if not exists variation_id bigint;
alter table public.product_stock add column if not exists sync_since timestamptz;
alter table public.product_stock add column if not exists site_before jsonb;
alter table public.product_stock add column if not exists pushed jsonb;
alter table public.product_stock add column if not exists pushed_at timestamptz;
alter table public.product_stock add column if not exists push_error text;
alter table public.product_stock add column if not exists tried_at timestamptz;

create table if not exists public.product_stock_takes (
  item_id bigint not null references public.order_items(id) on delete cascade,
  src text not null check (src in ('hub', 'maker')),
  sku text not null,
  qty int not null check (qty between 1 and 9999),
  at timestamptz not null default now(),
  closed_at timestamptz,
  primary key (item_id, src)
);
create index if not exists product_stock_takes_open_idx on public.product_stock_takes (sku) where closed_at is null;
alter table public.product_stock_takes enable row level security;
drop policy if exists product_stock_takes_select on public.product_stock_takes;
create policy product_stock_takes_select on public.product_stock_takes for select to authenticated using (public.has_perm('products.view') <> 'N');
revoke all on public.product_stock_takes from anon;
grant select on public.product_stock_takes to authenticated;
grant select, insert, update, delete on public.product_stock_takes to service_role;

-- the hub's available pieces of one SKU now («متاح للبيع» lots still open: on hand − held), the same sums as product_stock_list
create or replace function public.product_stock_hub_free(p_sku text)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(greatest(public.inv_lot_on_hand(l.id)
    - greatest(coalesce((select sum(case m.type when 'reserve' then m.qty when 'release' then -m.qty when 'ship' then -m.qty else 0 end) from public.inv_moves m where m.lot_id = l.id), 0), 0), 0)), 0)::int
  from public.inv_lots l
  where l.closed_at is null and l.reason = 'متاح للبيع' and l.sku = p_sku
$$;
revoke execute on function public.product_stock_hub_free(text) from public, anon, authenticated;
grant execute on function public.product_stock_hub_free(text) to service_role;

-- a new line of a live order takes its pieces: the hub's free ones first (less the hub takes still pending), then the maker's ready ones
create or replace function public.order_items_stock_take() returns trigger language plpgsql security definer set search_path = public as $$
declare o record; s text; want int; hub int; mk int; take int;
begin
  s := btrim(coalesce(new.sku, ''));
  if s = '' or new.removed or new.qty < 1 or new.status = 'ملغي' then return new; end if;
  select placed_at, status, deleted_at into o from public.orders where id = new.order_id;
  if not found or o.deleted_at is not null or o.placed_at < '2026-08-14T00:00:00Z' or o.status in ('ملغي', 'فشل', 'استرجاع', 'مكتمل', 'قيد الشحن') then return new; end if;
  want := least(new.qty, 9999);
  if not new.pulled then
    hub := public.product_stock_hub_free(s) - coalesce((select sum(t.qty) from public.product_stock_takes t where t.sku = s and t.src = 'hub' and t.closed_at is null), 0);
    take := least(want, greatest(hub, 0));
    if take > 0 then
      insert into public.product_stock_takes (item_id, src, sku, qty) values (new.id, 'hub', s, take) on conflict do nothing;
      want := want - take;
    end if;
  end if;
  if want > 0 then
    select maker_ready into mk from public.product_stock where sku = s for update;
    take := least(want, greatest(coalesce(mk, 0), 0));
    if take > 0 then
      insert into public.product_stock_takes (item_id, src, sku, qty) values (new.id, 'maker', s, take) on conflict do nothing;
      if found then update public.product_stock set maker_ready = maker_ready - take, updated_at = now() where sku = s; end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.order_items_stock_take() from public, anon, authenticated;
drop trigger if exists order_items_stock_take on public.order_items;
create trigger order_items_stock_take after insert on public.order_items for each row execute function public.order_items_stock_take();

-- closing the takes of a line: «cancel» gives the maker's pieces back; «pulled» closes the hub take (the hub holds the piece now);
-- «done» closes everything (the order went out — nothing comes back)
create or replace function public.product_stock_take_close(p_item bigint, p_why text) returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  for t in select * from public.product_stock_takes where item_id = p_item and closed_at is null
      and (p_why <> 'pulled' or src = 'hub') for update loop
    update public.product_stock_takes set closed_at = now() where item_id = t.item_id and src = t.src;
    if p_why = 'cancel' and t.src = 'maker' then
      update public.product_stock set maker_ready = least(maker_ready + t.qty, 9999), updated_at = now() where sku = t.sku;
    end if;
  end loop;
end $$;
revoke execute on function public.product_stock_take_close(bigint, text) from public, anon, authenticated;

create or replace function public.order_items_stock_close() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.product_stock_takes where item_id = new.id and closed_at is null) then return new; end if;
  if new.status = 'ملغي' or new.removed or new.dropped_at is not null then perform public.product_stock_take_close(new.id, 'cancel');
  elsif new.status in ('تم الشحن للعميل', 'مرتجع للمخزن', 'مرتجع للمبتكر') then perform public.product_stock_take_close(new.id, 'done');
  elsif new.pulled and not old.pulled then perform public.product_stock_take_close(new.id, 'pulled');
  end if;
  return new;
end $$;
revoke execute on function public.order_items_stock_close() from public, anon, authenticated;
drop trigger if exists order_items_stock_close on public.order_items;
create trigger order_items_stock_close after update of status, pulled, removed, dropped_at on public.order_items for each row execute function public.order_items_stock_close();

create or replace function public.orders_stock_close() returns trigger language plpgsql security definer set search_path = public as $$
declare i bigint; why text;
begin
  if new.deleted_at is not null and old.deleted_at is null then why := 'cancel';
  elsif new.status is distinct from old.status and new.status in ('ملغي', 'فشل', 'استرجاع') then why := 'cancel';
  elsif new.status is distinct from old.status and new.status in ('مكتمل', 'قيد الشحن') then why := 'done';
  else return new; end if;
  for i in select distinct t.item_id from public.product_stock_takes t join public.order_items oi on oi.id = t.item_id
            where oi.order_id = new.id and t.closed_at is null loop
    perform public.product_stock_take_close(i, why);
  end loop;
  return new;
end $$;
revoke execute on function public.orders_stock_close() from public, anon, authenticated;
drop trigger if exists orders_stock_close on public.orders;
create trigger orders_stock_close after update of status, deleted_at on public.orders for each row execute function public.orders_stock_close();

-- the switch (the person): one product's SKUs speak on the site or stop — a Simple product's own SKU, or a Variable product's variations
-- (each with its variation id). The SKU of a Simple product must be the mirror's; a variation's is checked on the site at the write.
create or replace function public.product_stock_sync_set(p_product bigint, p_items jsonb, p_sync boolean, p_when text default null)
returns int language plpgsql security definer set search_path = public as $$
declare it jsonb; s text; v bigint; n int := 0; base text;
begin
  if not (public.is_admin() or coalesce(public.has_perm('products.edit'), 'N') = 'F') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_sync is null then raise exception 'invalid: sync' using errcode = '22023'; end if;
  if p_when is not null and p_when not in ('demand', 'out') then raise exception 'invalid: when' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then raise exception 'invalid: items' using errcode = '22023'; end if;
  select btrim(coalesce(sku, '')) into base from public.products where id = p_product and trashed_at is null;
  if not found then raise exception 'invalid: product' using errcode = '22023'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    s := btrim(coalesce(it->>'sku', ''));
    v := case when jsonb_typeof(it->'variation_id') = 'number' then (it->>'variation_id')::bigint else null end;
    if char_length(s) < 1 or char_length(s) > 80 then raise exception 'invalid: sku' using errcode = '22023'; end if;
    if v is null and s <> base then raise exception 'invalid: sku' using errcode = '22023'; end if;
    if v is not null and v < 1 then raise exception 'invalid: variation' using errcode = '22023'; end if;
    insert into public.product_stock as t (sku, product_id, variation_id, site_sync, when_out, sync_since, updated_at, updated_by)
    values (s, p_product, v, p_sync, coalesce(p_when, 'demand'), case when p_sync then now() end, now(), auth.uid())
    on conflict (sku) do update set product_id = p_product, variation_id = v, site_sync = p_sync, when_out = coalesce(p_when, t.when_out),
      sync_since = case when p_sync and not t.site_sync then now() when p_sync then t.sync_since else null end,
      push_error = case when p_sync is distinct from t.site_sync then null else t.push_error end,
      tried_at = case when p_sync is distinct from t.site_sync then null else t.tried_at end,
      updated_at = now(), updated_by = auth.uid()
    where true;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.product_stock_sync_set(bigint, jsonb, boolean, text) from public, anon;
grant execute on function public.product_stock_sync_set(bigint, jsonb, boolean, text) to authenticated, service_role;

-- the read (0271) with the hub takes still pending and the site side
drop function if exists public.product_stock_list();
create function public.product_stock_list()
returns table (sku text, hub_mine int, hub_trust int, hub_held int, hub_pending int, maker_ready int, site_sync boolean, when_out text,
               product_id bigint, variation_id bigint, pushed jsonb, pushed_at timestamptz, push_error text)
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
  ), pend as (
    select t.sku, sum(t.qty)::int as n from public.product_stock_takes t where t.src = 'hub' and t.closed_at is null group by t.sku
  )
  select coalesce(h.sku, p.sku), coalesce(h.mine, 0), coalesce(h.trust, 0), coalesce(h.held, 0), coalesce(q.n, 0), coalesce(p.maker_ready, 0),
         coalesce(p.site_sync, false), coalesce(p.when_out, 'demand'), p.product_id, p.variation_id, p.pushed, p.pushed_at, p.push_error
    from hub h full join public.product_stock p on p.sku = h.sku
    left join pend q on q.sku = coalesce(h.sku, p.sku)
   where coalesce(h.mine, 0) + coalesce(h.trust, 0) + coalesce(h.held, 0) + coalesce(p.maker_ready, 0) > 0 or coalesce(p.site_sync, false) or p.pushed is not null;
end $$;
revoke execute on function public.product_stock_list() from public, anon;
grant execute on function public.product_stock_list() to authenticated, service_role;

-- what the site should show for a SKU — one rule, here only:
--   pieces ready (> 0): the site counts them (manage_stock, the number) and an order past them is still taken on demand («demand» →
--     backorders yes) or refused («out» → backorders no)
--   none ready: «demand» = back to on-demand (manage_stock off, onbackorder — the products page's «حسب الطلب»); «out» = out of stock (0, no)
create or replace function public.product_stock_desired(p_n int, p_when text) returns jsonb language sql immutable set search_path = public as $$
  select case
    when p_n > 0 then jsonb_build_object('manage_stock', true, 'stock_quantity', least(p_n, 9999), 'backorders', case when p_when = 'out' then 'no' else 'yes' end)
    when p_when = 'out' then jsonb_build_object('manage_stock', true, 'stock_quantity', 0, 'backorders', 'no')
    else jsonb_build_object('manage_stock', false, 'stock_status', 'onbackorder') end
$$;
revoke execute on function public.product_stock_desired(int, text) from public, anon;
grant execute on function public.product_stock_desired(int, text) to authenticated, service_role;

-- the server's list (service_role): every SKU whose site should change — speaking and its figure moved, or switched off and not put
-- back yet. A failed write waits an hour before the cron tries it again (a person's push tries now). recent = the pieces taken since
-- the last write (woo-sync's guard against a sale the site counted that the system has not read yet).
create or replace function public.product_stock_due()
returns table (sku text, product_id bigint, variation_id bigint, site_sync boolean, desired jsonb, pushed jsonb, pushed_at timestamptz,
               site_before jsonb, recent int, push_error text, tried_at timestamptz)
language sql stable security definer set search_path = public as $$
  with s as (
    select p.*, (public.product_stock_hub_free(p.sku)
      - coalesce((select sum(t.qty) from public.product_stock_takes t where t.sku = p.sku and t.src = 'hub' and t.closed_at is null), 0)
      + p.maker_ready)::int as n
    from public.product_stock p
    where p.product_id is not null and (p.site_sync or p.pushed is not null)
  ), d as (
    select s.*, case when s.site_sync then public.product_stock_desired(s.n, s.when_out)
                     else coalesce(s.site_before, public.product_stock_desired(0, 'demand')) end as want
    from s
  )
  select d.sku, d.product_id, d.variation_id, d.site_sync, d.want, d.pushed, d.pushed_at, d.site_before,
         coalesce((select sum(t.qty) from public.product_stock_takes t where t.sku = d.sku and d.pushed_at is not null and t.at > d.pushed_at), 0)::int,
         d.push_error, d.tried_at
    from d
   where (d.site_sync and d.pushed is distinct from d.want) or (not d.site_sync and d.pushed is not null)
   order by d.tried_at nulls first, d.sku
   limit 200
$$;
revoke execute on function public.product_stock_due() from public, anon, authenticated;
grant execute on function public.product_stock_due() to service_role;

-- the cron: stock_push every 5 minutes when something is due (and not a failure tried in the last hour)
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') or not exists (select 1 from pg_extension where extname = 'pg_net')
     or not exists (select 1 from pg_namespace where nspname = 'vault') then
    raise notice '0273: pg_cron / pg_net / Vault not here — the stock cron is not scheduled';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'woo-sync-stock') then perform cron.unschedule('woo-sync-stock'); end if;
  perform cron.schedule('woo-sync-stock', '*/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"stock_push"}'::jsonb,
      timeout_milliseconds := 120000
    )
    where exists (select 1 from public.product_stock_due() d where d.push_error is null or d.tried_at is null or d.tried_at < now() - interval '1 hour')
  $cron$);
end $$;

-- «امسح كل حاجة»: the takes belong to «المنتجات» next to product_stock (the current data_wipe_map — not a copy of an older body)
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if position('''product_stock_takes''' in d) = 0 then
    d := replace(d, '(''products'', ''product_stock''),', '(''products'', ''product_stock_takes''), (''products'', ''product_stock''),');
    if position('''product_stock_takes''' in d) = 0 then raise exception 'data_wipe_map: product_stock was not found'; end if;
    execute d;
  end if;
end $$;
