-- 0241 — lighter scheduled calls (Safwat 12 Dec — the free plan's egress was at 4.43 / 5 GB with 10 days left in the cycle).
--
-- 97% of the project's API requests came from the Edge Functions themselves, most of them from jobs that run every minute:
--   * cs-comments-pull / cs-ig-dms-pull: Meta sends no webhooks for comments and Instagram DMs while the app is in Development
--     (0040 / 0181), so the system pulls. Safwat: «كل 5 دقايق» — both now run every 5 minutes (a reply waits up to 5 minutes).
--     Both keep their state in sync_state, so a slower pace changes nothing else: the 15-minute deep read of comments still
--     comes on the first run past 15 minutes, and the DMs scan goes on page by page.
--   * cs-campaign-tick: called cs-whatsapp every minute even with no campaign — now only when a wa1 campaign is running, or is
--     scheduled and its time has come (the same campaigns campaign_tick itself looks at — cs-whatsapp `tick`). Nothing else changes.
--
-- Guarded like 0040 (pg_cron + pg_net + Vault only where they exist — the local stub skips it); re-runnable: each job is
-- unscheduled first, so there is always one of each.

do $$
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then
    raise notice '0241: pg_cron / pg_net / Vault not here — the jobs are not scheduled again';
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'cs-comments-pull') then perform cron.unschedule('cs-comments-pull'); end if;
  perform cron.schedule('cs-comments-pull', '*/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"comments_pull"}'::jsonb,
      timeout_milliseconds := 120000
    )
  $cron$);

  if exists (select 1 from cron.job where jobname = 'cs-ig-dms-pull') then perform cron.unschedule('cs-ig-dms-pull'); end if;
  perform cron.schedule('cs-ig-dms-pull', '2-59/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"dms_pull"}'::jsonb,
      timeout_milliseconds := 120000
    )
  $cron$);

  if exists (select 1 from cron.job where jobname = 'cs-campaign-tick') then perform cron.unschedule('cs-campaign-tick'); end if;
  perform cron.schedule('cs-campaign-tick', '* * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-whatsapp',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"campaign_tick"}'::jsonb,
      timeout_milliseconds := 60000
    )
    where exists (
      select 1 from public.cs_campaigns
      where channel = 'wa1' and (status = 'شغالة' or (status = 'مجدولة' and scheduled_at <= now()))
    )
  $cron$);
end $$;
