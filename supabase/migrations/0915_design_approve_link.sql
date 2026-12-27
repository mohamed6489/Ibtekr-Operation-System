-- P7: the team edits a customer's design, and the customer approves that edit from a link (PLAN section 5, «عدّله إنت» and «موافقة
-- العميل على تعديلنا»).
--
-- The link is a third kind beside «cart» and «edit»: it opens that one design and nothing else, it lives for the number of days the
-- review settings give (7 by default, 1 to 60), and it is spent when the customer decides — «موافق، اطبعوه» or «عايز أغيّر حاجة».
--
-- The token is made by whoever asks for the link (the page, in JavaScript, the same 43 url-safe characters the customer's own token is)
-- and only its SHA-256 is kept here, exactly like every other link in this table: a row that leaks does not open a design.
alter table public.design_links drop constraint if exists design_links_kind_check;
alter table public.design_links add constraint design_links_kind_check check (kind in ('cart', 'edit', 'approve'));

-- the team asks for a link: the design, the hash of the token it made, the kind, and how many days it lives
create or replace function public.design_link_new(p_id uuid, p_hash text, p_kind text, p_days integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.designs; days integer;
begin
  if public.has_perm('orders.edit') = 'N' then raise exception 'orders.edit needed' using errcode = '42501'; end if;
  if p_kind not in ('edit', 'approve') then return jsonb_build_object('ok', false, 'reason', 'kind'); end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'reason', 'hash'); end if;
  select * into d from public.designs where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  -- the settings' own number: a link that lives for ever is a design anybody can open for ever
  days := least(60, greatest(1, coalesce(p_days, 7)));
  insert into public.design_links (hash, design_id, kind, expires_at, created_by)
  values (p_hash, d.id, p_kind, now() + (days || ' days')::interval, auth.uid());
  return jsonb_build_object('ok', true, 'days', days);
end $$;
revoke execute on function public.design_link_new(uuid, text, text, integer) from public, anon;
grant execute on function public.design_link_new(uuid, text, text, integer) to authenticated, service_role;

-- the customer's decision on the team's edit. The page opens the design with the link, then says which way it went.
create or replace function public.design_link_decide(p_hash text, p_decision text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.design_links; d public.designs;
begin
  if p_decision not in ('ok', 'change') then return jsonb_build_object('ok', false, 'reason', 'decision'); end if;
  select * into l from public.design_links
   where hash = p_hash and kind = 'approve' and expires_at > now() and used_at is null
   for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'link'); end if;
  select * into d from public.designs where id = l.design_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if p_decision = 'change' then
    update public.designs set status = 'needs_changes' where id = d.id;
    update public.design_links set used_at = now() where hash = l.hash;
    return jsonb_build_object('ok', true, 'status', 'needs_changes');
  end if;
  -- «موافق، اطبعوه»: only for a design whose file is drawn and whose version the customer is looking at. A customer cannot approve a
  -- print that does not exist, and cannot approve a version that is not the one on his screen.
  if d.print_path is null or d.print_path = '' then return jsonb_build_object('ok', false, 'reason', 'file'); end if;
  if coalesce(d.confirmed_version, -1) <> coalesce(d.doc_version, 0) then
    return jsonb_build_object('ok', false, 'reason', 'version', 'version', coalesce(d.doc_version, 0));
  end if;
  update public.designs set status = 'approved', approved_at = now(), approved_version = coalesce(d.doc_version, 0)
   where id = d.id;
  update public.design_links set used_at = now() where hash = l.hash;
  return jsonb_build_object('ok', true, 'status', 'approved');
end $$;
revoke execute on function public.design_link_decide(text, text) from public, anon, authenticated;
grant execute on function public.design_link_decide(text, text) to service_role;
