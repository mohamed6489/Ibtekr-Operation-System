-- 0191 — «آخر إعلانات المنافسين» (Safwat 28 Nov — «عايز الميدي باير يبقا هو نفسو ذكي … لما اقولو اخر اعلانات المنافسين … هو لوحدوا
-- يستخدم المصادر اللي عندوا و يجيبلي نتيجة اخر ٣ ايام»; the plan docs/superpowers/plans/2026-12-01-rival-ads.md).
--
-- * mkt_rival_ads — the competitors' ads as Meta's Ad Library shows them in Egypt, read through SerpApi (engine meta_ad_library) by
--   mkt-publish `rival_ads` with the SerpApi key of «الربط بالمنصات» (0175). One row an ad (ad_id — the library's own number); the
--   server alone writes (the service role), whoever sees the marketing page reads. No file of ours: `thumb` is the picture's own link
--   on Meta's CDN (it lives a few days — the chat shows it with the answer). No phone, no person: an ad is public.
-- * data_wipe_map: the table is the marketing section's («امسح كل حاجة» / the section's wipe).
-- * data_cleanup (0132): an ad the library has not shown for 60 days goes with the 48-hour clean-up.

create table if not exists public.mkt_rival_ads (
  id bigserial primary key,
  ad_id text not null unique check (ad_id ~ '^[0-9]{5,30}$'),
  competitor_id bigint references public.mkt_competitors (id) on delete cascade,
  page_id text check (page_id is null or page_id ~ '^[0-9]{5,20}$'),
  page_name text not null check (char_length(btrim(page_name)) between 1 and 120 and page_name !~ '[<>]'),
  started_on date,
  platforms text[] not null default '{}' check (platforms <@ array['facebook', 'instagram', 'audience_network', 'messenger', 'whatsapp', 'threads']),
  format text check (format is null or format ~ '^[a-z_]{1,24}$'),
  video boolean not null default false,
  title text check (title is null or (char_length(title) <= 200 and title !~ '[<>]')),
  body text check (body is null or (char_length(body) <= 1200 and body !~ '[<>]')),
  cta text check (cta is null or (char_length(cta) <= 60 and cta !~ '[<>]')),
  link text check (link is null or (char_length(link) <= 600 and link ~ '^https://[^\s<>"]+$')),
  url text not null check (url ~ '^https://www\.facebook\.com/ads/library/\?id=[0-9]{5,30}$'),
  thumb text check (thumb is null or (char_length(thumb) <= 2000 and thumb ~ '^https://([a-z0-9-]+\.)*(fbcdn\.net|cdninstagram\.com)/[^\s<>"]+$')),
  found_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists mkt_rival_ads_rival_idx on public.mkt_rival_ads (competitor_id, started_on desc);
create index if not exists mkt_rival_ads_seen_idx on public.mkt_rival_ads (seen_at);

alter table public.mkt_rival_ads enable row level security;
drop policy if exists mkt_rival_ads_select on public.mkt_rival_ads;
create policy mkt_rival_ads_select on public.mkt_rival_ads for select to authenticated
  using ((select public.has_perm('marketing.view')) <> 'N');
revoke all on public.mkt_rival_ads from anon, authenticated;
grant select on public.mkt_rival_ads to authenticated;
grant all on public.mkt_rival_ads to service_role;
grant usage, select on sequence public.mkt_rival_ads_id_seq to service_role;

-- ---------------------------------------------------------------- the wipe's map (0117 … 0154) with the new table
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'),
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

-- ---------------------------------------------------------------- the 48-hour clean-up (0132) with the old ads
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
