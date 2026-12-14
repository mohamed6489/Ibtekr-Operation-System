-- Tests for 0260_ai_phrases (Safwat 15 Dec — the words the assistants learn; docs/superpowers/plans/2026-12-15-assistants-consent-learning.md
-- decisions 3–5). Depends on 0001_identity … 0260. Runs in one transaction and rolls back; prints NOTICE 'rls_ai_phrases: ok' only if every
-- case passed. Live-safe: its made-up members and rows are rolled back.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000260a01', 'aip-adm.dev@ibtekr.local', '01000260a01'),
  ('00000000-0000-4000-8000-000000260a02', 'aip-one.dev@ibtekr.local', '01000260a02'),
  ('00000000-0000-4000-8000-000000260a03', 'aip-two.dev@ibtekr.local', '01000260a03');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'aip-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000260a01', 'أدمن الكلام', 'aip-adm.dev@ibtekr.local', '01000260a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000260a02', 'عضو واحد', 'aip-one.dev@ibtekr.local', '01000260a02', 'cs', 'active'),
  ('00000000-0000-4000-8000-000000260a03', 'عضو تاني', 'aip-two.dev@ibtekr.local', '01000260a03', 'ops', 'active');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- the phrase is kept folded and without digits
do $$ begin
  if public.ai_phrase_norm('  فلوس  الصنايعيّة 0100 ') <> 'فلوس الصنايعيه' then raise exception 'case norm failed: %', public.ai_phrase_norm('  فلوس  الصنايعيّة 0100 '); end if;
  if public.ai_phrase_norm('ابعت لـ ali@x.com') is not null then raise exception 'case email kept'; end if;
  if public.ai_phrase_norm('شوف https://x.com') is not null then raise exception 'case link kept'; end if;
  if public.ai_phrase_norm('واحد اتنين تلاته اربعه خمسه سته') is not null then raise exception 'case long kept'; end if;
  if not public.ai_meaning_ok('افتح حسابات المبتكرين') or public.ai_meaning_ok('امسح كل حاجة') then raise exception 'case meaning list failed'; end if;
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-000000260a02');
do $$
declare v text; v_msg text; v_n int;
begin
  -- a member teaches: learned at once (the phrase without its digits)
  v := public.ai_phrase_teach('فلوس الصنايعية 2', 'افتح حسابات المبتكرين');
  if v <> 'learned' then raise exception 'case teach learned failed: %', v; end if;
  -- the same meaning again: still learned, one more pick
  v := public.ai_phrase_teach('فلوس الصنايعيه', 'افتح حسابات المبتكرين');
  if v <> 'learned' then raise exception 'case teach again failed: %', v; end if;
  -- a meaning outside the system's list is refused
  begin perform public.ai_phrase_teach('امسح', 'امسح كل حاجة'); raise exception 'case bad meaning not refused';
  exception when sqlstate '22023' then v_msg := sqlerrm; end;
  -- a member reads the learned words (no rows of the table itself)
  if jsonb_array_length(public.ai_brain_words() -> 'phrases') <> 1 then raise exception 'case words failed'; end if;
  select count(*) into v_n from public.ai_phrases; if v_n <> 0 then raise exception 'case member reads the table failed'; end if;
  -- a member may not decide
  begin perform public.ai_phrase_decide(1, 'dismissed'); raise exception 'case member decides not refused';
  exception when sqlstate '42501' then v_msg := sqlerrm; end;
end $$;

-- another member picks another meaning for the same phrase: review (out of the learned words)
select pg_temp.as_member('00000000-0000-4000-8000-000000260a03');
do $$
declare v text;
begin
  v := public.ai_phrase_teach('فلوس الصنايعية', 'مصروفات الشهر ده');
  if v <> 'review' then raise exception 'case conflict review failed: %', v; end if;
  if jsonb_array_length(public.ai_brain_words() -> 'phrases') <> 0 then raise exception 'case review left the words failed'; end if;
  perform public.ai_phrase_miss('كلام محدش فهمه');
end $$;

-- the admin sees every row and decides
select pg_temp.as_member('00000000-0000-4000-8000-000000260a01');
do $$
declare v_id bigint; v_miss bigint; v_n int; v_msg text;
begin
  select id into v_id from public.ai_phrases where phrase = 'فلوس الصنايعيه';
  select id into v_miss from public.ai_phrases where phrase = 'كلام محدش فهمه' and status = 'review' and meaning is null;
  if v_id is null or v_miss is null then raise exception 'case admin reads failed'; end if;
  select count(*) into v_n from public.ai_phrases where id = v_id and status = 'review' and 'مصروفات الشهر ده' = any (others); if v_n <> 1 then raise exception 'case others kept failed'; end if;
  perform public.ai_phrase_decide(v_id, 'learned', 'افتح حسابات المبتكرين');
  select count(*) into v_n from public.ai_phrases where id = v_id and status = 'learned' and others = '{}' and decided_by is not null; if v_n <> 1 then raise exception 'case decide learned failed'; end if;
  perform public.ai_phrase_decide(v_miss, 'dismissed');
  begin perform public.ai_phrase_decide(v_id, 'learned', 'امسح كل حاجة'); raise exception 'case decide bad meaning not refused';
  exception when sqlstate '22023' then v_msg := sqlerrm; end;
end $$;

-- a dismissed phrase is never asked about again
select pg_temp.as_member('00000000-0000-4000-8000-000000260a02');
do $$ begin
  if public.ai_phrase_teach('كلام محدش فهمه', 'افتح المخزن') <> 'dismissed' then raise exception 'case dismissed stays failed'; end if;
end $$;

-- the auto-reply (decision 5): a customer's pick waits for a second conversation (and sits in «السيستم اتعلّم» till then); a member's is
-- learned at once; another reply picked = review; the admin's «لأ» on «السيستم اتعلّم» dismisses the phrase; service_role only
reset role;
insert into public.ar_items (id, aud, kind, name, spec, active) values
  ('00000000-0000-4000-8000-000000260b01', 'customers', 'ask', 'حالة الأوردر', '{}'::jsonb, true),
  ('00000000-0000-4000-8000-000000260b02', 'customers', 'reply', 'أوردر جديد', '{}'::jsonb, true),
  ('00000000-0000-4000-8000-000000260b03', 'team', 'ask', 'أوردراتي', '{}'::jsonb, true);
insert into public.cs_customers (id, name) values ('00000000-0000-4000-8000-000000260d01', 'عميل أ'), ('00000000-0000-4000-8000-000000260d02', 'عميل ب');
insert into public.cs_conversations (id, seg, platform, channel, customer_id) values
  ('00000000-0000-4000-8000-000000260c01', 'customers', 'whatsapp', 'wa1', '00000000-0000-4000-8000-000000260d01'),
  ('00000000-0000-4000-8000-000000260c02', 'customers', 'whatsapp', 'wa1', '00000000-0000-4000-8000-000000260d02'),
  ('00000000-0000-4000-8000-000000260c03', 'customers', 'whatsapp', 'wa1', '00000000-0000-4000-8000-000000260d01'),
  ('00000000-0000-4000-8000-000000260c04', 'customers', 'whatsapp', 'wa1', null),
  ('00000000-0000-4000-8000-000000260c05', 'customers', 'whatsapp', 'wa1', null);
insert into public.cs_customers (id, name) values ('00000000-0000-4000-8000-000000260d03', 'عميل ج');
insert into public.cs_conversations (id, seg, platform, channel, customer_id) values
  ('00000000-0000-4000-8000-000000260c06', 'customers', 'whatsapp', 'wa1', '00000000-0000-4000-8000-000000260d03');
do $$
declare v text; v_n int;
begin
  v := public.ar_phrase_teach('customers', 'الاوردر فين', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c01');
  if v <> 'review' then raise exception 'case customer first pick failed: %', v; end if;
  select count(*) into v_n from public.ar_learned where aud = 'customers' and how = 'pick' and message = 'الاوردر فين' and status = 'pending'
    and suggestion ->> 'rule' = 'حالة الأوردر'; if v_n <> 1 then raise exception 'case pick in السيستم اتعلّم failed: %', v_n; end if;
  -- the same conversation again, or the same customer on another conversation, counts once
  if public.ar_phrase_teach('customers', 'الاوردر فين', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c01') <> 'review' then raise exception 'case same conversation counted twice'; end if;
  if public.ar_phrase_teach('customers', 'الاوردر فين', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c03') <> 'review' then raise exception 'case same customer counted twice'; end if;
  if public.ar_phrase_teach('customers', 'الاوردر فين', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c02') <> 'learned' then raise exception 'case second conversation failed'; end if;
  select count(*) into v_n from public.ar_learned where message = 'الاوردر فين' and status = 'pending'; if v_n <> 0 then raise exception 'case learned closes its pending row failed: %', v_n; end if;
  select count(*) into v_n from public.ar_learned where message = 'الاوردر فين'; if v_n <> 1 then raise exception 'case one row failed: %', v_n; end if;
  -- another reply for a learned phrase from outside: it stays learned, the other kept for the admin
  if public.ar_phrase_teach('customers', 'الاوردر فين', '00000000-0000-4000-8000-000000260b02', '00000000-0000-4000-8000-000000260c02') <> 'learned' then raise exception 'case outside never downgrades failed'; end if;
  select count(*) into v_n from public.ai_phrases where phrase = 'الاوردر فين' and status = 'learned' and '00000000-0000-4000-8000-000000260b02' = any (others); if v_n <> 1 then raise exception 'case other kept failed'; end if;
  -- a second known person picking another reply: back to review
  if public.ar_phrase_teach('customers', 'الاوردر فين', '00000000-0000-4000-8000-000000260b02', '00000000-0000-4000-8000-000000260c06') <> 'review' then raise exception 'case two outsiders failed'; end if;
  update public.ai_phrases set status = 'learned', others = '{}', seen_by = '{}' where phrase = 'الاوردر فين';
  -- conversations with nobody known behind them never teach: two of them stay review
  perform public.ar_phrase_teach('customers', 'مين معايا', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c04');
  if public.ar_phrase_teach('customers', 'مين معايا', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c05') <> 'review' then raise exception 'case strangers taught failed'; end if;
  -- not learned yet and another reply picked: review
  perform public.ar_phrase_teach('customers', 'فين حاجتي', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c01');
  if public.ar_phrase_teach('customers', 'فين حاجتي', '00000000-0000-4000-8000-000000260b02', '00000000-0000-4000-8000-000000260c02') <> 'review' then raise exception 'case customer conflict failed'; end if;
  -- a member's: learned at once
  if public.ar_phrase_teach('team', 'شغلي النهارده', '00000000-0000-4000-8000-000000260b03', null) <> 'learned' then raise exception 'case team pick failed'; end if;
  -- a reply of another audience, or a long / personal phrase: nothing kept
  if public.ar_phrase_teach('team', 'الاوردر فين', '00000000-0000-4000-8000-000000260b01', null) <> 'skipped' then raise exception 'case other audience failed'; end if;
  if public.ar_phrase_teach('customers', 'كلمني على ali@x.com', '00000000-0000-4000-8000-000000260b01', null) <> 'skipped' then raise exception 'case email phrase failed'; end if;
  if has_function_privilege('authenticated', 'public.ar_phrase_teach(text, text, uuid, uuid)', 'EXECUTE') then raise exception 'case teach is the server''s failed'; end if;
end $$;
select pg_temp.as_member('00000000-0000-4000-8000-000000260a01');
do $$
declare v_id uuid; v_n int;
begin
  select id into v_id from public.ar_learned where message = 'فين حاجتي' and how = 'pick' and status = 'pending';
  if v_id is null then raise exception 'case pick in السيستم اتعلّم failed'; end if;
  perform public.ar_learned_decide(v_id, 'added');
  reset role;
  -- «ضيفها» = the reply that row named
  select count(*) into v_n from public.ai_phrases where aud = 'customers' and phrase = 'فين حاجتي' and status = 'learned' and meaning = '00000000-0000-4000-8000-000000260b01';
  if v_n <> 1 then raise exception 'case added follows failed'; end if;
  update public.ai_phrases set status = 'dismissed' where phrase = 'الاوردر فين';
  if public.ar_phrase_teach('customers', 'الاوردر فين', '00000000-0000-4000-8000-000000260b01', '00000000-0000-4000-8000-000000260c01') <> 'dismissed' then raise exception 'case dismissed stays (auto-reply) failed'; end if;
end $$;

reset role;
do $$ begin
  if has_function_privilege('anon', 'public.ai_phrase_teach(text, text)', 'EXECUTE') or has_function_privilege('anon', 'public.ai_brain_words()', 'EXECUTE') then raise exception 'case anon failed'; end if;
  if not exists (select 1 from public.data_wipe_map() where tbl = 'ai_phrases' and section = 'logs') then raise exception 'case wipe map failed'; end if;
  raise notice 'rls_ai_phrases: ok';
end $$;

rollback;
