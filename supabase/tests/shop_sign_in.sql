-- SF-019 · الدخول بكود واتساب: الكود والجلسة. بيتشغّل على قاعدة فيها كل الـ migrations.
\echo 19.4 المحاولات والاستعمال

do $$
declare t text := repeat('a', 64); c text := repeat('b', 64); r jsonb; i int; counted int := 0;
begin
  perform public.shop_code_new(jsonb_build_object('ticket_hash', t, 'code_hash', c, 'sealed', 'sealed.value',
    'phone', '01012345678', 'lang', 'ar', 'minutes', 10));
  -- خمس محاولات غلط، وبعدها الكود الصح مايفتحش
  for i in 1..5 loop
    r := public.shop_code_take(t, repeat('c', 64));
    if r is null then raise exception 'try % was not counted', i; end if;
    if (r->>'ok')::boolean then raise exception 'a wrong code answered ok'; end if;
    counted := counted + 1;
  end loop;
  if counted <> 5 then raise exception 'the five tries were not all counted'; end if;
  if public.shop_code_take(t, c) is not null then
    raise exception 'the right code still opened after five tries';
  end if;
  raise notice 'ok 19.4 · five tries count, and the right code after them is old';
end $$;

do $$
declare t text := repeat('d', 64); c text := repeat('e', 64); r jsonb;
begin
  perform public.shop_code_new(jsonb_build_object('ticket_hash', t, 'code_hash', c, 'phone', '01012345678'));
  r := public.shop_code_take(t, c);
  if r is null or not (r->>'ok')::boolean then raise exception 'the right code did not open'; end if;
  if (r->>'phone') <> '01012345678' then raise exception 'the phone did not come back'; end if;
  if public.shop_code_take(t, c) is not null then raise exception 'the same code opened twice'; end if;
  raise notice 'ok 19.4 · a code opens once';
end $$;

do $$
declare t text := repeat('f', 64); c text := repeat('1', 64);
begin
  perform public.shop_code_new(jsonb_build_object('ticket_hash', t, 'code_hash', c, 'minutes', 1));
  update public.shop_codes set ends_at = now() - interval '1 second' where ticket_hash = t;
  if public.shop_code_take(t, c) is not null then raise exception 'an old code opened'; end if;
  raise notice 'ok 19.4 · a code past its ten minutes is old';
end $$;

\echo 19.2 الكلمة

do $$
declare t text := repeat('2', 64); w text := repeat('3', 64); c text := repeat('4', 64); newc text := repeat('5', 64);
begin
  perform public.shop_code_new(jsonb_build_object('ticket_hash', t, 'word_hash', w, 'state', 'asked',
    'phone', '01012345678'));
  if public.shop_code_word(w, c, 'sealed.one', 10) is null then
    raise exception 'the word did not make a code';
  end if;
  if public.shop_code_word(w, newc, 'sealed.two', 10) is not null then
    raise exception 'the same word made a second code';
  end if;
  if not (select state = 'waiting' from public.shop_codes where ticket_hash = t) then
    raise exception 'the row is not waiting after the word';
  end if;
  raise notice 'ok 19.2 · a word makes one code, and the second use of it makes none';
end $$;

\echo 19.3 الجسر

do $$
declare t text := repeat('6', 64); got jsonb; v_id uuid;
begin
  perform public.shop_code_new(jsonb_build_object('ticket_hash', t, 'code_hash', repeat('7', 64),
    'sealed', 'iv.body', 'phone', '01012345678'));
  got := public.shop_code_claim(10);
  if jsonb_array_length(got) < 1 then raise exception 'the bridge claimed nothing'; end if;
  if not exists (select 1 from jsonb_array_elements(got) e where e->>'phone' = '01012345678') then
    raise exception 'the claimed row is not the one waiting';
  end if;
  if (select state from public.shop_codes where ticket_hash = t) <> 'claimed' then
    raise exception 'the row was not marked claimed';
  end if;
  -- claimed مرة واحدة: الصف مايتاخدش تاني
  if exists (select 1 from jsonb_array_elements(public.shop_code_claim(10)) e where e->>'phone' = '01012345678') then
    raise exception 'a claimed row was claimed again';
  end if;
  select c.id into v_id from public.shop_codes c where c.ticket_hash = t;
  if not public.shop_code_sent(v_id, true, 'customers') then raise exception 'sent was not written'; end if;
  if (select c.sealed from public.shop_codes c where c.id = v_id) is not null then
    raise exception 'the sealed code was kept after sending';
  end if;
  raise notice 'ok 19.3 · the bridge claims once, marks it claimed, and the sealed code goes with the send';
end $$;

\echo 19.8 الجلسة

do $$
declare h text := repeat('8', 64); r jsonb; phone text; gone int;
begin
  r := public.shop_session_new(jsonb_build_object('token_hash', h, 'phone', '+20 101 234 5678', 'days', 60));
  if r is null then raise exception 'no session was made'; end if;
  if (r->>'phone') <> '01012345678' then raise exception 'the phone was not normalised: %', r->>'phone'; end if;
  phone := public.shop_session_phone(h);
  if phone <> '01012345678' then raise exception 'the session did not answer its phone'; end if;
  if public.shop_session_phone(repeat('9', 64)) is not null then raise exception 'an unknown session answered'; end if;
  -- التجديد: مسافة يوم، والجلسة بتطول، وبسقف 180 يوم
  update public.shop_sessions set seen_at = now() - interval '2 days', ends_at = now() + interval '1 day'
   where token_hash = h;
  perform public.shop_session_phone(h);
  if (select ends_at from public.shop_sessions where token_hash = h) < now() + interval '59 days' then
    raise exception 'the session did not renew';
  end if;
  -- يوم كمان عدّى: الجلسة بتتجدّد تاني، وبسقف 180 يوم من يوم الدخول
  update public.shop_sessions set made_at = now() - interval '179 days', seen_at = now() - interval '2 days'
   where token_hash = h;
  perform public.shop_session_phone(h);
  if (select ends_at from public.shop_sessions where token_hash = h) > now() + interval '2 days' then
    raise exception 'the session passed its hundred and eighty days';
  end if;
  gone := public.shop_session_end(h, false);
  if gone <> 1 then raise exception 'logout did not end the session'; end if;
  if public.shop_session_phone(h) is not null then raise exception 'a session that logged out still answers'; end if;
  raise notice 'ok 19.8 · a session answers, renews once a day, stops at 180 days, and logout ends it on the server';
end $$;

do $$
declare h1 text := repeat('a', 64); h2 text := repeat('b', 64); i int;
begin
  perform public.shop_session_new(jsonb_build_object('token_hash', h1, 'phone', '01012345678'));
  perform public.shop_session_new(jsonb_build_object('token_hash', h2, 'phone', '01012345678'));
  if public.shop_session_end(h2, true) <> 2 then raise exception 'logout all did not end every session'; end if;
  -- عشرة بس لكل رقم
  for i in 1..11 loop
    perform public.shop_session_new(jsonb_build_object('token_hash', 'x' || repeat('c', 63) || i,
      'phone', '01099999999'));
  end loop;
  if (select count(*) from public.shop_sessions where phone = '01099999999' and gone_at is null) <> 10 then
    raise exception 'more than ten sessions are alive for one phone';
  end if;
  raise notice 'ok 19.8 · logout all ends every session, and a phone keeps ten';
end $$;

\echo 19.8b الجلسة بعد الخروج وبعد 180 يوم

do $$
declare h1 text := repeat('7a', 32); h2 text := repeat('8b', 32); h3 text := repeat('9c', 32);
begin
  -- الخروج بيموّتها على السيرفر: التوكن مابيرجعش حد
  perform public.shop_session_new(jsonb_build_object('token_hash', h1, 'phone', '01088880000'));
  if public.shop_session_phone(h1) is null then raise exception 'a new session did not answer'; end if;
  perform public.shop_session_end(h1, false);
  if public.shop_session_phone(h1) is not null then raise exception 'a session survived logout'; end if;
  -- جلسة عدّت آخرها: null
  perform public.shop_session_new(jsonb_build_object('token_hash', h2, 'phone', '01088880001'));
  update public.shop_sessions set ends_at = now() - interval '1 hour' where token_hash = h2;
  if public.shop_session_phone(h2) is not null then raise exception 'an ended session answered'; end if;
  -- التجديد مابيعديش 180 يوم من يوم الدخول
  perform public.shop_session_new(jsonb_build_object('token_hash', h3, 'phone', '01088880002'));
  update public.shop_sessions set made_at = now() - interval '179 days', seen_at = now() - interval '2 days',
    ends_at = now() + interval '1 day' where token_hash = h3;
  perform public.shop_session_phone(h3);
  if (select ends_at > made_at + interval '180 days' from public.shop_sessions where token_hash = h3) then
    raise exception 'a renewal pushed the session past its 180th day';
  end if;
  delete from public.shop_sessions where phone like '0108888%';
  raise notice 'ok 19.8b · logout ends it, an ended one answers nothing, and 180 days is the hard end';
end $$;

\echo 19.9 صاحب شريحة جديد

do $$
declare h text := repeat('d', 64);
begin
  perform public.shop_session_new(jsonb_build_object('token_hash', h, 'phone', '01055555555'));
  if public.shop_phone_new_owner('01055555555') < 1 then raise exception 'the old sessions were not ended'; end if;
  if public.shop_session_phone(h) is not null then raise exception 'a session of the old owner still answers'; end if;
  raise notice 'ok 19.9 · a new owner of the number ends the old sessions';
end $$;

\echo 19.9b قاعدة الـ 90 يوم

do $$
declare h1 text := repeat('e', 64); h2 text := repeat('f', 64); h3 text := repeat('1', 64);
begin
  -- جلسة عمرها 91 يوم على الرقم ده: الدخول الجديد بيموّتها
  perform public.shop_session_new(jsonb_build_object('token_hash', h1, 'phone', '01066666666', 'phone_tag', 'tag-1'));
  update public.shop_sessions set made_at = now() - interval '91 days', seen_at = now() - interval '91 days'
   where token_hash = h1;
  perform public.shop_session_new(jsonb_build_object('token_hash', h2, 'phone', '01066666666', 'phone_tag', 'tag-1'));
  if public.shop_session_phone(h1) is not null then
    raise exception 'a 91-day-old session survived the new sign-in';
  end if;
  if public.shop_session_phone(h2) is null then raise exception 'the new session did not answer'; end if;
  -- وجلسة عمرها 3 أيام: صاحبها لسه هو، ومابتتموتش
  perform public.shop_session_new(jsonb_build_object('token_hash', h3, 'phone', '01077777777', 'phone_tag', 'tag-2'));
  update public.shop_sessions set made_at = now() - interval '3 days', seen_at = now() - interval '3 days'
   where token_hash = h3;
  perform public.shop_session_new(jsonb_build_object('token_hash', repeat('2', 64), 'phone', '01077777777',
    'phone_tag', 'tag-2'));
  if public.shop_session_phone(h3) is null then
    raise exception 'a 3-day-old session was ended by a new sign-in';
  end if;
  delete from public.shop_sessions where phone in ('01066666666', '01077777777');
  raise notice 'ok 19.9b · 91 days ends the old sessions, 3 days does not';
end $$;

\echo 19.10 التجربة

do $$
begin
  -- مفيش shop_trial_codes في الـ migrations: null في كل الحالات
  if public.shop_trial_code('01012345678') is not null then
    raise exception 'a trial code came back with no trial table';
  end if;
  if public.shop_trial_code(null) is not null then raise exception 'a null phone got a trial code'; end if;
  raise notice 'ok 19.10 · no trial table, no trial code';
end $$;

\echo 19.10b الخط والتجربة

do $$
declare v_line jsonb;
begin
  -- مفيش صف shop_mode = تجربة
  if public.shop_live() then raise exception 'shop_live without a row said live'; end if;
  -- ومفيش رقم متصل = مفيش خط، وcode_send بيرد down
  if public.shop_code_number() is not null then
    raise exception 'a code number was found with nothing connected';
  end if;
  insert into public.cs_channels (id, name, kind, audience, status, number)
  values ('wa9', 'واتساب 9', 'qr', 'customers', 'connected', '201000000009');
  v_line := public.shop_code_number();
  if v_line->>'id' <> 'wa9' then raise exception 'the connected number was not chosen: %', v_line; end if;
  update public.cs_channels set status = 'disconnected' where id = 'wa9';
  if public.shop_code_number() is not null then raise exception 'an offline number was still chosen'; end if;
  insert into public.shop_mode (live) values (true) on conflict do nothing;
  if not public.shop_live() then raise exception 'shop_live with a live row said trial'; end if;
  delete from public.shop_mode;
  delete from public.cs_channels where id = 'wa9';
  raise notice 'ok 19.10b · live is shop_mode, the code number must be connected';
end $$;
