-- 0305 — the WhatsApp bridge's calls read once (usage plan step 3, decision 30 —
-- docs/superpowers/plans/2026-12-14-usage-architecture.md).
--
-- On a working day (24 Dec, 10:44 → 17:58 Cairo) the server's requests ran ≈ 40K a day, and ≈ 41% of them were the WhatsApp
-- numbers: every call of the bridge to cs-wa read the number's row first, then each handler read its own rows one by one —
--   «state»   (every 5 minutes for each linked number) the number, then its state row;
--   «receipt» (≈ 2 for each message we send: delivered, read) the number, the messages, then the campaigns' recipients — with
--             no campaign at all;
--   «outbox»  (every 15 minutes for each number, and on every poke) the number, the revokes asked, every open thread of the
--             number (all their rows, each time), then the messages waiting;
--   «inbound» on a customers' number (every message, in or ours from the phone) the customer by the phone, then the thread,
--             then — for a message in — the campaigns he answers.
-- Each function here is one call for one of those reads, the same rows by the same rules, and cs-wa keeps the old reads for
-- when the call is not there (before this migration) or fails. Nothing new is read or written; they are the server's only
-- (service_role), like the rows themselves.
--   cs_wa_state_read(channel)          the number (id, kind, audience, status, number, since) and its state row as «state» reads it
--   cs_wa_receipt(channel, ids, status) the receipt: the messages and the campaigns' recipients moved, the campaigns these were in
--   cs_wa_outbox_read(channel)         the number, its threads' kind (cs-wa's audienceOf, checked there), the revokes asked (every
--                                      number's — their age is checked whatever the number) with this number's threads among them,
--                                      and this number's waiting messages (20, the oldest first) with their thread
--   cs_wa_thread(channel, phone, since) a customers' number: the customer by the phone (the one he was merged into), the number's
--                                      thread with that phone, and whether a campaign message reached him since `since`
-- A number is a WhatsApp number's row (wa1 … wa99, cs_channels — 0214); any other name is no number (null).

create or replace function public.cs_wa_number_json(p_channel text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind, 'audience', c.audience, 'status', c.status, 'number', c.number, 'since', c.since)
    from public.cs_channels c where p_channel ~ '^wa[1-9][0-9]?$' and c.id = p_channel
$$;
revoke execute on function public.cs_wa_number_json(text) from public, anon, authenticated;
grant execute on function public.cs_wa_number_json(text) to service_role;

create or replace function public.cs_wa_state_read(p_channel text) returns jsonb
  language sql stable security definer set search_path = public as $$
  select case when n.num is null then null else jsonb_build_object('num', n.num, 'state', (
    select jsonb_build_object('status', s.status, 'command', s.command, 'down_since', s.down_since, 'history', s.history,
                              'qr_svg', s.qr_svg, 'phone', s.phone, 'updated_at', s.updated_at)
      from public.cs_wa_state s where s.channel = p_channel)) end
    from (select public.cs_wa_number_json(p_channel) as num) n
$$;
revoke execute on function public.cs_wa_state_read(text) from public, anon, authenticated;
grant execute on function public.cs_wa_state_read(text) to service_role;

-- delivered: sent → delivered; read: sent / delivered → read — our messages (kind «out») and the campaigns' recipients alike
create or replace function public.cs_wa_receipt(p_channel text, p_ids text[], p_status text) returns jsonb
  language plpgsql security definer set search_path = public as $$
declare v_from text[]; v_k jsonb;
begin
  if public.cs_wa_number_json(p_channel) is null then return null; end if;
  v_from := case p_status when 'read' then array['sent', 'delivered'] when 'delivered' then array['sent'] end;
  if v_from is null or p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 100 then return null; end if;
  update public.cs_messages set delivery = p_status where external_id = any (p_ids) and kind = 'out' and delivery = any (v_from);
  with moved as (
    update public.cs_campaign_recipients set status = p_status where wa_id = any (p_ids) and status = any (v_from) returning campaign_id)
  select coalesce(jsonb_agg(distinct campaign_id::text), '[]'::jsonb) into v_k from moved;
  return jsonb_build_object('campaigns', v_k);
end $$;
revoke execute on function public.cs_wa_receipt(text, text[], text) from public, anon, authenticated;
grant execute on function public.cs_wa_receipt(text, text[], text) to service_role;

-- the kind of a number's threads: its own audience, else the bridge's default (SEG_OF in _shared/cs-wa.js: wa2 the makers', any
-- other the customers') — cs-wa reads the same with audienceOf and uses this answer only when the two say the same
create or replace function public.cs_wa_outbox_read(p_channel text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare v_num jsonb; v_aud text;
begin
  v_num := public.cs_wa_number_json(p_channel);
  if v_num is null then return null; end if;
  if v_num->>'kind' = 'meta' then return jsonb_build_object('num', v_num); end if;
  v_aud := case when v_num->>'audience' in ('customers', 'vendors', 'team') then v_num->>'audience'
                when p_channel = 'wa2' then 'vendors' else 'customers' end;
  return (
    with asked as (
      select m.id, m.conversation_id, m.kind, m.external_id, m.created_at, m.revoke_at
        from public.cs_messages m where m.revoke_state = 'queued' and m.kind in ('out', 'auto') order by m.revoke_at limit 200),
    queued as (
      select m.id, m.conversation_id, m.kind, m.text, m.meta, m.created_at, m.claimed_at,
             c.seg, c.customer_id, c.vendor_id, c.member_id, c.external_id as conv_external
        from public.cs_messages m join public.cs_conversations c on c.id = m.conversation_id
       where c.channel = p_channel and c.seg = v_aud and c.status <> 'اتحلت' and m.kind in ('out', 'auto') and m.delivery = 'queued'
       order by m.created_at limit 20)
    select jsonb_build_object('num', v_num, 'aud', v_aud,
      'revokes', coalesce((select jsonb_agg(to_jsonb(a) order by a.revoke_at) from asked a), '[]'::jsonb),
      'rconvs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'seg', c.seg, 'customer_id', c.customer_id, 'vendor_id', c.vendor_id,
                                                               'member_id', c.member_id, 'external_id', c.external_id))
                            from public.cs_conversations c where c.channel = p_channel and c.id in (select conversation_id from asked)), '[]'::jsonb),
      'queued', coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at) from queued q), '[]'::jsonb)));
end $$;
revoke execute on function public.cs_wa_outbox_read(text) from public, anon, authenticated;
grant execute on function public.cs_wa_outbox_read(text) to service_role;

-- a customers' number: the customer by the phone (cs-wa's customerByPhone — the merged one's survivor), the thread of that phone on
-- the number (conversation()'s first look), and whether a campaign message reached him since p_since (campaign-run's answered():
-- sent / delivered / read) — a message in reads those recipients only when there is one
create or replace function public.cs_wa_thread(p_channel text, p_phone text, p_since timestamptz) returns jsonb
  language sql stable security definer set search_path = public as $$
  with cu as (select coalesce(c.merged_into, c.id) as id from public.cs_customers c where c.phone = p_phone),
       th as (select v.id, v.status, v.customer_id, v.handle from public.cs_conversations v where v.channel = p_channel and v.external_id = p_phone)
  select case when public.cs_wa_number_json(p_channel) is null or coalesce(p_phone, '') !~ '^\d{6,15}$' then null else jsonb_build_object(
    'customer', (select id from cu),
    'conv', (select jsonb_build_object('id', th.id, 'status', th.status, 'customer_id', th.customer_id, 'handle', th.handle) from th),
    'hits', exists (select 1 from public.cs_campaign_recipients r where r.customer_id = (select id from cu)
                      and r.status in ('sent', 'delivered', 'read') and r.at >= p_since)) end
$$;
revoke execute on function public.cs_wa_thread(text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.cs_wa_thread(text, text, timestamptz) to service_role;
