-- Tests for 0206_cs_policies_one_read: each of cs_templates / cs_quick_replies / cs_auto_rules has ONE policy per action (the advisor's
-- «multiple permissive policies» gone), the read keeps «cs.view ≠ N or cs.manage = F» and the writes cs.manage = F. Who does what is
-- rls_cs_autoreply.sql's (it runs on these policies). Depends on 0001 … 0206. One transaction, rolled back; NOTICE only if all passed.

begin;

do $$
declare t text;
begin
  foreach t in array array['cs_templates', 'cs_quick_replies', 'cs_auto_rules'] loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and cmd = 'ALL')
      then raise exception 'case % keeps a «for all» policy failed', t; end if;
    if (select count(*) from pg_policies where schemaname = 'public' and tablename = t and 'authenticated' = any(roles)) <> 4
      then raise exception 'case % has one policy per action failed', t; end if;
    if exists (select cmd from pg_policies where schemaname = 'public' and tablename = t group by cmd having count(*) > 1)
      then raise exception 'case % two policies on one action failed', t; end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and cmd = 'SELECT'
                   and qual ~ 'cs\.view' and qual ~ 'cs\.manage')
      then raise exception 'case % read keeps view or manage failed', t; end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and cmd in ('INSERT', 'UPDATE', 'DELETE')
               and coalesce(qual, '') || coalesce(with_check, '') !~ 'cs\.manage')
      then raise exception 'case % writes keep cs.manage failed', t; end if;
  end loop;
end $$;

do $$ begin raise notice 'rls_cs_policies_one_read: ok'; end $$;

rollback;
