-- 0201 — «واتساب المبتكرين» (wa2) on Meta's WhatsApp Cloud API by coexistence: docs/superpowers/plans/2026-12-02-wa-vendors.md
-- (Safwat 2 Dec — «واتساب المبتكرين هربطه ب whatsappbussiness زي اللي التاني … انا بس عايز اربطه و اشغل الشات»). The makers' number
-- keeps working on the WhatsApp Business app on the phone, and cs-whatsapp receives its messages, the replies sent from the phone and the
-- last six months of history, and sends the members' replies from it — like WhatsApp 1 (decision 26 of phase 6, 0043). No QR bridge
-- for it any more, no auto-reply change (decision 7 of the plan).
-- * cs_channels wa2: kind 'meta' (the QR bridge's cs-wa ignores a meta channel — its onCloud) and the name «واتساب المبتكرين»
--   (a display name only: the word «واتساب 2» saved in the templates and the rules' conditions stays as it is — decision 6).
-- * cs_oauth_states.channel takes 'wa2' (the Embedded Signup sign-in the admin starts from «الإعدادات › الربط بالمنصات»).
-- * cs_secret_get / cs_secret_set take a third name, 'meta_wa2' (the business token of the makers' number, its WABA and phone number
--   ids) — still service_role only, still Vault; paused (0099) under the integrations key 'wa2'.
-- Re-runnable.

update public.cs_channels set kind = 'meta', name = 'واتساب المبتكرين', updated_at = now() where id = 'wa2' and kind = 'qr';

alter table public.cs_oauth_states drop constraint if exists cs_oauth_states_channel_check;
alter table public.cs_oauth_states add constraint cs_oauth_states_channel_check
  check (channel in ('messenger', 'instagram', 'wa1', 'wa2', 'ads_tiktok', 'ads_google')); -- wa1 (0043) and the ad platforms (0055) stay

-- the Vault reader (0043's cs_secret_get, renamed by 0099) with the third name
create or replace function public.cs_secret_get_vault(p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_value text;
begin
  if coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  if p_name not in ('meta_pages', 'meta_wa', 'meta_wa2') then
    raise exception 'unknown secret' using errcode = '22023';
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'vault is not available' using errcode = '0A000';
  end if;
  select s.decrypted_secret into v_value from vault.decrypted_secrets s where s.name = 'cs_' || p_name;
  return v_value;
end
$$;

-- a paused channel reads as no secret (0099): the Meta page (meta), WhatsApp 1 (wa1), the makers' number (wa2)
create or replace function public.cs_secret_get(p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.integration_paused(case p_name when 'meta_pages' then 'meta' when 'meta_wa' then 'wa1' when 'meta_wa2' then 'wa2' else p_name end) then return null; end if;
  return public.cs_secret_get_vault(p_name);
end $$;

-- p_value null = the secret is removed (disconnect)
create or replace function public.cs_secret_set(p_name text, p_value text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  if p_name not in ('meta_pages', 'meta_wa', 'meta_wa2') then
    raise exception 'unknown secret' using errcode = '22023';
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'vault is not available' using errcode = '0A000';
  end if;
  select s.id into v_id from vault.secrets s where s.name = 'cs_' || p_name;
  if p_value is null then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
    return;
  end if;
  if v_id is null then
    perform vault.create_secret(p_value, 'cs_' || p_name, 'customer service Meta channel (0035_cs_meta / 0043_cs_wa_cloud / 0201_wa_vendors_cloud)');
  else
    perform vault.update_secret(v_id, p_value);
  end if;
end
$$;

revoke execute on function public.cs_secret_get(text), public.cs_secret_get_vault(text), public.cs_secret_set(text, text) from public, anon, authenticated;
grant execute on function public.cs_secret_get(text), public.cs_secret_get_vault(text), public.cs_secret_set(text, text) to service_role;
