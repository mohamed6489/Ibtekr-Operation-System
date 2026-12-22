-- RLS / permission tests for 0285_campaign_safety (docs/superpowers/plans/2026-12-22-campaign-safety.md): a number's third job, the pause
-- of a running campaign, the customers left out (by name, waiting for an order), the last look before each message, the number's pace,
-- the campaign's figures and what the page reads. Depends on 0001 … 0285.
-- One transaction rolled back; prints NOTICE 'rls_campaign_safety: ok' only if every case passed. Live-safe (own rows only; made up).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000285a1', 'cs85-adm.dev@ibtekr.local', '01000285a01'),
  ('00000000-0000-4000-8000-0000000285a2', 'cs85-cs.dev@ibtekr.local', '01000285a02'),
  ('00000000-0000-4000-8000-0000000285a3', 'cs85-ops.dev@ibtekr.local', '01000285a03'),
  ('00000000-0000-4000-8000-0000000285a4', 'cs85-none.dev@ibtekr.local', '01000285a04');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'cs85-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000285a1', 'أدمن الحملات', 'cs85-adm.dev@ibtekr.local', '01000285a01', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000285a2', 'خدمة عملاء', 'cs85-cs.dev@ibtekr.local', '01000285a02', 'cs', 'active', '{"cs.view":"F","cs.manage":"F","settings.view":"N","orders.view":"N"}'),
  ('00000000-0000-4000-8000-0000000285a3', 'عمليات', 'cs85-ops.dev@ibtekr.local', '01000285a03', 'ops', 'active', '{"cs.view":"F","cs.manage":"N","orders.view":"F"}'),
  ('00000000-0000-4000-8000-0000000285a4', 'من غير', 'cs85-none.dev@ibtekr.local', '01000285a04', 'ops', 'active', '{"cs.view":"N","cs.manage":"N"}');

-- the numbers: a customers' one by QR, a makers' one, and one on Meta
insert into public.cs_channels (id, name, audience, kind, status, uses) values
  ('wa85', 'حملات تجربة', 'customers', 'qr', 'connected', 'both'),
  ('wa86', 'مبتكرين تجربة', 'vendors', 'qr', 'connected', 'both');

-- the customers (0–9): 1 plain · 2 waiting for an order · 3 his order delivered · 4 his order completed · 5 blocked · 6 said no ·
-- 7 merged into 1 · 8 an open complaint · 9 waiting under the phone of the one merged into him
insert into public.cs_customers (id, phone, name, consent, blocked_at, merged_into, created_from) values
  ('00000000-0000-4000-8000-0000000285b1', '01085850001', 'عميل 1', true, null, null, 'manual'),
  ('00000000-0000-4000-8000-0000000285b2', '01085850002', 'عميل 2', true, null, null, 'manual'),
  ('00000000-0000-4000-8000-0000000285b3', '01085850003', 'عميل 3', true, null, null, 'manual'),
  ('00000000-0000-4000-8000-0000000285b4', '01085850004', 'عميل 4', true, null, null, 'manual'),
  ('00000000-0000-4000-8000-0000000285b5', '01085850005', 'عميل 5', true, now(), null, 'manual'),
  ('00000000-0000-4000-8000-0000000285b6', '01085850006', 'عميل 6', false, null, null, 'manual'),
  ('00000000-0000-4000-8000-0000000285b8', '01085850008', 'عميل 8', true, null, null, 'manual'),
  ('00000000-0000-4000-8000-0000000285b9', '01085850009', 'عميل 9', true, null, null, 'manual');
insert into public.cs_customers (id, phone, name, consent, merged_into, created_from) values
  ('00000000-0000-4000-8000-0000000285b7', '01085850007', 'عميل 7', true, '00000000-0000-4000-8000-0000000285b9', 'manual');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at) values
  (99985002, '99985002', 'عميل 2', '+20 108 585 0002', 'جاري التنفيذ', 'processing', 500, now() - interval '3 days'),
  (99985003, '99985003', 'عميل 3', '01085850003', 'قيد الشحن', 'processing', 400, now() - interval '9 days'),
  (99985004, '99985004', 'عميل 4', '01085850004', 'مكتمل', 'completed', 300, now() - interval '30 days'),
  (99985007, '99985007', 'عميل 7', '01085850007', 'معلّق', 'on-hold', 200, now() - interval '2 days');
insert into public.order_tracking (order_id, company, stage) values (99985003, 'bosta', 'delivered')
  on conflict do nothing;
update public.order_tracking set stage = 'delivered' where order_id = 99985003;
insert into public.cs_conversations (id, seg, platform, channel, customer_id, external_id, status, tags) values
  ('00000000-0000-4000-8000-0000000285d8', 'customers', 'whatsapp', 'wa85', '00000000-0000-4000-8000-0000000285b8', '01085850008', 'مستنية ردنا', '{شكوى}');
update public.cs_conversations set last_in_at = now() where id = '00000000-0000-4000-8000-0000000285d8';

-- ================================================================ «عنده أوردر لسه ما استلموش»

do $$ declare l uuid[]; begin
  select array_agg(x) into l from public.cs_open_order_customers() x where x::text like '00000000-0000-4000-8000-0000000285b%';
  if not ('00000000-0000-4000-8000-0000000285b2'::uuid = any(l)) then raise exception 'case an open order counts failed'; end if;
  if '00000000-0000-4000-8000-0000000285b3'::uuid = any(l) then raise exception 'case a delivered shipment does not count failed'; end if;
  if '00000000-0000-4000-8000-0000000285b4'::uuid = any(l) then raise exception 'case a completed order does not count failed'; end if;
  if not ('00000000-0000-4000-8000-0000000285b9'::uuid = any(l)) or '00000000-0000-4000-8000-0000000285b7'::uuid = any(l) then raise exception 'case a merged customer counts for the one kept failed'; end if;
end $$;

-- ================================================================ the number's jobs: the admin only, a customers' number only

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000285a2","role":"authenticated"}', true);
do $$ begin
  begin perform public.cs_wa_number_jobs_set('wa85', 'none', true); raise exception 'case a member sets no job failed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000285a1","role":"authenticated"}', true);
do $$ begin
  if (select campaigns from public.cs_channels where id = 'wa85') then raise exception 'case no number does the campaigns by itself failed'; end if;
  begin perform public.cs_wa_number_jobs_set('wa85', 'none', false); raise exception 'case a number is left with a job failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_wa_number_jobs_set('wa86', 'both', true); raise exception 'case a makers'' number takes no campaigns failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_wa_number_jobs_set('messenger', 'both', false); raise exception 'case Messenger is no number failed';
  exception when no_data_found then null; end;
  perform public.cs_wa_number_jobs_set('wa85', 'none', true);
  if (select uses || '|' || campaigns from public.cs_channels where id = 'wa85') <> 'none|true' then raise exception 'case a campaigns-only number failed'; end if;
end $$;
reset role;
do $$ begin
  update public.cs_channels set campaigns = true where id = 'wa86';
  if (select campaigns from public.cs_channels where id = 'wa86') then raise exception 'case the guard drops the campaigns of a makers'' number failed'; end if;
  update public.cs_channels set audience = 'team' where id = 'wa85';
  if (select campaigns from public.cs_channels where id = 'wa85') then raise exception 'case a number turned the team''s lets go of the campaigns failed'; end if;
  update public.cs_channels set audience = 'customers', campaigns = true where id = 'wa85';
  begin update public.cs_channels set uses = 'sometimes' where id = 'wa85'; raise exception 'case a job outside the list failed';
  exception when check_violation then null; end;
end $$;

-- ================================================================ cs (cs.manage F, no settings.view): the campaign, its audience, the pause

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000285a2","role":"authenticated"}', true);
do $$ declare kid uuid; n int; begin
  insert into public.cs_campaigns (name, channel, body, exclude_ids, status) values ('حملة 85', 'wa85', 'أهلا {اسم_العميل}', array['00000000-0000-4000-8000-0000000285b4']::uuid[], 'مسودة') returning id into kid;
  perform set_config('ibtekr.k85', kid::text, true);
  if (select skip_open_orders from public.cs_campaigns where id = kid) is not true then raise exception 'case the open orders are left out by default failed'; end if;
  if (select run_from from public.cs_campaigns where id = kid) is not null then raise exception 'case a draft has not started failed'; end if;
  begin insert into public.cs_campaigns (name, channel) values ('x', 'tiktok'); raise exception 'case a channel with no campaigns failed';
  exception when check_violation then null; end;
  n := public.cs_campaign_schedule(kid, array['00000000-0000-4000-8000-0000000285b1', '00000000-0000-4000-8000-0000000285b2', '00000000-0000-4000-8000-0000000285b3', '00000000-0000-4000-8000-0000000285b4',
    '00000000-0000-4000-8000-0000000285b5', '00000000-0000-4000-8000-0000000285b6', '00000000-0000-4000-8000-0000000285b7', '00000000-0000-4000-8000-0000000285b8', '00000000-0000-4000-8000-0000000285b9']::uuid[], now());
  -- 1, 3 and 8: 2 and 9 wait for an order, 4 is left out by name, 5 blocked, 6 said no, 7 merged
  if n <> 3 then raise exception 'case the audience the server queues failed (%)', n; end if;
  if (select status from public.cs_campaigns where id = kid) <> 'مجدولة' or (select run_from from public.cs_campaigns where id = kid) is null then raise exception 'case it starts counting when scheduled failed'; end if;
  perform error, status from public.cs_campaign_recipients where campaign_id = kid;
  begin perform phone from public.cs_campaign_recipients; raise exception 'case a member never reads a recipient phone failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_campaign_gate(1, true, 7); raise exception 'case the last look is the server''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_campaign_pace('wa85', now()); raise exception 'case the pace is the server''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_campaign_counts(kid); raise exception 'case the counts are the server''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_open_order_customers(); raise exception 'case the waiting customers'' list is the server''s failed';
  exception when insufficient_privilege then null; end;
end $$;
-- a number without the job: refused, in words the page reads
reset role;
update public.cs_channels set campaigns = false where id = 'wa85';
set local role authenticated;
do $$ declare kid uuid; begin
  insert into public.cs_campaigns (name, channel, body) values ('حملة من غير رقم', 'wa85', 'x') returning id into kid;
  begin perform public.cs_campaign_schedule(kid, array['00000000-0000-4000-8000-0000000285b1']::uuid[], now()); raise exception 'case a number without the job failed';
  exception when invalid_parameter_value then if sqlerrm not like '%invalid: channel%' then raise; end if; end;
end $$;
reset role;
update public.cs_channels set campaigns = true where id = 'wa85';

-- the server runs it; why it stopped once is on its figures
do $$ declare kid uuid := current_setting('ibtekr.k85')::uuid; begin
  update public.cs_campaigns set status = 'شغالة', stats = '{"sent": 1, "stopped": "streak"}', run_from = now() - interval '2 days' where id = kid;
end $$;
set local role authenticated;
do $$ declare kid uuid := current_setting('ibtekr.k85')::uuid; f timestamptz; begin
  -- what it says and to whom is not edited while it runs …
  begin update public.cs_campaigns set body = 'تاني' where id = kid; raise exception 'case a running campaign''s words failed';
  exception when insufficient_privilege then null; end;
  begin update public.cs_campaigns set exclude_ids = '{}' where id = kid; raise exception 'case a running campaign''s left-out list failed';
  exception when insufficient_privilege then null; end;
  begin update public.cs_campaigns set status = 'خلصت' where id = kid; raise exception 'case a member finishes a campaign failed';
  exception when insufficient_privilege then null; end;
  -- … but it is stopped at any time: the pause alone, whatever else the page sent with it
  update public.cs_campaigns set status = 'متوقفة', body = 'تاني', cap_per_day = 5000, stats = '{"sent": 99}' where id = kid;
  if (select status || '|' || body || '|' || (stats ->> 'sent') from public.cs_campaigns where id = kid) <> 'متوقفة|أهلا {اسم_العميل}|1' then raise exception 'case a running campaign is paused failed'; end if;
  select run_from into f from public.cs_campaigns where id = kid;
  begin update public.cs_campaigns set run_from = now() - interval '9 days' where id = kid; exception when insufficient_privilege then null; end;
  if (select run_from from public.cs_campaigns where id = kid) is distinct from f then raise exception 'case run_from is the server''s failed'; end if;
  -- it starts again: counted from now, and why it had stopped is over
  update public.cs_campaigns set status = 'مجدولة' where id = kid;
  if (select run_from from public.cs_campaigns where id = kid) < now() - interval '1 minute' or (select stats ? 'stopped' from public.cs_campaigns where id = kid) or (select stats ->> 'sent' from public.cs_campaigns where id = kid) <> '1' then
    raise exception 'case a campaign started again failed'; end if;
end $$;
reset role;

-- ================================================================ the server: the last look, the pace, the figures

set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ declare kid uuid := current_setting('ibtekr.k85')::uuid; k2 uuid; rid bigint; r8 bigint; r3 bigint; p jsonb; c jsonb; day0 timestamptz := now() - interval '6 hours'; begin
  select id into rid from public.cs_campaign_recipients where campaign_id = kid and customer_id = '00000000-0000-4000-8000-0000000285b1';
  select id into r3 from public.cs_campaign_recipients where campaign_id = kid and customer_id = '00000000-0000-4000-8000-0000000285b3';
  select id into r8 from public.cs_campaign_recipients where campaign_id = kid and customer_id = '00000000-0000-4000-8000-0000000285b8';
  if public.cs_campaign_gate(rid, true, 7) is not null then raise exception 'case nothing holds the message failed'; end if;
  if public.cs_campaign_gate(0, true, 7) <> 'gone' then raise exception 'case no recipient failed'; end if;
  if public.cs_campaign_gate(r8, true, 7) <> 'complaint' or public.cs_campaign_gate(r8, false, 7) is not null then raise exception 'case an open complaint failed'; end if;
  -- an order since the campaign was scheduled
  insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at) values (99985001, '99985001', 'عميل 1', '01085850001', 'جاري التنفيذ', 'processing', 700, now());
  if public.cs_campaign_gate(rid, true, 7) <> 'open_order' then raise exception 'case an order made since failed'; end if;
  update public.cs_campaigns set skip_open_orders = false where id = kid;
  if public.cs_campaign_gate(rid, true, 7) is not null then raise exception 'case the open orders are not asked about failed'; end if;
  update public.cs_campaigns set exclude_ids = array['00000000-0000-4000-8000-0000000285b1']::uuid[] where id = kid;
  if public.cs_campaign_gate(rid, true, 7) <> 'excluded' then raise exception 'case left out by name failed'; end if;
  update public.cs_campaigns set exclude_ids = '{}' where id = kid;
  update public.cs_customers set blocked_at = now() where id = '00000000-0000-4000-8000-0000000285b1';
  if public.cs_campaign_gate(rid, true, 7) <> 'blocked' then raise exception 'case blocked since failed'; end if;
  update public.cs_customers set blocked_at = null, consent = false where id = '00000000-0000-4000-8000-0000000285b1';
  if public.cs_campaign_gate(rid, true, 7) <> 'opted_out' then raise exception 'case said no since failed'; end if;
  update public.cs_customers set consent = true where id = '00000000-0000-4000-8000-0000000285b1';
  -- another campaign of the week, and its days turned off
  insert into public.cs_campaigns (name, channel, status) values ('حملة قبلها', 'wa85', 'خلصت') returning id into k2;
  insert into public.cs_campaign_recipients (campaign_id, customer_id, phone, status, at) values (k2, '00000000-0000-4000-8000-0000000285b1', '01085850001', 'read', now() - interval '3 days');
  if public.cs_campaign_gate(rid, true, 7) <> 'recent' or public.cs_campaign_gate(rid, true, 2) is not null or public.cs_campaign_gate(rid, true, 0) is not null then raise exception 'case a campaign of the last days failed'; end if;
  insert into public.cs_campaign_recipients (campaign_id, customer_id, phone, status, error, at) values (k2, '00000000-0000-4000-8000-0000000285b3', '01085850003', 'failed', 'not_on_whatsapp', now() - interval '20 days');
  if public.cs_campaign_gate(r3, true, 7) <> 'no_whatsapp' then raise exception 'case a number not on WhatsApp failed'; end if;

  -- the pace: what went out on the number, whatever the campaign; a number looked up only moves the gap
  delete from public.cs_campaign_recipients where campaign_id = k2;
  insert into public.cs_campaign_recipients (campaign_id, customer_id, status, error, at) values
    (k2, null, 'sent', null, now() - interval '20 hours'), (k2, null, 'read', null, now() - interval '3 hours'), (k2, null, 'sent', null, now() - interval '50 minutes'),
    (k2, null, 'failed', 'send_failed', now() - interval '30 minutes'), (k2, null, 'failed', 'no_phone', now() - interval '5 minutes'), (k2, null, 'failed', 'not_on_whatsapp', now() - interval '2 minutes'), (k2, null, 'skipped', 'open_order', now());
  p := public.cs_campaign_pace('wa85', day0);
  if (p ->> 'day')::int <> 3 or (p ->> 'hour')::int <> 2 then raise exception 'case the number''s counts failed (%)', p; end if;
  if (p ->> 'last_bad')::boolean or (p ->> 'last_at')::timestamptz < now() - interval '3 minutes' then raise exception 'case the last one is the number looked up failed (%)', p; end if;
  if (p ->> 'sent_at')::timestamptz not between now() - interval '31 minutes' and now() - interval '29 minutes' then raise exception 'case a rest is counted from the last message failed (%)', p; end if;
  if (p -> 'by' ->> k2::text)::int <> 3 or p -> 'by' ? kid::text then raise exception 'case each campaign''s count failed (%)', p; end if;
  if (p ->> 'claimed_at') is not null then raise exception 'case nothing in flight failed (%)', p; end if;
  update public.cs_campaign_recipients set claimed_at = now() where id = rid;
  if (public.cs_campaign_pace('wa85', day0) ->> 'claimed_at') is null then raise exception 'case a send in flight failed'; end if;

  -- the figures over every row — more than the 1,000 the API hands at once — and what the automatic stop counts since it last started
  delete from public.cs_campaign_recipients where campaign_id = k2;
  insert into public.cs_campaign_recipients (campaign_id, customer_id, status, at) select k2, null, 'delivered', now() - interval '1 day' - make_interval(secs => g) from generate_series(1, 1500) g;
  insert into public.cs_campaign_recipients (campaign_id, customer_id, status) select k2, null, 'queued' from generate_series(1, 40) g;
  insert into public.cs_campaign_recipients (campaign_id, customer_id, status, error, at) values
    (k2, null, 'replied', 'stop', now() - interval '40 minutes'), (k2, null, 'sent', null, now() - interval '30 minutes'), (k2, null, 'failed', 'not_on_whatsapp', now() - interval '25 minutes'), (k2, null, 'failed', 'send_failed', now() - interval '20 minutes'),
    (k2, null, 'failed', 'uncertain', now() - interval '15 minutes'), (k2, null, 'failed', 'send_failed', now() - interval '10 minutes'), (k2, null, 'failed', 'send_failed', now() - interval '5 minutes'), (k2, null, 'failed', 'not_on_whatsapp', now());
  update public.cs_campaigns set run_from = now() - interval '1 hour' where id = k2;
  c := public.cs_campaign_counts(k2);
  if (c -> 'by' ->> 'delivered')::int <> 1500 or (c -> 'by' ->> 'queued')::int <> 40 or (c ->> 'stops')::int <> 1 then raise exception 'case the figures over every row failed (%)', c; end if;
  if (c -> 'run' ->> 'tried')::int <> 6 or (c -> 'run' ->> 'refused')::int <> 3 or (c -> 'run' ->> 'stops')::int <> 1 or (c -> 'run' ->> 'streak')::int <> 2 then raise exception 'case the stop''s counts failed (%)', c; end if;
  if (c -> 'run' ->> 'misses')::int <> 1 then raise exception 'case the numbers in a row that are not on WhatsApp failed (%)', c; end if; -- the one 25 minutes ago had messages after it
end $$;
reset role;

-- ================================================================ what the page reads

update public.settings set data = jsonb_set(coalesce(data, '{}'::jsonb), '{live}', '{"wa": true, "campaigns": true}') where section = 'cs';
insert into public.settings (section, data) values ('cs', '{"live": {"wa": true, "campaigns": true}}') on conflict (section) do nothing;
insert into public.settings (section, data) values ('campaign_safety', '{"perHour": 30}') on conflict (section) do update set data = excluded.data;
-- a campaign's receiver who ordered two days after it, one past the week and one cancelled
do $$ declare kid uuid := current_setting('ibtekr.k85')::uuid; begin
  update public.cs_campaign_recipients set status = 'read', at = now() - interval '10 days' where campaign_id = kid and customer_id = '00000000-0000-4000-8000-0000000285b8';
  insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at) values
    (99985008, '99985008', 'عميل 8', '01085850008', 'مكتمل', 'completed', 900, now() - interval '8 days'),
    (99985009, '99985009', 'عميل 8', '01085850008', 'مكتمل', 'completed', 100, now() - interval '1 day'),
    (99985010, '99985010', 'عميل 8', '01085850008', 'ملغي', 'cancelled', 50, now() - interval '7 days');
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000285a2","role":"authenticated"}', true);
do $$ declare i jsonb; begin
  if exists (select 1 from public.settings where section = 'cs') then raise exception 'case (the member reads no settings) failed'; end if;
  i := public.cs_campaign_info();
  if (i ->> 'live')::boolean is not true or (i -> 'safety' ->> 'perHour')::int <> 30 then raise exception 'case cs is told whether the sending is on failed'; end if;
  if not (i -> 'open' @> '["00000000-0000-4000-8000-0000000285b2"]') or not (i -> 'wrote' @> '["00000000-0000-4000-8000-0000000285b8"]') or i -> 'wrote' @> '["00000000-0000-4000-8000-0000000285b1"]' then raise exception 'case who waits and who wrote failed'; end if;
  if not (i -> 'recent' ? '00000000-0000-4000-8000-0000000285b8') or not (i -> 'pace' ? 'wa85') or i -> 'pace' ? 'wa86' then raise exception 'case the recent and the pace failed'; end if;
  if i ? 'orders' then raise exception 'case no orders without orders.view failed'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000285a3","role":"authenticated"}', true);
do $$ declare i jsonb; kid uuid := current_setting('ibtekr.k85')::uuid; begin
  i := public.cs_campaign_info();
  if i ? 'open' or i ? 'recent' or i ? 'wrote' then raise exception 'case the customers'' lists need cs.manage failed'; end if;
  if (i -> 'orders' -> kid::text) <> '[1, 900]'::jsonb and (i -> 'orders' -> kid::text) <> '[1, 900.00]'::jsonb then raise exception 'case the orders of the seven days failed (%)', i -> 'orders'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000285a4","role":"authenticated"}', true);
do $$ begin
  begin perform public.cs_campaign_info(); raise exception 'case no cs.view failed';
  exception when insufficient_privilege then null; end;
end $$;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  begin perform public.cs_campaign_info(); raise exception 'case anon reads nothing failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_wa_number_jobs_set('wa85', 'both', true); raise exception 'case anon sets no job failed';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_campaign_safety: ok'; end $$;
rollback;
