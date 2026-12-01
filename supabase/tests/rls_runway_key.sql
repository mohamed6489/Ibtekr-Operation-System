-- Tests for 0189_runway_key (docs/superpowers/plans/2026-11-30-video-tools.md, phase D — Runway for the campaigns' video clips).
-- One transaction, rolled back; NOTICE 'rls_runway_key: ok' only if every case passed. Live-safe: everything is rolled back.
-- * runway is a secret name (and the names before it — fal too — stay); a look-alike is refused
-- * app_secret_env: a paused or unlinked Runway card lists RUNWAYML_API_SECRET in __unset and never gives it; the function stays service_role only

begin;

do $$ begin
  if not public.app_secret_name_ok('runway') then raise exception 'case runway is a secret name failed'; end if;
  if public.app_secret_name_ok('runwayml') or public.app_secret_name_ok('run_way') then raise exception 'case a look-alike is refused failed'; end if;
  if not public.app_secret_name_ok('fal') or not public.app_secret_name_ok('serpapi') or not public.app_secret_name_ok('youtube') or not public.app_secret_name_ok('woo') or not public.app_secret_name_ok('mcp_x') then
    raise exception 'case the names before it stay failed';
  end if;
end $$;

delete from public.settings where section = 'integrations';
insert into public.settings (section, data) values ('integrations', jsonb_build_object('paused', jsonb_build_object(
  'runway', to_char(now() + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if not (v -> '__unset' ? 'RUNWAYML_API_SECRET') then raise exception 'case a paused Runway lists its key in __unset failed'; end if;
  if v ? 'RUNWAYML_API_SECRET' then raise exception 'case a paused key is never given failed'; end if;
end $$;

update public.settings set data = jsonb_build_object('off', jsonb_build_object('runway', true)) where section = 'integrations';
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if not (v -> '__unset' ? 'RUNWAYML_API_SECRET') or v ? 'RUNWAYML_API_SECRET' then raise exception 'case an unlinked Runway is gone too failed'; end if;
end $$;

update public.settings set data = '{}'::jsonb where section = 'integrations';
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if coalesce(v -> '__unset', '[]'::jsonb) ? 'RUNWAYML_API_SECRET' then raise exception 'case a running Runway is not unset failed'; end if;
end $$;

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
do $$ begin
  perform public.app_secret_env();
  raise exception 'case app_secret_env stays service_role only failed';
exception when insufficient_privilege then null;
end $$;

do $$ begin raise notice 'rls_runway_key: ok'; end $$;
rollback;
