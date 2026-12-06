-- 0227_wa_number_threads — every WhatsApp number shows its own conversations only (Safwat 6 Dec: «انا عايز الارقام متدخلش في بعضها
-- كل رقم واتس بالمحادثات اللي فيه فقط هي اللي تظهر»; docs/superpowers/plans/2026-12-06-wa-number-threads.md).
-- A conversation was the slot's (cs_channels.id — wa2 …), not the phone's: he unlinked the makers' number, linked another phone on
-- the same slot, and the first phone's conversations stayed in the inbox — a reply to one would have gone out from the new number.
-- Now:
--   * cs_conversations.wa_number = our own number (digits) a WhatsApp thread was made on — the server's stamp at insert (whoever
--     inserts), from cs_channels.number; a thread opened while no phone is linked takes the next phone that links;
--   * a slot linked to ANOTHER phone: the first phone's threads leave the slot — channel becomes '<slot>:<their number>', closed,
--     their state kept in `parked`. Nothing is deleted. Every lookup in the system is by the slot (cs-wa, cs-whatsapp, the engines'
--     conversationFor, cs_conv_open_number, the outbox), so a parked thread is found by none of them: the same person writing to the
--     new phone opens a new thread, and nothing is ever sent "into" a parked one. No member reads a parked thread or its messages;
--   * the first phone linked again: its threads come back to the slot as they were, and the other phone's leave;
--   * unlinking alone (the admin's «فصل», the old conversations' re-scan) moves nothing — threads move only when a different
--     phone arrives.
-- Meta numbers the same (cs_channels.number is the linked phone there too). Re-runnable.

alter table public.cs_conversations add column if not exists wa_number text;
alter table public.cs_conversations add column if not exists parked jsonb;
alter table public.cs_conversations drop constraint if exists cs_conversations_wa_number_check;
alter table public.cs_conversations add constraint cs_conversations_wa_number_check check (wa_number is null or wa_number ~ '^[0-9]{1,15}$');

-- a parked thread's channel: '<slot>:<the number it belongs to>'
alter table public.cs_conversations drop constraint if exists cs_conversations_channel_check;
alter table public.cs_conversations add constraint cs_conversations_channel_check
  check (channel in ('messenger', 'instagram', 'tiktok', 'facebook') or channel ~ '^wa[1-9][0-9]?(:[0-9]{1,15})?$');
alter table public.cs_conversations drop constraint if exists cs_conversations_parked_check;
alter table public.cs_conversations add constraint cs_conversations_parked_check
  check (position(':' in channel) = 0 or (wa_number is not null and channel like '%:' || wa_number));

-- our number as digits (cs_channels.number is what the bridge / Meta reported)
create or replace function public.cs_wa_digits(p text) returns text
language sql immutable set search_path = public as $$
  select case when length(d) between 1 and 15 then d end from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;
revoke execute on function public.cs_wa_digits(text) from public, anon;
grant execute on function public.cs_wa_digits(text) to authenticated, service_role;

-- the linked phone of a slot, for the stamp (a member inserting a thread may not read the row himself)
create or replace function public.cs_wa_slot_number(p_channel text) returns text
language sql stable security definer set search_path = public as $$
  select public.cs_wa_digits(c.number) from public.cs_channels c where c.id = p_channel and c.id ~ '^wa[1-9][0-9]?$'
$$;
revoke execute on function public.cs_wa_slot_number(text) from public, anon;
grant execute on function public.cs_wa_slot_number(text) to authenticated, service_role;

-- the stamp: whoever inserts a thread on a WhatsApp slot, it is the linked phone's. A member writes neither column and no parked row
-- (not a definer: current_user is the caller, as in cs_conversations_guard)
create or replace function public.cs_conversations_wa_number() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and position(':' in new.channel) > 0 then
    raise exception 'a conversation is opened on a number, not on a parked one' using errcode = '42501';
  end if;
  if new.channel ~ '^wa[1-9][0-9]?$' then
    new.wa_number := public.cs_wa_slot_number(new.channel);
    new.parked := null;
  elsif position(':' in new.channel) = 0 then
    new.wa_number := null; new.parked := null;
  end if;
  return new;
end $$;
revoke execute on function public.cs_conversations_wa_number() from public, anon;
drop trigger if exists cs_conversations_wa_number on public.cs_conversations;
create trigger cs_conversations_wa_number before insert on public.cs_conversations
  for each row execute function public.cs_conversations_wa_number();

-- a phone linked on a slot: its threads on the slot, every other phone's off it. One thread failing to move (its person has a
-- thread of the same number on the slot already) stays where it is — the link itself never fails for it
create or replace function public.cs_wa_threads_follow(p_channel text, p_number text) returns void
language plpgsql security definer set search_path = public as $$
declare
  n text := public.cs_wa_digits(p_number);
  keep text := coalesce(current_setting('cs.keep_updated_at', true), '');
  r record;
begin
  if p_channel is null or p_channel !~ '^wa[1-9][0-9]?$' or n is null then return; end if;
  perform set_config('cs.keep_updated_at', 'on', true); -- a move is not activity: the threads keep their own time
  -- opened while no phone was linked: this phone's
  update public.cs_conversations set wa_number = n where channel = p_channel and wa_number is null;
  -- another phone's: off the slot, closed, their state kept
  for r in select id, wa_number, status, waiting_since, snoozed_until, unread from public.cs_conversations
           where channel = p_channel and wa_number <> n loop
    begin
      update public.cs_conversations
        set parked = jsonb_build_object('status', r.status, 'waiting_since', r.waiting_since, 'snoozed_until', r.snoozed_until, 'unread', r.unread, 'at', now()),
            status = 'اتحلت', waiting_since = null, snoozed_until = null, unread = 0, channel = p_channel || ':' || r.wa_number
        where id = r.id;
    exception when unique_violation then null;
    end;
  end loop;
  -- this phone's, parked earlier: back as they were
  for r in select id, parked from public.cs_conversations where channel = p_channel || ':' || n loop
    begin
      update public.cs_conversations
        set channel = p_channel, parked = null,
            status = coalesce(r.parked ->> 'status', status),
            waiting_since = (r.parked ->> 'waiting_since')::timestamptz,
            snoozed_until = (r.parked ->> 'snoozed_until')::timestamptz,
            unread = coalesce((r.parked ->> 'unread')::int, 0)
        where id = r.id;
    exception when unique_violation then null;
    end;
  end loop;
  perform set_config('cs.keep_updated_at', keep, true);
end $$;
revoke execute on function public.cs_wa_threads_follow(text, text) from public, anon, authenticated;
grant execute on function public.cs_wa_threads_follow(text, text) to service_role;

create or replace function public.cs_channels_wa_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.id ~ '^wa[1-9][0-9]?$' and public.cs_wa_digits(new.number) is not null
     and public.cs_wa_digits(new.number) is distinct from public.cs_wa_digits(old.number) then
    perform public.cs_wa_threads_follow(new.id, new.number);
  end if;
  return null;
end $$;
revoke execute on function public.cs_channels_wa_number() from public, anon, authenticated;
drop trigger if exists cs_channels_wa_number on public.cs_channels;
create trigger cs_channels_wa_number after update of number on public.cs_channels
  for each row execute function public.cs_channels_wa_number();

-- ---------------------------------------------------------------- no member reads a parked thread, its messages, or writes to it
create or replace function public.cs_conv_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from public.cs_conversations v where v.id = p_id and position(':' in v.channel) = 0) then false
    when exists (select 1 from public.cs_conversations v where v.id = p_id and v.seg = 'team') then public.is_admin()
    else case coalesce(public.has_perm('cs.view'), 'N')
      when 'F' then true
      when 'P' then exists (select 1 from public.cs_conversations v where v.id = p_id and v.assignee = auth.uid())
      else false end
  end
$$;
revoke execute on function public.cs_conv_visible(uuid) from public, anon;
grant execute on function public.cs_conv_visible(uuid) to authenticated, service_role;

drop policy if exists cs_conversations_select on public.cs_conversations;
create policy cs_conversations_select on public.cs_conversations for select to authenticated
  using (position(':' in channel) = 0
         and ((seg <> 'team' and ((select public.has_perm('cs.view')) = 'F' or ((select public.has_perm('cs.view')) = 'P' and assignee = (select auth.uid()))))
              or (seg = 'team' and (select public.is_admin()))));

-- a number with parked threads is not removed either (0214's rule: a number with conversations stays)
create or replace function public.cs_wa_number_remove(p_channel text) returns void
language plpgsql security definer set search_path = public as $$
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
  if exists (select 1 from public.cs_conversations where channel = c.id or channel like c.id || ':%') then raise exception 'has_conversations' using errcode = '23503'; end if;
  delete from public.cs_wa_state where channel = c.id;
  delete from public.cs_channels where id = c.id;
  if to_regclass('vault.secrets') is not null then delete from vault.secrets where name = 'cs_meta_wa_' || c.id; end if;
  update public.settings set data = data #- array['paused', c.id] where section = 'integrations' and (data -> 'paused') ? c.id;
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', c.id, to_jsonb('remove'::text));
end $$;
revoke execute on function public.cs_wa_number_remove(text) from public, anon;
grant execute on function public.cs_wa_number_remove(text) to authenticated, service_role;

-- ---------------------------------------------------------------- the threads there are: the phone linked on their slot now
-- (a slot with no phone linked: its threads take the next phone that links — cs_wa_threads_follow)
do $$
begin
  perform set_config('cs.keep_updated_at', 'on', true);
  update public.cs_conversations v set wa_number = public.cs_wa_digits(c.number)
    from public.cs_channels c
    where c.id = v.channel and v.channel ~ '^wa[1-9][0-9]?$' and v.wa_number is null and public.cs_wa_digits(c.number) is not null;
  perform set_config('cs.keep_updated_at', '', true);
end $$;
