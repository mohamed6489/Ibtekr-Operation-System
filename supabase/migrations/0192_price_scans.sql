-- 0192 — «أسعار المنافسين» (Safwat 28 Nov — «مساعد التشغيل عايزك تضيفله جوجل لينس بحيث لو اديته منتجات يدوّر على تسعيرها … و يجيب
-- اسعار المنافسين بجوجل لينس و يحطهم في شيت»; the plan docs/superpowers/plans/2026-12-01-price-scan.md).
--
-- * price_scans — a product's last read of Google Lens (through SerpApi, engine google_lens — mkt-publish `price_scan`): the
--   competitors that showed a price (their shop, their product's name, the price and its currency, their link — public pages), our
--   own price then, and how many matches Lens gave. One row a product (asked again = the row replaced); the server alone writes (the
--   service role), whoever sees the products reads. A photo uploaded in the chat has no row — it is never kept.
-- * serp_use_claim / serp_use_refund — the day's cap of SerpApi searches (the competitors' ads of 0191, the prices here), held in
--   one statement under the row's lock: two requests at the same moment cannot both take the last searches, and no request writes
--   back a count it read earlier. The count lives in its own sync_state row («rival_ads_use» / «price_scan_use» = { day, n }) that
--   only these two functions change. The server's only.
-- * data_wipe_map: the table is the products section's («امسح كل حاجة» / the section's wipe).
-- * data_cleanup (0132): a read older than 60 days goes with the 48-hour clean-up.

create table if not exists public.price_scans (
  product_id bigint primary key references public.products (id) on delete cascade,
  sku text check (sku is null or (char_length(sku) <= 80 and sku !~ '[<>]')),
  name text not null check (char_length(btrim(name)) between 1 and 300 and name !~ '[<>]'),
  our_price numeric(12,2) check (our_price is null or our_price >= 0),
  matches jsonb not null default '[]'::jsonb check (jsonb_typeof(matches) = 'array' and jsonb_array_length(matches) <= 20),
  seen jsonb not null default '{}'::jsonb check (jsonb_typeof(seen) = 'object'),
  scanned_at timestamptz not null default now()
);
create index if not exists price_scans_at_idx on public.price_scans (scanned_at);

alter table public.price_scans enable row level security;
drop policy if exists price_scans_select on public.price_scans;
create policy price_scans_select on public.price_scans for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N');
revoke all on public.price_scans from anon, authenticated;
grant select on public.price_scans to authenticated;
grant all on public.price_scans to service_role;

-- ---------------------------------------------------------------- the day's cap of SerpApi searches, claimed in one statement
-- p_feature: 'rival_ads' | 'price_scan' · p_day: Cairo's day (YYYY-MM-DD) · p_want: the searches a request wants · p_max: the day's cap
-- → the searches it may make (0 … p_want). A new day starts from 0.
create or replace function public.serp_use_claim(p_feature text, p_day text, p_want integer, p_max integer) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare k text; v jsonb; n integer; g integer;
begin
  if p_feature is null or p_feature not in ('rival_ads', 'price_scan') or p_day is null or p_day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or p_want is null or p_want < 0 or p_want > 100 or p_max is null or p_max < 0 or p_max > 1000 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  k := p_feature || '_use';
  insert into public.sync_state (key, value, updated_at) values (k, jsonb_build_object('day', p_day, 'n', 0), now()) on conflict (key) do nothing;
  select value into v from public.sync_state where key = k for update;
  n := case when v ->> 'day' = p_day and coalesce(v ->> 'n', '') ~ '^[0-9]{1,6}$' then (v ->> 'n')::integer else 0 end;
  g := greatest(0, least(p_want, p_max - n));
  update public.sync_state set value = jsonb_build_object('day', p_day, 'n', n + g), updated_at = now() where key = k;
  return g;
end $$;
revoke execute on function public.serp_use_claim(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.serp_use_claim(text, text, integer, integer) to service_role;

-- the searches claimed and not made (a search that failed is not the plan's) go back — the same day only → the day's count after
create or replace function public.serp_use_refund(p_feature text, p_day text, p_n integer) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare k text; v jsonb; n integer;
begin
  if p_feature is null or p_feature not in ('rival_ads', 'price_scan') or p_day is null or p_day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or p_n is null or p_n < 0 or p_n > 100 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  k := p_feature || '_use';
  select value into v from public.sync_state where key = k for update;
  if v is null or v ->> 'day' is distinct from p_day or coalesce(v ->> 'n', '') !~ '^[0-9]{1,6}$' then return 0; end if;
  n := greatest(0, (v ->> 'n')::integer - p_n);
  update public.sync_state set value = jsonb_build_object('day', p_day, 'n', n), updated_at = now() where key = k;
  return n;
end $$;
revoke execute on function public.serp_use_refund(text, text, integer) from public, anon, authenticated;
grant execute on function public.serp_use_refund(text, text, integer) to service_role;

-- ---------------------------------------------------------------- the wipe's map (0117 … 0191) with the new table
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'), ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'), ('accounts', 'acc_bad_debts'),
    ('inventory', 'inv_lots'), ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'), ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'),
    ('cs', 'cs_customers'), ('cs', 'cs_contacts'), ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'), ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'), ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'),
    ('tickets', 'tickets'), ('tickets', 'ticket_events'),
    ('marketing', 'mkt_campaigns'), ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'), ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'), ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'), ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'),
    ('hr', 'hr_attendance'), ('hr', 'hr_overtime'), ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'), ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'), ('hr', 'hr_ot_adjust'), ('hr', 'hr_tasks'),
    ('logs', 'activity_log'), ('logs', 'alerts'), ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'), ('logs', 'login_failures'),
    ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state')
  ) v(section, tbl)
$$;

-- ---------------------------------------------------------------- the 48-hour clean-up (0132, 0191) with the old reads
create or replace function public.data_cleanup(p_studio uuid[] default '{}', p_jobs bigint[] default '{}', p_chats uuid[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n jsonb := '{}'::jsonb; c int;
begin
  delete from public.woo_sync_log where at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('sync_log', c);
  delete from public.woo_webhook_events where received_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('webhook_events', c);
  if to_regclass('cron.job_run_details') is not null then
    begin -- the scheduler's own table: a refusal there never stops the rest
      execute 'delete from cron.job_run_details where end_time < now() - interval ''7 days''';
      get diagnostics c = row_count; n := n || jsonb_build_object('cron_log', c);
    exception when others then n := n || jsonb_build_object('cron_log', null);
    end;
  end if;
  delete from public.cs_oauth_states where created_at < now() - interval '1 day';
  get diagnostics c = row_count; n := n || jsonb_build_object('oauth_states', c);
  if to_regclass('public.magnific_oauth_states') is not null then
    delete from public.magnific_oauth_states where created_at < now() - interval '1 day';
    get diagnostics c = row_count; n := n || jsonb_build_object('oauth_states', (n->>'oauth_states')::int + c);
  end if;
  delete from public.vendor_login_resets where expires_at < now() - interval '1 day' or (used_at is not null and used_at < now() - interval '1 day');
  get diagnostics c = row_count; n := n || jsonb_build_object('reset_links', c);
  delete from public.login_failures where last_at < now() - interval '1 day' and (locked_until is null or locked_until < now());
  get diagnostics c = row_count; n := n || jsonb_build_object('login_counters', c);
  delete from public.cs_channel_events where received_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('channel_events', c);
  delete from public.alerts a where a.at < now() - interval '60 days'
    and (a.read_at is not null or exists (select 1 from public.alert_reads r where r.alert_id = a.id));
  get diagnostics c = row_count; n := n || jsonb_build_object('alerts', c);
  delete from public.ai_agent_notes where created_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('agent_notes', c);
  -- 0191: a competitor's ad the library has not shown for 60 days (no file of ours — its picture is Meta's own link)
  delete from public.mkt_rival_ads where seen_at < now() - interval '60 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('rival_ads', c);
  -- 0192: a product's competitors' prices read more than 60 days ago (asked again = read again)
  delete from public.price_scans where scanned_at < now() - interval '60 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('price_scans', c);
  -- the rows whose files went first — each checked again against its rule
  delete from public.mkt_agent_chats where id = any (coalesce(p_chats, '{}')) and deleted_at is not null and deleted_at < now() - interval '1 day';
  get diagnostics c = row_count; n := n || jsonb_build_object('chats', c);
  delete from public.studio_batches where id = any (coalesce(p_studio, '{}')) and archived_at is not null and archived_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('studio_batches', c);
  delete from public.mkt_video_jobs where id = any (coalesce(p_jobs, '{}')) and status in ('done', 'failed') and updated_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('video_jobs', c);
  return n;
end
$$;
revoke execute on function public.data_cleanup(uuid[], bigint[], uuid[]) from public, anon, authenticated;
grant execute on function public.data_cleanup(uuid[], bigint[], uuid[]) to service_role;
