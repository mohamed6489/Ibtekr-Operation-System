-- 0299 — the usage plan's decision 23 (24 Dec; docs/superpowers/plans/2026-12-14-usage-architecture.md): two scheduled calls that
-- cost requests for nothing stop doing it.
--
--   * cs-auto-tick (every 5 minutes) called cs-auto even with nothing to do: no rule working, the old rules' switch off, no approval to
--     watch and no reply held. Each such call cost 5 database requests (the secret check, the rules, the settings, the approvals' look,
--     the held replies) — 60 an hour. public.cs_auto_due() asks the database the same questions the function asks first, and the job
--     calls cs-auto only when one of them is true:
--       - a rule that works: enabled, or asking for the silence's ticket (cs_auto_rules.enabled / ticket_if_silent — tick());
--       - the old rules' switch on (settings «cs».auto.live exactly true — settingsOf in _shared/cs-auto.js);
--       - an approval pending, approved (its team's request may end) or not told yet (approvalsTick's own first look);
--       - a reply held past a number's daily cap (ar_runs held / cap — arSendDue sends it when its morning comes).
--     **Any new work in cs-auto's tick puts its condition here too** — or the job never calls it.
--   * cs-comments-pull (*/5) and cs-ig-dms-pull (2-59/5) become one job, cs-meta-pull, every 5 minutes: cs-channel «meta_pull» runs the
--     two pulls side by side with one secret check, one read of the page's token and one read of their states (36 requests an hour
--     less). cs-channel goes out first — it takes «meta_pull» and still takes the two old actions (the admin by hand).
--
-- Guarded like 0241 (pg_cron + pg_net + Vault only where they exist — the local stub keeps the function and skips the jobs); re-runnable:
-- each job is unscheduled first, so there is always one of each.

create or replace function public.cs_auto_due() returns boolean
language sql stable
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.cs_auto_rules where enabled is true or ticket_if_silent is true)
      or coalesce((select s.data -> 'auto' -> 'live' = 'true'::jsonb from public.settings s where s.section = 'cs'), false)
      or exists (select 1 from public.ar_approvals where status in ('pending', 'approved') or told is null)
      or exists (select 1 from public.ar_runs where result = 'held' and code = 'cap');
$$;
revoke execute on function public.cs_auto_due() from public, anon, authenticated;
grant execute on function public.cs_auto_due() to service_role;
comment on function public.cs_auto_due() is 'decision 23 of the usage plan: cs-auto-tick calls cs-auto only when this is true — any new work in its tick adds its condition here';

do $$
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then
    raise notice '0299: pg_cron / pg_net / Vault not here — the jobs are not scheduled again';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cs-auto-tick') then perform cron.unschedule('cs-auto-tick'); end if;
  perform cron.schedule('cs-auto-tick', '*/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-auto',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"tick"}'::jsonb,
      timeout_milliseconds := 120000
    )
    where public.cs_auto_due()
  $cron$);
  if exists (select 1 from cron.job where jobname = 'cs-comments-pull') then perform cron.unschedule('cs-comments-pull'); end if;
  if exists (select 1 from cron.job where jobname = 'cs-ig-dms-pull') then perform cron.unschedule('cs-ig-dms-pull'); end if;
  if exists (select 1 from cron.job where jobname = 'cs-meta-pull') then perform cron.unschedule('cs-meta-pull'); end if;
  perform cron.schedule('cs-meta-pull', '*/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"meta_pull"}'::jsonb,
      timeout_milliseconds := 120000
    )
  $cron$);
end $$;
