-- 0234 — the developer's fault alerts (Safwat 6 Dec: «راجع السيستم لو فيه أي مشكلة عشان المبرمج بيبعتلي تنبيهات»): a scheduled job pg_cron
-- could not even start («job startup timeout» — the database had no room for its worker at that minute, every job of that minute alike)
-- is not that job's fault. dev_cron_health (0130) now says, per job, how many of its failures were that (`startup`) and when its last
-- other failure was (`last_real_at`, its message `real_msg`), and over all the jobs the minutes the database was that busy (`busy`:
-- { n, minutes, first, last }) — so notify tells one «قاعدة البيانات كانت مشغولة» for the outage (and nothing for a one-minute blip)
-- instead of a fault for every job, and keeps a fault per job for a job's own error. Same grants as 0130 (service_role only). Re-runnable.

create or replace function public.dev_cron_health(p_hours int default 24)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_since timestamptz := now() - make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 168)));
        v_jobs jsonb := '[]'; v_http jsonb := '{"failed": 0}'; v_busy jsonb := '{"n": 0, "minutes": 0}';
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$
      select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
        select jsonb_build_object('name', j.jobname, 'runs', count(*), 'failed', count(*) filter (where d.status = 'failed'),
          'last_failed_at', max(d.start_time) filter (where d.status = 'failed'),
          'msg', left(regexp_replace(split_part((array_agg(d.return_message order by d.start_time desc) filter (where d.status = 'failed'))[1], E'\n', 1), '[A-Za-z0-9_.=+/-]{24,}', '…', 'g'), 160),
          'startup', count(*) filter (where d.status = 'failed' and d.return_message ilike 'job startup timeout%'),
          'last_real_at', max(d.start_time) filter (where d.status = 'failed' and coalesce(d.return_message, '') not ilike 'job startup timeout%'),
          'real_msg', left(regexp_replace(split_part((array_agg(d.return_message order by d.start_time desc) filter (where d.status = 'failed' and coalesce(d.return_message, '') not ilike 'job startup timeout%'))[1], E'\n', 1), '[A-Za-z0-9_.=+/-]{24,}', '…', 'g'), 160)) as x
        from cron.job_run_details d join cron.job j on j.jobid = d.jobid
        where d.start_time >= $1
        group by j.jobname
        having count(*) filter (where d.status = 'failed') > 0
      ) s $q$ into v_jobs using v_since;
    execute $q$
      select jsonb_build_object('n', count(*), 'minutes', count(distinct date_trunc('minute', d.start_time)),
        'first', min(d.start_time), 'last', max(d.start_time))
      from cron.job_run_details d
      where d.start_time >= $1 and d.status = 'failed' and d.return_message ilike 'job startup timeout%' $q$ into v_busy using v_since;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_net') then
    execute $q$
      select jsonb_build_object('failed', count(*),
        'codes', coalesce((select jsonb_object_agg(k, n) from (select coalesce(status_code::text, 'network') k, count(*) n from net._http_response
          where created >= $1 and (status_code >= 500 or error_msg is not null) group by 1) c), '{}'),
        'msg', left(regexp_replace(split_part((array_agg(error_msg order by created desc) filter (where error_msg is not null))[1], E'\n', 1), '[A-Za-z0-9_.=+/-]{24,}', '…', 'g'), 160))
      from net._http_response where created >= $1 and (status_code >= 500 or error_msg is not null) $q$ into v_http using v_since;
  end if;
  return jsonb_build_object('jobs', coalesce(v_jobs, '[]'), 'http', coalesce(v_http, '{"failed": 0}'), 'busy', coalesce(v_busy, '{"n": 0, "minutes": 0}'));
end
$$;
revoke execute on function public.dev_cron_health(int) from public, anon, authenticated;
grant execute on function public.dev_cron_health(int) to service_role;
