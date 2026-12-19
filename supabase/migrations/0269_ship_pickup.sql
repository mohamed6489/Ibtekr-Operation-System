-- 0269 — «شحن مع… › بوسطة» = the maker's pickup (Safwat 15 / 19 Dec — docs/superpowers/plans/2026-12-15-ship-money-pickup.md phase ج,
-- decisions 18–23, task ج4) and from the warehouse to the customer (phase د, decisions 24–27). Re-runnable.
--   · bosta_pickups.item_ids — the maker's products a pickup carries (woo-sync bosta_pickup keeps his own lines only); when Bosta's
--     pickup is picked up (the 30-minute pull reads it — pickupRun) they move once: a one-maker order's to «تم الشحن للعميل», a group
--     order's to «تم الشحن للمخزن» (lines_done_at — once). A cancelled line, or one shipped or in the warehouse since, stays as it is.
--   · bosta_pickups.source — 'maker' (as every pickup so far) or 'warehouse' (phase د: the warehouse's courier to the customers).
alter table public.bosta_pickups add column if not exists item_ids bigint[] not null default '{}';
alter table public.bosta_pickups add column if not exists lines_done_at timestamptz;
alter table public.bosta_pickups add column if not exists source text not null default 'maker' check (source in ('maker', 'warehouse'));
grant select (item_ids, lines_done_at, source) on public.bosta_pickups to authenticated;

-- د2 (decision 27): Bosta's courier picked up a pickup from the warehouse → in one transaction, once (lines_done_at): its orders'
-- «تجميع أوردر» pieces still in the hub leave (an out move each, the page's own shipOut — phase 7 decision 9) and the open
-- consolidation closes «shipped»; its products in the warehouse («وصل المخزن» / «جاهز للشحن من المخزن للعميل») become «تم الشحن للعميل»;
-- an order «جاري التنفيذ» / «جاهز للشحن» becomes «قيد الشحن». Returns the orders moved to «قيد الشحن» (woo-sync pushes them to the
-- site the page's way). A cancelled / finished order is left. Server only.
create or replace function public.bosta_warehouse_shipped(p_pickup bigint) returns bigint[]
language plpgsql security definer set search_path = public as $$
declare r record; v_orders bigint[]; v_moved bigint[] := '{}'; l record; n int;
begin
  select id, source, deliveries, lines_done_at into r from public.bosta_pickups where id = p_pickup for update;
  if not found or r.source <> 'warehouse' or r.lines_done_at is not null then return v_moved; end if;
  select coalesce(array_agg(distinct (d->>'order_id')::bigint), '{}') into v_orders
    from jsonb_array_elements(coalesce(r.deliveries, '[]'::jsonb)) d
   where d->>'kind' = 'order' and d->>'order_id' ~ '^[0-9]{1,15}$' and coalesce(d->>'delivery', '') <> '';
  for l in select id, order_id from public.inv_lots where order_id = any(v_orders) and reason = 'تجميع أوردر' and closed_at is null loop
    n := public.inv_lot_on_hand(l.id);
    if n > 0 then
      insert into public.inv_moves (lot_id, type, qty, label, reason, ref, note) values (l.id, 'out', n, 'خروج — مندوب المخزن استلم', 'تجميع', 'IB-' || l.order_id, 'بيك أب من المخزن على بوسطة');
    end if;
  end loop;
  update public.inv_consolidations set status = 'shipped', carrier = 'بوسطة', closed_at = now() where order_id = any(v_orders) and status = 'open';
  update public.order_items set status = 'تم الشحن للعميل'
   where order_id = any(v_orders) and status in ('وصل المخزن', 'جاهز للشحن من المخزن للعميل') and not removed and dropped_at is null;
  with up as (update public.orders set status = 'قيد الشحن' where id = any(v_orders) and status in ('جاري التنفيذ', 'جاهز للشحن') and deleted_at is null and archived_at is null returning id)
  select coalesce(array_agg(id), '{}') into v_moved from up;
  update public.bosta_pickups set lines_done_at = now() where id = p_pickup;
  return v_moved;
end $$;
revoke execute on function public.bosta_warehouse_shipped(bigint) from public, anon, authenticated;
grant execute on function public.bosta_warehouse_shipped(bigint) to service_role;
