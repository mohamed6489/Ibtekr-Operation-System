-- 0286 — the tracking table like Bosta's (Safwat 22 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decision 40): what the
-- carrier itself says about a shipment, beside its stage — the package's words (size, type, handling) and weight, the delivery attempts
-- made, the delivery day it promised and its latest, whether it passed it, the cash it collects now, its own creation and last-update times, and
-- the area it delivers to by its own Arabic names (its city = the governorate, then the zone and district — never the street, building,
-- floor, apartment or a landmark).
-- The 30-minute pull writes them (woo-sync bosta_track — Bosta's GET of each open shipment, _shared/bosta.js infoOf); members who see the
-- orders read them through 0236's grant and policy (the table's select grant is whole — a new column is read like the rest). A manual
-- shipment has none of them. Nothing about a person: no name, phone, street address or courier.

alter table public.order_tracking
  add column if not exists pkg_size text check (pkg_size is null or char_length(pkg_size) between 1 and 40),
  add column if not exists pkg_type text check (pkg_type is null or char_length(pkg_type) between 1 and 40),
  add column if not exists pkg_handling text check (pkg_handling is null or char_length(pkg_handling) between 1 and 40),
  add column if not exists pkg_weight numeric(8, 2) check (pkg_weight is null or pkg_weight between 0 and 1000),
  add column if not exists attempts smallint check (attempts is null or attempts between 0 and 99),
  add column if not exists promise_at timestamptz,
  add column if not exists promise_max_at timestamptz,
  add column if not exists promise_late boolean,
  add column if not exists carrier_cod numeric(12, 2) check (carrier_cod is null or carrier_cod between -1000000000 and 1000000000),
  add column if not exists carrier_created_at timestamptz,
  add column if not exists carrier_updated_at timestamptz,
  add column if not exists area_city text check (area_city is null or char_length(area_city) between 1 and 60),
  add column if not exists area_zone text check (area_zone is null or char_length(area_zone) between 1 and 120),
  add column if not exists info_at timestamptz;

comment on column public.order_tracking.pkg_size is 'decision 40: the carrier''s size word (Bosta specs.size — SMALL · MEDIUM · LARGE · Light Bulky · Heavy Bulky)';
comment on column public.order_tracking.pkg_type is 'decision 40: the carrier''s package word (Bosta specs.packageType — Small on our deliveries; Parcel · Document · Light Bulky · Heavy Bulky)';
comment on column public.order_tracking.pkg_handling is 'decision 40: the carrier''s handling word for the package (Bosta packageHandlingOption)';
comment on column public.order_tracking.pkg_weight is 'decision 40: the package''s weight in kg as the carrier has it (Bosta specs.weight)';
comment on column public.order_tracking.attempts is 'decision 40: delivery attempts made so far (Bosta attemptsCount) — of 3 on Bosta''s own table';
comment on column public.order_tracking.promise_at is 'decision 40: the delivery day the carrier promised (Bosta sla.orderSla)';
comment on column public.order_tracking.promise_max_at is 'decision 40: the latest delivery day the carrier shows (Bosta nextWorkingDayAfterScheduledAt)';
comment on column public.order_tracking.promise_late is 'decision 40: the carrier says the promised day passed';
comment on column public.order_tracking.carrier_cod is 'decision 40: the cash the carrier collects now (Bosta cod)';
comment on column public.order_tracking.area_city is 'decision 40: the carrier''s city of the drop-off (Bosta dropOffAddress.city.nameAr — the governorate)';
comment on column public.order_tracking.area_zone is 'decision 40: the carrier''s zone and district of the drop-off (Bosta nameAr) — never the street';
comment on column public.order_tracking.info_at is 'decision 40: when the carrier''s info was last read';
