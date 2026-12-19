-- 0271_cs_message_delete — deleting a chat message (Safwat 19 Dec: «ضيف مسح الرسايل من الشات اني احدد رسالة و امسحها و لو مسحتها من
-- الموبايل تتمسح من السيستم و كمان اقدر امسح رسالة من الجميع لو لسة في الوقت المسموح»). docs/superpowers/plans/2026-12-19-chat-delete.md.
-- His answers: who deletes = the customer-service managers and the admin («مديرين الخدمة والأدمن»); a deleted message is gone from the
-- chat altogether («تختفي خالص»); a message the customer himself deleted for everyone stays, marked («تفضل بعلامة «العميل مسحها»»).
--
-- * A message deleted from the system is not seen again by anyone. A row its platform knows (an external id) stays as a hidden trace —
--   kind «gone», its text and its data wiped — so the unique external_id keeps the same message from being stored again (the bridge
--   telling it once more after a break, «تحميل المحادثات القديمة»); a row no platform knows (a note, a reply never sent) is deleted.
--   Members never read a trace (the select policy); every reader on the server asks by kind.
-- * cs_messages_delete(ids, scope) is the member's only way (the admin or cs.manage = F, on a conversation he sees — never a comments
--   thread: those have their own delete, on Facebook itself). scope «system» = gone here. scope «everyone» = a request on the row
--   (revoke_state «queued») the database pokes the bridge for: our own message, sent, on a WhatsApp number linked by QR and connected,
--   within cs_revoke_hours() of its sending. cs-wa hands it to the bridge and writes the end: gone, or «failed». The pages read the
--   ask from the row's meta (revoke «queued» / «failed», revoke_at, revoke_error — written with the columns, in the same statement),
--   so no message read grows by a column.
-- * cs_messages_gone(ids) is the server's (the bridge's reports — a delete done on the phone — and the end of a revoke), as are
--   cs_messages_revoke_failed (the bridge could not) and cs_messages_revoked (the person deleted his own message: it stays, marked).
-- * The files of a deleted message (the incoming one's inbound/…, the member's own attachment) are named on its trace (meta.trash)
--   and go with the hourly media clean-up (cs_media_trash → the Storage API → 0234's cs_media_expired_done, which now clears the
--   traces too). 0234's cs_media_expired — the incoming files past their days — is not touched.
-- No new table. Every function: security definer + set search_path + revoke from public / anon + explicit grants (rule 4). Re-runnable.

-- ---------------------------------------------------------------- the trace and the revoke request
alter table public.cs_messages drop constraint if exists cs_messages_kind_check;
alter table public.cs_messages add constraint cs_messages_kind_check check (kind in ('in', 'out', 'note', 'auto', 'event', 'gone'));
alter table public.cs_messages add column if not exists revoke_state text;
alter table public.cs_messages add column if not exists revoke_at timestamptz;
alter table public.cs_messages drop constraint if exists cs_messages_revoke_state_check;
alter table public.cs_messages add constraint cs_messages_revoke_state_check check (revoke_state is null or revoke_state in ('queued', 'failed'));
create index if not exists cs_messages_revoke_idx on public.cs_messages (conversation_id) where revoke_state = 'queued';
create index if not exists cs_messages_trash_idx on public.cs_messages (id) where kind = 'gone' and meta ? 'trash';

-- a member's own row never carries the server's marks (0034's guard, with the ask and the marks of this migration left out: the
-- table's insert is the member's, so a row could have come with «revoke_state» or a «revoked» mark of its own)
create or replace function public.cs_messages_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.kind not in ('note', 'event', 'out') then
      raise exception 'incoming and automatic messages are written by the server' using errcode = '42501';
    end if;
    new.author := auth.uid(); new.created_at := now(); new.external_id := null;
    if new.kind = 'out' then new.delivery := 'queued'; else new.delivery := null; end if;
    new.revoke_state := null; new.revoke_at := null;
    if new.meta is not null and jsonb_typeof(new.meta) = 'object' then
      new.meta := new.meta - '{revoke,revoke_at,revoke_error,revoked,revoked_at,trash}'::text[];
    end if;
  end if;
  return new;
end $$;

-- a trace is nobody's to read
drop policy if exists cs_messages_select on public.cs_messages;
create policy cs_messages_select on public.cs_messages for select to authenticated
  using (kind <> 'gone' and public.cs_conv_visible(conversation_id));

-- WhatsApp's own window for «delete for everyone» (about two days after the sending)
create or replace function public.cs_revoke_hours() returns integer
  language sql immutable set search_path = public as $$ select 48 $$;
revoke execute on function public.cs_revoke_hours() from public, anon;
grant execute on function public.cs_revoke_hours() to authenticated, service_role;

-- the files that are a message's own, and nobody else's: the incoming one's (inbound/<its id>[.hd].<ext> — the server wrote them),
-- a member's attachment inside that member's own folder. A path a row merely names (a member's row may carry any meta) is not its own.
create or replace function public.cs_message_own_files(p_id uuid, p_kind text, p_author uuid, p_meta jsonb) returns text[]
  language sql immutable set search_path = public as $$
  select coalesce(array_agg(distinct p), '{}') from unnest(array[
      case when p_kind = 'in' then p_meta->>'media_path' end,
      case when p_kind = 'in' then p_meta->>'hd_path' end,
      case when p_kind = 'out' and p_author is not null then p_meta->'media'->>'path' end]) p
   where p is not null and length(p) <= 400 and position('..' in p) = 0
     and ((p_kind = 'in' and p ~ ('^inbound/' || p_id::text || '(\.hd)?\.[a-z0-9]{1,5}$'))
       or (p_kind = 'out' and p like p_author::text || '/%'))
$$;
revoke execute on function public.cs_message_own_files(uuid, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cs_message_own_files(uuid, text, uuid, jsonb) to service_role;

-- ---------------------------------------------------------------- gone (the server's)
-- A thread's stamp moves by a hair — the pages read a thread's messages again when its stamp changed — and not to now(): a deletion
-- is no activity, the thread keeps its place in the inbox.
create or replace function public.cs_threads_nudge(p_ids uuid[]) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_keep text := coalesce(current_setting('cs.keep_updated_at', true), '');
begin
  if p_ids is null or cardinality(p_ids) = 0 then return; end if;
  perform set_config('cs.keep_updated_at', 'on', true);
  update public.cs_conversations v set updated_at = v.updated_at + interval '1 millisecond' where v.id = any(p_ids);
  perform set_config('cs.keep_updated_at', v_keep, true);
end $$;
revoke execute on function public.cs_threads_nudge(uuid[]) from public, anon, authenticated;
grant execute on function public.cs_threads_nudge(uuid[]) to service_role;

-- The messages leave the chat: the trace, or the delete (above). Returns the messages that left.
create or replace function public.cs_messages_gone(p_ids uuid[]) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_n integer := 0;
begin
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;
  perform public.cs_threads_nudge(array(select distinct m.conversation_id from public.cs_messages m
                                         where m.id = any(p_ids) and m.kind in ('in', 'out', 'auto', 'note')));
  update public.cs_messages m
     set kind = 'gone', text = '—', author = null, delivery = null, claimed_at = null, revoke_state = null, revoke_at = null,
         meta = case when cardinality(f.files) = 0 then '{}'::jsonb else jsonb_build_object('trash', to_jsonb(f.files)) end
    from (select x.id,
                 (select coalesce(array_agg(p), '{}') from unnest(public.cs_message_own_files(x.id, x.kind, x.author, x.meta)) p
                   -- a file another message still shows stays (the same attachment on two rows)
                   where not exists (select 1 from public.cs_messages o
                                      where o.meta->'media'->>'path' = p and o.id <> x.id and o.kind <> 'gone' and not (o.id = any(p_ids)))) as files
            from public.cs_messages x where x.id = any(p_ids) and x.kind in ('in', 'out', 'auto', 'note')) f
   where m.id = f.id;
  get diagnostics v_n = row_count;
  -- nothing to remember: no platform knows it, no file to remove
  delete from public.cs_messages m where m.id = any(p_ids) and m.kind = 'gone' and m.external_id is null and not (m.meta ? 'trash');
  return v_n;
end $$;
revoke execute on function public.cs_messages_gone(uuid[]) from public, anon, authenticated;
grant execute on function public.cs_messages_gone(uuid[]) to service_role;

-- ---------------------------------------------------------------- the member's delete
-- → { gone: [ids], queued: [ids], refused: [{ id, why }] }. why: missing (not there, not his to see, a comments thread, an event) ·
-- sending (it is on its way out right now — a moment later it is «sent», or «failed») · not_ours · channel (not a WhatsApp number by
-- QR, or a message of the number's Meta days) · not_sent · late · offline · pending (asked already, the bridge has it).
create or replace function public.cs_messages_delete(p_ids uuid[], p_scope text default 'system') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_ids uuid[];
  r record;
  v_why text;
  v_gone uuid[] := '{}'; v_queued uuid[] := '{}'; v_seen uuid[] := '{}';
  v_refused jsonb := '[]'::jsonb;
  v_conv uuid;
  i uuid;
begin
  if v_me is null or not (public.is_admin() or public.has_perm('cs.manage') = 'F') then
    raise exception 'cs.manage = F is required to delete a message' using errcode = '42501';
  end if;
  if p_scope is null or p_scope not in ('system', 'everyone') then raise exception 'invalid: scope' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(p_ids) x where x is not null;
  if cardinality(v_ids) = 0 or cardinality(v_ids) > 50 then raise exception 'invalid: ids' using errcode = '22023'; end if;
  for r in
    select m.id, m.kind, m.external_id, m.delivery, m.created_at, m.claimed_at, m.revoke_state, m.revoke_at, m.conversation_id,
           c.kind as link, c.status as chan_status
      from public.cs_messages m
      join public.cs_conversations v on v.id = m.conversation_id
      left join public.cs_channels c on c.id = v.channel
     where m.id = any(v_ids) and m.kind in ('in', 'out', 'auto', 'note') and v.seg <> 'comments' and public.cs_conv_visible(v.id)
     order by m.created_at, m.id
     for update of m
  loop
    v_seen := v_seen || r.id; v_conv := coalesce(v_conv, r.conversation_id);
    v_why := case
      -- the bridge took it a moment ago, or (a number on Meta, Messenger, Instagram: no claim) it was written a moment ago
      when r.kind in ('out', 'auto') and r.delivery = 'queued'
           and (r.claimed_at > now() - interval '2 minutes' or (r.link is distinct from 'qr' and r.created_at > now() - interval '2 minutes')) then 'sending'
      when p_scope = 'system' then null
      when r.kind not in ('out', 'auto') then 'not_ours'
      when r.link is distinct from 'qr' or coalesce(r.external_id, '') like 'wamid.%' then 'channel'
      when r.external_id is null or r.delivery is null or r.delivery not in ('sent', 'delivered', 'read') then 'not_sent'
      when r.created_at < now() - make_interval(hours => public.cs_revoke_hours()) then 'late'
      when r.chan_status is distinct from 'connected' then 'offline'
      when r.revoke_state = 'queued' and r.revoke_at > now() - interval '20 minutes' then 'pending' -- cs-wa's REVOKE_WAIT_MS: past it the ask has failed
      else null end;
    if v_why is not null then v_refused := v_refused || jsonb_build_object('id', r.id, 'why', v_why);
    elsif p_scope = 'system' then v_gone := v_gone || r.id;
    else v_queued := v_queued || r.id; end if;
  end loop;
  foreach i in array v_ids loop
    if not (i = any(v_seen)) then v_refused := v_refused || jsonb_build_object('id', i, 'why', 'missing'); end if;
  end loop;
  if cardinality(v_gone) > 0 then perform public.cs_messages_gone(v_gone); end if;
  if cardinality(v_queued) > 0 then
    update public.cs_messages m set revoke_state = 'queued', revoke_at = now(),
           meta = (m.meta - 'revoke_error') || jsonb_build_object('revoke', 'queued', 'revoke_at', now()) where m.id = any(v_queued);
    perform public.cs_threads_nudge(array(select distinct m.conversation_id from public.cs_messages m where m.id = any(v_queued)));
  end if;
  if cardinality(v_gone) + cardinality(v_queued) > 0 then
    -- who, where, how many — never a word of a message
    insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (v_me, 'cs.message.delete', 'cs_conversation', v_conv::text, to_jsonb(p_scope || ' · ' || (cardinality(v_gone) + cardinality(v_queued))::text));
  end if;
  return jsonb_build_object('gone', to_jsonb(v_gone), 'queued', to_jsonb(v_queued), 'refused', v_refused);
end $$;
revoke execute on function public.cs_messages_delete(uuid[], text) from public, anon;
grant execute on function public.cs_messages_delete(uuid[], text) to authenticated, service_role;

-- the bridge could not (or never answered — cs-wa): the request ends «failed» on its row, with the reason's code, and the message
-- stays. Returns the requests ended.
create or replace function public.cs_messages_revoke_failed(p_ids uuid[], p_error text default null) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare
  v_n integer := 0;
  v_err text := coalesce(nullif(left(regexp_replace(coalesce(p_error, ''), '[^A-Za-z0-9_:.-]', '', 'g'), 60), ''), 'failed');
  v_convs uuid[];
begin
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;
  with done as (
    update public.cs_messages m set revoke_state = 'failed', meta = m.meta || jsonb_build_object('revoke', 'failed', 'revoke_error', v_err)
     where m.id = any(p_ids) and m.revoke_state = 'queued' and m.kind in ('out', 'auto')
    returning m.conversation_id)
  select coalesce(array_agg(distinct d.conversation_id), '{}'), count(*) into v_convs, v_n from done d;
  perform public.cs_threads_nudge(v_convs);
  return v_n;
end $$;
revoke execute on function public.cs_messages_revoke_failed(uuid[], text) from public, anon, authenticated;
grant execute on function public.cs_messages_revoke_failed(uuid[], text) to service_role;

-- the person deleted his own message for everyone (the bridge's report): it stays in the chat, marked (Safwat: «تفضل بعلامة «العميل
-- مسحها»»). Returns the messages marked.
create or replace function public.cs_messages_revoked(p_ids uuid[]) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_n integer := 0; v_convs uuid[];
begin
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;
  with done as (
    update public.cs_messages m set meta = m.meta || jsonb_build_object('revoked', 'them', 'revoked_at', now())
     where m.id = any(p_ids) and m.kind = 'in' and (m.meta->>'revoked') is distinct from 'them'
    returning m.conversation_id)
  select coalesce(array_agg(distinct d.conversation_id), '{}'), count(*) into v_convs, v_n from done d;
  perform public.cs_threads_nudge(v_convs);
  return v_n;
end $$;
revoke execute on function public.cs_messages_revoked(uuid[]) from public, anon, authenticated;
grant execute on function public.cs_messages_revoked(uuid[]) to service_role;

-- a revoke asked on a thread of a QR number: the bridge is told at once (0225's poke — the number's id, nothing else)
drop trigger if exists cs_messages_wa_poke_revoke on public.cs_messages;
create trigger cs_messages_wa_poke_revoke after update of revoke_state on public.cs_messages
  for each row when (new.revoke_state = 'queued')
  execute function public.cs_messages_wa_poke();

-- ---------------------------------------------------------------- the files
-- a deleted message's file is nobody's to open by its message (0064's rule, with the trace left out; cs.view F reads the bucket as
-- before — the file itself goes with the next clean-up)
create or replace function public.cs_media_visible(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_view text := public.has_perm('cs.view'); v_folder text := split_part(coalesce(p_name, ''), '/', 1);
begin
  if v_view = 'N' or p_name is null or p_name = '' then return false; end if;
  if v_view = 'F' then return true; end if;
  if v_folder = (select auth.uid())::text then return true; end if;
  if v_folder = 'inbound' then
    return exists (select 1 from public.cs_messages m
                   where m.id::text = split_part(split_part(p_name, '/', 2), '.', 1) and m.kind <> 'gone' and public.cs_conv_visible(m.conversation_id));
  end if;
  -- another member's attachment: the path must sit in that member's own folder (a row cannot lend a foreign folder)
  return exists (select 1 from public.cs_messages m
                 where m.meta->'media'->>'path' = p_name and m.kind = 'out' and m.author is not null and v_folder = m.author::text
                   and public.cs_conv_visible(m.conversation_id));
end
$$;
revoke execute on function public.cs_media_visible(text) from public, anon;
grant execute on function public.cs_media_visible(text) to authenticated, service_role;

-- what the deleted messages left in the bucket: the files their traces name, the oldest first. The hourly clean-up (notify) asks
-- for them beside 0234's cs_media_expired — which stays as it was: the incoming files past their days, by their own shape — removes
-- them through the Storage API and hands the removed names to cs_media_expired_done
create or replace function public.cs_media_trash(p_limit integer default 200) returns text[]
  language plpgsql stable security definer set search_path = public as $$
declare v_out text[] := '{}'; v_lim integer := greatest(1, least(coalesce(p_limit, 200), 1000));
begin
  if to_regclass('storage.objects') is null then return v_out; end if;
  execute $q$
    select coalesce(array_agg(x.name), '{}') from (
      select o.name from storage.objects o
       where o.bucket_id = 'cs-media'
         and o.name in (select jsonb_array_elements_text(m.meta->'trash') from public.cs_messages m
                         where m.kind = 'gone' and m.meta ? 'trash' and jsonb_typeof(m.meta->'trash') = 'array')
       order by o.created_at limit $1) x $q$
    into v_out using v_lim;
  return coalesce(v_out, '{}');
end $$;
revoke execute on function public.cs_media_trash(integer) from public, anon, authenticated;
grant execute on function public.cs_media_trash(integer) to service_role;

-- after the Storage API removed them: 0234's part as it was (an incoming message lets go of the file that went), then the traces let
-- go of theirs — and a trace left with nothing to remember goes. Returns the messages cleared (0234's count).
create or replace function public.cs_media_expired_done(p_names text[]) returns integer
  language plpgsql security definer set search_path = public as $$
declare v_n integer := 0; v_touched uuid[] := '{}';
begin
  if p_names is null or cardinality(p_names) = 0 then return 0; end if;
  with gone as (
    select n as name, split_part(split_part(n, '/', 2), '.', 1)::uuid as id
      from unnest(p_names) n where n ~ '^inbound/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.hd)?\.[a-z0-9]{1,5}$'),
  per as (
    select m.id,
           bool_or(g.name = m.meta->>'media_path') as first_gone,
           bool_or(g.name = m.meta->>'hd_path') as hd_gone
      from public.cs_messages m join gone g on g.id = m.id
     where m.kind = 'in' and (g.name = m.meta->>'media_path' or g.name = m.meta->>'hd_path')
     group by m.id),
  upd as (
    update public.cs_messages m
       set meta = (case when p.hd_gone then m.meta - 'hd_path' - 'hd_mime' else m.meta end)
                  - (case when p.first_gone then array['media_path', 'media_id'] else array[]::text[] end)
                  || (case when p.first_gone then jsonb_build_object('media_gone', true) else '{}'::jsonb end)
      from per p where m.id = p.id
    returning 1)
  select count(*) into v_n from upd;
  with left_over as (
    update public.cs_messages m
       set meta = (select case when count(*) = 0 then m.meta - 'trash' else jsonb_set(m.meta, '{trash}', jsonb_agg(t)) end
                     from jsonb_array_elements_text(m.meta->'trash') t where not (t = any(p_names)))
     where m.kind = 'gone' and m.meta ? 'trash' and jsonb_typeof(m.meta->'trash') = 'array'
       and exists (select 1 from jsonb_array_elements_text(m.meta->'trash') t where t = any(p_names))
    returning m.id)
  select coalesce(array_agg(l.id), '{}') into v_touched from left_over l;
  delete from public.cs_messages m where m.id = any(v_touched) and m.kind = 'gone' and m.external_id is null and not (m.meta ? 'trash');
  return v_n;
end $$;
revoke execute on function public.cs_media_expired_done(text[]) from public, anon, authenticated;
grant execute on function public.cs_media_expired_done(text[]) to service_role;
