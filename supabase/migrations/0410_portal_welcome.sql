-- PW-001 v1 — the makers' portal welcome message on WhatsApp (plan: docs/superpowers/plans/2026-12-29-portal-welcome.md).
-- A maker whose account or temporary password is made is sent the login message from the «المبتكرين» number within a minute:
-- vendor_login_set_password marks the row (welcome_due), the poke wakes the notify function, the bridge sends it and the message's
-- delivery comes back on the row (welcome_result). The admin edits the two texts and their switches in the portal's settings; the
-- manual button asks for the same row again. No row of an old account is marked here, and nothing existing is removed.
-- §2 decision 10: vendor_login_set_password now writes own_password = false too (it left it true when the maker had made his own
-- password, and then vendor_login_reveal returned null for the temporary one it had just set) — with a one-time fix for the rows it
-- left that way.

-- ---------------------------------------------------------------- (أ) the row's own welcome state

alter table public.vendor_logins
  add column if not exists welcome_due text constraint vendor_logins_welcome_due_check check (welcome_due in ('new', 'reset')),
  add column if not exists welcome_kind text constraint vendor_logins_welcome_kind_check check (welcome_kind in ('new', 'reset')),
  add column if not exists welcome_at timestamptz,
  add column if not exists welcome_result text constraint vendor_logins_welcome_result_check
    check (welcome_result in ('queued', 'sent', 'failed', 'no_phone', 'not_linked', 'no_password', 'disabled', 'capped')),
  add column if not exists welcome_msg uuid; -- cs_messages.id, no FK: the message goes away with a full wipe
grant select (welcome_due, welcome_kind, welcome_at, welcome_result, welcome_msg) on public.vendor_logins to authenticated;
create index if not exists vendor_logins_welcome_due_idx on public.vendor_logins (updated_at) where welcome_due is not null;
create index if not exists vendor_logins_welcome_msg_idx on public.vendor_logins (welcome_msg) where welcome_msg is not null;

-- ---------------------------------------------------------------- (ب) the switch of a message kind: on unless the admin turned it off

create or replace function public.portal_welcome_on(p_kind text) returns boolean
language sql stable set search_path = public as $$
  select coalesce((select case when jsonb_typeof(s.data #> array['welcome', p_kind, 'on']) = 'boolean'
                               then (s.data #>> array['welcome', p_kind, 'on'])::boolean end
                     from public.settings s where s.section = 'portal'), true)
$$;
revoke execute on function public.portal_welcome_on(text) from public, anon, authenticated;
grant execute on function public.portal_welcome_on(text) to service_role;

-- ---------------------------------------------------------------- (ج) the temporary password marks the welcome

create or replace function public.vendor_login_set_password(p_vendor uuid, p_password text) returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  v_name constant text := 'vendor-login:' || coalesce(p_vendor::text, '');
  v_secret uuid;
  v_at timestamptz;
  v_due text;
begin
  if not (public.is_admin() or (public.has_perm('vendors.edit') = 'F' and public.has_perm('vendors.view') <> 'N')) then
    raise exception 'vendors.edit = F (or admin) is required to set a maker login password' using errcode = '42501';
  end if;
  if p_password is null or length(p_password) < 8 then
    raise exception 'the password must be at least 8 characters' using errcode = '22023';
  end if;
  if length(p_password) > 128 then
    raise exception 'the password must be at most 128 characters' using errcode = '22023';
  end if;
  if p_password !~ '[A-Za-z]' then
    raise exception 'the password must contain an English letter' using errcode = '22023';
  end if;
  if p_password !~ '[0-9]' then
    raise exception 'the password must contain a digit' using errcode = '22023';
  end if;
  if p_password ~ ('[[:space:]' || chr(160) || ']') then -- U+00A0 too: the client's /\s/ refuses it
    raise exception 'the password must not contain spaces' using errcode = '22023';
  end if;
  if p_vendor is null or not exists (select 1 from public.vendor_logins l where l.vendor_id = p_vendor) then
    raise exception 'the maker has no login row' using errcode = 'P0002';
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'vault is not available' using errcode = '0A000';
  end if;

  select l.secret_id into v_secret from public.vendor_logins l where l.vendor_id = p_vendor for update;
  if v_secret is not null and not exists (select 1 from vault.secrets s where s.id = v_secret) then
    v_secret := null; -- the secret went away outside this file: a new one is made below
  end if;
  if v_secret is null then
    select s.id into v_secret from vault.secrets s where s.name = v_name; -- a secret of that name without a row id
  end if;
  if v_secret is null then
    v_secret := vault.create_secret(p_password, v_name, 'temporary portal password of a maker (0012_vendor_logins)');
  else
    perform vault.update_secret(v_secret, p_password);
  end if;

  v_at := now();
  -- PW-001 §2 decision 10: own_password goes false with a temporary one, so the reveal finds it; and the row is marked for the
  -- welcome message unless its kind's switch is off or the account is stopped (the right side reads the row as it was)
  update public.vendor_logins
  set secret_id = v_secret, password_set_at = v_at, must_change = true, pw_mode = 'temp',
      own_password = false,
      welcome_due = case when status <> 'disabled'
                          and public.portal_welcome_on(case when last_login_at is null then 'new' else 'reset' end)
                         then case when last_login_at is null then 'new' else 'reset' end end
  where vendor_id = p_vendor
  returning welcome_due into v_due;

  insert into public.activity_log (action, entity, entity_id, old_value, new_value)
  values ('vendor.login.password', 'vendor', p_vendor::text, null, null);
  if v_due is not null then perform public.portal_welcome_poke(); end if;
  return v_at;
end
$$;

revoke execute on function public.vendor_login_set_password(uuid, text) from public, anon;
grant execute on function public.vendor_login_set_password(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------- (د) the manual button: ask for the same row again

create or replace function public.vendor_login_welcome_request(p_vendor uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  l public.vendor_logins;
  v public.vendors;
  v_kind text;
begin
  if not (public.is_admin() or (public.has_perm('vendors.edit') = 'F' and public.has_perm('vendors.view') <> 'N')) then
    raise exception 'vendors.edit = F (or admin) is required to send a maker his login' using errcode = '42501';
  end if;
  select * into l from public.vendor_logins x where x.vendor_id = p_vendor for update;
  if not found then raise exception 'the maker has no login row' using errcode = 'P0002'; end if;
  select * into v from public.vendors x where x.id = p_vendor;
  if l.own_password then raise exception 'own' using errcode = '22023'; end if;
  if l.status = 'disabled' or v.status = 'inactive' or v.archived_at is not null then raise exception 'disabled' using errcode = '22023'; end if;
  if l.secret_id is null or l.password_set_at is null or not l.must_change then raise exception 'no_password' using errcode = '22023'; end if;
  if nullif(btrim(v.phone), '') is null then raise exception 'no_phone' using errcode = '22023'; end if;
  if l.welcome_due is not null then raise exception 'pending' using errcode = '22023'; end if;
  if l.welcome_at > now() - interval '1 minute' then raise exception 'too_soon' using errcode = '22023'; end if;
  v_kind := case when l.last_login_at is null then 'new' else 'reset' end;
  -- §2 decision 8: a deliberate press by the team sends even when the kind's switch is off
  update public.vendor_logins set welcome_due = v_kind where vendor_id = p_vendor;
  insert into public.activity_log (actor, action, entity, entity_id, old_value, new_value)
  values (auth.uid(), 'vendor.login.welcome', 'vendor', p_vendor::text, null, jsonb_build_object('kind', v_kind));
  perform public.portal_welcome_poke();
  return jsonb_build_object('kind', v_kind);
end
$$;
revoke execute on function public.vendor_login_welcome_request(uuid) from public, anon;
grant execute on function public.vendor_login_welcome_request(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- (هـ) the temporary password, for the server only

create or replace function public.vendor_login_temp_for_send(p_vendor uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_secret text;
begin
  perform public.portal_service_only();
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;
  select s.decrypted_secret into v_secret
    from public.vendor_logins l join vault.decrypted_secrets s on s.id = l.secret_id
   where l.vendor_id = p_vendor and l.must_change and not l.own_password and l.status <> 'disabled';
  return v_secret;
end
$$;
revoke execute on function public.vendor_login_temp_for_send(uuid) from public, anon, authenticated;
grant execute on function public.vendor_login_temp_for_send(uuid) to service_role;

-- ---------------------------------------------------------------- (و) the admin's save: the two texts and their switches

-- p_welcome: { "new": { "on": bool, "text": string|null }, "reset": { … } } — a kind that is not sent keeps what is stored (X15);
-- null = remove the whole thing and go back to the defaults. The stored text is null when the admin left it as the default one, so a
-- later change of the default still reaches it. One activity_log row with the switches and the kinds only — never the text itself.
create or replace function public.portal_welcome_set(p_welcome jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_cur jsonb;
  v_out jsonb := '{}'::jsonb;
  v_kind text;
  v_one jsonb;
  v_text text;
  v_on boolean;
  v_tok text;
  v_all text[] := array['المبتكر', 'اسم_الشركة', 'لينك_البوابة', 'اسم_المستخدم', 'الإيميل', 'الباسورد'];
  v_seen jsonb;
  v_rest text;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select s.data -> 'welcome' into v_cur from public.settings s where s.section = 'portal';
  if jsonb_typeof(v_cur) <> 'object' then v_cur := '{}'::jsonb; end if;
  if p_welcome is not null then
    if jsonb_typeof(p_welcome) <> 'object' then raise exception 'invalid: welcome' using errcode = '22023'; end if;
    if exists (select 1 from jsonb_object_keys(p_welcome) k where k not in ('new', 'reset')) then
      raise exception 'invalid: welcome' using errcode = '22023';
    end if;
    for v_kind in select k from jsonb_object_keys(p_welcome) k loop
      v_one := p_welcome -> v_kind;
      if jsonb_typeof(v_one) <> 'object' or jsonb_typeof(v_one -> 'on') is distinct from 'boolean' then
        raise exception 'invalid: welcome' using errcode = '22023';
      end if;
      v_on := (v_one ->> 'on')::boolean;
      if v_one ? 'text' and jsonb_typeof(v_one -> 'text') not in ('null', 'string') then
        raise exception 'invalid: welcome' using errcode = '22023';
      end if;
      if jsonb_typeof(v_one -> 'text') = 'string' then
        v_text := btrim(v_one ->> 'text');
        if length(v_text) < 1 or length(v_text) > 500 or v_text ~ '[<>]' then
          raise exception 'invalid: welcome' using errcode = '22023';
        end if;
        -- every {…} is one of the six, none of them more than twice, and no brace is left on its own
        v_seen := '{}'::jsonb;
        for v_tok in select m[1] from regexp_matches(v_text, '\{([^{}]*)\}', 'g') m loop
          if not (v_tok = any (v_all)) then raise exception 'invalid: welcome' using errcode = '22023'; end if;
          v_seen := jsonb_set(v_seen, array[v_tok], to_jsonb(coalesce((v_seen ->> v_tok)::int, 0) + 1));
          if (v_seen ->> v_tok)::int > 2 then raise exception 'invalid: welcome' using errcode = '22023'; end if;
        end loop;
        v_rest := regexp_replace(v_text, '\{[^{}]*\}', '', 'g');
        if v_rest ~ '[{}]' then raise exception 'invalid: welcome' using errcode = '22023'; end if;
        v_out := v_out || jsonb_build_object(v_kind, jsonb_build_object('on', v_on, 'text', v_text));
      else
        v_out := v_out || jsonb_build_object(v_kind, jsonb_build_object('on', v_on, 'text', null));
      end if;
    end loop;
  end if;
  insert into public.settings (section, data, updated_at, updated_by)
    values ('portal', case when p_welcome is null then '{}'::jsonb else jsonb_build_object('welcome', v_out) end, now(), auth.uid())
  on conflict (section) do update
    set data = case when p_welcome is null then coalesce(public.settings.data, '{}'::jsonb) - 'welcome'
                    else coalesce(public.settings.data, '{}'::jsonb) || jsonb_build_object('welcome', coalesce(public.settings.data -> 'welcome', '{}'::jsonb) || v_out) end,
        updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'portal.welcome', 'settings', 'portal',
            jsonb_build_object('default', p_welcome is null,
                               'kinds', case when p_welcome is null then null else (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from jsonb_object_keys(p_welcome) k) end,
                               'on', (select coalesce(jsonb_object_agg(k, (p_welcome -> k -> 'on')::boolean), '{}'::jsonb) from jsonb_object_keys(p_welcome) k)));
  select s.data -> 'welcome' into v_cur from public.settings s where s.section = 'portal';
  return case when jsonb_typeof(v_cur) = 'object' then v_cur else null end;
end
$$;
revoke execute on function public.portal_welcome_set(jsonb) from public, anon;
grant execute on function public.portal_welcome_set(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- (ز) the portal's settings carry the welcome and who may edit it

create or replace function public.portal_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public.has_perm('vendors.view') <> 'N' then jsonb_build_object(
    'approvers', public.portal_approvers(),
    'approvers_custom', exists (select 1 from public.settings s where s.section = 'portal' and jsonb_typeof(s.data -> 'approvers') = 'object'),
    'approvers_default', jsonb_build_object('vendors_followup', jsonb_build_array('manager')),
    'can_decide', public.portal_req_can_decide(),
    'welcome', (select s.data -> 'welcome' from public.settings s where s.section = 'portal' and jsonb_typeof(s.data -> 'welcome') = 'object'),
    'welcome_edit', public.is_admin()) end
$$;

-- ---------------------------------------------------------------- (ح) the poke that wakes the notify function, and the delivery back

create or replace function public.portal_welcome_poke() returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_secret text;
begin
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sync_secret';
  if v_secret is null or v_secret = '' then return; end if;
  perform net.http_post(
    url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Sync-Secret', v_secret),
    body := jsonb_build_object('action', 'tick', 'fast', 'portal'),
    timeout_milliseconds := 60000);
exception when others then return; -- a poke that could not be made is never an error of the write that caused it
end $$;
revoke execute on function public.portal_welcome_poke() from public, anon, authenticated;
grant execute on function public.portal_welcome_poke() to service_role;

-- the bridge (or Meta) says how the message went: the row that queued it says the same
create or replace function public.cs_messages_welcome_result() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_res text := case when new.delivery = 'failed' then 'failed' else 'sent' end;
begin
  update public.vendor_logins l set welcome_result = v_res
   where l.welcome_msg = new.id and l.welcome_result in ('queued', 'sent') and l.welcome_result is distinct from v_res;
  return null;
end
$$;
revoke execute on function public.cs_messages_welcome_result() from public, anon, authenticated;
create or replace trigger cs_messages_welcome_result
  after update of delivery on public.cs_messages
  for each row
  when (old.delivery is distinct from new.delivery
        and new.delivery in ('sent', 'delivered', 'read', 'failed')
        and coalesce(old.meta ->> 'notif', new.meta ->> 'notif') = 'portal-welcome')
  execute function public.cs_messages_welcome_result();

-- ---------------------------------------------------------------- (ط) the rows 0012 left with both flags on

update public.vendor_logins set own_password = false where own_password and must_change;
