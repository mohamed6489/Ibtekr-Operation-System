-- 0181 — the Instagram DMs pull, every minute (docs/superpowers/plans/2026-11-30-ig-dms-pull.md — Safwat 30 Nov: «هل محادثات انستجرام
-- شغالة ؟», then «الاتنين مع بعض» and «آخر 30 يوم»).
--
-- Why: Meta sends no Instagram DM webhook to the app while it is in Development (seen live 30 Nov: the app subscribed to «messages»
-- on our callback, the page reads its Instagram conversations, and no delivery in 30 days). cs-channel «dms_pull» reads the page's
-- Instagram conversations itself (read-only — nothing is written to Meta) and feeds each message through the webhook's own path,
-- with the same dedupe on the message id — so the webhook, once App Review lets it through, lands on the same rows.
--
-- The job calls cs-channel with the sync secret of 0008 (from Vault — no new secret), like 0040 / 0177's comments pull, and waits up
-- to 120 s (the first run reads the last 30 days). Guarded like 0177 (pg_cron + pg_net + Vault only where they exist — the local stub
-- skips it); re-runnable: the job is unscheduled first, so there is always one.

do $$
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then
    raise notice '0181: pg_cron / pg_net / Vault not here — the Instagram DMs pull is not scheduled';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cs-ig-dms-pull') then
    perform cron.unschedule('cs-ig-dms-pull');
  end if;
  perform cron.schedule('cs-ig-dms-pull', '* * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"dms_pull"}'::jsonb,
      timeout_milliseconds := 120000
    )
  $cron$);
end $$;
