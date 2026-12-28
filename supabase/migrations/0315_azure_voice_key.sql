-- 0315 — Azure Speech for «البائع الذكي» (Safwat 27 Dec, brief «brief-azure-voice.md»): his decision is that the Azure key is written from
-- «الإعدادات › الربط بالمنصات» like every other platform key — he pastes it himself in the card's popup, so no key is ever in the code, a
-- file or a message — and that the «البائع الذكي» page shows its state and controls the voice. This cancels «صوت Azure المدفوع برّه
-- النطاق» in docs/superpowers/plans/2026-12-26-smart-seller.md (the decision is written there).
--   * app_secret_name_ok (0056 · 0175 · 0188 · 0189 · 0190): 'azure' joins the fixed list.
--   * app_secret_env (0099 · 0175 · 0188 · 0189 · 0190): Vault app_azure { key, region } → AZURE_SPEECH_KEY / AZURE_SPEECH_REGION; both
--     are unset while its card is paused or unlinked (integration_paused 'azure').
--   * seller_settings_set (0311): two keys of the page's own — «azure» (the voice is on; off by default) and «azureVoice» (an
--     ar-XX-…Neural id). Nothing else changes in it.
-- Re-runnable.

create or replace function public.app_secret_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name in ('woo', 'anthropic', 'openai', 'gemini', 'elevenlabs', 'higgsfield', 'magnific_api', 'resend',
                    'airtable', 'sheets', 'paymob', 'bosta', 'n8n', 'github', 'figma', 'shopify', 'youtube', 'serpapi', 'fal', 'runway', 'kling',
                    'azure')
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
        when 'app_azure' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('AZURE_SPEECH_KEY', v ->> 'key', 'AZURE_SPEECH_REGION', v ->> 'region'));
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
      ('kling', array['KLING_API_KEY']), ('azure', array['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION'])) as x(k, envs) loop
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

-- ---------------------------------------------------------------- seller_settings_set (0311) + the voice's two keys
create or replace function public.seller_settings_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k text;
begin
  if not public.imagine_can_edit() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or char_length(p::text) > 30000 or p::text ~ '[<>]' then
    raise exception 'invalid: input' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('on', 'welcome', 'offer', 'states', 'occasions', 'freeShip', 'imagine', 'voice', 'rate', 'pitch', 'azure', 'azureVoice') then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
  end loop;
  if (p ? 'on' and jsonb_typeof(p -> 'on') <> 'boolean') or (p ? 'voice' and jsonb_typeof(p -> 'voice') <> 'boolean')
     or (p ? 'welcome' and jsonb_typeof(p -> 'welcome') <> 'object') or (p ? 'offer' and jsonb_typeof(p -> 'offer') <> 'object')
     or (p ? 'states' and jsonb_typeof(p -> 'states') <> 'object') or (p ? 'occasions' and jsonb_typeof(p -> 'occasions') <> 'array')
     or (p ? 'occasions' and jsonb_array_length(p -> 'occasions') > 20)
     or (p ? 'freeShip' and jsonb_typeof(p -> 'freeShip') <> 'number') or (p ? 'rate' and jsonb_typeof(p -> 'rate') <> 'number')
     or (p ? 'pitch' and jsonb_typeof(p -> 'pitch') <> 'number')
     or (p ? 'azure' and jsonb_typeof(p -> 'azure') <> 'boolean')
     or (p ? 'azureVoice' and (jsonb_typeof(p -> 'azureVoice') <> 'string' or p ->> 'azureVoice' !~ '^ar-[A-Z]{2}-[A-Za-z]{2,20}Neural$'))
     or (p ? 'imagine' and (jsonb_typeof(p -> 'imagine') <> 'string' or (p ->> 'imagine' <> '' and p ->> 'imagine' !~ '^https://[^\s"]+$'))) then
    raise exception 'invalid: shape' using errcode = '22023'; end if;
  insert into public.settings (section, data, updated_at, updated_by) values ('seller', p, now(), auth.uid())
  on conflict (section) do update set data = excluded.data, updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.seller', 'settings', 'seller', jsonb_build_object('keys', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_object_keys(p) x), 'on', coalesce((p ->> 'on')::boolean, false)));
  return public.seller_settings();
end
$$;

revoke execute on function public.seller_settings() from public, anon;
revoke execute on function public.seller_settings_set(jsonb) from public, anon;
grant execute on function public.seller_settings() to authenticated, service_role;
grant execute on function public.seller_settings_set(jsonb) to authenticated, service_role;
