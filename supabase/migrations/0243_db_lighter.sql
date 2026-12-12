-- 0243 — less for the small database to read (Safwat 12 Dec — the system stood still from 6 PM on 9 Dec to 10 AM on 10 Dec,
-- Cairo: every scheduled job failed with «job startup timeout»; «اعمل التصليحات التلاتة»).
--
-- 1. cron.job_run_details kept its failed runs for ever (0201's cron-log-trim takes the succeeded ones after 2 days): ~3,700 rows of
--    the two outages were still there, and dev_cron_health (notify — now once an hour, rules.ts `faultsSince`) reads the whole table,
--    which has no index on start_time and is owned by supabase_admin (no index can be added here). The trim now takes any run older
--    than 2 days, failed or not — dev_cron_health looks back 24 hours at most.
-- 2. woo-sync's attrsBackfill (0221) asks every 15 minutes for the products whose attributes were not read yet — none are left, but
--    the question scanned the whole products table (~1.2 s). A partial index answers it from an empty list.
--
-- Guarded like 0201 (pg_cron only where it exists); re-runnable.

do $$
begin
  if to_regnamespace('cron') is null then
    raise notice '0243: pg_cron not here — the trim is not scheduled again';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cron-log-trim') then perform cron.unschedule('cron-log-trim'); end if;
  perform cron.schedule('cron-log-trim', '43 * * * *',
    $cron$ delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '2 days' $cron$);
end $$;

create index if not exists products_attrs_unread_idx on public.products (id) where attrs is null and trashed_at is null;
