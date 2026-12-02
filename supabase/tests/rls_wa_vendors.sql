-- Tests for 0201_wa_vendors_cloud («واتساب المبتكرين» on the Cloud API — docs/superpowers/plans/2026-12-02-wa-vendors.md): wa2 is a Meta
-- makers' channel named «واتساب المبتكرين», the Embedded Signup sign-in state takes wa2, the Vault doors take meta_wa2 (paused under
-- the integrations key wa2, which leaves WhatsApp 1's meta_wa alone), all still service_role only. One transaction, rolled back;
-- NOTICE 'rls_wa_vendors: ok' only if every case passed. Live-safe: its rows (one made-up admin, one state row, the settings row) roll
-- back, and the Vault doors are only opened inside a perform (nothing is printed).

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000004a1', 'wavendors-a.dev@ibtekr.local', '010000004a1');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.id = '00000000-0000-4000-8000-0000000004a1';
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000004a1', 'واتساب المبتكرين', 'wavendors-a.dev@ibtekr.local', '010000004a1', 'admin', 'active', '{}');

do $$ begin
  -- the channel: Meta, the makers', its display name
  if not exists (select 1 from public.cs_channels where id = 'wa2' and kind = 'meta' and audience = 'vendors' and name = 'واتساب المبتكرين') then
    raise exception 'case wa2 is a Meta makers'' channel named «واتساب المبتكرين» failed';
  end if;
  if (select kind from public.cs_channels where id = 'wa1') is distinct from 'meta' then raise exception 'case wa1 stays a Meta channel failed'; end if;
  if (select kind from public.cs_channels where id = 'wa3') is distinct from 'qr' then raise exception 'case the orders'' number stays on the QR bridge failed'; end if;
  -- the sign-in state takes wa2 (and still wa1 and the ad platforms of 0055)
  insert into public.cs_oauth_states (state, verifier, channel, created_by) values
    ('wa_wavendors0123456789abcdefghijklmnopqrstuvw', 'verifier-verifier-verifier-verifier-verifier-01', 'wa2', '00000000-0000-4000-8000-0000000004a1'),
    ('wa_wavendors0123456789abcdefghijklmnopqrstuvx', 'verifier-verifier-verifier-verifier-verifier-01', 'wa1', '00000000-0000-4000-8000-0000000004a1'),
    ('ads_wavendors0123456789abcdefghijklmnopqrstuv', 'verifier-verifier-verifier-verifier-verifier-01', 'ads_google', '00000000-0000-4000-8000-0000000004a1');
  begin
    insert into public.cs_oauth_states (state, verifier, channel, created_by) values ('wa_wavendors0123456789abcdefghijklmnopqrstuvy', 'verifier-verifier-verifier-verifier-verifier-01', 'wa3', '00000000-0000-4000-8000-0000000004a1');
    raise exception 'case a sign-in state for the orders'' QR number is refused failed';
  exception when check_violation then null;
  end;
end $$;

-- the Vault doors (as the server): meta_wa2 is a known name; an unknown one is refused before Vault
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ begin
  begin
    perform public.cs_secret_get('meta_wa3');
    raise exception 'case an unknown secret name is refused failed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.cs_secret_set('meta_wa3', 'x');
    raise exception 'case an unknown secret name cannot be written failed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.cs_secret_get('meta_wa2'); -- a known name: Vault answers (live), or a plain Postgres has none (0A000)
  exception when feature_not_supported then null;
  end;
end $$;

-- paused (0099) under the key wa2: meta_wa2 reads nothing (before Vault); WhatsApp 1's meta_wa is not paused by it
delete from public.settings where section = 'integrations';
insert into public.settings (section, data) values ('integrations', jsonb_build_object('paused', jsonb_build_object(
  'wa2', to_char(now() + interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
do $$
declare v text; reached boolean := false;
begin
  v := public.cs_secret_get('meta_wa2');
  if v is not null then raise exception 'case a paused makers'' number reads no secret failed'; end if;
  begin
    perform public.cs_secret_get('meta_wa'); reached := true;
  exception when feature_not_supported then reached := true; -- it went on to Vault: not paused
  end;
  if not reached then raise exception 'case pausing wa2 leaves meta_wa alone failed'; end if;
end $$;
-- WhatsApp 1 paused leaves the makers' number alone too
update public.settings set data = jsonb_build_object('paused', jsonb_build_object('wa1', to_char(now() + interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))) where section = 'integrations';
do $$
declare reached boolean := false;
begin
  if public.cs_secret_get('meta_wa') is not null then raise exception 'case a paused WhatsApp 1 still reads no secret failed'; end if;
  begin
    perform public.cs_secret_get('meta_wa2'); reached := true;
  exception when feature_not_supported then reached := true;
  end;
  if not reached then raise exception 'case pausing wa1 leaves meta_wa2 alone failed'; end if;
end $$;

-- a member (even the admin) cannot open the doors
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000004a1","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.cs_secret_get('meta_wa2');
    raise exception 'case a member cannot read meta_wa2 failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.cs_secret_set('meta_wa2', 'x');
    raise exception 'case a member cannot write meta_wa2 failed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.cs_secret_get_vault('meta_wa2');
    raise exception 'case a member cannot open the Vault reader failed';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin raise notice 'rls_wa_vendors: ok'; end $$;
rollback;
