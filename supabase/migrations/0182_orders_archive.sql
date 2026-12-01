-- 0182 — the orders archive (docs/superpowers/plans/2026-11-30-orders-archive.md — Safwat 30 Nov: «هتعملي ارشيف للاوردرات في
-- صفحة الاوردرات … هيبقي للمكتتمل و الملغي و المرتجع … عن طريق ال bulk edit … امكانية لارجاع الاوردر من الارشيف … متاثرش علي
-- الويب سايت هتبقي داخل السيستم بس لادارة و تنظيم الاوردارات … عشان اعمل اي اجراء فيه محتاج اخرجه من الارشيف»).
--
-- An order in the archive is the system's own sorting — never sent to the site, and the reports, the accounts, the dashboard, the maker's
-- drawer and the customer's file count it as before (decision 9). It is read-only for the team until it is taken out (decisions 5 and 7).
--
--   * orders.archived_at / archived_by: set and cleared by orders_archive() only (orders_guard_update refuses both to a member, like any
--     column it does not list); orders_v appends archived_at for the page.
--   * orders_archive(p_ids, p_on): orders.status = F (decision 6 — whoever changes an order's status). In: every order must be «مكتمل» /
--     «ملغي» / «استرجاع» / «فشل» (the base status — an added status counts as its base; decision 1), else nothing moves and the answer
--     lists them (decision 3); out: the archived ones of the list. → { archived | restored, blocked: [{ id, number, status }] }.
--   * orders_archive_guard (orders, before update): a member (auth.uid() — directly or through any RPC, order_complete / order_delete …)
--     changes nothing of an archived order but its archive columns (42501 «archived»); a status the archive does not take, written by
--     the site's sync (no member), takes the order out by itself (decision 4).
--   * order_archive_member_guard (order_items before update, order_shipments before insert): the same for the order's lines and shipments.
-- woo-sync refuses a person's order actions on an archived order itself (409 «archived») — it writes with the service key.

alter table public.orders
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles (id) on delete set null;
grant select (archived_at, archived_by) on public.orders to authenticated;
grant select (archived_at, archived_by), insert (archived_at, archived_by), update (archived_at, archived_by) on public.orders to service_role;

-- create or replace can only append: the 0007 … 0147 columns stay in their order
create or replace view public.orders_v with (security_invoker = true) as
 SELECT id, number, customer_name, order_customer_phone(id) AS customer_phone, customer_city, customer_address, payment_method, payment_title,
    status, woo_status, confirm, confirm_at, confirm_note, deposit, total, currency, note, customer_note, placed_at, woo_updated_at,
    cancel, ret, synced_at, created_at, updated_at, customer_state, bosta_tracking, bosta_state, bosta_delivery, bosta_cod, bosta_cod_error,
    bosta_district, archived_at
   FROM orders o
  WHERE deleted_at IS NULL;
grant select on public.orders_v to authenticated;

-- the statuses the archive takes (decision 1): an order's base status (orders.status — an added one lives in status_custom)
create or replace function public.order_archivable(p_status text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(p_status, '') in ('مكتمل', 'ملغي', 'استرجاع', 'فشل')
$$;
revoke execute on function public.order_archivable(text) from public, anon;
grant execute on function public.order_archivable(text) to authenticated, service_role;

create or replace function public.orders_archive(p_ids bigint[], p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_ids bigint[];
  v_blocked jsonb;
  v_n integer := 0;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'orders.status = F is required to archive orders' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'invalid: on' using errcode = '22023';
  end if;
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_ids, '{}'::bigint[])) as x where x is not null;
  if v_ids is null or cardinality(v_ids) > 5000 then
    raise exception 'invalid: ids' using errcode = '22023';
  end if;
  if p_on then
    -- decision 3: one order the archive does not take and nothing moves — the answer names them with their shown status
    select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'status', coalesce(o.status_custom, o.status)) order by o.id), '[]'::jsonb)
      into v_blocked
      from public.orders o
     where o.id = any (v_ids) and o.deleted_at is null and o.archived_at is null and not public.order_archivable(o.status);
    if jsonb_array_length(v_blocked) > 0 then
      return jsonb_build_object('archived', 0, 'blocked', v_blocked);
    end if;
    update public.orders set archived_at = now(), archived_by = auth.uid()
     where id = any (v_ids) and deleted_at is null and archived_at is null and public.order_archivable(status);
    get diagnostics v_n = row_count;
    return jsonb_build_object('archived', v_n, 'blocked', '[]'::jsonb);
  end if;
  update public.orders set archived_at = null, archived_by = null
   where id = any (v_ids) and archived_at is not null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('restored', v_n, 'blocked', '[]'::jsonb);
end $$;
revoke execute on function public.orders_archive(bigint[], boolean) from public, anon;
grant execute on function public.orders_archive(bigint[], boolean) to authenticated, service_role;

create or replace function public.orders_archive_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.archived_at is null or new.archived_at is null then
    return new; -- not archived, or being taken out (orders_archive / the sync below)
  end if;
  if auth.uid() is not null then
    -- a member, at the page or through an RPC: nothing but the archive's own columns while the order is in it (decisions 5 and 7)
    if (to_jsonb(new) - array['archived_at', 'archived_by', 'updated_at']) is distinct from (to_jsonb(old) - array['archived_at', 'archived_by', 'updated_at']) then
      raise exception 'archived: take the order out of the archive first' using errcode = '42501';
    end if;
    return new;
  end if;
  -- the site's sync (the service key, no member): a status the archive does not take takes the order out by itself (decision 4)
  if not public.order_archivable(new.status) then
    new.archived_at := null;
    new.archived_by := null;
  end if;
  return new;
end $$;
drop trigger if exists orders_archive_guard on public.orders;
create trigger orders_archive_guard before update on public.orders
  for each row execute function public.orders_archive_guard();

-- the order's lines and shipments: a member writes none of an archived order's (the sync and the server's own work go on)
create or replace function public.order_archive_member_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from public.orders o where o.id = new.order_id and o.archived_at is not null) then
    raise exception 'archived: take the order out of the archive first' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists order_items_archive_guard on public.order_items;
create trigger order_items_archive_guard before update on public.order_items
  for each row execute function public.order_archive_member_guard();
do $$
begin
  if to_regclass('public.order_shipments') is not null then
    execute 'drop trigger if exists order_shipments_archive_guard on public.order_shipments';
    execute 'create trigger order_shipments_archive_guard before insert on public.order_shipments for each row execute function public.order_archive_member_guard()';
  end if;
end $$;

create index if not exists orders_archived_idx on public.orders (archived_at) where archived_at is not null;
