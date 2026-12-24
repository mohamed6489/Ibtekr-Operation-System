-- Tests for 0302_ar_brain (Safwat 24 Dec — Claude answers what the customers' auto-reply did not understand, a dollar a day at most;
-- docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 21–33). Depends on 0001_identity … 0302. Runs in one transaction and rolls back;
-- prints NOTICE 'rls_ar_brain: ok' only if every case passed. Live-safe: its made-up members and rows are rolled back.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000301a01', 'arb-adm.dev@ibtekr.local', '01000301a01'),
  ('00000000-0000-4000-8000-000000301a02', 'arb-cs.dev@ibtekr.local', '01000301a02'),
  ('00000000-0000-4000-8000-000000301a03', 'arb-ops.dev@ibtekr.local', '01000301a03'),
  ('00000000-0000-4000-8000-000000301a04', 'arb-acc.dev@ibtekr.local', '01000301a04'),
  ('00000000-0000-4000-8000-000000301a05', 'arb-view.dev@ibtekr.local', '01000301a05');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'arb-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000301a01', 'أدمن', 'arb-adm.dev@ibtekr.local', '01000301a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000301a02', 'خدمة عملاء', 'arb-cs.dev@ibtekr.local', '01000301a02', 'cs', 'active'),
  ('00000000-0000-4000-8000-000000301a03', 'عمليات', 'arb-ops.dev@ibtekr.local', '01000301a03', 'ops', 'active'),
  ('00000000-0000-4000-8000-000000301a04', 'حسابات', 'arb-acc.dev@ibtekr.local', '01000301a04', 'accounts', 'active'),
  ('00000000-0000-4000-8000-000000301a05', 'جزئي', 'arb-view.dev@ibtekr.local', '01000301a05', 'cs', 'active');
update public.profiles set custom_perms = '{"cs.view":"P","cs.reply":"N","cs.manage":"N"}' where id = '00000000-0000-4000-8000-000000301a05'; -- his own conversations only

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;
create or replace function pg_temp.as_server() returns void language plpgsql as $$
begin
  reset role; set local role service_role; perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
end $$;

-- today's rows of the live database stay out of the sums (rolled back with the rest)
update public.ai_runs set created_at = created_at - interval '2 days' where action = 'autoreply' and created_at >= public.cairo_today();
update public.ai_phrases set created_at = created_at - interval '2 days' where by_ai and created_at >= public.cairo_today();
update public.ar_items set created_at = created_at - interval '2 days' where spec ->> 'by' = 'claude' and created_at >= public.cairo_today();
insert into public.ar_items (id, aud, kind, name, spec, active) values
  ('00000000-0000-4000-8000-000000301b01', 'customers', 'reply', 'رد أول', '{"keys":["كلمه رد اول"],"keysEn":[],"text":"نص أول"}', true),
  ('00000000-0000-4000-8000-000000301b02', 'customers', 'reply', 'رد تاني', '{"keys":["كلمه رد تاني"],"keysEn":[],"text":"نص تاني"}', true),
  ('00000000-0000-4000-8000-000000301b03', 'makers', 'reply', 'رد مبتكر', '{"keys":["كلمه مبتكر"],"keysEn":[],"text":"نص"}', true);

-- the day's money: booked before the call, never past the cap — the answer's real cost takes the reserve's place
select pg_temp.as_server();
do $$
declare r jsonb; r2 jsonb; v numeric;
begin
  if public.ar_brain_spent() <> 0 then raise exception 'case nothing spent failed: %', public.ar_brain_spent(); end if;
  r := public.ar_brain_start('{"source":"chat","model":"claude-opus-5-5","label":"x","action":"write"}', 0.4, null, 0.2);
  if r ->> 'result' <> 'ok' then raise exception 'case booked failed: %', r; end if;
  if not exists (select 1 from public.ai_runs where id = (r ->> 'id')::bigint and action = 'autoreply' and status = 'pending' and cost_usd = 0.2 and created_by is null) then raise exception 'case the row (its action is the server''s own word) failed'; end if;
  r2 := public.ar_brain_start('{"source":"chat"}', 0.4, null, 0.2); if r2 ->> 'result' <> 'ok' then raise exception 'case the cap itself is allowed failed'; end if;
  if public.ar_brain_start('{"source":"chat"}', 0.4, null, 0.2) ->> 'result' <> 'day' then raise exception 'case past the day not refused'; end if;
  if (select count(*) from public.ai_runs where action = 'autoreply' and created_at >= public.cairo_today()) <> 2 then raise exception 'case a refusal wrote a row'; end if;
  update public.ai_runs set status = 'ok', cost_usd = 0.05 where id = (r ->> 'id')::bigint;
  if public.ar_brain_spent() <> 0.25 then raise exception 'case the real cost failed: %', public.ar_brain_spent(); end if;
  if public.ar_brain_start('{"source":"chat"}', 0, null, 0.01) ->> 'result' <> 'day' then raise exception 'case no money not refused'; end if;
  if public.ar_brain_start('{"source":"chat"}', null, null, 0.01) ->> 'result' <> 'day' then raise exception 'case no cap = nothing failed'; end if;
  -- the month's cap still stands over it
  select public.ai_month_cost() into v; if public.ar_brain_start('{"source":"chat"}', 5, v, 0.1) ->> 'result' <> 'cap' then raise exception 'case the month''s cap failed'; end if;
  -- yesterday's money is yesterday's
  update public.ai_runs set created_at = public.cairo_today() - interval '1 minute' where action = 'autoreply' and created_at >= public.cairo_today(); if public.ar_brain_spent() <> 0 then raise exception 'case a new day failed'; end if;
end $$;

-- the phrases: learned at once for a live reply of the customers, never twice, never for a reply that is gone
do $$
declare v text; v_n int; b1 uuid := '00000000-0000-4000-8000-000000301b01'; b2 uuid := '00000000-0000-4000-8000-000000301b02';
begin
  v := public.ar_phrase_learn('بتغلفوا هدايا', b1); if v <> 'learned' then raise exception 'case learn failed: %', v; end if;
  select count(*) into v_n from public.ai_phrases where aud = 'customers' and phrase = 'بتغلفوا هدايا' and meaning = b1::text and status = 'learned' and by_ai and decided_at is null; if v_n <> 1 then raise exception 'case the row failed'; end if;
  if public.ar_phrase_learn('كلمه', b1) <> 'skipped' or public.ar_phrase_learn('ابعت a@b.com', b1) <> 'skipped' or public.ar_phrase_learn(null, b1) <> 'skipped' then raise exception 'case one word / an e-mail kept'; end if;
  if public.ar_phrase_learn('كلام للمبتكر', '00000000-0000-4000-8000-000000301b03') <> 'skipped' then raise exception 'case a maker''s reply taken'; end if;
  -- another reply for the same words: what was learned stays, until its reply is switched off
  v := public.ar_phrase_learn('بتغلفوا هدايا', b2); -- (a statement of its own: a query never sees what a function in it wrote)
  if v <> 'learned' or (select meaning from public.ai_phrases where phrase = 'بتغلفوا هدايا' and aud = 'customers') <> b1::text then raise exception 'case it changed its mind'; end if;
  update public.ar_items set active = false where id = b1;
  v := public.ar_phrase_learn('بتغلفوا هدايا', b2);
  if v <> 'learned' or (select meaning from public.ai_phrases where phrase = 'بتغلفوا هدايا' and aud = 'customers') <> b2::text then raise exception 'case the reply gone failed: %', v; end if;
  update public.ar_items set active = true where id = b1;
  -- one customer had picked it and it waited for a second: this settles it, with its row in «السيستم اتعلّم»
  insert into public.ai_phrases (aud, phrase, meaning, status) values ('customers', 'مستنيه تاني', b1::text, 'review');
  insert into public.ar_learned (aud, message, how, suggestion) values ('customers', 'مستنيه تاني', 'pick', '{"t":"kw"}');
  v := public.ar_phrase_learn('مستنيه تاني', b1);
  if v <> 'learned' or not exists (select 1 from public.ar_learned where message = 'مستنيه تاني' and status = 'added') then raise exception 'case the waiting pick failed: %', v; end if;
  -- forty a day
  insert into public.ai_phrases (aud, phrase, meaning, by_ai) select 'customers', 'جمله ' || translate(i::text, '0123456789', 'ابتثجحخدذر'), b1::text, true from generate_series(1, 45) i;
  if public.ar_phrase_learn('جمله جديده خالص', b1) <> 'full' then raise exception 'case forty a day failed'; end if;
end $$;

-- the replies: ours with its sign, at most so many a day, the same words once
do $$
declare v1 uuid; v2 uuid; v_msg text; s jsonb := '{"by":"claude","keys":["بيستحمل البلكونه","بره في الجنينه","كلمه"],"keysEn":["for the balcony"],"text":"رد من كلامنا"}';
begin
  v1 := public.ar_reply_learn('استخدام خارجي', s, 2); if v1 is null or not exists (select 1 from public.ar_items where id = v1 and aud = 'customers' and kind = 'reply' and active and created_by is null) then raise exception 'case add failed'; end if;
  if public.ar_reply_learn('نفس الرد', s, 2) <> v1 then raise exception 'case the same text twice failed'; end if;
  v2 := public.ar_reply_learn('رد تالت', s || '{"text":"كلام تاني خالص"}', 2); if v2 is null then raise exception 'case second failed'; end if;
  if public.ar_reply_learn('رد رابع', s || '{"text":"كلام رابع"}', 2) is not null then raise exception 'case past the day''s replies'; end if;
  -- a word somebody took off never comes back on a new reply, and a reply with none left is not added
  insert into public.ai_phrases (aud, phrase, meaning, status, picks) values ('customers', 'كلمه اتشالت', null, 'dismissed', 0), ('customers', 'taken off', null, 'dismissed', 0);
  if public.ar_reply_learn('كله اتشال', s || '{"text":"كلام خامس","keys":["كلمة اتشالت"],"keysEn":["Taken off"]}', 9) is not null then raise exception 'case only taken off words'; end if;
  v2 := public.ar_reply_learn('نصه اتشال', s || '{"text":"كلام سادس","keys":["جمله تالته","كلمة اتشالت","جمله رابعه"],"keysEn":["taken off","one more"]}', 9);
  if (select spec -> 'keys' || (spec -> 'keysEn') from public.ar_items where id = v2) is distinct from '["جمله تالته","جمله رابعه","one more"]'::jsonb then raise exception 'case the taken off words stay out: %', (select spec from public.ar_items where id = v2); end if;
  begin perform public.ar_reply_learn('من غير علامة', s - 'by', 9); raise exception 'case no sign not refused'; exception when sqlstate '22023' then v_msg := sqlerrm; end;
end $$;

-- the members: who sees the replies reads the learned phrases (never whose they were), who runs them decides
select pg_temp.as_member('00000000-0000-4000-8000-000000301a02');
do $$
declare v_n int; v_id bigint; v_msg text;
begin
  select count(*) into v_n from public.ai_phrases where aud = 'customers' and phrase = 'بتغلفوا هدايا'; if v_n <> 1 then raise exception 'case cs reads failed'; end if;
  begin perform seen_by from public.ai_phrases limit 1; raise exception 'case seen_by is open'; exception when insufficient_privilege then v_msg := sqlerrm; end;
  begin perform public.ar_phrase_learn('كلام من عضو', '00000000-0000-4000-8000-000000301b01'); raise exception 'case a member teaches as the server'; exception when insufficient_privilege then v_msg := sqlerrm; end;
  begin perform public.ar_reply_learn('x', '{}', 5); raise exception 'case a member adds as the server'; exception when insufficient_privilege then v_msg := sqlerrm; end;
  begin perform public.ar_brain_start('{}', 5, null, 0); raise exception 'case a member books money'; exception when insufficient_privilege then v_msg := sqlerrm; end;
  begin insert into public.ai_phrases (aud, phrase) values ('customers', 'كتابه مباشره'); raise exception 'case a member writes the table'; exception when insufficient_privilege then v_msg := sqlerrm; end;
  select id into v_id from public.ai_phrases where aud = 'customers' and phrase = 'بتغلفوا هدايا';
  perform public.ar_phrase_decide(v_id, true);
  select count(*) into v_n from public.ai_phrases where id = v_id and status = 'learned' and decided_by = auth.uid() and decided_at is not null; if v_n <> 1 then raise exception 'case «تمام» failed'; end if;
  perform public.ar_phrase_decide(v_id, false);
  select count(*) into v_n from public.ai_phrases where id = v_id and status = 'dismissed'; if v_n <> 1 then raise exception 'case «شيل» failed'; end if;
  begin perform public.ar_phrase_decide(-1, true); raise exception 'case unknown not refused'; exception when sqlstate 'P0002' then v_msg := sqlerrm; end;
  -- deleting a reply Claude added takes its words off (one word alone is no phrase)
  delete from public.ar_items where spec ->> 'by' = 'claude' and name = 'استخدام خارجي';
  select count(*) into v_n from public.ai_phrases where aud = 'customers' and status = 'dismissed' and by_ai and phrase in ('بيستحمل البلكونه', 'بره في الجنينه', 'for the balcony', 'كلمه'); if v_n <> 3 then raise exception 'case the deleted reply''s words: %', v_n; end if;
  -- what the day cost is the admin's to see: a member sums his own rows only
  if public.ar_brain_spent() <> 0 then raise exception 'case a member sees the money'; end if;
end $$;
select pg_temp.as_member('00000000-0000-4000-8000-000000301a03');
do $$
declare v_id bigint; v_msg text;
begin
  select id into v_id from public.ai_phrases where aud = 'customers' and phrase = 'مستنيه تاني'; if v_id is null then raise exception 'case ops reads failed'; end if;
  begin perform public.ar_phrase_decide(v_id, false); raise exception 'case ops decides not refused'; exception when sqlstate '42501' then v_msg := sqlerrm; end;
end $$;
-- who sees his own conversations only reads the learned ones (the trial needs them) — not what is waiting or was taken off
select pg_temp.as_member('00000000-0000-4000-8000-000000301a05');
do $$ begin
  if not exists (select 1 from public.ai_phrases where aud = 'customers' and phrase = 'مستنيه تاني' and status = 'learned') then raise exception 'case a partial member reads the learned ones failed'; end if;
  if exists (select 1 from public.ai_phrases where status <> 'learned') then raise exception 'case a partial member reads the ones waiting or taken off'; end if;
end $$;
select pg_temp.as_member('00000000-0000-4000-8000-000000301a04');
do $$ begin if (select count(*) from public.ai_phrases) <> 0 then raise exception 'case no customer service, no phrases failed'; end if; end $$;

-- taken off = never learned again
select pg_temp.as_server();
do $$ begin
  if public.ar_phrase_learn('بتغلفوا هدايا', '00000000-0000-4000-8000-000000301b01') <> 'dismissed' then raise exception 'case dismissed learned again'; end if;
end $$;

-- cs-auto's tick is called for the team's own answers only when it is on for the customers, there is money, and an answer is ten minutes old
reset role;
do $$
declare v_c uuid := gen_random_uuid(); v_cu uuid := gen_random_uuid();
begin
  update public.ar_learned set status = 'dismissed' where status = 'pending';
  delete from public.settings where section = 'ar'; insert into public.settings (section, data) values ('ar', '{"live":false,"liveFor":["customers"],"unk":{"ext":true,"day":1}}');
  insert into public.cs_customers (id, name, created_from) values (v_cu, 'عميل تجربة', 'channel');
  insert into public.cs_conversations (id, seg, platform, channel, customer_id, status) values (v_c, 'customers', 'whatsapp', 'wa1', v_cu, 'مستنية العميل');
  insert into public.ar_learned (aud, message, how, conversation_id, created_at) values ('customers', 'سؤال محدش فهمه', 'human', v_c, now() - interval '1 hour');
  if public.ar_brain_due() then raise exception 'case nobody answered yet'; end if;
  insert into public.cs_messages (conversation_id, kind, text, created_at) values (v_c, 'out', 'رد الفريق', now() - interval '5 minutes');
  if public.ar_brain_due() then raise exception 'case five minutes old'; end if;
  update public.cs_messages set created_at = now() - interval '20 minutes' where conversation_id = v_c and kind = 'out';
  if not public.ar_brain_due() or not public.cs_auto_due() then raise exception 'case due failed'; end if;
  update public.ar_learned set suggestion = '{"about":"التركيب"}' where conversation_id = v_c; if not public.ar_brain_due() then raise exception 'case what he asks about is no answer yet'; end if;
  update public.settings set data = jsonb_set(data, '{unk,ext}', 'false') where section = 'ar'; if public.ar_brain_due() then raise exception 'case the switch off'; end if;
  update public.settings set data = '{"live":false,"liveFor":["makers"],"unk":{"ext":true}}' where section = 'ar'; if public.ar_brain_due() then raise exception 'case not on for the customers'; end if;
  update public.settings set data = '{"live":true,"unk":{"ext":true}}' where section = 'ar'; if not public.ar_brain_due() then raise exception 'case on for everybody, a dollar by default'; end if;
  insert into public.ai_runs (action, source, status, cost_usd) values ('autoreply', 'chat', 'ok', 0.5); if public.ar_brain_due() then raise exception 'case half the day''s money is the customers'''; end if;
  delete from public.ai_runs where action = 'autoreply'; update public.ar_learned set suggestion = '{"t":"none"}' where conversation_id = v_c; if public.ar_brain_due() then raise exception 'case read once'; end if;
end $$;

-- the words of «قد إيه» and «إمتى» (decision 32): on the reply they mean, the ones that misled off it, room left for the team's own — and run again nothing changes
do $$
declare t jsonb := (select spec -> 'keys' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000080'); c jsonb := (select spec -> 'keys' from public.ar_items where id = 'a2960000-0000-4000-8000-000000000001'); w text;
begin
  if not t ?& array['في قد ايه', 'بتوصلوا امتي', 'كام اسبوع', 'لو طلبت النهارده هيوصل'] or t ?| array['لو طلبت النهارده', 'لو عملت اوردر'] or not c ? 'بتوصلوا بكام' then raise exception 'case the delivery words'; end if;
  -- … and the ones a second set missed (decision 33), 0298's replies too
  if not (select spec -> 'keys' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000021') ? 'مش بتنور' or not (select spec -> 'keysEn' from public.ar_items where id = 'a2980000-0000-4000-8000-000000000003') ? 'can i sell'
    or (select spec -> 'keys' from public.ar_items where id = 'a2960000-0000-4000-8000-000000000004') ? 'الضمان' then raise exception 'case the other words'; end if;
  select string_agg(name, ' · ') into w from public.ar_items i where aud = 'customers' and (jsonb_array_length(spec -> 'keys') > 56 or jsonb_array_length(coalesce(spec -> 'keysEn', '[]')) > 56 or not public.ar_spec_ok(kind, spec)
    or (select count(*) from jsonb_array_elements(spec -> 'keys')) <> (select count(distinct x) from jsonb_array_elements(spec -> 'keys') x));
  if w is not null then raise exception 'case the lists: %', w; end if;
end $$;
update public.ar_items set spec = jsonb_set(spec, '{keys}', (spec -> 'keys') || '["كلمه من الفريق"]') where id = 'a2230000-0000-4000-8000-000000000080';
create temp table words_before as select id, spec from public.ar_items;
\ir ../migrations/0302_ar_brain.sql
do $$ begin
  if exists (select 1 from public.ar_items a join words_before b using (id) where a.spec is distinct from b.spec) then raise exception 'case run again'; end if;
end $$;

do $$ begin raise notice 'rls_ar_brain: ok'; end $$;
rollback;
