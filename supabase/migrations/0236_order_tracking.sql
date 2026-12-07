-- 0236 — the tracking (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 1): an order's shipment to its
-- customer and the stage it is at, apart from the order's own status (decision 3: Bosta's «Delivered» never changes the order).
--   · order_tracking — one row an order: the company ('bosta' or a company of the settings — task 2), the tracking number / link, the stage
--     (one of the eleven, decision 6 — null while the company's own word is one we do not know yet: the word shows as it is), the
--     company's own word (carrier_state), since when (stage_at), and when it finished (finished_at — delivered · returned · lost ·
--     cancelled; the tab keeps it to the end of its week, decision 2). The server writes; whoever sees the orders reads.
--   · order_tracking_events — each change (the stage, the word, from where: the pull · Bosta's call · a member), for «واقفة من كام يوم»
--     (task 8) and the history. Server only.
--   · a Bosta tracking number reaching an order (bosta_send, a pickup, the site plugin's meta) opens its row (decision 4: the new from
--     today); the open orders that have one now get theirs here once. Bosta's word → the stage: bosta_stage_of (= stageOf in
--     _shared/bosta.js — a test compares them).
--   · the 30-minute pull (decision 5): cron «woo-sync-bosta-track» → woo-sync bosta_track, only while a Bosta row is open.
--   · Bosta's call (decision 5, the deliveries the system creates): the URL carries a token derived from the sync secret (never the
--     secret itself) — bosta_hook_token() / bosta_hook_matches(), service_role only. The call is a nudge: the server reads the state from
--     Bosta with its key, it never takes the call's word.
-- Re-runnable. data_wipe_map from 0222's (the live one) + the two tables in «orders».

create table if not exists public.order_tracking (
  order_id bigint primary key references public.orders (id) on delete cascade,
  company text not null check (company ~ '^[a-z0-9_-]{2,40}$'),
  tracking text check (tracking is null or char_length(tracking) between 1 and 60),
  link text check (link is null or (link ~ '^https://' and char_length(link) <= 400)),
  delivery_id text check (delivery_id is null or delivery_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  stage text check (stage is null or stage in ('label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'cancelled')),
  carrier_state text check (carrier_state is null or char_length(carrier_state) <= 60),
  stage_at timestamptz not null default now(),
  note text check (note is null or char_length(note) <= 300),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  checked_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create index if not exists order_tracking_open on public.order_tracking (company) where finished_at is null;
create index if not exists order_tracking_finished on public.order_tracking (finished_at) where finished_at is not null;

create table if not exists public.order_tracking_events (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  stage text,
  carrier_state text check (carrier_state is null or char_length(carrier_state) <= 60),
  source text not null check (source in ('open', 'pull', 'hook', 'member')),
  by_member uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists order_tracking_events_order on public.order_tracking_events (order_id, at desc);

alter table public.order_tracking enable row level security;
alter table public.order_tracking_events enable row level security;
drop policy if exists order_tracking_read on public.order_tracking;
create policy order_tracking_read on public.order_tracking for select to authenticated using (public.has_perm('orders.view') <> 'N');
drop policy if exists order_tracking_events_read on public.order_tracking_events;
create policy order_tracking_events_read on public.order_tracking_events for select to authenticated using (public.has_perm('orders.view') <> 'N');
revoke all on public.order_tracking, public.order_tracking_events from anon, authenticated;
grant select on public.order_tracking, public.order_tracking_events to authenticated;
grant all on public.order_tracking, public.order_tracking_events to service_role;

-- Bosta's own word → the stage (decision 6). The words seen on our orders (live, 7 Dec): Pickup requested · Picked up from business ·
-- Received at warehouse · Out for delivery · Delivered · Returned to business · Lost — the rest from Bosta's vocabulary in the same shape;
-- a word not here gives null (the page shows the word itself, and the developer's check names it — task 8).
create or replace function public.bosta_stage_of(p text) returns text
language sql immutable set search_path = public as $$
  select case lower(btrim(coalesce(p, '')))
    when 'created' then 'label' when 'pending' then 'label' when 'new' then 'label'
    when 'pickup requested' then 'waiting' when 'route assigned' then 'waiting' when 'pickup in progress' then 'waiting'
    when 'picked up from business' then 'picked' when 'picked up' then 'picked'
    when 'received at warehouse' then 'transit' when 'in transit' then 'transit' when 'in transit between hubs' then 'transit' when 'at hub' then 'transit'
    when 'out for delivery' then 'out'
    when 'delivered' then 'delivered'
    when 'exception' then 'failed' when 'delivery failed' then 'failed' when 'on hold' then 'failed' when 'rescheduled' then 'failed' when 'awaiting your action' then 'failed'
    when 'returning to business' then 'returning' when 'out for return' then 'returning' when 'return in progress' then 'returning'
    when 'returned to business' then 'returned' when 'returned' then 'returned'
    when 'lost' then 'lost' when 'damaged' then 'lost'
    when 'canceled' then 'cancelled' when 'cancelled' then 'cancelled' when 'terminated' then 'cancelled'
    else null end
$$;
revoke execute on function public.bosta_stage_of(text) from public, anon;
grant execute on function public.bosta_stage_of(text) to authenticated, service_role;

create or replace function public.tracking_stage_done(p text) returns boolean
language sql immutable set search_path = public as $$ select coalesce(p in ('delivered', 'returned', 'lost', 'cancelled'), false) $$;
revoke execute on function public.tracking_stage_done(text) from public, anon;
grant execute on function public.tracking_stage_done(text) to authenticated, service_role;

-- a Bosta tracking number reaching an order opens its row (once — the pull and Bosta's call move it on)
create or replace function public.orders_tracking_open() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_stage text;
begin
  if new.bosta_tracking is null or new.deleted_at is not null then return new; end if;
  if tg_op = 'UPDATE' and old.bosta_tracking is not distinct from new.bosta_tracking then return new; end if;
  v_stage := coalesce(public.bosta_stage_of(new.bosta_state), case when new.bosta_state is null then 'label' end);
  insert into public.order_tracking (order_id, company, tracking, delivery_id, stage, carrier_state, finished_at)
  values (new.id, 'bosta', left(new.bosta_tracking, 60), case when new.bosta_delivery ~ '^[A-Za-z0-9_-]{1,40}$' then new.bosta_delivery end,
    v_stage, left(new.bosta_state, 60), case when public.tracking_stage_done(v_stage) then now() end)
  on conflict (order_id) do update set tracking = excluded.tracking, delivery_id = coalesce(excluded.delivery_id, public.order_tracking.delivery_id), updated_at = now()
    where public.order_tracking.company = 'bosta';
  insert into public.order_tracking_events (order_id, stage, carrier_state, source) values (new.id, v_stage, left(new.bosta_state, 60), 'open');
  return new;
end $$;
revoke execute on function public.orders_tracking_open() from public, anon, authenticated;
drop trigger if exists orders_tracking_open on public.orders;
create trigger orders_tracking_open after insert or update of bosta_tracking on public.orders
  for each row execute function public.orders_tracking_open();

-- the delivery id can come after the tracking number (the plugin's meta): keep it on the row
create or replace function public.orders_tracking_delivery() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.bosta_delivery is distinct from old.bosta_delivery and new.bosta_delivery ~ '^[A-Za-z0-9_-]{1,40}$' then
    update public.order_tracking set delivery_id = new.bosta_delivery, updated_at = now() where order_id = new.id and company = 'bosta' and delivery_id is distinct from new.bosta_delivery;
  end if;
  return new;
end $$;
revoke execute on function public.orders_tracking_delivery() from public, anon, authenticated;
drop trigger if exists orders_tracking_delivery on public.orders;
create trigger orders_tracking_delivery after update of bosta_delivery on public.orders
  for each row execute function public.orders_tracking_delivery();

-- the open orders that have a Bosta tracking number now (decision 4): theirs, once
insert into public.order_tracking (order_id, company, tracking, delivery_id, stage, carrier_state, finished_at)
select o.id, 'bosta', left(o.bosta_tracking, 60), case when o.bosta_delivery ~ '^[A-Za-z0-9_-]{1,40}$' then o.bosta_delivery end,
  s.stage, left(o.bosta_state, 60), case when public.tracking_stage_done(s.stage) then now() end
from public.orders o
cross join lateral (select coalesce(public.bosta_stage_of(o.bosta_state), case when o.bosta_state is null then 'label' end) as stage) s
where o.bosta_tracking is not null and o.deleted_at is null and o.archived_at is null
  and o.status not in ('مكتمل', 'ملغي', 'استرجاع', 'فشل')
on conflict (order_id) do nothing;
-- a done one from the first run (it opened without finished_at): closed
update public.order_tracking set finished_at = now() where finished_at is null and public.tracking_stage_done(stage);

-- Bosta's call: the token in the URL — derived from the sync secret, one-way, so Bosta never holds the secret itself
create or replace function public.bosta_hook_token() returns text
language plpgsql stable security definer set search_path = public as $$
declare s text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;
  select d.decrypted_secret into s from vault.decrypted_secrets d where d.name = 'sync_secret';
  if s is null or s = '' then return null; end if;
  return encode(sha256(convert_to('bosta-hook:' || s, 'UTF8')), 'hex');
end $$;
revoke execute on function public.bosta_hook_token() from public, anon, authenticated;
grant execute on function public.bosta_hook_token() to service_role;

create or replace function public.bosta_hook_matches(candidate text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare t text := public.bosta_hook_token();
begin
  if t is null or candidate is null or length(candidate) <> length(t) then return false; end if;
  return sha256(convert_to(candidate, 'UTF8')) = sha256(convert_to(t, 'UTF8'));
end $$;
revoke execute on function public.bosta_hook_matches(text) from public, anon, authenticated;
grant execute on function public.bosta_hook_matches(text) to service_role;

-- the live signal: a tracking change refreshes the order on every open page (0104 — the orders group by order id)
do $$
begin
  if to_regprocedure('public.live_orders()') is null then return; end if;
  drop trigger if exists order_tracking_live_ins on public.order_tracking;
  drop trigger if exists order_tracking_live_upd on public.order_tracking;
  drop trigger if exists order_tracking_live_del on public.order_tracking;
  create trigger order_tracking_live_ins after insert on public.order_tracking referencing new table as live_rows for each statement execute function public.live_orders('order_id');
  create trigger order_tracking_live_upd after update on public.order_tracking referencing new table as live_rows for each statement execute function public.live_orders('order_id');
  create trigger order_tracking_live_del after delete on public.order_tracking referencing old table as live_rows for each statement execute function public.live_orders('order_id');
end $$;

-- the pull every 30 minutes, only while a Bosta row is open
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') or not exists (select 1 from pg_extension where extname = 'pg_net') then return; end if;
  if exists (select 1 from cron.job where jobname = 'woo-sync-bosta-track') then perform cron.unschedule('woo-sync-bosta-track'); end if;
  perform cron.schedule('woo-sync-bosta-track', '7,37 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"bosta_track"}'::jsonb,
      timeout_milliseconds := 120000
    )
    where exists (select 1 from public.order_tracking t where t.company = 'bosta' and t.finished_at is null)
  $cron$);
end $$;

-- data_wipe_map: 0222's (the live one) + the tracking's two tables in «orders»
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('orders', 'order_tracking'), ('orders', 'order_tracking_events'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'), ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'), ('accounts', 'acc_bad_debts'), ('accounts', 'acc_subscriptions'),
    ('inventory', 'inv_lots'), ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'), ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'),
    ('cs', 'cs_customers'), ('cs', 'cs_contacts'), ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'), ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'), ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'),
    ('cs', 'ar_approvals'), ('cs', 'ar_learned'), ('cs', 'ar_runs'), ('cs', 'ar_states'),
    ('tickets', 'tickets'), ('tickets', 'ticket_events'),
    ('marketing', 'mkt_campaigns'), ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'), ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'), ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'), ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'),
    ('hr', 'hr_attendance'), ('hr', 'hr_overtime'), ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'), ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'), ('hr', 'hr_ot_adjust'), ('hr', 'hr_payroll_edits'), ('hr', 'hr_tasks'),
    ('logs', 'activity_log'), ('logs', 'alerts'), ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'), ('logs', 'login_failures'),
    ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state'),
    ('logs', 'notif_ext_out')
  ) v(section, tbl)
$$;
