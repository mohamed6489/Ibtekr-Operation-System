-- 0177 — the comments pull waits up to 120 s for its answer (PR #68 follow-up, 29 Nov).
--
-- Why: the 15-minute deep read of the last 30 days (0176 / cs-channel comments_pull — docs/superpowers/plans/2026-11-29-cs-comments.md)
-- took 41 s on its first live run, past the 30 s that 0040 gave pg_net. The function finished its work, but every slow run is a
-- failed call in net._http_response, and the developer's daily check (dev_cron_health — «نداءات المهام المجدولة لدوال السيستم رجعت
-- بخطأ», from 5 in 24 hours) would raise it for nothing. The job is 0040's own, scheduled again with the longer wait — well inside the
-- Edge Function's own limit.
--
-- Guarded like 0040 (pg_cron + pg_net + Vault only where they exist — the local stub skips it); re-runnable: the job is unscheduled
-- first, so there is always one.

do $$
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then
    raise notice '0177: pg_cron / pg_net / Vault not here — the comments pull is not scheduled again';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cs-comments-pull') then
    perform cron.unschedule('cs-comments-pull');
  end if;
  perform cron.schedule('cs-comments-pull', '* * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"comments_pull"}'::jsonb,
      timeout_milliseconds := 120000
    )
  $cron$);
end $$;
