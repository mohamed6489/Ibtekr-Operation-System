-- 0916 — the review's other moves (PLAN §5, «تصميمات العملاء»): ask the customer for a change, edit it ourselves, print it as it is,
-- take an approval back — and the customer's side of them: his edit comes back for review, his answer to our edit approves it.
-- Every member's move asks design_can('review'); the customer's are called by the Edge Function only. Safe to run twice.
alter table public.design_links drop constraint if exists design_links_kind_check;
alter table public.design_links add constraint design_links_kind_check check (kind in ('cart', 'edit', 'approve'));

-- one link that works at a time (PLAN §14): a new one closes the design's old ones. The token is the caller's; its hash is all we keep.
create or replace function public.design_link_new(p_id uuid, p_hash text, p_kind text, p_days integer, p_by uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_days integer := least(60, greatest(1, coalesce(p_days, 7)));
begin
  if p_kind not in ('edit', 'approve') or coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'reason', 'args'); end if;
  if not exists (select 1 from public.designs where id = p_id) then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  update public.design_links set used_at = coalesce(used_at, now()), expires_at = least(expires_at, now()) where design_id = p_id and kind in ('edit', 'approve');
  insert into public.design_links (hash, design_id, kind, expires_at, created_by) values (p_hash, p_id, p_kind, now() + make_interval(days => v_days), p_by);
  return jsonb_build_object('ok', true, 'days', v_days);
end $$;
revoke execute on function public.design_link_new(uuid, text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.design_link_new(uuid, text, text, integer, uuid) to service_role;

-- p_act: ask (the customer edits; p_note = what) · team (we open it to edit) · team_off (close without keeping: his own design back)
--        note (what we changed, kept with the design) · as_is (without an answer) · back (an approval taken back)
create or replace function public.design_review_act(p_id uuid, p_act text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.designs; v_note text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '[<>[:cntrl:]]', ' ', 'g')), '');
begin
  if not public.design_can('review') then raise exception 'design review needed' using errcode = '42501'; end if;
  if char_length(coalesce(v_note, '')) > 300 then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
  select * into d from public.designs where id = p_id for update;
  if not found or d.order_item_id is null then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if p_act = 'ask' then
    if d.status not in ('pending_review', 'needs_changes') or d.wait = 'team' then return jsonb_build_object('ok', false, 'reason', 'status', 'status', d.status); end if;
    if v_note is null then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
    update public.designs set status = 'needs_changes', wait = 'edit', asked = v_note, prev_doc = doc, locked_at = null, sent = '{}', sent_at = null, opened_at = null,
           print_path = null, print_files = '[]'::jsonb, print_version = null, updated_at = now() where id = d.id;
    insert into public.design_events (design_id, what, who) values (d.id, 'asked', auth.uid());
  elsif p_act = 'team' then
    if public.design_cfg() ->> 'edits' <> 'both' then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
    if d.status not in ('pending_review', 'needs_changes') then return jsonb_build_object('ok', false, 'reason', 'status', 'status', d.status); end if;
    update public.designs set status = 'needs_changes', prev_doc = case when d.wait = 'team' then prev_doc else doc end, wait = 'team', locked_at = null,
           sent = '{}', sent_at = null, opened_at = null, print_path = null, print_files = '[]'::jsonb, print_version = null, updated_at = now() where id = d.id;
    update public.design_links set used_at = coalesce(used_at, now()), expires_at = least(expires_at, now()) where design_id = d.id and kind in ('edit', 'approve');
  elsif p_act in ('team_off', 'as_is') then
    if d.status <> 'needs_changes' or (p_act = 'team_off' and d.wait is distinct from 'team') then return jsonb_build_object('ok', false, 'reason', 'status', 'status', d.status); end if;
    -- «زي ما هو»: our edit when he was asked to agree to it, his own confirmed design when he was asked to change it
    update public.designs x set status = 'pending_review', wait = null, locked_at = now(), updated_at = now(),
           doc = case when d.wait = 'agree' or d.prev_doc is null then x.doc else d.prev_doc end, doc_version = x.doc_version + 1, confirmed_version = x.doc_version + 1
     where x.id = d.id;
    update public.design_links set used_at = coalesce(used_at, now()), expires_at = least(expires_at, now()) where design_id = d.id and kind in ('edit', 'approve');
    if p_act = 'as_is' then insert into public.design_events (design_id, what, who) values (d.id, 'as_is', auth.uid()); end if;
  elsif p_act = 'note' then
    if d.wait is distinct from 'team' or v_note is null then return jsonb_build_object('ok', false, 'reason', 'note'); end if;
    update public.designs set asked = v_note, updated_at = now() where id = d.id;
    insert into public.design_events (design_id, what, who) values (d.id, 'team_edit', auth.uid());
  elsif p_act = 'back' then
    if d.status <> 'approved' then return jsonb_build_object('ok', false, 'reason', 'status', 'status', d.status); end if;
    update public.designs set status = 'pending_review', wait = null, approved_by = null, approved_at = null, approved_version = null,
           print_path = null, print_files = '[]'::jsonb, print_version = null, updated_at = now() where id = d.id;
    insert into public.design_events (design_id, what, who) values (d.id, 'undo', auth.uid());
  else return jsonb_build_object('ok', false, 'reason', 'act'); end if;
  return jsonb_build_object('ok', true, 'version', (select doc_version from public.designs where id = d.id));
end $$;
revoke execute on function public.design_review_act(uuid, text, text) from public, anon;
grant execute on function public.design_review_act(uuid, text, text) to authenticated, service_role;

-- the customer's confirmation of a design that is already an order's: his edit goes back to the review, and is closed again.
-- Ours (wait = team) stays ours: the popup that opened it decides what comes next.
create or replace function public.design_confirm(p_id uuid, p_hash text, p_version integer, p_notes jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.designs; v_back boolean;
begin
  if p_id is null or p_hash is null or p_version is null or p_version < 0 then return jsonb_build_object('ok', false, 'reason', 'args'); end if;
  select * into d from public.designs x where x.id = p_id and x.token_hash = p_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if d.locked_at is not null then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  if d.doc_version <> p_version then return jsonb_build_object('ok', false, 'reason', 'version', 'version', d.doc_version); end if;
  v_back := d.order_item_id is not null and d.status = 'needs_changes';
  update public.designs
     set confirmed_version = p_version, confirmed_at = case when d.wait = 'team' then confirmed_at else now() end, notes = coalesce(p_notes, '[]'::jsonb), updated_at = now(),
         status = case when v_back and d.wait = 'edit' then 'pending_review' else status end,
         wait = case when v_back and d.wait = 'edit' then null else wait end,
         locked_at = case when v_back then now() else locked_at end
   where id = p_id;
  if v_back then
    update public.design_links set used_at = coalesce(used_at, now()), expires_at = least(expires_at, now()) where design_id = p_id and kind = 'edit';
    if d.wait = 'edit' then insert into public.design_events (design_id, what) values (p_id, 'back'); end if;
  end if;
  return jsonb_build_object('ok', true, 'version', p_version, 'sent', v_back, 'team', d.wait = 'team');
end $$;
revoke execute on function public.design_confirm(uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.design_confirm(uuid, text, integer, jsonb) to service_role;

-- the customer's answer to our edit. The page opens the design with the link; only the answer spends it.
create or replace function public.design_link_decide(p_hash text, p_decision text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.design_links; d public.designs;
begin
  if p_decision is null or p_decision not in ('ok', 'change') then return jsonb_build_object('ok', false, 'reason', 'decision'); end if;
  select * into l from public.design_links where hash = p_hash and kind = 'approve' and expires_at > now() and used_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  select * into d from public.designs where id = l.design_id for update;
  if not found or d.status <> 'needs_changes' or d.wait is distinct from 'agree' then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  if p_decision = 'change' then
    -- «عايز أغيّر حاجة»: back to the review, with his answer in «اللي حصل»
    update public.designs set status = 'pending_review', wait = null, updated_at = now() where id = d.id;
    update public.design_links set used_at = now() where hash = l.hash;
    insert into public.design_events (design_id, what) values (d.id, 'change');
    return jsonb_build_object('ok', true, 'status', 'pending_review');
  end if;
  if d.print_path is null then return jsonb_build_object('ok', false, 'reason', 'file'); end if;
  if d.print_version is distinct from d.doc_version then return jsonb_build_object('ok', false, 'reason', 'version', 'version', d.doc_version); end if;
  update public.designs set status = 'approved', wait = null, approved_at = now(), approved_version = d.doc_version, confirmed_at = now(), updated_at = now() where id = d.id;
  update public.design_links set used_at = now() where hash = l.hash;
  insert into public.design_events (design_id, what) values (d.id, 'agreed');
  return jsonb_build_object('ok', true, 'status', 'approved');
end $$;
revoke execute on function public.design_link_decide(text, text) from public, anon, authenticated;
grant execute on function public.design_link_decide(text, text) to service_role;
