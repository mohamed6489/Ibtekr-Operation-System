-- 0275 — «شحن مع…» linked to the order (Safwat 20 Dec — IB-184405: «في التتبع كاتبلي انه مستني المندوب … الاتنين يبقوا مربوطين
-- ببعض»; and «فلوسه هو تتضاف علي دكان و يتعمل بيها طلب سحب و يتقبل تلقائي»). The plan: docs/superpowers/plans/2026-12-15-ship-money-pickup.md
-- decision 9.
--
-- 1. A manual company's shipment («مندوب المبتكر» · أوبر · إن درايف · مندوب ابتكر · any app) has no carrier to read its stage from, so
--    the order's own status moves it (Bosta's are Bosta's — never touched here):
--      the order «قيد الشحن»                   → «خرجت للتوصيل» (out)          — from label / waiting / picked only
--      a product line «تم الشحن للعميل»         → «خرجت للتوصيل» (out)          — its maker's shipment and the whole order's
--      the order «مكتمل»                        → «اتسلّمت» (delivered)          — any shipment still open
--      the order «ملغي» — went out with courier → «راجعة» (returning)          — picked / transit / out / failed
--      the order «ملغي» — never left            → «اتلغت» (cancelled)          — label / waiting
--    Each move is a row in order_tracking_events with source «order» (the order moved it — whoever moved the order); a member still
--    sets any stage by hand from ⋮ «غيّر المرحلة» (tracking_stage_set — source «member»).
-- 2. The cron that turns a completed «تحصيل المبتكر» into its internal Dokan request (woo-sync `collect`): every 5 minutes, only
--    when one is due — it was inside the hourly accounts run, so the maker carried the whole amount for up to an hour (and another
--    hour after each try Dokan had not credited yet).

alter table public.order_tracking_events drop constraint if exists order_tracking_events_source_check;
alter table public.order_tracking_events add constraint order_tracking_events_source_check
  check (source in ('open', 'pull', 'hook', 'member', 'order'));

-- the stage a manual shipment takes when its order (or a line of it) moves; null = no change
create or replace function public.tracking_stage_by_order(p_stage text, p_status text, p_line text default null) returns text
language sql immutable set search_path = public as $$
  select case
    when p_line = 'تم الشحن للعميل' then case when coalesce(p_stage, 'waiting') in ('label', 'waiting', 'picked') then 'out' end
    when p_status = 'قيد الشحن' then case when coalesce(p_stage, 'waiting') in ('label', 'waiting', 'picked') then 'out' end
    when p_status = 'مكتمل' then case when coalesce(p_stage, 'waiting') not in ('delivered', 'returned', 'lost', 'damaged', 'cancelled') then 'delivered' end
    when p_status = 'ملغي' then case
      when p_stage in ('picked', 'transit', 'out', 'failed') then 'returning'
      when coalesce(p_stage, 'waiting') in ('label', 'waiting') then 'cancelled' end
  end
$$;
revoke execute on function public.tracking_stage_by_order(text, text, text) from public, anon;
grant execute on function public.tracking_stage_by_order(text, text, text) to authenticated, service_role;

-- moves the open manual shipments of an order (p_vendor null = every shipment of the order; else the whole order's and that maker's)
create or replace function public.tracking_follow_order(p_order bigint, p_status text, p_line text, p_vendor uuid) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare r record; v_to text; n integer := 0;
begin
  for r in
    select t.* from public.order_tracking t join public.shipping_companies c on c.id = t.company
     where t.order_id = p_order and c.kind = 'manual' and t.finished_at is null
       and (p_vendor is null or t.vendor_id is null or t.vendor_id = p_vendor)
     for update of t
  loop
    v_to := public.tracking_stage_by_order(r.stage, p_status, p_line);
    if v_to is null or v_to is not distinct from r.stage then continue; end if;
    update public.order_tracking set stage = v_to, stage_at = now(), carrier_state = null,
      finished_at = case when public.tracking_stage_done(v_to) then coalesce(finished_at, now()) else null end,
      updated_at = now(), updated_by = coalesce(auth.uid(), updated_by)
     where id = r.id;
    insert into public.order_tracking_events (order_id, stage, carrier_state, source, by_member, vendor_id)
    values (p_order, v_to, null, 'order', auth.uid(), r.vendor_id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.tracking_follow_order(bigint, text, text, uuid) from public, anon, authenticated;
grant execute on function public.tracking_follow_order(bigint, text, text, uuid) to service_role;

create or replace function public.orders_tracking_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('قيد الشحن', 'مكتمل', 'ملغي') then
    perform public.tracking_follow_order(new.id, new.status, null, null);
  end if;
  return null;
end $$;
revoke execute on function public.orders_tracking_follow() from public, anon, authenticated;
drop trigger if exists orders_tracking_follow on public.orders;
create trigger orders_tracking_follow after update of status on public.orders
  for each row execute function public.orders_tracking_follow();

create or replace function public.order_items_tracking_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status = 'تم الشحن للعميل' then
    perform public.tracking_follow_order(new.order_id, null, new.status, new.vendor_id);
  end if;
  return null;
end $$;
revoke execute on function public.order_items_tracking_follow() from public, anon, authenticated;
drop trigger if exists order_items_tracking_follow on public.order_items;
create trigger order_items_tracking_follow after update of status on public.order_items
  for each row execute function public.order_items_tracking_follow();

-- one collection run at a time (security review 20 Dec — two runs must never both ask Dokan for the same move): the lease is taken in
-- one statement; null = another run holds it (younger than p_lease_s). The run lets it go by writing the state without running_at.
create or replace function public.maker_collect_claim(p_lease_s integer default 180) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v jsonb; v_lease interval := make_interval(secs => greatest(30, least(coalesce(p_lease_s, 180), 900)));
begin
  insert into public.sync_state (key, value, updated_at) values ('maker_collect', '{}'::jsonb, now()) on conflict (key) do nothing;
  update public.sync_state set value = jsonb_set(value, '{running_at}', to_jsonb(to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))), updated_at = now()
   where key = 'maker_collect'
     and (coalesce(value->>'running_at', '') !~ '^\d{4}-\d{2}-\d{2}T' or (value->>'running_at')::timestamptz < now() - v_lease)
  returning value into v;
  return v;
end $$;
revoke execute on function public.maker_collect_claim(integer) from public, anon, authenticated;
grant execute on function public.maker_collect_claim(integer) to service_role;

-- the collection's own cron (woo-sync `collect`): every 5 minutes, only when a completed order's collection waits for its request
do $$
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then
    raise notice '0275: pg_cron / pg_net / Vault not here — the collect cron is not scheduled';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'woo-sync-collect') then perform cron.unschedule('woo-sync-collect'); end if;
  perform cron.schedule('woo-sync-collect', '*/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"collect"}'::jsonb,
      timeout_milliseconds := 120000
    )
    where exists (select 1 from public.acc_vendor_moves m join public.orders o on o.id = m.order_id
                   where m.kind = 'تحصيل المبتكر' and m.voided_at is null and m.settled_by is null and m.direction = 'withdraw'
                     and o.status = 'مكتمل' and o.deleted_at is null)
  $cron$);
end $$;
