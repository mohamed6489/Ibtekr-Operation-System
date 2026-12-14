-- 0258 — the system counts its own requests, and knows whether its backup ran (Safwat 14 Dec — «تمام ابدأ»:
-- docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 6–10).
--
-- On 14 Dec the Free plan's egress stood at 4.84 / 5 GB and its log ingestion at 3.6 / 1 GB, and nothing in the system had said so.
-- Both follow the number of requests, and Postgres already counts those: every PostgREST request runs one
-- «select set_config('search_path', …)» under the caller's role, and pg_stat_statements keeps how many times each role ran it —
-- service_role = the Edge Functions and the scheduled jobs, authenticated = the team's pages. usage_read() hands notify's daily
-- check those three counters, what it kept the day before (sync_state «usage_meter»), the backup's beat (sync_state «db_backup» —
-- tools/backup/backup.sh writes it) and the plan's limits (settings «system».usage, the Free plan's when absent): one request a day,
-- no log is read. _shared/usage-meter.js turns two readings into a day's count; _shared/dev-check.js into the developer's notes.
--
-- A database without pg_stat_statements (the local stub) answers null counters — the check then says nothing. Re-runnable.
--
-- On the live project this was applied on 14 Dec as «0256_usage_meter»; `main` took 0256 for another change the same evening, so
-- the file was renumbered. Applying it again there changes nothing (create or replace, the same grants).

create or replace function public.usage_read()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_rel text; v_req jsonb := null; v_reset timestamptz := null;
begin
  v_rel := case when to_regclass('extensions.pg_stat_statements') is not null then 'extensions.pg_stat_statements'
                when to_regclass('public.pg_stat_statements') is not null then 'public.pg_stat_statements' end;
  if v_rel is not null then
    begin
      execute format($q$select jsonb_object_agg(t.rolname, t.n) from (
          select r.rolname, sum(s.calls)::bigint as n
            from %s s join pg_roles r on r.oid = s.userid
           where r.rolname in ('service_role', 'authenticated', 'anon') and s.query like 'select set_config(''search_path''%%'
           group by r.rolname) t$q$, v_rel) into v_req;
    exception when others then v_req := null; -- the statistics may not be read: no counters, never an error
    end;
    begin
      execute format('select stats_reset from %s_info', v_rel) into v_reset;
    exception when others then v_reset := null;
    end;
  end if;
  return jsonb_build_object(
    'at', now(), 'reset_at', v_reset, 'requests', v_req,
    'kept', (select value from public.sync_state where key = 'usage_meter'),
    'backup', (select value from public.sync_state where key = 'db_backup'),
    'cfg', (select data -> 'usage' from public.settings where section = 'system'));
end $$;
revoke execute on function public.usage_read() from public, anon, authenticated;
grant execute on function public.usage_read() to service_role;
