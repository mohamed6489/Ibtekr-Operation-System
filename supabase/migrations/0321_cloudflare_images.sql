-- 0321 — Cloudflare Workers AI for image generation (images-01, Safwat 27 Dec 2026): «Cloudflare يبقى كارت في ربط المنصات زي
-- Search Console، والتوكن يتلزق هناك مرة واحدة مش في الشات». So the credential is a card in «الإعدادات › الربط بالمنصات» like every
-- other platform key — he pastes the account id and the token himself, no key is ever in the code, a file or a message — and the
-- image paths read it from Vault, never from a setting.
--   * app_secret_name_ok (0056 · 0175 · 0188 · 0189 · 0190 · 0315): 'cloudflare' joins the fixed list.
--   * app_secret_env (0099 · 0175 · 0188 · 0189 · 0190 · 0315): Vault app_cloudflare { account_id, token } → CLOUDFLARE_ACCOUNT_ID /
--     CLOUDFLARE_API_TOKEN; both are unset while its card is paused or unlinked (integration_paused 'cloudflare').
-- Nothing else changes. Re-runnable.

create or replace function public.app_secret_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name in ('woo', 'anthropic', 'openai', 'gemini', 'elevenlabs', 'higgsfield', 'magnific_api', 'resend',
                    'airtable', 'sheets', 'paymob', 'bosta', 'n8n', 'github', 'figma', 'shopify', 'youtube', 'serpapi', 'fal', 'runway', 'kling',
                    'azure', 'cloudflare')
      or p_name ~ '^(mcp|custom)_[a-z0-9][a-z0-9_]{0,39}$'
$$;
revoke execute on function public.app_secret_name_ok(text) from public, anon;

-- ---------------------------------------------------------------- app_secret_env (0099 · 0175 · 0188 · 0189 · 0315) + Cloudflare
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
        -- images-01: the account id is part of the call's path, the token is its bearer — both or nothing
        when 'app_cloudflare' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('CLOUDFLARE_ACCOUNT_ID', v ->> 'account_id',
                                                                                            'CLOUDFLARE_API_TOKEN', v ->> 'token'));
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
      ('kling', array['KLING_API_KEY']), ('azure', array['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION']),
      ('cloudflare', array['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'])) as x(k, envs) loop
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

-- ---------------------------------------------------------------- settings_public: cloudflare joins the image provider lists
-- (0246 own function, with the two lists widened — without it the page reads a saved cloudflare as magnific)
create or replace function public.settings_public() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_general jsonb; v_security jsonb; v_notif jsonb; v_lists jsonb; v_makers jsonb; v_rules jsonb; v_ai jsonb; v_img jsonb;
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id = v_uid and p.status = 'active') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select data into v_general from public.settings where section = 'general';
  select data into v_security from public.settings where section = 'security';
  select data into v_notif from public.settings where section = 'notif';
  select data into v_lists from public.settings where section = 'lists';
  select data into v_makers from public.settings where section = 'makers';
  select data into v_rules from public.settings where section = 'ai_rules';
  select data -> 'providers' into v_ai from public.settings where section = 'ai';
  v_img := case when jsonb_typeof(v_ai -> 'image') = 'object' then v_ai -> 'image' else '{}'::jsonb end;
  return jsonb_build_object(
    -- 0127: the store's platform and how the business sells (effective values — store_cfg)
    'store', public.store_cfg(),
    'makers', jsonb_build_object('delay', coalesce(v_makers -> 'delay', '{}'::jsonb))
              || case when jsonb_typeof(v_makers -> 'fake' -> 'tiers') = 'array' then jsonb_build_object('fake', jsonb_build_object('tiers', v_makers -> 'fake' -> 'tiers')) else '{}'::jsonb end
              || case when jsonb_typeof(v_makers -> 'exec') = 'object' then jsonb_build_object('exec', jsonb_strip_nulls(jsonb_build_object(
                   'on', case when jsonb_typeof(v_makers -> 'exec' -> 'on') = 'boolean' then v_makers -> 'exec' -> 'on' end,
                   'orders', case when jsonb_typeof(v_makers -> 'exec' -> 'orders') = 'number' then v_makers -> 'exec' -> 'orders' end,
                   'pieces', case when jsonb_typeof(v_makers -> 'exec' -> 'pieces') = 'number' then v_makers -> 'exec' -> 'pieces' end,
                   'warn', case when jsonb_typeof(v_makers -> 'exec' -> 'warn') = 'number' then v_makers -> 'exec' -> 'warn' end,
                   'back', case when jsonb_typeof(v_makers -> 'exec' -> 'back') = 'number' then v_makers -> 'exec' -> 'back' end))) else '{}'::jsonb end,
    'aiTemplates', coalesce((select jsonb_object_agg(t.key, (select coalesce(jsonb_agg(jsonb_build_object('id', left(x ->> 'id', 40), 'name', left(coalesce(x ->> 'name', ''), 60),
                       'prompt', left(coalesce(x ->> 'prompt', ''), 1200))), '[]'::jsonb)
                     from jsonb_array_elements(case when jsonb_typeof(t.value) = 'array' then t.value else '[]'::jsonb end) x
                    where jsonb_typeof(x) = 'object' and coalesce(x ->> 'id', '') <> ''))
                  from jsonb_each(case when jsonb_typeof(v_rules -> 'sections') = 'object' then v_rules -> 'sections' else '{}'::jsonb end) t
                 where t.key in ('img', 'vid', 'txt')), '{}'::jsonb),
    'ai', jsonb_build_object('image', jsonb_build_object(
      'default', case when v_img ->> 'default' in ('magnific', 'openai', 'gemini', 'cloudflare') then v_img ->> 'default' else 'magnific' end,
      'tools', (select jsonb_object_agg(t, case when v_img -> 'tools' ->> t in ('magnific', 'openai', 'gemini', 'cloudflare') then v_img -> 'tools' ->> t
                                               when v_img ->> 'default' in ('magnific', 'openai', 'gemini', 'cloudflare') then v_img ->> 'default' else 'magnific' end)
                  from unnest(array['studio', 'campaign', 'tool']) t))),
    'brand', coalesce((select data from public.settings where section = 'brand'), '{}'::jsonb),
    'quick', coalesce((select data from public.settings where section = 'quick'), '{}'::jsonb),
    'lists', jsonb_strip_nulls(jsonb_build_object('cancel', v_lists -> 'cancel', 'returns', v_lists -> 'returns',
                 'stop', v_lists -> 'stop', 'shipping', v_lists -> 'shipping', 'labels', v_lists -> 'labels',
                 'expenseKinds', v_lists -> 'expenseKinds', 'statusAdded', v_lists -> 'statusAdded', 'statusOrder', v_lists -> 'statusOrder',
                 'csTags', v_lists -> 'csTags', 'invRemove', v_lists -> 'invRemove', 'materials', v_lists -> 'materials', 'groups', v_lists -> 'groups',
                 'subKinds', v_lists -> 'subKinds')),
    'general', jsonb_strip_nulls(jsonb_build_object('company', v_general ->> 'company', 'site', v_general ->> 'site', 'tz', v_general ->> 'tz',
                 'week', v_general ->> 'week', 'compact', v_general -> 'compact', 'thumbs', v_general -> 'thumbs',
                 'rememberFilters', v_general -> 'rememberFilters', 'hidePhones', v_general -> 'hidePhones',
                 'clock', case when v_general ->> 'clock' in ('12', '24') then v_general ->> 'clock' end,
                 'dateFmt', case when v_general ->> 'dateFmt' in ('dmy', 'ymd') then v_general ->> 'dateFmt' end)),
    'security', jsonb_strip_nulls(jsonb_build_object('force2fa', v_security -> 'force2fa', 'idle', v_security -> 'idle',
                 'idleDesktop', v_security ->> 'idleDesktop', 'idleMobile', v_security ->> 'idleMobile', 'pwMin', v_security ->> 'pwMin')),
    'notif', jsonb_strip_nulls(jsonb_build_object('alertRoles', coalesce(v_notif -> 'alertRoles', '{}'::jsonb),
                 'alertLevels', coalesce(v_notif -> 'alertLevels', '{}'::jsonb),
                 'myOverride', coalesce(v_notif -> 'alertOverrides' -> v_uid::text, '{}'::jsonb),
                 'whatsappTemplate', v_notif ->> 'whatsappTemplate')));
end
$$;
revoke execute on function public.settings_public() from public, anon;
grant execute on function public.settings_public() to authenticated, service_role;

