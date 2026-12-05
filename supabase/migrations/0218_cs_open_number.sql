-- 0218 — «رسالة جديدة» to any WhatsApp number from a number linked by QR (Safwat 5 Dec — «عايز امكانية اني ابعت لاي رقم مش شرط اللي
-- مسجله بس زي الواتساب العادي» · «ازاي ابعت لشخص مش مبتكر رسالة جديدة من المبتكرين»;
-- docs/superpowers/plans/2026-12-05-wa-any-number.md):
-- * cs_conv_open_number(channel, phone): a member with cs.reply = F opens the thread of a phone he types on a QR number — the same
--   thread the person's own message would open (cs-wa: channel × the number), so his reply lands in it. The number's side decides
--   whose thread it is: the makers' number → the maker by the number, else the number's own thread (0214); a customers' number → the
--   customer by the number, else the number's own thread — no customer is made here (adding a customer is cs.manage's; the person's
--   first reply makes him, as any first message does, and cs-wa gives the thread its customer); the team's number → the admin's
--   only, the member by his profile's phone, else the number's own thread (0215).
-- * A thread the member opened by hand for that maker / customer / member takes the number instead of a second thread; a resolved
--   thread opens again.
-- * Never on a number linked to Meta (a free text to a new number needs an approved template there), and at most 50 new numbers a
--   member a day — WhatsApp closes a number that writes to many people who never wrote to it. The count and the write are one
--   member's at a time (an advisory lock), so two calls in the same moment never pass the cap together. A thread opened by hand
--   for a registered maker / customer / member taking his number is not a new number (writing to him has no cap as it is).
-- Nothing is sent here: the member's message is a queued row the bridge takes, as any reply.
-- Re-runnable.

create or replace function public.cs_conv_open_number(p_channel text, p_phone text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  ch record; conv record;
  p text; v_view text;
  v_vendor uuid; v_customer uuid; v_member uuid; v_id uuid;
begin
  if me is null or coalesce(public.has_perm('cs.reply'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  select id, audience, kind into ch from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$';
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if ch.kind is distinct from 'qr' or ch.audience not in ('customers', 'vendors', 'team') then
    raise exception 'invalid: channel' using errcode = '22023';
  end if;
  if ch.audience = 'team' and not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  -- an Egyptian mobile (kept local, as every phone here) or another country's number with its code
  p := public.norm_phone(p_phone);
  if p is null or p !~ '^(01[0125][0-9]{8}|[1-9][0-9]{7,14})$' then raise exception 'invalid: phone' using errcode = '22023'; end if;
  v_view := coalesce(public.has_perm('cs.view'), 'N');
  if v_view = 'N' then raise exception 'forbidden' using errcode = '42501'; end if; -- a thread he could not read is none of his to open

  -- the number's thread is there already (the person wrote before, or a member opened it)
  select id, seg, status, assignee into conv from public.cs_conversations where channel = ch.id and external_id = p;
  if found then
    if conv.seg <> ch.audience then raise exception 'invalid: channel' using errcode = '22023'; end if; -- left from the number's old kind
    if ch.audience <> 'team' and v_view <> 'F' and conv.assignee is distinct from me then
      raise exception 'invalid: assigned' using errcode = '22023';                                      -- «محادثاتي» only: a colleague's thread
    end if;
    if conv.status = 'اتحلت' then update public.cs_conversations set status = 'مستنية العميل' where id = conv.id; end if;
    return conv.id;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cs_conv_open_number:' || me::text, 0));
  if (select count(*) from public.cs_conversations c
       where c.created_by = me and c.external_id is not null and c.created_at > now() - interval '24 hours') >= 50 then
    raise exception 'invalid: limit' using errcode = '22023';
  end if;

  -- whose number it is, on the number's side
  if ch.audience = 'vendors' then
    select v.id into v_vendor from public.vendors v
     where public.norm_phone(v.phone) = p or (v.alt_phone is not null and public.norm_phone(v.alt_phone) = p)
     order by (v.archived_at is null) desc, v.created_at limit 1;
  elsif ch.audience = 'team' then
    select m.id into v_member from public.profiles m
     where m.phone is not null and public.norm_phone(m.phone) = p
     order by (m.status = 'active') desc, m.created_at limit 1;
  else
    select coalesce(c.merged_into, c.id) into v_customer from public.cs_customers c where c.phone = p; -- nobody's: the number's own thread
  end if;

  -- a thread opened by hand for the same person on this number takes the number (never a second thread beside it)
  select c.id into v_id from public.cs_conversations c
   where c.channel = ch.id and c.seg = ch.audience and c.external_id is null
     and ((v_vendor is not null and c.vendor_id = v_vendor) or (v_member is not null and c.member_id = v_member)
          or (v_customer is not null and c.customer_id = v_customer))
     and (ch.audience = 'team' or v_view = 'F' or c.assignee = me)
   order by c.created_at desc limit 1;
  if v_id is not null then
    update public.cs_conversations set external_id = p, status = case when status = 'اتحلت' then 'مستنية العميل' else status end
     where id = v_id and external_id is null;
    return v_id;
  end if;

  begin
    insert into public.cs_conversations (seg, platform, channel, customer_id, vendor_id, member_id, external_id, status, assignee, created_by, created_at, updated_at)
    values (ch.audience, 'whatsapp', ch.id, v_customer, v_vendor, v_member, p, 'مستنية العميل', me, me, now(), now())
    returning id into v_id;
  exception when unique_violation then -- the person's own message opened it in the same moment
    select id into v_id from public.cs_conversations where channel = ch.id and external_id = p;
  end;
  return v_id;
end $$;
revoke execute on function public.cs_conv_open_number(text, text) from public, anon;
grant execute on function public.cs_conv_open_number(text, text) to authenticated, service_role;
