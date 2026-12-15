-- What `supabase db dump` leaves out because it lives in the schemas Supabase manages, printed as SQL to run after a restore
-- (tools/backup/README.md): our policies on the storage / realtime tables, our triggers on the auth / storage tables, the scheduled
-- jobs and the installed extensions. The repository's migrations create all of them too — this is the live project's own list on
-- the day of the backup. Run with psql -qAt and no ON_ERROR_STOP: a part that cannot be read is skipped, the others still print.
select '-- extras of ' || to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') || ' · server ' || current_setting('server_version');

select '-- policies on the storage / realtime tables';
select format('create policy %I on %I.%I as %s for %s to %s%s%s;', policyname, schemaname, tablename, lower(permissive), lower(cmd),
         array_to_string(array(select quote_ident(r::text) from unnest(roles) r), ', '),
         coalesce(' using (' || qual || ')', ''), coalesce(' with check (' || with_check || ')', ''))
  from pg_policies where schemaname in ('storage', 'realtime') order by schemaname, tablename, policyname;

select '-- triggers on the auth / storage tables';
select pg_get_triggerdef(t.oid) || ';'
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('auth', 'storage') and not t.tgisinternal order by n.nspname, c.relname, t.tgname;

select '-- extensions';
select format('-- %s %s (schema %s)', e.extname, e.extversion, n.nspname)
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace order by e.extname;

select '-- scheduled jobs (their commands read the sync secret from Vault by name — no secret is written here)';
select format('select cron.schedule(%L, %L, %L);', jobname, schedule, command) from cron.job order by jobname;
