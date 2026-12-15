-- 0261 — the chat popup opens a customer's / a maker's WhatsApp thread from the system (Safwat 15 Dec — «لو دوست علي زرار واتساب اقدر
-- ابتد معاه شات … بدل ما يخدني برا يفتحلي بواب شات»; docs/superpowers/plans/2026-12-15-chat-popup.md decision 2):
-- * cs_conv_open_for('order', <order id>) — the order's customer: his WhatsApp thread on a customers' number (the latest on a linked
--   number, as conversationFor), else the customers' number's thread with his phone (a thread with no customer yet takes him), else a
--   new thread on the customers' home number (WhatsApp 1 when linked — wa-numbers numberFor). The phone is read here from the order —
--   the page never holds it. On a number linked to Meta nothing can be sent outside the 24 hours but a template: the composer says so,
--   as it does for any thread.
-- * cs_conv_open_for('vendor', <maker uuid>) — the maker's thread on a makers' number, the same way with his phone.
-- * cs.reply = F and cs.view ≠ N (a «محادثاتي» member only his own threads and the new ones he opens — assigned to him), and the
--   page's own right on what he opens from (orders.view / vendors.view). Nothing is sent, nothing is changed on a thread that is there.
-- * The order's customer is a known person (the order made him — 0034), so the 50-a-day cap of 0220 for typed numbers is not his.
-- Re-runnable.

create or replace function public.cs_conv_open_for(p_kind text, p_ref text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v_view text; v_aud text; v_phone text; v_cust uuid; v_vendor uuid; v_home text; v_id uuid;
  conv record;
begin
  if me is null or coalesce(public.has_perm('cs.reply'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  v_view := coalesce(public.has_perm('cs.view'), 'N');
  if v_view = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;

  if p_kind = 'order' then
    if coalesce(public.has_perm('orders.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
    if p_ref is null or p_ref !~ '^[0-9]{1,12}$' then raise exception 'invalid: ref' using errcode = '22023'; end if;
    select public.norm_phone(o.customer_phone) into v_phone from public.orders o where o.id = p_ref::bigint and o.deleted_at is null;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    v_aud := 'customers';
    if v_phone is not null then
      select coalesce(c.merged_into, c.id) into v_cust from public.cs_customers c where c.phone = v_phone;
    end if;
  elsif p_kind = 'vendor' then
    if coalesce(public.has_perm('vendors.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
    if p_ref is null or p_ref !~ '^[0-9a-f-]{36}$' then raise exception 'invalid: ref' using errcode = '22023'; end if;
    select v.id, public.norm_phone(v.phone) into v_vendor, v_phone from public.vendors v where v.id = p_ref::uuid;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    v_aud := 'vendors';
  else
    raise exception 'invalid: kind' using errcode = '22023';
  end if;

  -- his thread on a linked number of the kind (the latest); none there while one of the kind is linked → a new one on the home number;
  -- no number of the kind linked → his latest of them (a reply waits there, as before 0214)
  select c.id, c.assignee into conv from public.cs_conversations c join public.cs_channels ch on ch.id = c.channel
   where c.seg = v_aud and ch.id ~ '^wa[1-9][0-9]?$' and ch.audience = v_aud
     and ((v_cust is not null and c.customer_id = v_cust) or (v_vendor is not null and c.vendor_id = v_vendor))
     and (ch.status = 'connected' or not exists (select 1 from public.cs_channels x where x.id ~ '^wa[1-9][0-9]?$' and x.audience = v_aud and x.status = 'connected'))
   order by (ch.status = 'connected') desc, c.updated_at desc nulls last limit 1;
  if found then
    if v_view <> 'F' and conv.assignee is distinct from me then raise exception 'invalid: assigned' using errcode = '22023'; end if;
    return conv.id;
  end if;

  select ch.id into v_home from public.cs_channels ch
   where ch.id ~ '^wa[1-9][0-9]?$' and ch.audience = v_aud
   order by (ch.status = 'connected') desc, (ch.id = case v_aud when 'vendors' then 'wa2' else 'wa1' end) desc, ch.id limit 1;
  if v_home is null then raise exception 'invalid: channel' using errcode = '22023'; end if;
  if v_phone is null or v_phone !~ '^(01[0125][0-9]{8}|[1-9][0-9]{7,14})$' then raise exception 'invalid: phone' using errcode = '22023'; end if;

  -- the number's thread on the home number is there (the person wrote, or a member opened it by its number)
  select c.id, c.assignee, c.seg, c.customer_id, c.vendor_id into conv from public.cs_conversations c where c.channel = v_home and c.external_id = v_phone;
  if found then
    if conv.seg <> v_aud then raise exception 'invalid: channel' using errcode = '22023'; end if;
    if v_view <> 'F' and conv.assignee is distinct from me then raise exception 'invalid: assigned' using errcode = '22023'; end if;
    if v_cust is not null and conv.customer_id is null then update public.cs_conversations set customer_id = v_cust where id = conv.id and customer_id is null; end if;
    if v_vendor is not null and conv.vendor_id is null then update public.cs_conversations set vendor_id = v_vendor where id = conv.id and vendor_id is null; end if;
    return conv.id;
  end if;

  begin
    insert into public.cs_conversations (seg, platform, channel, customer_id, vendor_id, external_id, status, assignee, created_by, created_at, updated_at)
    values (v_aud, 'whatsapp', v_home, v_cust, v_vendor, v_phone, 'مستنية العميل', me, me, now(), now())
    returning id into v_id;
  exception when unique_violation then -- the person's own message opened it in the same moment
    select id into v_id from public.cs_conversations where channel = v_home and external_id = v_phone;
  end;
  return v_id;
end $$;
revoke execute on function public.cs_conv_open_for(text, text) from public, anon;
grant execute on function public.cs_conv_open_for(text, text) to authenticated, service_role;
