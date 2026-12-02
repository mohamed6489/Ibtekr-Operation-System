-- Tests for 0175_trend_sources (docs/superpowers/plans/2026-11-28-trends-free.md — the trends from free sources).
-- One transaction, rolled back; NOTICE 'rls_trend_sources: ok' only if every case passed. Live-safe: everything is rolled back.
-- * youtube / serpapi are secret names; any other new name is still refused
-- * app_secret_env: a paused YouTube or SerpApi card lists its key in __unset (the Supabase secret of the same name does not stand in)
-- * mkt_trends takes YouTube's videos and Google Trends' searches; a made-up platform or kind is refused
-- * «آخر التريندات» as an alert: 0175 gave the media buyer a rule of its own beside its other rules, 0197 moved it to the drawing's
--   id (ai › info › trends, the designer's alert) and 0200 took it away again — Safwat 2 Dec «خليه عند الديزاينر»
--   (docs/superpowers/plans/2026-12-02-ai-alerts.md decision 15; rls_trends_designer.sql has its cases): none on ai › buyer › trends,
--   none in the media buyer's sub-section, its other rules still there (when the sections are there)

begin;

do $$ begin
  if not public.app_secret_name_ok('youtube') or not public.app_secret_name_ok('serpapi') then raise exception 'case the two names are secrets failed'; end if;
  if public.app_secret_name_ok('serp') or public.app_secret_name_ok('youtube_api') then raise exception 'case any other name is refused failed'; end if;
  if not public.app_secret_name_ok('woo') or not public.app_secret_name_ok('custom_x') then raise exception 'case the old names stay failed'; end if;
end $$;

delete from public.settings where section = 'integrations';
insert into public.settings (section, data) values ('integrations', jsonb_build_object('paused', jsonb_build_object(
  'youtube', to_char(now() + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), 'off', jsonb_build_object('serpapi', true)));
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ declare v jsonb; begin
  v := public.app_secret_env();
  if not (v -> '__unset' ? 'YOUTUBE_API_KEY') then raise exception 'case a paused YouTube lists its key in __unset failed'; end if;
  if not (v -> '__unset' ? 'SERPAPI_API_KEY') then raise exception 'case an unlinked SerpApi lists its key in __unset failed'; end if;
  if v ? 'YOUTUBE_API_KEY' or v ? 'SERPAPI_API_KEY' then raise exception 'case a paused key is never given failed'; end if;
end $$;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
do $$ begin
  perform public.app_secret_env();
  raise exception 'case app_secret_env stays service_role only failed';
exception when insufficient_privilege then null;
end $$;

do $$ declare v_batch uuid := gen_random_uuid(); begin
  insert into public.mkt_trends (batch, title, source, url, kind, platform, external_id) values
    (v_batch, 'فيديو', 'YouTube', 'https://www.youtube.com/watch?v=AAAAAAAAAA1', 'video', 'youtube', 'AAAAAAAAAA1'),
    (v_batch, 'مكرمية حائط', 'Google Trends', 'https://trends.google.com/trends/explore?q=x', 'search', 'google', 'gt-2026-11-28-0a1b2c3d');
  begin
    insert into public.mkt_trends (batch, title, source, url, kind, platform) values (v_batch, 'x', 'x', 'https://x.example/', 'video', 'snapchat');
    raise exception 'case a made-up platform is refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.mkt_trends (batch, title, source, url, kind, platform) values (v_batch, 'x', 'x', 'https://x.example/', 'audio', 'web');
    raise exception 'case a made-up kind is refused failed';
  exception when check_violation then null; end;
end $$;

do $$ declare v_sec uuid; begin
  if exists (select 1 from public.notif_sections) then
    if exists (select 1 from public.notif_rules where element = 'ai' and type = 'buyer' and state = 'trends') then raise exception 'case no rule stays on the old id failed'; end if;
    -- the media buyer's sub-section = where its other rules are (its «معلومات» of 0197, else what is left of its first division)
    select section_id into v_sec from public.notif_rules
      where element = 'ai' and ((type = 'info' and state in ('campaigns', 'pixel')) or type = 'buyer') and section_id is not null order by created_at limit 1;
    if v_sec is not null and exists (select 1 from public.notif_rules where element = 'ai' and type = 'info' and state = 'trends' and section_id = v_sec) then
      raise exception 'case the media buyer has no «آخر التريندات» of its own any more (0200) failed';
    end if;
    if exists (select 1 from public.notif_rules where element = 'ai' and state = 'trends' and 'media_buyer' = any (roles)) then
      raise exception 'case no trends rule goes to the media buyer''s team (0200) failed';
    end if;
  end if;
end $$;

do $$ begin raise notice 'rls_trend_sources: ok'; end $$;
rollback;
