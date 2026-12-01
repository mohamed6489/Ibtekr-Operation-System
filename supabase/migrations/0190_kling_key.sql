-- 0190 — Kling direct for the campaigns' video clips (video tools phase E — Safwat 30 Nov: «… ثم Kling مباشر»; docs/superpowers/
-- plans/2026-11-30-video-tools.md): its API key in «الربط بالمنصات» like the others — Vault app_kling → KLING_API_KEY in
-- app_secret_env, gone while its card is paused or unlinked (integration_paused 'kling' — 0099 / 0139). Its clips bill the Units of
-- Kling's prepaid packs on a monthly cap of its own (settings «ai» video_credits.kling — 0187's ai_video_credits_start with tool
-- 'kling', no change needed there). Re-runnable.

create or replace function public.app_secret_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name in ('woo', 'anthropic', 'openai', 'gemini', 'elevenlabs', 'higgsfield', 'magnific_api', 'resend',
                    'airtable', 'sheets', 'paymob', 'bosta', 'n8n', 'github', 'figma', 'shopify', 'youtube', 'serpapi', 'fal', 'runway', 'kling')
      or p_name ~ '^(mcp|custom)_[a-z0-9][a-z0-9_]{0,39}$'
$$;
revoke execute on function public.app_secret_name_ok(text) from public, anon;

-- ---------------------------------------------------------------- app_secret_env (0099 · 0175 · 0188 · 0189) + Kling
create or replace function public.app_secret_env() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_out jsonb := '{}'::jsonb;
  r record;
  v jsonb;
  v_unset text[] := '{}';
  m record;
begin
  if coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  if to_regclass('vault.decrypted_secrets') is not null then
    for r in select s.name, s.decrypted_secret from vault.decrypted_secrets s where s.name like 'app\_%' loop
      begin v := r.decrypted_secret::jsonb; exception when others then v := null; end;
      if v is null or jsonb_typeof(v) <> 'object' then continue; end if;
      case r.name
        when 'app_woo' then
          v_out := v_out || jsonb_strip_nulls(jsonb_build_object('WOO_URL', v ->> 'url', 'WOO_CK', v ->> 'ck', 'WOO_CS', v ->> 'cs',
                     'WOO_WP_USER', v ->> 'wp_user', 'WOO_WP_APP_PASSWORD', v ->> 'wp_app_password',
                     'WOO_PUSH_ENABLED', case when v ? 'push' then case when (v ->> 'push') in ('1', 'true') then '1' else '0' end end));
        when 'app_anthropic' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('ANTHROPIC_API_KEY', v ->> 'key'));
        when 'app_openai' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('OPENAI_API_KEY', v ->> 'key'));
        when 'app_gemini' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('GEMINI_API_KEY', v ->> 'key'));
        when 'app_elevenlabs' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('ELEVENLABS_API_KEY', v ->> 'key'));
        when 'app_higgsfield' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('HIGGSFIELD_API_KEY', v ->> 'key', 'HIGGSFIELD_API_SECRET', v ->> 'secret'));
        when 'app_magnific_api' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('MAGNIFIC_API_KEY', v ->> 'key'));
        when 'app_resend' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('RESEND_API_KEY', v ->> 'key', 'RESEND_FROM', v ->> 'from'));
        when 'app_youtube' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('YOUTUBE_API_KEY', v ->> 'key'));
        when 'app_serpapi' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('SERPAPI_API_KEY', v ->> 'key'));
        when 'app_fal' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('FAL_KEY', v ->> 'key'));
        when 'app_runway' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('RUNWAYML_API_SECRET', v ->> 'key'));
        when 'app_kling' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('KLING_API_KEY', v ->> 'key'));
        else null;
      end case;
    end loop;
  end if;
  -- a paused (or unlinked — 0139) platform has no key at all: the Vault one is dropped and the Supabase secret of the same name is unset
  for m in select * from (values
      ('woo', array['WOO_URL', 'WOO_CK', 'WOO_CS', 'WOO_WP_USER', 'WOO_WP_APP_PASSWORD']),
      ('anthropic', array['ANTHROPIC_API_KEY']), ('openai', array['OPENAI_API_KEY']), ('gemini', array['GEMINI_API_KEY']),
      ('elevenlabs', array['ELEVENLABS_API_KEY']), ('higgsfield', array['HIGGSFIELD_API_KEY', 'HIGGSFIELD_API_SECRET']),
      ('magnific', array['MAGNIFIC_API_KEY']), ('resend', array['RESEND_API_KEY']),
      ('youtube', array['YOUTUBE_API_KEY']), ('serpapi', array['SERPAPI_API_KEY']), ('fal', array['FAL_KEY']), ('runway', array['RUNWAYML_API_SECRET']),
      ('kling', array['KLING_API_KEY'])) as x(k, envs) loop
    if public.integration_paused(m.k) then
      v_out := v_out - m.envs; v_unset := v_unset || m.envs;
      if m.k = 'woo' then v_out := v_out || '{"WOO_PUSH_ENABLED":"0"}'::jsonb; end if;
    end if;
  end loop;
  if cardinality(v_unset) > 0 then v_out := v_out || jsonb_build_object('__unset', to_jsonb(v_unset)); end if;
  return v_out;
end
$$;
revoke execute on function public.app_secret_env() from public, anon, authenticated;
grant execute on function public.app_secret_env() to service_role;
