-- 0227_wa_number_threads — every WhatsApp number shows its own conversations only (Safwat 6 Dec: «انا عايز الارقام متدخلش في بعضها
-- كل رقم واتس بالمحادثات اللي فيه فقط هي اللي تظهر», then «انا عايزهم يتمسحو مش يختفو»;
-- docs/superpowers/plans/2026-12-06-wa-number-threads.md).
-- A conversation was the slot's (cs_channels.id — wa2 …), not the phone's: he unlinked the makers' number, linked another phone on
-- the same slot, and the first phone's conversations stayed in the inbox — a reply to one would have gone out from the new number.
-- Now:
--   * cs_conversations.wa_number = our own number (digits) a WhatsApp thread was made on — the server's stamp at insert (whoever
--     inserts), from cs_channels.number; a thread opened while no phone is linked takes the next phone that links;
--   * a slot linked to ANOTHER phone: the first phone's threads are DELETED with their messages (his decision — not hidden, not
--     kept anywhere). It cannot be undone: the first phone linked again starts empty;
--   * unlinking alone (the admin's «فصل», the old conversations' re-scan) deletes nothing, and the same phone linked again deletes
--     nothing — threads go only when a different phone arrives.
-- Meta numbers the same (cs_channels.number is the linked phone there too), and a phone is the same phone however it is written
-- («010…» by the bridge, «+20 10…» by Meta — cs_wa_digits): a number moved from QR to Meta keeps its threads.
-- The first version of this migration (applied on live 6 Dec for a few hours) parked the threads instead — channel
-- '<slot>:<their number>' and a `parked` column: both are taken back here, and the parked threads go. Re-runnable.

alter table public.cs_conversations add column if not exists wa_number text;
alter table public.cs_conversations drop constraint if exists cs_conversations_wa_number_check;
alter table public.cs_conversations add constraint cs_conversations_wa_number_check check (wa_number is null or wa_number ~ '^[0-9]{1,15}$');

-- ---------------------------------------------------------------- the first version's parking, taken back
delete from public.cs_conversations where position(':' in channel) > 0;
alter table public.cs_conversations drop constraint if exists cs_conversations_parked_check;
alter table public.cs_conversations drop column if exists parked;
alter table public.cs_conversations drop constraint if exists cs_conversations_channel_check;
alter table public.cs_conversations add constraint cs_conversations_channel_check
  check (channel in ('messenger', 'instagram', 'tiktok', 'facebook') or channel ~ '^wa[1-9][0-9]?$');

-- (0215's, as they were: a parked thread was the only thing they hid)
create or replace function public.cs_conv_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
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
  using ((seg <> 'team' and ((select public.has_perm('cs.view')) = 'F' or ((select public.has_perm('cs.view')) = 'P' and assignee = (select auth.uid()))))
         or (seg = 'team' and (select public.is_admin())));

-- (0216's, as it was)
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

-- ---------------------------------------------------------------- the stamp
-- our number in ONE form whatever wrote it: the bridge reports a phone the local way («010…» — cs-wa's normPhone), Meta the
-- international one («+20 10…»). Compared as digits alone, the same phone moved from QR to Meta would have looked like another
-- phone and its threads would have been deleted — so both go through norm_phone (0034), the form the customers' phones are kept in
create or replace function public.cs_wa_digits(p text) returns text
language sql immutable set search_path = public as $$
  select case when d ~ '^[0-9]{1,15}$' then d end from (select public.norm_phone(p) as d) x
$$;
revoke execute on function public.cs_wa_digits(text) from public, anon;
grant execute on function public.cs_wa_digits(text) to authenticated, service_role;

-- whoever inserts a thread on a WhatsApp slot, it is the linked phone's — never what the insert says (a member changes it after
-- neither: cs_conversations_guard's list of a member's columns). The slot's row is read under a share lock (the security review of
-- 0227): a thread inserted while another phone is being linked waits for that link and takes ITS number, and a link waits for the
-- insert and then sees the thread — so no thread slips past cs_wa_threads_follow with the number that was there a moment before.
-- A definer for the lock only (a member holds no row lock on cs_channels)
create or replace function public.cs_conversations_wa_number() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v text;
begin
  if new.channel ~ '^wa[1-9][0-9]?$' then
    select public.cs_wa_digits(c.number) into v from public.cs_channels c where c.id = new.channel for share;
  end if;
  new.wa_number := v;
  return new;
end $$;
revoke execute on function public.cs_conversations_wa_number() from public, anon, authenticated;
drop trigger if exists cs_conversations_wa_number on public.cs_conversations;
create trigger cs_conversations_wa_number before insert on public.cs_conversations
  for each row execute function public.cs_conversations_wa_number();
drop function if exists public.cs_wa_slot_number(text); -- the first version's helper

-- ---------------------------------------------------------------- a phone linked on a slot
-- its own threads stay (those opened while no phone was linked become its own); every other phone's are deleted — their messages
-- and the engine's per-thread state with them (cascade); a request, an approval or a run that pointed at one keeps its row without
-- the thread (set null). One row in the activity log: the slot and how many went — no number, no name
create or replace function public.cs_wa_threads_follow(p_channel text, p_number text) returns void
language plpgsql security definer set search_path = public as $$
declare
  n text := public.cs_wa_digits(p_number);
  keep text := coalesce(current_setting('cs.keep_updated_at', true), '');
  gone int;
begin
  if p_channel is null or p_channel !~ '^wa[1-9][0-9]?$' or n is null then return; end if;
  perform set_config('cs.keep_updated_at', 'on', true); -- the stamp is not activity: the threads keep their own time
  update public.cs_conversations set wa_number = n where channel = p_channel and wa_number is null;
  perform set_config('cs.keep_updated_at', keep, true);
  delete from public.cs_conversations where channel = p_channel and wa_number <> n;
  get diagnostics gone = row_count;
  if gone > 0 then
    insert into public.activity_log (actor, action, entity, entity_id, new_value)
      values (null, 'cs.channel.number', 'cs_channel', p_channel, to_jsonb('cleared ' || gone));
  end if;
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

-- ---------------------------------------------------------------- the threads there are: the phone linked on their slot now
-- (a slot with no phone linked: its threads take the next phone that links — cs_wa_threads_follow)
do $$
begin
  perform set_config('cs.keep_updated_at', 'on', true);
  -- (stamps written before the one form: the same phone, said the one way)
  update public.cs_conversations set wa_number = public.cs_wa_digits(wa_number)
    where wa_number is not null and wa_number is distinct from public.cs_wa_digits(wa_number);
  update public.cs_conversations v set wa_number = public.cs_wa_digits(c.number)
    from public.cs_channels c
    where c.id = v.channel and v.channel ~ '^wa[1-9][0-9]?$' and v.wa_number is null and public.cs_wa_digits(c.number) is not null;
  perform set_config('cs.keep_updated_at', '', true);
end $$;
