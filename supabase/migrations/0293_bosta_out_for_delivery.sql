-- 0293 — Bosta's «Picked up» is the courier carrying the shipment to the customer (23 Dec — the tracking plan's decision 42,
-- docs/superpowers/plans/2026-12-07-shipping-tracking.md). Bosta's own answer on live (bosta_probe, read only): state 41 «Picked up»
-- carries maskedState «Out for delivery» (184267 on its third try that morning), and state 21 «Picked up from business» is the courier
-- taking it from us. 30 days of the 30-minute pull: 52 «Picked up», 0 «Out for delivery», 32 delivered — so «خرجت للتوصيل» never
-- showed on a Bosta shipment, and every trip to the customer read «اتستلمت منا».
-- · bosta_stage_of: «picked up» → out (the same table as STAGE_OF in _shared/bosta.js — a test compares them).
-- · order_tracking.carrier_type: Bosta's delivery type (Send · Return to Origin …) — the 30-minute GET (infoRun) writes it; a delivery
--   Bosta turned into a return walks the same words back as «returning» (stageOf). The server writes it; the table's whole select grant
--   reads it like the rest (0236).
-- · The steps already written: a delivered shipment's «Picked up» steps were the courier carrying it to the customer → out. An open
--   one's are read again by infoRun the first time it knows the delivery's type (a Send's → out; a return's stay as they were). The open
--   rows themselves move on the next pull (infoRun's restage) — nothing here moves a row's stage.
-- Re-runnable. Depends on 0236, 0259, 0268, 0286.

alter table public.order_tracking add column if not exists carrier_type text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'order_tracking_carrier_type_check' and conrelid = 'public.order_tracking'::regclass) then
    alter table public.order_tracking add constraint order_tracking_carrier_type_check
      check (carrier_type is null or char_length(carrier_type) between 1 and 40);
  end if;
end $$;

-- a word not here gives null (the page shows the word itself, and the developer's check names it — task 8).
create or replace function public.bosta_stage_of(p text) returns text
language sql immutable set search_path = public as $$
  select case lower(btrim(coalesce(p, '')))
    when 'created' then 'label' when 'pending' then 'label' when 'new' then 'label'
    when 'pickup requested' then 'waiting' when 'route assigned' then 'waiting' when 'pickup in progress' then 'waiting'
    when 'picked up from business' then 'picked' when 'picked up' then 'out'
    when 'received at warehouse' then 'transit' when 'in transit' then 'transit' when 'in transit between hubs' then 'transit' when 'at hub' then 'transit'
    when 'out for delivery' then 'out'
    when 'delivered' then 'delivered'
    when 'exception' then 'failed' when 'delivery failed' then 'failed' when 'on hold' then 'failed' when 'rescheduled' then 'failed' when 'awaiting your action' then 'failed'
    when 'returning to business' then 'returning' when 'out for return' then 'returning' when 'return in progress' then 'returning'
    when 'returned to business' then 'returned' when 'returned' then 'returned'
    when 'lost' then 'lost' when 'damaged' then 'damaged'
    when 'canceled' then 'cancelled' when 'cancelled' then 'cancelled' when 'terminated' then 'cancelled'
    else null end
$$;
revoke execute on function public.bosta_stage_of(text) from public, anon;
grant execute on function public.bosta_stage_of(text) to authenticated, service_role;

-- a delivered shipment was a Send (a return ends «returned»): its «Picked up» steps were the trips to the customer
update public.order_tracking_events e set stage = 'out'
  from public.order_tracking t
  where t.order_id = e.order_id and t.vendor_id is null and t.stage = 'delivered'
    and e.vendor_id is null and e.stage = 'picked' and lower(btrim(coalesce(e.carrier_state, ''))) = 'picked up';
