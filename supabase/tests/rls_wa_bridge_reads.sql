-- Tests for 0305_wa_bridge_reads (usage plan decision 30, 24 Dec): each call of the WhatsApp bridge reads in one request — the same
-- rows by the same rules as cs-wa's separate reads:
--   * cs_wa_number_json: a WhatsApp number's row (wa1 … wa99 in cs_channels), null for any other name or a number that is gone;
--   * cs_wa_state_read: the number and its state row (none before its first state);
--   * cs_wa_receipt: delivered moves «sent» only, read «sent» / «delivered»; our messages (kind «out») and the campaigns'
--     recipients alike, never a message in; the campaigns moved are named; no number / no status / no ids = null, nothing moves;
--   * cs_wa_outbox_read: the waiting messages of the number's open threads of its kind, oldest first, with their thread; the
--     revokes asked on every number, with this
--     number's threads among them; a number on Meta = its row only (cs_channels.audience is never empty — SEG_OF's default stays
--     beside cs-wa's own for its sake);
--   * cs_wa_thread: the customer by the phone (the one he was merged into), the number's thread with that phone, and whether a
--     campaign message reached him since the time given;
--   * the server's only: a member (authenticated) executes none of them.
-- Depends on 0001 … 0305. One transaction, rolled back; NOTICE 'rls_wa_bridge_reads: ok' only if every case passed. Live-safe:
-- made-up numbers, customers and messages (wa97 / wa98 — numbers the live project does not have).

begin;

insert into public.cs_channels (id, name, kind, audience, status) values
  ('wa97', 'رقم اختبار 97', 'qr', 'customers', 'connected'),
  ('wa98', 'رقم اختبار 98', 'meta', 'customers', 'connected');
insert into public.cs_wa_state (channel, status, phone, updated_at) values ('wa97', 'connected', '201000097097', now());
insert into public.cs_customers (id, phone, name, created_from) values
  ('00000000-0000-4000-8000-000000305c01', '01099305001', 'عميل 305', 'manual'),
  ('00000000-0000-4000-8000-000000305c02', '01099305002', 'عميل اتدمج', 'manual');
update public.cs_customers set merged_into = '00000000-0000-4000-8000-000000305c01' where id = '00000000-0000-4000-8000-000000305c02';
insert into public.cs_conversations (id, seg, platform, channel, customer_id, external_id, status) values
  ('00000000-0000-4000-8000-000000305a01', 'customers', 'whatsapp', 'wa97', '00000000-0000-4000-8000-000000305c01', '01099305001', 'مستنية ردنا'),
  ('00000000-0000-4000-8000-000000305a02', 'customers', 'whatsapp', 'wa97', null, '01099305003', 'اتحلت'),
  ('00000000-0000-4000-8000-000000305a03', 'vendors', 'whatsapp', 'wa97', null, '01099305004', 'مستنية ردنا');
insert into public.cs_messages (id, conversation_id, kind, text, external_id, delivery, created_at) values
  ('00000000-0000-4000-8000-000000305b01', '00000000-0000-4000-8000-000000305a01', 'out', 'رد 1', '305WAOUT0001', 'sent', now() - interval '5 minutes'),
  ('00000000-0000-4000-8000-000000305b02', '00000000-0000-4000-8000-000000305a01', 'out', 'رد 2', '305WAOUT0002', 'delivered', now() - interval '4 minutes'),
  ('00000000-0000-4000-8000-000000305b03', '00000000-0000-4000-8000-000000305a01', 'in', 'سؤال', '305WAIN00003', null, now() - interval '3 minutes'),
  ('00000000-0000-4000-8000-000000305b04', '00000000-0000-4000-8000-000000305a01', 'out', 'مستني 1', null, 'queued', now() - interval '2 minutes'),
  ('00000000-0000-4000-8000-000000305b05', '00000000-0000-4000-8000-000000305a01', 'auto', 'تلقائي', null, 'queued', now() - interval '1 minute'),
  ('00000000-0000-4000-8000-000000305b06', '00000000-0000-4000-8000-000000305a02', 'out', 'في محادثة اتقفلت', null, 'queued', now()),
  ('00000000-0000-4000-8000-000000305b07', '00000000-0000-4000-8000-000000305a03', 'out', 'محادثة مبتكر', null, 'queued', now());
update public.cs_messages set revoke_state = 'queued', revoke_at = now() - interval '30 seconds'
 where id = '00000000-0000-4000-8000-000000305b01';

-- a number's row: WhatsApp numbers only
do $$
begin
  if public.cs_wa_number_json('wa97')->>'kind' is distinct from 'qr' then raise exception 'case a number''s row failed'; end if;
  if public.cs_wa_number_json('wa96') is not null then raise exception 'case a number that is not there is null failed'; end if;
  if public.cs_wa_number_json('fb') is not null or public.cs_wa_number_json(null) is not null then raise exception 'case another name is no number failed'; end if;
end $$;

-- the state: the number and its row, in one answer
do $$
declare r jsonb := public.cs_wa_state_read('wa97');
begin
  if r->'num'->>'id' is distinct from 'wa97' or r->'num'->>'audience' is distinct from 'customers' then raise exception 'case the state names the number failed: %', r; end if;
  if r->'state'->>'status' is distinct from 'connected' or r->'state'->>'phone' is distinct from '201000097097' or (r->'state') ? 'qr_svg' is not true
    then raise exception 'case the state row as cs-wa reads it failed: %', r; end if;
  if public.cs_wa_state_read('wa98')->'state' <> 'null'::jsonb then raise exception 'case a number with no state row yet failed'; end if;
  if public.cs_wa_state_read('wa96') is not null then raise exception 'case no number, no state failed'; end if;
end $$;

-- the receipt: our messages and the campaigns' recipients, by the old rules
do $$
declare r jsonb; k uuid;
begin
  insert into public.cs_campaigns (name, channel, body, status) values ('حملة 305', 'wa97', 'x', 'شغالة') returning id into k;
  insert into public.cs_campaign_recipients (campaign_id, customer_id, phone, status, wa_id, at)
    values (k, '00000000-0000-4000-8000-000000305c01', '01099305001', 'sent', '305WACAMP001', now());
  r := public.cs_wa_receipt('wa97', array['305WAOUT0001', '305WAOUT0002', '305WAIN00003', '305WACAMP001'], 'delivered');
  if (select delivery from public.cs_messages where id = '00000000-0000-4000-8000-000000305b01') is distinct from 'delivered' then raise exception 'case delivered moves a sent message failed'; end if;
  if (select delivery from public.cs_messages where id = '00000000-0000-4000-8000-000000305b02') is distinct from 'delivered' then raise exception 'case delivered leaves a delivered message failed'; end if;
  if (select delivery from public.cs_messages where id = '00000000-0000-4000-8000-000000305b03') is not null then raise exception 'case a message in takes no receipt failed'; end if;
  if (select status from public.cs_campaign_recipients where wa_id = '305WACAMP001') is distinct from 'delivered' then raise exception 'case the recipient moves too failed'; end if;
  if r->'campaigns' <> jsonb_build_array(k::text) then raise exception 'case the campaigns moved are named failed: %', r; end if;
  r := public.cs_wa_receipt('wa97', array['305WAOUT0002', '305WACAMP001'], 'read');
  if (select delivery from public.cs_messages where id = '00000000-0000-4000-8000-000000305b02') is distinct from 'read' then raise exception 'case read moves a delivered message failed'; end if;
  r := public.cs_wa_receipt('wa97', array['305WAOUT0002'], 'delivered');
  if (select delivery from public.cs_messages where id = '00000000-0000-4000-8000-000000305b02') is distinct from 'read' then raise exception 'case a late delivered never moves a read one back failed'; end if;
  if r->'campaigns' <> '[]'::jsonb then raise exception 'case nothing moved names no campaign failed: %', r; end if;
  if public.cs_wa_receipt('wa96', array['305WAOUT0001'], 'read') is not null then raise exception 'case a number that is not there moves nothing failed'; end if;
  if public.cs_wa_receipt('wa97', array['305WAOUT0001'], 'seen') is not null or public.cs_wa_receipt('wa97', array[]::text[], 'read') is not null
    then raise exception 'case another status, or no ids, moves nothing failed'; end if;
  if (select delivery from public.cs_messages where id = '00000000-0000-4000-8000-000000305b01') is distinct from 'delivered' then raise exception 'case a refused receipt moved something failed'; end if;
end $$;

-- the outbox: the number's waiting messages of its own kind of open threads, the revokes asked, a Meta number's row only
do $$
declare r jsonb := public.cs_wa_outbox_read('wa97');
begin
  if r->>'aud' is distinct from 'customers' then raise exception 'case the number''s kind of threads failed: %', r; end if;
  if (select array_agg(q->>'id' order by ord) from jsonb_array_elements(r->'queued') with ordinality as t(q, ord))
     is distinct from array['00000000-0000-4000-8000-000000305b04', '00000000-0000-4000-8000-000000305b05']
    then raise exception 'case the open customers'' threads'' waiting messages, oldest first failed: %', r->'queued'; end if;
  if (r->'queued'->0->>'conv_external') is distinct from '01099305001' or (r->'queued'->0->>'seg') is distinct from 'customers'
     or (r->'queued'->0->>'customer_id') is distinct from '00000000-0000-4000-8000-000000305c01'
    then raise exception 'case each waiting message comes with its thread failed: %', r->'queued'->0; end if;
  if jsonb_array_length(r->'revokes') <> 1 or (r->'revokes'->0->>'id') is distinct from '00000000-0000-4000-8000-000000305b01'
     or (r->'revokes'->0->>'external_id') is distinct from '305WAOUT0001'
    then raise exception 'case the revokes asked failed: %', r->'revokes'; end if;
  if jsonb_array_length(r->'rconvs') <> 1 or (r->'rconvs'->0->>'id') is distinct from '00000000-0000-4000-8000-000000305a01'
    then raise exception 'case the number''s threads among the revokes failed: %', r->'rconvs'; end if;
  if public.cs_wa_outbox_read('wa98') <> jsonb_build_object('num', public.cs_wa_number_json('wa98')) then raise exception 'case a Meta number is its row only failed'; end if;
  if public.cs_wa_outbox_read('wa96') is not null then raise exception 'case no number, no outbox failed'; end if;
  update public.cs_channels set audience = 'vendors' where id = 'wa97';
  r := public.cs_wa_outbox_read('wa97');
  if r->>'aud' is distinct from 'vendors' or jsonb_array_length(r->'queued') <> 1 or (r->'queued'->0->>'id') is distinct from '00000000-0000-4000-8000-000000305b07'
    then raise exception 'case a number turned the makers'' takes the makers'' threads only failed: %', r; end if;
  update public.cs_channels set audience = 'customers' where id = 'wa97';
end $$;

-- a customers' number: the customer, his thread, whether a campaign reached him
do $$
declare r jsonb;
begin
  r := public.cs_wa_thread('wa97', '01099305001', now() - interval '3 days');
  if r->>'customer' is distinct from '00000000-0000-4000-8000-000000305c01' then raise exception 'case the customer by the phone failed: %', r; end if;
  if r->'conv'->>'id' is distinct from '00000000-0000-4000-8000-000000305a01' or r->'conv'->>'status' is distinct from 'مستنية ردنا'
     or r->'conv'->>'customer_id' is distinct from '00000000-0000-4000-8000-000000305c01'
    then raise exception 'case his thread on the number failed: %', r; end if;
  if (r->>'hits')::boolean is not true then raise exception 'case a campaign message reached him failed: %', r; end if;
  if (public.cs_wa_thread('wa97', '01099305001', now() + interval '1 minute')->>'hits')::boolean is not false then raise exception 'case none since the time given failed'; end if;
  r := public.cs_wa_thread('wa97', '01099305002', now() - interval '3 days');
  if r->>'customer' is distinct from '00000000-0000-4000-8000-000000305c01' or r->'conv' <> 'null'::jsonb then raise exception 'case a merged customer is the one he was merged into failed: %', r; end if;
  r := public.cs_wa_thread('wa97', '01099305009', now() - interval '3 days');
  if r->'customer' <> 'null'::jsonb or r->'conv' <> 'null'::jsonb or (r->>'hits')::boolean is not false then raise exception 'case a phone nobody has failed: %', r; end if;
  if public.cs_wa_thread('wa96', '01099305001', now()) is not null or public.cs_wa_thread('wa97', 'lid:123', now()) is not null
    then raise exception 'case no number, or no phone, is no answer failed'; end if;
end $$;

-- the server's only
do $$
declare f text;
begin
  foreach f in array array['public.cs_wa_number_json(text)', 'public.cs_wa_state_read(text)', 'public.cs_wa_receipt(text, text[], text)',
                           'public.cs_wa_outbox_read(text)', 'public.cs_wa_thread(text, text, timestamptz)'] loop
    if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then raise exception 'case % is the server''s only failed', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'case the server executes % failed', f; end if;
  end loop;
end $$;

do $$ begin raise notice 'rls_wa_bridge_reads: ok'; end $$;
rollback;
