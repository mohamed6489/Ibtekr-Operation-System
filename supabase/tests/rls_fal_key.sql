-- Tests for 0188_fal_key (docs/superpowers/plans/2026-11-30-video-tools.md, phase B — fal.ai for the campaigns' video clips).
-- One transaction, rolled back; NOTICE 'rls_fal_key: ok' only if every case passed. Live-safe: everything is rolled back.
-- * fal is a secret name (and the names before it stay); a look-alike is refused
-- * app_secret_env: a paused or unlinked fal.ai card lists FAL_KEY in __unset and never gives it; the function stays service_role only

begin;

do $$ begin
  if not public.app_secret_name_ok('fal') then raise exception 'case fal is a secret name failed'; end if;
  if public.app_secret_name_ok('fal_ai') or public.app_secret_name_ok('falai') then raise exception 'case a look-alike is refused failed'; end if;
  if not public.app_secret_name_ok('serpapi') or not public.app_secret_name_ok('youtube') or not public.app_secret_name_ok('woo') or not public.app_secret_name_ok('mcp_x') then
    raise exception 'case the names before it stay failed';
  end if;
end $$;

delete from public.settings where section = 'integrations';
insert into public.settings (section, data) values ('integrations', jsonb_build_object('paused', jsonb_build_object(
  'fal', to_char(now() + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if not (v -> '__unset' ? 'FAL_KEY') then raise exception 'case a paused fal.ai lists its key in __unset failed'; end if;
  if v ? 'FAL_KEY' then raise exception 'case a paused key is never given failed'; end if;
end $$;

update public.settings set data = jsonb_build_object('off', jsonb_build_object('fal', true)) where section = 'integrations';
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if not (v -> '__unset' ? 'FAL_KEY') or v ? 'FAL_KEY' then raise exception 'case an unlinked fal.ai is gone too failed'; end if;
end $$;

update public.settings set data = '{}'::jsonb where section = 'integrations';
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if coalesce(v -> '__unset', '[]'::jsonb) ? 'FAL_KEY' then raise exception 'case a running fal.ai is not unset failed'; end if;
end $$;

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
do $$ begin
  perform public.app_secret_env();
  raise exception 'case app_secret_env stays service_role only failed';
exception when insufficient_privilege then null;
end $$;

do $$ begin raise notice 'rls_fal_key: ok'; end $$;
rollback;
