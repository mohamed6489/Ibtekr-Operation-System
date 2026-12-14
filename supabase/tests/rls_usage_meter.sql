-- RLS tests for 0256_usage_meter (Safwat 14 Dec — docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 6–10): the
-- developer's daily check reads the requests PostgREST served each role, what it kept the day before, the backup's beat and the
-- plan's limits in one call — for the server only. A database without pg_stat_statements (the local stub) gets a stand-in table so the
-- counting itself is tested; on the live project the real statistics are read and only their shape is checked.
-- One transaction rolled back; prints NOTICE 'rls_usage_meter: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000256a1', 'um-admin.dev@ibtekr.local', '01000256a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000256a1', 'أدمن العدّاد', 'um-admin.dev@ibtekr.local', '01000256a01', 'admin', 'active');

-- what the function hands back beside the counters: the kept days, the backup's beat, the plan's limits
insert into public.sync_state (key, value) values ('usage_meter', '{"last":{"at":"2026-12-14T07:00:00Z","svc":5,"auth":3,"anon":0},"days":[]}'),
  ('db_backup', '{"at":"2026-12-14T22:17:00Z","ok":true,"tag":"daily-2026-12-15","raw_bytes":41000000}')
  on conflict (key) do update set value = excluded.value;
insert into public.settings (section, data) values ('system', '{"usage":{"cycle_day":22}}')
  on conflict (section) do update set data = public.settings.data || excluded.data;

-- the stand-in statistics (only where the extension is not installed)
select set_config('ib.um_fake', (to_regclass('extensions.pg_stat_statements') is null and to_regclass('public.pg_stat_statements') is null)::text, true);
do $$
begin
  if current_setting('ib.um_fake') = 'true' then
    create table public.pg_stat_statements (userid oid, query text, calls bigint);
    create table public.pg_stat_statements_info (stats_reset timestamptz);
    insert into public.pg_stat_statements_info values ('2026-12-06T19:00:00Z');
    insert into public.pg_stat_statements (userid, query, calls) values
      ((select oid from pg_roles where rolname = 'service_role'), 'select set_config(''search_path'', $1, true), set_config($2, $3, true)', 20),
      ((select oid from pg_roles where rolname = 'service_role'), 'select set_config(''search_path'', $1, true), set_config($2, $3, true), set_config($4, $5, true)', 10),
      ((select oid from pg_roles where rolname = 'service_role'), 'select * from orders where id = $1', 999),
      ((select oid from pg_roles where rolname = 'authenticated'), 'select set_config(''search_path'', $1, true), set_config($2, $3, true)', 12),
      ((select oid from pg_roles where rolname = 'anon'), 'select set_config(''search_path'', $1, true), set_config($2, $3, true)', 1),
      ((select oid from pg_roles where rolname = 'postgres'), 'select set_config(''search_path'', $1, true)', 500);
  end if;
end $$;

-- the server reads it
set local role service_role;
do $$
declare r jsonb;
begin
  r := public.usage_read();
  if r is null or not (r ? 'at' and r ? 'reset_at' and r ? 'requests' and r ? 'kept' and r ? 'backup' and r ? 'cfg') then raise exception 'case the shape failed: %', r; end if;
  if (r ->> 'at')::timestamptz > now() + interval '1 minute' or (r ->> 'at')::timestamptz < now() - interval '1 minute' then raise exception 'case the reading is stamped now failed: %', r ->> 'at'; end if;
  if r -> 'kept' -> 'last' ->> 'svc' <> '5' then raise exception 'case the kept reading comes back failed: %', r -> 'kept'; end if;
  if r -> 'backup' ->> 'tag' <> 'daily-2026-12-15' or (r -> 'backup' ->> 'raw_bytes')::bigint <> 41000000 then raise exception 'case the backup''s beat comes back failed: %', r -> 'backup'; end if;
  if r -> 'cfg' ->> 'cycle_day' <> '22' then raise exception 'case the plan''s limits come back failed: %', r -> 'cfg'; end if;
  if current_setting('ib.um_fake') = 'true' then
    -- every shape of PostgREST's statement is summed per role; another statement and another role are not counted
    if r -> 'requests' <> '{"service_role": 30, "authenticated": 12, "anon": 1}'::jsonb then raise exception 'case the counting failed: %', r -> 'requests'; end if;
    if (r ->> 'reset_at')::timestamptz <> '2026-12-06T19:00:00Z' then raise exception 'case the reset time failed: %', r ->> 'reset_at'; end if;
  elsif r -> 'requests' is not null and jsonb_typeof(r -> 'requests') <> 'null' then
    -- the real statistics: numbers per role, nothing else
    if jsonb_typeof(r -> 'requests') <> 'object' or exists (select 1 from jsonb_each(r -> 'requests') e where e.key not in ('service_role', 'authenticated', 'anon') or jsonb_typeof(e.value) <> 'number')
      then raise exception 'case the live counters'' shape failed: %', r -> 'requests'; end if;
  end if;
end $$;

-- a member (even the admin) and a visitor read none of it
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000256a1","role":"authenticated","aal":"aal2"}', true);
do $$
begin
  begin perform public.usage_read(); raise exception 'case a member reads no usage failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform public.usage_read(); raise exception 'case a visitor reads no usage failed';
  exception when insufficient_privilege then null; end;
end $$;

-- the statistics missing or unreadable = no counters, never an error (the check then says nothing)
reset role;
do $$
declare r jsonb;
begin
  if current_setting('ib.um_fake') = 'true' then
    drop table public.pg_stat_statements;
    set local role service_role;
    r := public.usage_read();
    reset role;
    if jsonb_typeof(r -> 'requests') <> 'null' or r -> 'kept' is null then raise exception 'case no statistics = null counters failed: %', r; end if;
  end if;
end $$;

do $$ begin raise notice 'rls_usage_meter: ok'; end $$;
rollback;
