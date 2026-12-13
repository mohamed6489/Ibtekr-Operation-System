-- 0245 — «طلبات خاصة» on an order line + pictures on the maker's note (Safwat 12 Dec: «في تعديل المنتج يبقى في زرار طلبات خاصة لو
-- دوست عليه اقدر اعدل المقاسات واللون والسعر واقدر ارفع صورة، وكمان في الملاحظات للمبتكر في الحالة العادية خلي في امكانية ارفع صورة»;
-- docs/superpowers/plans/2026-12-12-special-requests.md). His answers: the price changes the value in the system (the site is not
-- written — never: 0079), the size and colour from the product's own options (or another), and the maker sees both in his portal.
--
-- order_items.special = { size, color, price, files[], at, by } and order_items.special_total = the price (the line's value in the
-- system: the sales by status read coalesce(special_total, total)); order_items.note_files = the pictures on «ملاحظة للمبتكر».
-- Written by the two functions below only (a member who may change the line — orders.view + orders.status = F, the order not
-- archived); the sync never touches them. The pictures: bucket «order-files» (private, PNG / JPEG / WebP ≤ 5 MB), path
-- <order>/<line>/<file> — uploaded by such a member, read by orders.view; a path given to the functions must be a file of that line.
-- Re-runnable. Depends on 0007, 0182, 0244.

alter table public.order_items add column if not exists special jsonb;
alter table public.order_items add column if not exists special_total numeric(12, 2);
alter table public.order_items add column if not exists note_files text[] not null default '{}';
grant select (special, special_total, note_files) on public.order_items to authenticated;
grant select, insert, update (special, special_total, note_files) on public.order_items to service_role;

-- a path of a picture of this line, uploaded already
create or replace function public.order_file_ok(p_order bigint, p_item bigint, p_path text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ok boolean;
begin
  if p_path is null or p_path !~ ('^' || p_order || '/' || p_item || '/[A-Za-z0-9._-]{1,120}$') then return false; end if;
  if to_regclass('storage.objects') is null then return true; end if; -- a database without Storage (the local tests)
  execute 'select exists (select 1 from storage.objects where bucket_id = ''order-files'' and name = $1)' into v_ok using p_path;
  return v_ok;
end $$;
revoke execute on function public.order_file_ok(bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.order_file_ok(bigint, bigint, text) to service_role;

-- the line a member may change (orders.view + orders.status = F, the order there and not archived) → its order id
create or replace function public.order_item_editable(p_item bigint) returns bigint
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_order bigint; v_arch timestamptz;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select i.order_id, o.archived_at into v_order, v_arch
    from public.order_items i join public.orders o on o.id = i.order_id
   where i.id = p_item and o.deleted_at is null;
  if v_order is null then raise exception 'missing' using errcode = 'P0002'; end if;
  if v_arch is not null then raise exception 'archived' using errcode = '42501'; end if;
  return v_order;
end $$;
revoke execute on function public.order_item_editable(bigint) from public, anon, authenticated;
grant execute on function public.order_item_editable(bigint) to service_role;

-- the pictures of a list: each a file of this line, at most 6, no repeat
create or replace function public.order_files_clean(p_order bigint, p_item bigint, p_files jsonb) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_out text[] := '{}'; f text;
begin
  if p_files is null or jsonb_typeof(p_files) = 'null' then return v_out; end if;
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) > 6 then raise exception 'invalid: files' using errcode = '22023'; end if;
  for f in select jsonb_array_elements_text(p_files) loop
    if not public.order_file_ok(p_order, p_item, f) then raise exception 'invalid: files' using errcode = '22023'; end if;
    if not f = any(v_out) then v_out := v_out || f; end if;
  end loop;
  return v_out;
end $$;
revoke execute on function public.order_files_clean(bigint, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.order_files_clean(bigint, bigint, jsonb) to service_role;

-- «طلبات خاصة»: { size, color, price, files } — every part optional; all empty = no special request (the line's own value again)
create or replace function public.order_item_special_set(p_item bigint, p_special jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order bigint := public.order_item_editable(p_item);
  v_size text := nullif(btrim(coalesce(p_special->>'size', '')), '');
  v_color text := nullif(btrim(coalesce(p_special->>'color', '')), '');
  v_price numeric; v_files text[]; v_out jsonb;
begin
  if p_special is not null and jsonb_typeof(p_special) <> 'object' then raise exception 'invalid: special' using errcode = '22023'; end if;
  if v_size is not null and (length(v_size) > 80 or v_size ~ '[<>]') then raise exception 'invalid: size' using errcode = '22023'; end if;
  if v_color is not null and (length(v_color) > 80 or v_color ~ '[<>]') then raise exception 'invalid: color' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_special->>'price', '')), '') is not null then
    begin v_price := round((p_special->>'price')::numeric, 2);
    exception when others then raise exception 'invalid: price' using errcode = '22023'; end;
    if v_price < 0 or v_price > 10000000 then raise exception 'invalid: price' using errcode = '22023'; end if;
  end if;
  v_files := public.order_files_clean(v_order, p_item, p_special->'files');
  if v_size is null and v_color is null and v_price is null and cardinality(v_files) = 0 then
    v_out := null;
  else
    v_out := jsonb_build_object('size', v_size, 'color', v_color, 'price', v_price, 'files', to_jsonb(v_files), 'at', now(), 'by', auth.uid());
  end if;
  update public.order_items set special = v_out, special_total = v_price where id = p_item;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values (auth.uid(), 'order.line_special', 'order', v_order::text,
          to_jsonb(case when v_out is null then 'cleared' else concat_ws(',', case when v_size is not null then 'size' end, case when v_color is not null then 'color' end,
            case when v_price is not null then 'price' end, case when cardinality(v_files) > 0 then cardinality(v_files) || ' files' end) end));
  return coalesce(v_out, 'null'::jsonb);
end $$;
revoke execute on function public.order_item_special_set(bigint, jsonb) from public, anon;
grant execute on function public.order_item_special_set(bigint, jsonb) to authenticated, service_role;

-- the pictures on «ملاحظة للمبتكر»
create or replace function public.order_item_note_files_set(p_item bigint, p_files jsonb) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_order bigint := public.order_item_editable(p_item); v_files text[];
begin
  v_files := public.order_files_clean(v_order, p_item, p_files);
  update public.order_items set note_files = v_files where id = p_item;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values (auth.uid(), 'order.line_note_files', 'order', v_order::text, to_jsonb(cardinality(v_files)));
  return v_files;
end $$;
revoke execute on function public.order_item_note_files_set(bigint, jsonb) from public, anon;
grant execute on function public.order_item_note_files_set(bigint, jsonb) to authenticated, service_role;

-- the bucket: private, pictures only; a member who may change lines uploads, orders.view reads; nobody deletes from the API
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
               values ('order-files', 'order-files', false, 5242880, '{image/png,image/jpeg,image/webp}')
               on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types$s$;
    execute $s$drop policy if exists order_files_select on storage.objects$s$;
    execute $s$create policy order_files_select on storage.objects for select to authenticated
               using (bucket_id = 'order-files' and (select public.has_perm('orders.view')) <> 'N')$s$;
    execute $s$drop policy if exists order_files_insert on storage.objects$s$;
    execute $s$create policy order_files_insert on storage.objects for insert to authenticated
               with check (bucket_id = 'order-files' and (select public.has_perm('orders.view')) <> 'N' and (select public.has_perm('orders.status')) = 'F'
                           and name ~ '^[0-9]+/[0-9]+/[A-Za-z0-9._-]{1,120}$')$s$;
  end if;
end $storage$;

-- «امسح كل حاجة» takes this bucket's files with the orders' data (0232's list + order-files)
create or replace function public.wipe_file_buckets() returns text[]
language sql immutable set search_path = public as $$
  select array['hr-docs', 'tickets', 'cs-media', 'studio', 'ai-images', 'marketing', 'vendor-photos', 'vendor-contracts', 'ar-sheets', 'order-files']::text[]
$$;
revoke execute on function public.wipe_file_buckets() from public, anon;
grant execute on function public.wipe_file_buckets() to authenticated, service_role;

-- the sales by status read a special request's price (0244's two functions, the line's value = coalesce(special_total, total))
-- the sales by status: the same shape as before (0019), the groups above
create or replace function public.accounts_sales(p_from date, p_to date)
returns table (vendor_id uuid, grp text, orders bigint, sales numeric, share numeric, is_total boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F'; -- the agreement stays theirs
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700 then
    raise exception 'the range is from <= to, at most ten years' using errcode = '22023';
  end if;
  return query
  with b as (
    select * from public.sales_orders_base()
  ), iv as ( -- the last time each line was cancelled, by the system's log
    select distinct on (e.item_id) e.item_id, e.at, e.source
    from public.order_events e
    where e.kind = 'item_status' and e.new_value = 'ملغي' and e.item_id is not null
    order by e.item_id, e.at desc, e.id desc
  ), l0 as ( -- every live line: its order's group and day, and whether it is a cancelled product outside a cancelled order
    select i.id, i.vendor_id as v, b.id as order_id, b.grp as og, b.changed_on as od, b.placed_on, coalesce(i.special_total, i.total) as total, -- 0245: a special request's price
           (i.status = 'ملغي' and coalesce(b.status, '') <> 'ملغي') as dropped, -- 0244: a returned order's lines follow it
           (coalesce(case when iv.at is not null and (iv.source <> 'woo' or sm.at is null or iv.at - sm.at <= public.sales_log_window()) then iv.at end,
                     sm.at, iv.at, b.changed_at) at time zone 'Africa/Cairo')::date as dropped_on,
           coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= b.placed_on order by r.since desc, r.id desc limit 1) end,
                    0) as rate,
           coalesce(i.commission_fee, 0) as fee
    from b
    join public.order_items i on i.order_id = b.id and not i.removed
    left join iv on iv.item_id = i.id
    left join public.sub_orders s on s.id = i.sub_order_id
    cross join lateral (select case when s.woo_status = 'cancelled' then public.site_gmt(s.raw ->> 'date_modified_gmt') end as at) sm -- the day the site cancelled its sub-order
  ), l as ( -- each line once in the group it counts in (a cancelled product: «cancelled», on its own day) …
    select l0.v, l0.order_id, case when l0.dropped then 'cancelled' else l0.og end as g, l0.total, l0.rate, l0.fee
    from l0
    where case when l0.dropped then l0.dropped_on between p_from and p_to
               when l0.og in ('completed', 'refunded', 'cancelled', 'failed') then l0.od between p_from and p_to
               else l0.og in ('in_progress', 'on_hold') end
    union all -- … and once more under «placed»: every order placed in the period, whatever its status, all its products
    select l0.v, l0.order_id, 'placed', l0.total, l0.rate, l0.fee
    from l0 where l0.placed_on between p_from and p_to
  ), money as (
    select l.g, round(sum(l.total), 2) as total_sales, round(sum(l.total * l.rate / 100 + l.fee), 2) as total_share
    from l group by l.g
  ), counted as ( -- an order once, under its own status and day, even when several makers share it
    select b.grp as g, count(*) as n from b
    where b.grp in ('in_progress', 'on_hold') or (b.grp in ('completed', 'refunded', 'cancelled', 'failed') and b.changed_on between p_from and p_to)
    group by b.grp
    union all
    select 'placed', count(*) from b where b.placed_on between p_from and p_to
  )
  select l.v, l.g, count(distinct l.order_id), round(sum(l.total), 2), round(sum(l.total * l.rate / 100 + l.fee), 2), false
  from l where l.v is not null group by l.v, l.g
  union all -- one total row per group
  select null::uuid, coalesce(m.g, c.g), coalesce(c.n, 0), coalesce(m.total_sales, 0), coalesce(m.total_share, 0), true
  from money m full join counted c on c.g = m.g
  where coalesce(c.n, 0) > 0 or coalesce(m.total_sales, 0) <> 0;
end $$;
revoke execute on function public.accounts_sales(date, date) from public, anon;
grant execute on function public.accounts_sales(date, date) to authenticated, service_role;

-- the orders of one group (2.3 — the table «أوردرات الفترة» and its filter): placed (default) | completed | refunded |
-- cancelled | failed | on_hold | in_progress — the same definitions as accounts_sales. One JSON array (a long period is more
-- rows than the API's page), newest first. The customer's name only for a member who may see the orders; no phone, no address.
-- Each order: its own total, shipping, discount and coupons from the site's order; the sale = its products (in a status group a
-- cancelled product is left out unless the whole order is cancelled — its value is in «cancelled»; «placed» takes every
-- product, as accounts_sales does), Ibtekr's share = the product × the site's rate on it (or the agreement's on its day) + the
-- fee, the makers' share = the sale − Ibtekr's share. `src` = where the day of the move came from (log | site_completed |
-- site_modified | placed); `deleted` = the order was removed from the screens («مسح») and is still counted by its status.
create or replace function public.accounts_sales_orders(p_from date, p_to date, p_group text default 'placed')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_rates boolean := public.is_admin() or coalesce(public.has_perm('sensitive.commission'), 'N') = 'F';
  v_names boolean := coalesce(public.has_perm('orders.view'), 'N') <> 'N';
  v_group text := coalesce(nullif(btrim(p_group), ''), 'placed');
  v_out jsonb;
begin
  if coalesce(public.has_perm('accounts.view'), 'N') = 'N' then
    raise exception 'accounts.view is needed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700 then
    raise exception 'the range is from <= to, at most ten years' using errcode = '22023';
  end if;
  if v_group not in ('placed', 'completed', 'refunded', 'cancelled', 'failed', 'on_hold', 'in_progress') then
    raise exception 'invalid: group' using errcode = '22023';
  end if;
  with b as (
    select * from public.sales_orders_base()
  ), pick as (
    select b.* from b
    where case when v_group = 'placed' then b.placed_on between p_from and p_to
               when v_group in ('in_progress', 'on_hold') then b.grp = v_group
               else b.grp = v_group and b.changed_on between p_from and p_to end
  ), li as (
    select p.id,
           round(sum(coalesce(i.special_total, i.total)) filter (where v_group = 'placed' or p.status = 'ملغي' or i.status is distinct from 'ملغي'), 2) as sales,
           round(sum(coalesce(i.special_total, i.total) * (coalesce(i.commission_rate,
                    case when v_rates then (select r.rate from public.vendor_rates r where r.vendor_id = i.vendor_id and r.since <= p.placed_on order by r.since desc, r.id desc limit 1) end,
                    0)) / 100 + coalesce(i.commission_fee, 0)) filter (where v_group = 'placed' or p.status = 'ملغي' or i.status is distinct from 'ملغي'), 2) as share,
           array_agg(distinct v.name order by v.name) filter (where v.name is not null) as makers
    from pick p
    join public.order_items i on i.order_id = p.id and not i.removed
    left join public.vendors v on v.id = i.vendor_id
    group by p.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'number', x.number, 'placed', p.placed_on, 'changed', p.changed_on, 'src', p.date_src,
           'customer', case when v_names then x.customer_name end,
           'makers', coalesce(to_jsonb(li.makers), '[]'::jsonb),
           'status', x.status, 'custom', x.status_custom, 'back', x.came_back, 'deleted', x.deleted_at is not null,
           'payment', coalesce(nullif(x.payment_title, ''), x.payment_method),
           'total', x.total,
           'shipping', case when (x.raw ->> 'shipping_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'shipping_total')::numeric else 0 end,
           'discount', case when (x.raw ->> 'discount_total') ~ '^-?\d+(\.\d+)?$' then (x.raw ->> 'discount_total')::numeric else 0 end,
           'coupons', coalesce((select jsonb_agg(c ->> 'code') from jsonb_array_elements(case when jsonb_typeof(x.raw -> 'coupon_lines') = 'array' then x.raw -> 'coupon_lines' else '[]'::jsonb end) c where coalesce(c ->> 'code', '') <> ''), '[]'::jsonb),
           'sales', coalesce(li.sales, 0), 'share', coalesce(li.share, 0), 'makers_share', coalesce(li.sales, 0) - coalesce(li.share, 0))
         order by case when v_group = 'placed' then p.placed_on else p.changed_on end desc, x.id desc), '[]'::jsonb)
    into v_out
  from pick p
  join public.orders x on x.id = p.id
  left join li on li.id = p.id;
  return v_out;
end $$;
revoke execute on function public.accounts_sales_orders(date, date, text) from public, anon;
grant execute on function public.accounts_sales_orders(date, date, text) to authenticated, service_role;
