-- 0216 — any WhatsApp number on Meta or by QR, asked at «ربط» (Safwat 5 Dec — «Meta أو QR — يسأل وقت الربط»;
-- docs/superpowers/plans/2026-12-05-wa-three-kinds.md decision 5, phase B):
-- * cs_wa_number_kind: the admin turns a number that is not linked to Meta or to the QR bridge — the bridge reads its numbers from the
--   server (cs-wa «channels»: every number whose kind is «qr») and runs a session for each, so a number turned to QR shows its QR in
--   a minute; on Meta the Embedded Signup links it as before (cs-whatsapp sets the kind itself);
-- * a number linked by QR (its bridge session has a phone) is never turned nor removed — «فصل» first (the bridge logs it out), so a
--   number's id taken again never inherits a linked session.
-- Re-runnable.

create or replace function public.cs_wa_number_kind(p_channel text, p_kind text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('meta', 'qr') then raise exception 'invalid: kind' using errcode = '22023'; end if;
  select id, kind, status, meta into c from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if c.kind = p_kind then return p_kind; end if;
  -- only a number that is not linked: on Meta no phone id, by QR no phone on the bridge's session
  if c.status = 'connected' or coalesce(c.meta ->> 'phone_id', '') <> ''
     or exists (select 1 from public.cs_wa_state s where s.channel = c.id and s.phone is not null) then
    raise exception 'invalid: linked' using errcode = '22023';
  end if;
  update public.cs_channels set kind = p_kind, status = 'disconnected', number = null, since = null, updated_at = now() where id = c.id;
  if p_kind = 'qr' then
    insert into public.cs_wa_state (channel) values (c.id) on conflict (channel) do nothing;
  else
    update public.cs_wa_state set status = 'offline', qr_svg = null, command = null, down_since = null, updated_at = now() where channel = c.id;
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', c.id, to_jsonb('kind · ' || p_kind));
  return p_kind;
end $$;
revoke execute on function public.cs_wa_number_kind(text, text) from public, anon;
grant execute on function public.cs_wa_number_kind(text, text) to authenticated, service_role;

-- an extra number the admin added and never linked, with no conversation: removed with its (empty) secret and pause key — never one
-- whose bridge session is linked (0216)
create or replace function public.cs_wa_number_remove(p_channel text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id, status, meta into c from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if c.id in ('wa1', 'wa2') then raise exception 'invalid: fixed' using errcode = '22023'; end if;
  if c.status = 'connected' or coalesce(c.meta ->> 'phone_id', '') <> ''
     or exists (select 1 from public.cs_wa_state s where s.channel = c.id and s.phone is not null) then
    raise exception 'invalid: linked' using errcode = '22023';
  end if;
  if exists (select 1 from public.cs_conversations where channel = c.id) then raise exception 'has_conversations' using errcode = '23503'; end if;
  delete from public.cs_wa_state where channel = c.id;
  delete from public.cs_channels where id = c.id;
  if to_regclass('vault.secrets') is not null then delete from vault.secrets where name = 'cs_meta_wa_' || c.id; end if;
  update public.settings set data = data #- array['paused', c.id] where section = 'integrations' and (data -> 'paused') ? c.id;
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', c.id, to_jsonb('remove'::text));
end $$;
revoke execute on function public.cs_wa_number_remove(text) from public, anon;
grant execute on function public.cs_wa_number_remove(text) to authenticated, service_role;
