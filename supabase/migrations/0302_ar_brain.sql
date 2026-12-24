-- 0302 — «الرد الآلي»: Claude answers the customers' messages the system did not understand, and teaches it (Safwat 24 Dec — «ابدأ المرحلة 3», a
-- dollar a day at most; docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 21–33).
--
--   * ai_runs takes the action 'autoreply' (source chat = a customer's message · template = the team's own answer read into a suggestion · tool =
--     «شوف رد Claude» of the page's trial). The row keeps the model, the tokens, the cost and what was decided — never a customer's words.
--   * ar_brain_spent() — what today (Cairo) cost; ar_brain_start(row, day, month, reserve, throttle) — the day's cap and the month's under
--     ai_run_start's own lock, before Claude is called: two messages of the same second never pass the cap together.
--   * ai_phrases.by_ai — a phrase Claude learned from a customer's message for the reply it was; ar_phrase_learn(phrase, item) writes it (the
--     server), ar_phrase_decide(id, ok) — who runs the customers' replies (cs.manage F) says «تمام» or «شيل»: a phrase taken off is never learned
--     again, and a message that says it is the team's.
--   * ar_reply_learn(name, spec, max) — a new reply Claude wrote from our own replies (spec.by = 'claude'), at most `max` a Cairo day, without
--     the words somebody took off (ar_words_left). Deleting such a reply takes its words off the same way (ar_items_by_ai_gone).
--   * ai_phrases is read by who sees the replies (cs.view), the customers' and the makers' only — «جرّب المحادثة» reads the learned phrases like the
--     server does; the ones still waiting for a second person or taken off, by who sees «السيستم اتعلّم» (cs.view F — ar_learned's own rule).
--     `seen_by` (whose conversations picked it) stays with the server.
--   * cs_auto_due() (0299's) + the questions the team answered itself, waiting to be read (ar_brain_due — cs-auto's tick).
--   * the words of «قد إيه» and «إمتى» for the delivery time and cost (decision 32).
-- Re-runnable.

alter table public.ai_runs drop constraint if exists ai_runs_action_check;
alter table public.ai_runs add constraint ai_runs_action_check check (action in ('write', 'studio', 'image', 'marketing', 'assistant', 'autoreply'));

-- ---------------------------------------------------------------- the money of a day
create or replace function public.cairo_today() returns timestamptz
language sql stable set search_path = public, pg_temp as $$ select date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo' $$;
revoke execute on function public.cairo_today() from public, anon;
grant execute on function public.cairo_today() to authenticated, service_role;

-- invoker: the server sums every row, the admin too (his policy), a member only his own
create or replace function public.ar_brain_spent() returns numeric
language sql stable security invoker set search_path = public, pg_temp as $$
  select coalesce(sum(cost_usd), 0) from public.ai_runs where action = 'autoreply' and created_at >= public.cairo_today()
$$;
revoke execute on function public.ar_brain_spent() from public, anon;
grant execute on function public.ar_brain_spent() to authenticated, service_role;

create or replace function public.ar_brain_start(p_row jsonb, p_day numeric, p_month numeric, p_reserve numeric, p_throttle int default null) returns jsonb
language plpgsql volatile security invoker set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.ai_run_start')); -- the same lock: the day's sum and the booking are one step
  if public.ar_brain_spent() + greatest(coalesce(p_reserve, 0), 0) > coalesce(p_day, 0) then return jsonb_build_object('result', 'day'); end if;
  return public.ai_run_start(p_row || jsonb_build_object('action', 'autoreply'), p_month, p_reserve, p_throttle, 10);
end $$;
revoke execute on function public.ar_brain_start(jsonb, numeric, numeric, numeric, int) from public, anon, authenticated;
grant execute on function public.ar_brain_start(jsonb, numeric, numeric, numeric, int) to service_role;

-- ---------------------------------------------------------------- the phrases it learns
alter table public.ai_phrases add column if not exists by_ai boolean not null default false;
revoke select on public.ai_phrases from authenticated;
grant select (id, aud, phrase, meaning, status, others, picks, by_ai, by_member, decided_by, decided_at, created_at, updated_at) on public.ai_phrases to authenticated;
drop policy if exists ai_phrases_cs_read on public.ai_phrases;
create policy ai_phrases_cs_read on public.ai_phrases for select to authenticated
  using (aud in ('customers', 'makers') and ((select public.has_perm('cs.view')) = 'F' or (status = 'learned' and (select public.has_perm('cs.view')) <> 'N')));

-- a piece of a customer's message → the reply it was (the server, after Claude's answer was checked): learned at once. Forty a day at most
create or replace function public.ar_phrase_learn(p_phrase text, p_item uuid) returns text
language plpgsql volatile security invoker set search_path = public, pg_temp as $$
declare v_p text := public.ai_phrase_norm(p_phrase); v_row public.ai_phrases;
begin
  if v_p is null or char_length(v_p) not between 4 and 80 or v_p !~ ' ' then return 'skipped'; end if;
  if not exists (select 1 from public.ar_items where id = p_item and aud = 'customers' and active) then return 'skipped'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_phrase_learn'));
  select * into v_row from public.ai_phrases where aud = 'customers' and phrase = v_p for update;
  if not found then
    if (select count(*) from public.ai_phrases where aud = 'customers' and by_ai and created_at >= public.cairo_today()) >= 40 then return 'full'; end if;
    insert into public.ai_phrases (aud, phrase, meaning, status, by_ai) values ('customers', v_p, p_item::text, 'learned', true); return 'learned';
  end if;
  if v_row.status = 'dismissed' then return 'dismissed'; end if;
  if v_row.meaning = p_item::text and cardinality(v_row.others) = 0 then
    -- one person had picked the same reply and it was waiting for a second one: this settles it
    if v_row.status = 'review' then
      update public.ai_phrases set status = 'learned', by_ai = true, updated_at = now() where id = v_row.id;
      update public.ar_learned set status = 'added', decided_at = now() where aud = 'customers' and status = 'pending' and how = 'pick' and message = v_p;
    end if;
    return 'learned';
  end if;
  -- the reply it meant is gone (deleted or switched off): it means this one now — anything else stays as it was decided
  if v_row.status = 'learned' and not exists (select 1 from public.ar_items where id::text = v_row.meaning and aud = 'customers' and active) then
    update public.ai_phrases set meaning = p_item::text, others = '{}', by_ai = true, decided_by = null, decided_at = null, updated_at = now() where id = v_row.id; return 'learned';
  end if;
  return v_row.status;
end $$;
revoke execute on function public.ar_phrase_learn(text, uuid) from public, anon, authenticated;
grant execute on function public.ar_phrase_learn(text, uuid) to service_role;

-- «تمام» · «شيل» on a learned phrase of the customers / the makers
create or replace function public.ar_phrase_decide(p_id bigint, p_ok boolean) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_aud text;
begin
  if coalesce(public.has_perm('cs.manage'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_ok is null then raise exception 'invalid: ok' using errcode = '22023'; end if;
  select aud into v_aud from public.ai_phrases where id = p_id and aud in ('customers', 'makers') for update;
  if v_aud is null then raise exception 'not found' using errcode = 'P0002'; end if;
  update public.ai_phrases set status = case when p_ok then 'learned' else 'dismissed' end, others = '{}', decided_by = auth.uid(), decided_at = now(), updated_at = now()
    where id = p_id and meaning is not null;
  perform public.log_activity('cs.ar.phrase', 'cs', p_id::text, null, to_jsonb(case when p_ok then 'added' else 'dismissed' end)); -- the decision only, never the words
end $$;
revoke execute on function public.ar_phrase_decide(bigint, boolean) from public, anon;
grant execute on function public.ar_phrase_decide(bigint, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- the replies it adds
-- a list of words without the ones somebody took off (in its order)
create or replace function public.ar_words_left(p_words jsonb) returns jsonb
language sql stable security invoker set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(w.k order by w.n), '[]'::jsonb)
  from jsonb_array_elements_text(case when jsonb_typeof(p_words) = 'array' then p_words else '[]'::jsonb end) with ordinality w(k, n)
  where not exists (select 1 from public.ai_phrases d where d.aud = 'customers' and d.status = 'dismissed' and d.phrase = public.ai_phrase_norm(w.k))
$$;
revoke execute on function public.ar_words_left(jsonb) from public, anon, authenticated;
grant execute on function public.ar_words_left(jsonb) to service_role;

create or replace function public.ar_reply_learn(p_name text, p_spec jsonb, p_max int default 5) returns uuid
language plpgsql volatile security invoker set search_path = public, pg_temp as $$
declare v_id uuid; v_text text := btrim(coalesce(p_spec ->> 'text', '')); v_keys jsonb; v_en jsonb;
begin
  if v_text = '' or p_spec ->> 'by' is distinct from 'claude' or jsonb_typeof(p_spec -> 'keys') is distinct from 'array' then raise exception 'invalid: spec' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ar_reply_learn'));
  -- words somebody took off («شيل») never come back on a new reply — with none left there is no reply
  v_keys := public.ar_words_left(p_spec -> 'keys'); v_en := public.ar_words_left(p_spec -> 'keysEn');
  if jsonb_array_length(v_keys) + jsonb_array_length(v_en) = 0 then return null; end if;
  if (select count(*) from public.ar_items where aud = 'customers' and spec ->> 'by' = 'claude' and created_at >= public.cairo_today()) >= greatest(coalesce(p_max, 0), 0) then return null; end if;
  -- two customers asked the same at once: one reply
  select id into v_id from public.ar_items where aud = 'customers' and spec ->> 'by' = 'claude' and btrim(spec ->> 'text') = v_text and active limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.ar_items (aud, kind, name, spec, active, sort, created_by)
    values ('customers', 'reply', left(btrim(p_name), 80), p_spec || jsonb_build_object('keys', v_keys, 'keysEn', v_en), true, coalesce((select max(sort) + 1 from public.ar_items where aud = 'customers' and kind = 'reply'), 0), null)
    returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.ar_reply_learn(text, jsonb, int) from public, anon, authenticated;
grant execute on function public.ar_reply_learn(text, jsonb, int) to service_role;

-- a reply Claude added and somebody deleted: its words are taken off — never learned again (whoever deletes it may, by ar_items' own policy)
create or replace function public.ar_items_by_ai_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.aud = 'customers' and old.spec ->> 'by' = 'claude' then
    insert into public.ai_phrases (aud, phrase, meaning, status, picks, by_ai, decided_by, decided_at)
      select distinct 'customers', w.p, old.id::text, 'dismissed', 0, true, auth.uid(), now()
      from (select public.ai_phrase_norm(k) as p from (values (old.spec -> 'keys'), (old.spec -> 'keysEn')) l(ws), jsonb_array_elements_text(case when jsonb_typeof(l.ws) = 'array' then l.ws else '[]'::jsonb end) k) w
      where w.p is not null and char_length(w.p) between 4 and 80 and w.p ~ ' '
      on conflict (aud, phrase) do nothing;
    update public.ai_phrases set status = 'dismissed', decided_by = auth.uid(), decided_at = now(), updated_at = now() where aud = 'customers' and meaning = old.id::text and status <> 'dismissed';
  end if;
  return old;
end $$;
revoke execute on function public.ar_items_by_ai_gone() from public, anon, authenticated;
drop trigger if exists ar_items_by_ai_gone on public.ar_items;
create trigger ar_items_by_ai_gone after delete on public.ar_items for each row execute function public.ar_items_by_ai_gone();

-- ---------------------------------------------------------------- cs-auto's tick: the questions the team answered itself
-- on for the customers, half of the day's money still there (the other half is the customers' waiting messages), and a question of the last three days nobody
-- read yet whose first answer of a member is ten minutes old (the rest of his answer is in by then)
create or replace function public.ar_brain_due() returns boolean
language sql stable set search_path = public, pg_temp as $$
  select coalesce((select (s.data -> 'live' = 'true'::jsonb or coalesce(s.data -> 'liveFor', '[]'::jsonb) ? 'customers') and s.data -> 'unk' -> 'ext' = 'true'::jsonb
      and public.ar_brain_spent() < (case when jsonb_typeof(s.data -> 'unk' -> 'day') = 'number' and (s.data -> 'unk' ->> 'day')::numeric > 0 then (s.data -> 'unk' ->> 'day')::numeric else 1 end) / 2
    from public.settings s where s.section = 'ar'), false)
  and exists (select 1 from public.ar_learned l where l.aud = 'customers' and l.status = 'pending' and l.how in ('human', 'menu') and not (l.suggestion ? 't') and l.conversation_id is not null
    and l.created_at > now() - interval '3 days'
    and exists (select 1 from public.cs_messages m where m.conversation_id = l.conversation_id and m.kind = 'out' and m.created_at > l.created_at and m.created_at < now() - interval '10 minutes'))
$$;
revoke execute on function public.ar_brain_due() from public, anon, authenticated;
grant execute on function public.ar_brain_due() to service_role;

create or replace function public.cs_auto_due() returns boolean
language sql stable
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.cs_auto_rules where enabled is true or ticket_if_silent is true)
      or coalesce((select s.data -> 'auto' -> 'live' = 'true'::jsonb from public.settings s where s.section = 'cs'), false)
      or exists (select 1 from public.ar_approvals where status in ('pending', 'approved') or told is null)
      or exists (select 1 from public.ar_runs where result = 'held' and code = 'cap')
      or public.ar_brain_due();
$$;
revoke execute on function public.cs_auto_due() from public, anon, authenticated;
grant execute on function public.cs_auto_due() to service_role;

-- the alert «المساعد الخارجي رد على محادثة» (0224) by the name the page says now — only where the admin left it as it was
update public.notif_rules set name = 'Claude رد على محادثة' where element = 'autoreply' and type = 'sending' and state = 'ext' and name = 'المساعد الخارجي رد على محادثة';

-- ---------------------------------------------------------------- the customers' words: «قد إيه» and «إمتى» (decision 32), and what a second set missed (33)
-- the question a shop is asked most, in words its reply didn't have: «بتوصلوا في قد إيه؟» · «بتشحنوا إمتى؟» · «كام أسبوع» were read by «بتوصلوا» and got the shipping
-- cost, «بتوصلوا بكام؟» by «بكام» and got a product's price; and «لو طلبت النهارده» alone opened the delivery time whatever came after it («… فيه خصم؟»).
-- Off with it: the ones another word of the same reply already says («الشحن مجاني» · «امتي التسليم»), so each list keeps its room for the team's own (56 at most).
-- And the words two hundred messages written without seeing the lists were missing («مش بتنور» · «العنوان فين» · «can i sell» …) — on their own replies.
-- 0298's own two statements: a word that is there isn't added twice, a row the team changed keeps what it has
with o(id, words) as (values
  ('a2230000-0000-4000-8000-000000000080'::uuid, '["لو طلبت النهارده", "لو طلبته النهارده", "لو طلبت دلوقتي", "لو عملت اوردر", "يوصلوا في قد ايه", "بيخلص في كام يوم", "مده التوصيل قد ايه", "مده الشحن كام"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000001'::uuid, '["الشحن مجاني", "التوصيل مجاني"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000012'::uuid, '["امتي التسليم", "ايمتي التسليم", "امتي هستلم", "يوصل امتي", "التسليم هيكون امتي", "حيوصل", "حتوصل"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000004'::uuid, '["الضمان"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000005'::uuid, '["بمقاس مختلف"]'::jsonb)
), k as (
  select i.id, coalesce((select jsonb_agg(w order by n) from jsonb_array_elements(coalesce(i.spec -> 'keys', '[]'::jsonb)) with ordinality x(w, n) where not o.words @> jsonb_build_array(w)), '[]'::jsonb) as ar,
    coalesce((select jsonb_agg(w order by n) from jsonb_array_elements(coalesce(i.spec -> 'keysEn', '[]'::jsonb)) with ordinality x(w, n) where not o.words @> jsonb_build_array(w)), '[]'::jsonb) as en
  from public.ar_items i join o on o.id = i.id)
update public.ar_items i set spec = i.spec || jsonb_build_object('keys', k.ar, 'keysEn', k.en) from k
where k.id = i.id and (i.spec -> 'keys' is distinct from k.ar or i.spec -> 'keysEn' is distinct from k.en);
with a(id, ar, en) as (values
  ('a2230000-0000-4000-8000-000000000080'::uuid, '["في قد ايه", "خلال قد ايه", "خلال كام", "علي كام يوم", "كام اسبوع", "بياخد وقت", "هياخد وقت", "بتوصلوا امتي", "بتوصلوا بعد", "بتشحنوا امتي", "بتسلموا امتي", "مده الشحن", "مده التوصيل", "فتره التوصيل", "وقت الشحن", "هستني كام", "اسرع توصيل", "لو طلبت النهارده هيوصل", "لو طلبت النهارده هتوصل", "لو طلبت النهارده يوصل", "لو طلبت النهارده توصل", "لو طلبت دلوقتي هيوصل", "خلال اسبوع", "هستني قد ايه"]'::jsonb, '["when do you deliver", "how long to deliver", "how long will", "if i order today", "delivery takes"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000001'::uuid, '["بتوصلوا بكام", "بتشحنوا بكام", "كام شحن"]'::jsonb, '["how much is delivery", "how much for delivery", "delivery price", "shipping price", "shipping free"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000012'::uuid, '["هيوصل في قد ايه", "هتوصل في قد ايه", "هيوصل خلال كام", "بتوصل امتي", "هيخرج امتي", "مجتش", "ماجتش"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000006'::uuid, '[]'::jsonb, '["come in"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000007'::uuid, '[]'::jsonb, '["real wood", "solid wood"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000004'::uuid, '["مده الاسترجاع", "فتره الاسترجاع", "الشحن لو رجعت"]'::jsonb, '["have to return", "can i send it back"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000007'::uuid, '["تعملولي كام", "تعمللي كام", "لو اخدت اتنين", "لو اخدت قطعتين"]'::jsonb, '[]'::jsonb),
  ('a2960000-0000-4000-8000-000000000006'::uuid, '["العنوان فين", "فين العنوان", "اعدي عليكم", "اعدي اخدها"]'::jsonb, '["your store", "your shop"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000011'::uuid, '["فين الحاجه"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000021'::uuid, '["خدوش", "مش بتنور", "مش بينور", "مبتنورش", "مبينورش", "شرخ"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000076'::uuid, '["رقم الموبايل غلط", "رقم التليفون غلط", "رقمي غلط", "الرقم غلط في الاوردر"]'::jsonb, '["number changed"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000017'::uuid, '["العنوان غلط في الاوردر", "عنوان الشغل"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000018'::uuid, '["الغولي", "الغيهولي", "الغوهولي"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000078'::uuid, '["لحد الساعه كام", "بتردوا امتي", "الجمعه اجازه", "اجازه الجمعه"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000082'::uuid, '["فين الرد", "محدش معبرني"]'::jsonb, '[]'::jsonb),
  ('a2980000-0000-4000-8000-000000000003'::uuid, '[]'::jsonb, '["want to join", "join you", "can i sell"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000081'::uuid, '["عندكم فيديو", "فيه فيديو", "تصورهالي", "فيديو ليها"]'::jsonb, '[]'::jsonb),
  ('a2960000-0000-4000-8000-000000000005'::uuid, '["انفذ زي"]'::jsonb, '[]'::jsonb),
  ('a2960000-0000-4000-8000-000000000003'::uuid, '["لازم ادفع حاجه"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000014'::uuid, '["علي رقم ايه", "العربون بيتحول"]'::jsonb, '[]'::jsonb),
  ('a2980000-0000-4000-8000-000000000004'::uuid, '["عندي فندق", "عندي كافيه", "عندي مطعم", "لفندق", "لكافيه", "لمطعم", "ابيع شغلكم"]'::jsonb, '[]'::jsonb),
  ('a2960000-0000-4000-8000-000000000002'::uuid, '["تقصيط", "كذا شهر"]'::jsonb, '[]'::jsonb),
  ('a2230000-0000-4000-8000-000000000009'::uuid, '["مودرن ولا كلاسيك"]'::jsonb, '["modern or classic"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000064'::uuid, '[]'::jsonb, '["change something"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000022'::uuid, '[]'::jsonb, '["sent me the wrong"]'::jsonb)
), m as (
  select i.id, (select coalesce(jsonb_agg(w order by n), '[]'::jsonb) from (select w, n from jsonb_array_elements(coalesce(i.spec -> 'keys', '[]'::jsonb) || coalesce((select jsonb_agg(w order by o) from jsonb_array_elements(a.ar) with ordinality y(w, o) where not coalesce(i.spec -> 'keys', '[]'::jsonb) @> jsonb_build_array(w)), '[]'::jsonb)) with ordinality x(w, n) where n <= greatest(60, jsonb_array_length(coalesce(i.spec -> 'keys', '[]'::jsonb)))) z) as ar,
    (select coalesce(jsonb_agg(w order by n), '[]'::jsonb) from (select w, n from jsonb_array_elements(coalesce(i.spec -> 'keysEn', '[]'::jsonb) || coalesce((select jsonb_agg(w order by o) from jsonb_array_elements(a.en) with ordinality y(w, o) where not coalesce(i.spec -> 'keysEn', '[]'::jsonb) @> jsonb_build_array(w)), '[]'::jsonb)) with ordinality x(w, n) where n <= greatest(60, jsonb_array_length(coalesce(i.spec -> 'keysEn', '[]'::jsonb)))) z) as en
  from public.ar_items i join a on a.id = i.id)
update public.ar_items i set spec = i.spec || jsonb_build_object('keys', m.ar, 'keysEn', m.en) from m
where m.id = i.id and (i.spec -> 'keys' is distinct from m.ar or i.spec -> 'keysEn' is distinct from m.en);
