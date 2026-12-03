-- 0214 — WhatsApp numbers on Meta, any count, each for the customers or the makers (Safwat 3 Dec — «أي عدد» · «أختار وقت الربط» ·
-- «تظهر برقمه» · «تتنقل معاه»; docs/superpowers/plans/2026-12-03-wa-numbers.md):
-- * the WhatsApp channels are wa1 … wa99 — the checks of cs_channels / cs_conversations / cs_oauth_states by their shape; wa1 / wa2 /
--   wa3 stay as they are, a number the admin adds is wa4, wa5 … on Meta (decision 1);
-- * a makers' conversation with no maker is a number's own thread (external_id): an unknown number writing to a makers' number shows by
--   its number (decision 3) — a member still opens one by hand with a maker only;
-- * cs_secret_get / cs_secret_set take meta_wa_<channel> (each Meta number its own Vault secret; meta_wa stays WhatsApp 1's) and a
--   paused number (settings «integrations».paused.<channel>) reads as none (decision 5);
-- * the admin's: cs_wa_number_add (a number on Meta, its role and name), cs_wa_number_set (its role and name — the old conversations
--   move with the role: decision 4), cs_wa_number_remove (an extra number never linked and with no conversation);
-- * notif_ext_out.channel — the number a maker's WhatsApp message went out on (its daily cap counts it — decision 7).
-- Re-runnable.

-- ---------------------------------------------------------------- the channels by their shape
alter table public.cs_channels drop constraint if exists cs_channels_id_check;
alter table public.cs_channels add constraint cs_channels_id_check
  check (id in ('messenger', 'instagram', 'tiktok') or id ~ '^wa[1-9][0-9]?$');
alter table public.cs_conversations drop constraint if exists cs_conversations_channel_check;
alter table public.cs_conversations add constraint cs_conversations_channel_check
  check (channel in ('messenger', 'instagram', 'tiktok', 'facebook') or channel ~ '^wa[1-9][0-9]?$');
alter table public.cs_oauth_states drop constraint if exists cs_oauth_states_channel_check;
alter table public.cs_oauth_states add constraint cs_oauth_states_channel_check
  check (channel in ('messenger', 'instagram', 'ads_tiktok', 'ads_google') or channel ~ '^wa[1-9][0-9]?$');

-- ---------------------------------------------------------------- a makers' thread by its number (decision 3)
alter table public.cs_conversations drop constraint if exists cs_conversations_party;
alter table public.cs_conversations add constraint cs_conversations_party check (
  (seg = 'customers' and vendor_id is null)
  or (seg = 'vendors' and customer_id is null and (vendor_id is not null or external_id is not null))
  or (seg = 'comments' and vendor_id is null));

-- ---------------------------------------------------------------- the number a maker's message went out on (decision 7 — the server's)
alter table public.notif_ext_out add column if not exists channel text;
alter table public.notif_ext_out drop constraint if exists notif_ext_out_channel_check;
alter table public.notif_ext_out add constraint notif_ext_out_channel_check check (channel is null or channel ~ '^wa[1-9][0-9]?$');

-- ---------------------------------------------------------------- each Meta number its own secret (decision 5)
create or replace function public.cs_secret_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_name in ('meta_pages', 'meta_wa') or p_name ~ '^meta_wa_wa([2-9]|[1-9][0-9])$', false)
$$;
revoke execute on function public.cs_secret_name_ok(text) from public, anon;
grant execute on function public.cs_secret_name_ok(text) to authenticated, service_role;

-- the Vault read of 0043 (renamed *_vault by 0099), the names widened
create or replace function public.cs_secret_get_vault(p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_value text;
begin
  if coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  if not public.cs_secret_name_ok(p_name) then raise exception 'unknown secret' using errcode = '22023'; end if;
  if to_regclass('vault.decrypted_secrets') is null then raise exception 'vault is not available' using errcode = '0A000'; end if;
  select s.decrypted_secret into v_value from vault.decrypted_secrets s where s.name = 'cs_' || p_name;
  return v_value;
end
$$;
revoke execute on function public.cs_secret_get_vault(text) from public, anon, authenticated;
grant execute on function public.cs_secret_get_vault(text) to service_role;

-- a paused channel reads as no secret (0099): the page (meta), WhatsApp 1 (wa1), another number by its own channel (wa4 …)
create or replace function public.cs_secret_get(p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.integration_paused(case when p_name = 'meta_pages' then 'meta' when p_name = 'meta_wa' then 'wa1'
                                    when p_name like 'meta\_wa\_wa%' then substr(p_name, 9) else p_name end) then return null; end if;
  return public.cs_secret_get_vault(p_name);
end $$;
revoke execute on function public.cs_secret_get(text) from public, anon, authenticated;
grant execute on function public.cs_secret_get(text) to service_role;

-- p_value null = the secret is removed (disconnect)
create or replace function public.cs_secret_set(p_name text, p_value text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  if not public.cs_secret_name_ok(p_name) then raise exception 'unknown secret' using errcode = '22023'; end if;
  if to_regclass('vault.decrypted_secrets') is null then raise exception 'vault is not available' using errcode = '0A000'; end if;
  select s.id into v_id from vault.secrets s where s.name = 'cs_' || p_name;
  if p_value is null then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
    return;
  end if;
  if v_id is null then
    perform vault.create_secret(p_value, 'cs_' || p_name, 'customer service Meta channel (0035_cs_meta / 0043_cs_wa_cloud / 0214_wa_numbers)');
  else
    perform vault.update_secret(v_id, p_value);
  end if;
end
$$;
revoke execute on function public.cs_secret_set(text, text) from public, anon, authenticated;
grant execute on function public.cs_secret_set(text, text) to service_role;

-- ---------------------------------------------------------------- the numbers (the admin)
-- the default name of a number: «واتساب N · العملاء» / «واتساب N · المبتكرين» (wa1 / wa2 already carry theirs)
create or replace function public.cs_wa_default_name(p_id text, p_audience text) returns text
language sql immutable set search_path = public as $$
  select 'واتساب ' || substr(p_id, 3) || ' · ' || case p_audience when 'vendors' then 'المبتكرين' else 'العملاء' end
$$;
revoke execute on function public.cs_wa_default_name(text, text) from public, anon;
grant execute on function public.cs_wa_default_name(text, text) to authenticated, service_role;

create or replace function public.cs_wa_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name is null or (char_length(p_name) between 2 and 60 and p_name !~ '[<>]')
$$;
revoke execute on function public.cs_wa_name_ok(text) from public, anon;
grant execute on function public.cs_wa_name_ok(text) to authenticated, service_role;

-- a number added on Meta (decision 1): the next free wa4 … wa99, disconnected until cs-whatsapp links it
create or replace function public.cs_wa_number_add(p_audience text, p_name text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_n int; v_id text; v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_audience is null or p_audience not in ('customers', 'vendors') then raise exception 'invalid: audience' using errcode = '22023'; end if;
  if not public.cs_wa_name_ok(v_name) then raise exception 'invalid: name' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('cs_wa_number_add'));
  select greatest(coalesce(max(substr(id, 3)::int), 3), 3) + 1 into v_n from public.cs_channels where id ~ '^wa[1-9][0-9]?$';
  if v_n > 99 then raise exception 'invalid: too many' using errcode = '22023'; end if;
  v_id := 'wa' || v_n;
  insert into public.cs_channels (id, name, audience, kind, status, cap_per_day, meta)
    values (v_id, coalesce(v_name, public.cs_wa_default_name(v_id, p_audience)), p_audience, 'meta', 'disconnected', case p_audience when 'vendors' then 150 else 250 end, '{}');
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', v_id, to_jsonb('add · ' || p_audience));
  return v_id;
end $$;
revoke execute on function public.cs_wa_number_add(text, text) from public, anon;
grant execute on function public.cs_wa_number_add(text, text) to authenticated, service_role;

-- a number's role and name (decision 4): the old conversations move with the role — to the makers: the maker by the number (else the
-- number's own thread with no maker); to the customers: the customer by the number (else a new one «عميل واتساب»). A conversation
-- opened by hand (no number) with no match on the other side stays where it is and is counted (kept). The orders' number (wa3) is the
-- customers' always. The name: the admin's, else the new role's default when the old one was the old role's default.
create or replace function public.cs_wa_number_set(p_channel text, p_audience text, p_name text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  c record; r record; v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_phone text; v_vendor uuid; v_customer uuid; v_moved int := 0; v_kept int := 0; v_matched int := 0;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id, name, audience into c from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_audience is null or p_audience not in ('customers', 'vendors') then raise exception 'invalid: audience' using errcode = '22023'; end if;
  if c.id = 'wa3' and p_audience <> 'customers' then raise exception 'invalid: orders' using errcode = '22023'; end if;
  if not public.cs_wa_name_ok(v_name) then raise exception 'invalid: name' using errcode = '22023'; end if;
  if v_name is null then
    v_name := case when c.name = public.cs_wa_default_name(c.id, c.audience) then public.cs_wa_default_name(c.id, p_audience) else c.name end;
  end if;
  update public.cs_channels set name = v_name, audience = p_audience, updated_at = now() where id = c.id;
  if c.audience is distinct from p_audience then
    for r in select id, customer_id, vendor_id, external_id from public.cs_conversations where channel = c.id and seg = c.audience order by created_at loop
      if p_audience = 'vendors' then
        v_phone := public.norm_phone(coalesce(nullif(r.external_id, ''), (select cu.phone from public.cs_customers cu where cu.id = r.customer_id)));
        v_vendor := null;
        if v_phone ~ '^\d{6,15}$' then
          select v.id into v_vendor from public.vendors v
            where public.norm_phone(v.phone) = v_phone or (v.alt_phone is not null and public.norm_phone(v.alt_phone) = v_phone)
            order by (v.archived_at is not null), v.created_at limit 1;
        end if;
        if v_vendor is null and r.external_id is null then v_kept := v_kept + 1; continue; end if;
        update public.cs_conversations set seg = 'vendors', vendor_id = v_vendor, customer_id = null where id = r.id;
        if v_vendor is not null then v_matched := v_matched + 1; end if;
      else
        v_phone := public.norm_phone(coalesce(nullif(r.external_id, ''), (select v.phone from public.vendors v where v.id = r.vendor_id)));
        if v_phone is null or v_phone !~ '^\d{6,15}$' then v_kept := v_kept + 1; continue; end if;
        select coalesce(cu.merged_into, cu.id) into v_customer from public.cs_customers cu where cu.phone = v_phone;
        if v_customer is null then
          insert into public.cs_customers (phone, name, created_from, source, created_by, created_at)
            values (v_phone, 'عميل واتساب', 'channel', 'واتساب', null, now())
            on conflict (phone) do nothing returning id into v_customer;
          if v_customer is null then select coalesce(cu.merged_into, cu.id) into v_customer from public.cs_customers cu where cu.phone = v_phone; end if;
          insert into public.cs_contacts (customer_id, platform, external_id, handle, created_at) values (v_customer, 'whatsapp', v_phone, null, now())
            on conflict (platform, external_id) do nothing;
        else
          v_matched := v_matched + 1;
        end if;
        update public.cs_conversations set seg = 'customers', customer_id = v_customer, vendor_id = null where id = r.id;
      end if;
      v_moved := v_moved + 1;
    end loop;
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'cs.channel.number', 'cs_channel', c.id, to_jsonb('set · ' || p_audience || ' · ' || v_moved || '/' || v_kept));
  return jsonb_build_object('channel', c.id, 'audience', p_audience, 'name', v_name, 'moved', v_moved, 'kept', v_kept, 'matched', v_matched);
end $$;
revoke execute on function public.cs_wa_number_set(text, text, text) from public, anon;
grant execute on function public.cs_wa_number_set(text, text, text) to authenticated, service_role;

-- an extra number the admin added and never linked, with no conversation: removed with its (empty) secret and pause key
create or replace function public.cs_wa_number_remove(p_channel text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id, status, meta into c from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if c.id in ('wa1', 'wa2', 'wa3') then raise exception 'invalid: fixed' using errcode = '22023'; end if;
  if c.status = 'connected' or coalesce(c.meta ->> 'phone_id', '') <> '' then raise exception 'invalid: linked' using errcode = '22023'; end if;
  if exists (select 1 from public.cs_conversations where channel = c.id) then raise exception 'has_conversations' using errcode = '23503'; end if;
  delete from public.cs_channels where id = c.id;
  if to_regclass('vault.secrets') is not null then delete from vault.secrets where name = 'cs_meta_wa_' || c.id; end if;
  update public.settings set data = data #- array['paused', c.id] where section = 'integrations' and (data -> 'paused') ? c.id;
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', c.id, to_jsonb('remove'::text));
end $$;
revoke execute on function public.cs_wa_number_remove(text) from public, anon;
grant execute on function public.cs_wa_number_remove(text) to authenticated, service_role;
