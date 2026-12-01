-- Tests for 0190_kling_key (docs/superpowers/plans/2026-11-30-video-tools.md, phase E — Kling direct for the campaigns' video clips).
-- One transaction, rolled back; NOTICE 'rls_kling_key: ok' only if every case passed. Live-safe: everything is rolled back.
-- * kling is a secret name (and the names before it — fal and runway too — stay); a look-alike is refused
-- * app_secret_env: a paused or unlinked Kling card lists KLING_API_KEY in __unset and never gives it; the function stays service_role only

begin;

do $$ begin
  if not public.app_secret_name_ok('kling') then raise exception 'case kling is a secret name failed'; end if;
  if public.app_secret_name_ok('klingai') or public.app_secret_name_ok('kling_ai') then raise exception 'case a look-alike is refused failed'; end if;
  if not public.app_secret_name_ok('runway') or not public.app_secret_name_ok('fal') or not public.app_secret_name_ok('serpapi') or not public.app_secret_name_ok('youtube') or not public.app_secret_name_ok('woo') or not public.app_secret_name_ok('mcp_x') then
    raise exception 'case the names before it stay failed';
  end if;
end $$;

delete from public.settings where section = 'integrations';
insert into public.settings (section, data) values ('integrations', jsonb_build_object('paused', jsonb_build_object(
  'kling', to_char(now() + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if not (v -> '__unset' ? 'KLING_API_KEY') then raise exception 'case a paused Kling lists its key in __unset failed'; end if;
  if v ? 'KLING_API_KEY' then raise exception 'case a paused key is never given failed'; end if;
end $$;

update public.settings set data = jsonb_build_object('off', jsonb_build_object('kling', true)) where section = 'integrations';
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if not (v -> '__unset' ? 'KLING_API_KEY') or v ? 'KLING_API_KEY' then raise exception 'case an unlinked Kling is gone too failed'; end if;
end $$;

update public.settings set data = '{}'::jsonb where section = 'integrations';
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if coalesce(v -> '__unset', '[]'::jsonb) ? 'KLING_API_KEY' then raise exception 'case a running Kling is not unset failed'; end if;
end $$;

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
do $$ begin
  perform public.app_secret_env();
  raise exception 'case app_secret_env stays service_role only failed';
exception when insufficient_privilege then null;
end $$;

do $$ begin raise notice 'rls_kling_key: ok'; end $$;
rollback;
