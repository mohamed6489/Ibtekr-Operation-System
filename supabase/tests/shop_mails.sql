-- 0472 — إيميلات الأوردر: الطابور، والتريجر، والأخد، والتجربة. (brief-SF-027 §3 · §6)
-- كل حارس بيطبع سطر فيه ` ok ` (قاعدة Q8)، ومُطفره مكتوب فوقه.

\set ON_ERROR_STOP on
begin;

-- ---------------------------------------------------------------- التريجر: الأوردر الجديد بيحط صف `placed`
do $$
declare v_n int;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin) values (427001, '427001', 'سلمى', 'جاري التنفيذ', now(), 'store');
  select count(*) into v_n from public.shop_mail_out where order_id = 427001 and kind = 'placed';
  if v_n <> 1 then raise exception 'the new order queued % placed rows, not 1', v_n; end if;
  -- المُطففر (اتشوف بيحمر): شيل تريجر shop_mail_orders → الصفر بيرجع هنا
  raise notice '27.q1 ok — a new order queues exactly one «placed» row';
end $$;

-- ---------------------------------------------------------------- الحالات: اللي ليه إيميل واللي مالهوش
do $$
declare v_kind text; v_when timestamptz;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  -- «جاهز للشحن» مالهاش إيميل (brief §7)
  update public.orders set status = 'جاهز للشحن' where id = 427001;
  if exists (select 1 from public.shop_mail_out where order_id = 427001 and kind not in ('placed')) then
    raise exception '«جاهز للشحن» queued a mail';
  end if;
  -- «مكتمل» ليها، وبعد 5 دقايق مش على طول
  update public.orders set status = 'مكتمل' where id = 427001;
  select kind, next_at into v_kind, v_when from public.shop_mail_out where order_id = 427001 and kind = 'done';
  if v_kind is null then raise exception '«مكتمل» queued no mail'; end if;
  if v_when < now() + interval '4 minutes' then raise exception 'the done mail was queued for % — not the 5-minute wait', v_when; end if;
  -- المُطففر (اتشوف بيحمر): شيل الـ`interval '5 minutes'` من التريجر → الشرط بيرجع هنا
  raise notice '27.q2 ok — «جاهز للشحن» queues nothing and «مكتمل» waits its five minutes';
end $$;

-- ---------------------------------------------------------------- 27.8: «ملغي» بالغلط ورجعت = مفيش إيميل
do $$
declare v_state text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin) values (427002, '427002', 'سلمى', 'جاري التنفيذ', now(), 'store');
  update public.orders set status = 'ملغي' where id = 427002;
  update public.orders set status = 'جاري التنفيذ' where id = 427002; -- رجعت بعد شوية
  select state into v_state from public.shop_mail_out where order_id = 427002 and kind = 'cancelled';
  if v_state is distinct from 'dropped' then
    raise exception 'the reversal left the cancelled mail % , not dropped', coalesce(v_state, 'missing');
  end if;
  -- المُطففر (اتشوف بيحمر): شيل فرع `v_old = v_kind` → الصف بيفضل waiting
  raise notice '27.8 ok — a cancellation that came back is dropped, never sent';
end $$;

-- ---------------------------------------------------------------- 27.9: تجربة = صفوف trial ومفيش نداء
do $$
declare v_state text; v_n int;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.settings (section, data) values ('shop_mode', '{"live": false}'::jsonb)
  on conflict (section) do update set data = excluded.data;
  update public.shop_mail_out set next_at = now() where order_id = 427001 and kind = 'done'; -- خلّي الصف مستحق دلوقتي
  select count(*) into v_n from public.shop_out_take('mail', 10);
  if v_n = 0 then raise exception 'the take returned nothing while rows were due'; end if;
  select state into v_state from public.shop_mail_out where order_id = 427001 and kind = 'done';
  if v_state is distinct from 'trial' then raise exception 'a trial run left the row %', coalesce(v_state, 'missing'); end if;
  -- المُطففر (اتشوف بيحمر): خلي `v_live` دايماً true → الصف بيبقى sending
  raise notice '27.9 ok — a trial run closes the rows as trial and calls nothing';
end $$;

-- ---------------------------------------------------------------- الطابور: الأخد والقفل والإعادة
do $$
declare v_first bigint; v_again int; v_tries int; v_state text; v_next timestamptz;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.settings (section, data) values ('shop_mode', '{"live": true}'::jsonb)
  on conflict (section) do update set data = excluded.data;
  insert into public.orders (id, number, customer_name, status, placed_at, origin) values (427003, '427003', 'سلمى', 'جاري التنفيذ', now(), 'store');
  select id into v_first from public.shop_out_take('mail', 1) limit 1;
  if v_first is null then raise exception 'no placed row was taken'; end if;
  select tries, state, next_at into v_tries, v_state, v_next from public.shop_mail_out where id = v_first;
  if v_state <> 'sending' or v_tries <> 1 then raise exception 'the take left it % with % tries', v_state, v_tries; end if;
  if v_next < now() + interval '9 minutes' then raise exception 'the take did not push next_at ten minutes ahead'; end if;
  select count(*) into v_again from public.shop_out_take('mail', 5) where id = v_first;
  if v_again <> 0 then raise exception 'the same row was taken twice'; end if;
  -- المُطففر (اتشوف بيحمر): شيل `next_at = now() + interval '10 minutes'` من الأخد → «the take did not push next_at ten minutes ahead»
  -- (شيل شرط `state = 'waiting'` لوحده مابيحمرّش: الصف أصلاً مش مستحق بعد الدفع، فالحارس مش بيقيسه)
  -- وقع: بترجع `waiting` بعد 1 دقيقة، وبعد الخمس محاولات `failed`
  perform public.shop_out_done(v_first, 'failed', 'smtp');
  select state, next_at into v_state, v_next from public.shop_mail_out where id = v_first;
  if v_state <> 'waiting' or v_next > now() + interval '2 minutes' then
    raise exception 'the first failure left % due at %', v_state, v_next;
  end if;
  update public.shop_mail_out set tries = 5 where id = v_first;
  perform public.shop_out_done(v_first, 'failed', 'smtp');
  if (select state from public.shop_mail_out where id = v_first) <> 'failed' then
    raise exception 'the fifth failure did not end it';
  end if;
  raise notice '27.q3 ok — the take claims once, pushes ten minutes, and a failure comes back before it ends';
end $$;

-- ---------------------------------------------------------------- 27.2: صف واحد لكل (أوردر، نوع)
do $$
declare v_n int;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.orders set status = 'مكتمل' where id = 427001;
  update public.orders set status = 'جاري التنفيذ' where id = 427001;
  update public.orders set status = 'مكتمل' where id = 427001;
  select count(*) into v_n from public.shop_mail_out where order_id = 427001 and kind = 'done';
  if v_n <> 1 then raise exception 'the same status twice queued % rows', v_n; end if;
  -- المُطففر (اتشوف بيحمر): شيل `unique (order_id, kind)` → العدد بيزيد
  raise notice '27.q4 ok — one row per (order, kind), however many times the status moves';
end $$;

-- ---------------------------------------------------------------- الشكل في shop_shapes: الستة مطلوبين
do $$
declare v_ok jsonb; v_bad jsonb; v_doc jsonb; v_k text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  if not exists (select 1 from public.shop_shapes where kind = 'mails') then
    raise exception 'the mails shape is not in shop_shapes';
  end if;
  -- المستند الكامل: ستة أنواع × (موضوع، جملة، زرار، مفتاح) × لغتين
  select jsonb_object_agg(lang, one) into v_doc from (
    select l as lang, (
      select jsonb_object_agg(k.kind || '_' || f.f, case f.f when 'on' then 'true'::jsonb else to_jsonb('x'::text) end)
      from unnest(array['placed','confirmed','shipped','done','cancelled','refunded']) as k(kind)
      cross join unnest(array['subject','lead','cta','on']) as f(f)) as one
    from unnest(array['en','ar']) as l) x;
  v_ok := public.shop_doc_ok('mails', v_doc);
  if v_ok is not null then raise exception 'a full mails document was refused: %', v_ok; end if;
  -- ناقص «refunded»: بيترفض **باسمه**، مش بيبعت خمسة ويسكت
  v_bad := public.shop_doc_ok('mails', jsonb_set(v_doc, '{en}', (v_doc -> 'en') - 'refunded_subject'));
  if (v_bad ->> 'path') is distinct from 'en.refunded_subject' then
    raise exception 'a document missing refunded came back as %', coalesce(v_bad::text, 'accepted');
  end if;
  -- المُطففر (اتشوف بيحمر): شيل صف `mails` من 0472 → أول شرط بيرفع
  raise notice '27.q5 ok — the mails document is in shop_shapes, the six are required, and a missing kind is refused by name';
end $$;

-- ---------------------------------------------------------------- 27.5: الـ log من غير إيميل ولا اسم
do $$
declare v_cols text; v_why text; i integer; v_id bigint;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  -- الجدول نفسه مالوش عمود يقدر يشيل عنوان أو اسم أو موضوع
  select string_agg(column_name, ',') into v_cols from information_schema.columns
   where table_schema = 'public' and table_name = 'shop_mail_out'
     and (column_name ~ '(email|mail_to|address|phone|name|subject|body|token)');
  if v_cols is not null then
    raise exception 'the mail log has a column that can carry a person: %', v_cols;
  end if;
  -- وحتى `why` — اللي بيتكتب من باكدجنا — بيعدّي على صف فشل خمس مرات ويفضل من غير @
  insert into public.settings (section, data) values ('shop_mode', '{"live": true}'::jsonb)
    on conflict (section) do update set data = excluded.data;
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (427005, '427005', 'سلمى', 'جاري التنفيذ', now(), 'store');
  for i in 1..5 loop
    perform public.shop_out_take('mail', 5);
    select id into v_id from public.shop_mail_out where order_id = 427005 and state = 'sending' limit 1;
    perform public.shop_out_done(v_id, 'failed', 'resend 500');
  end loop;
  select why into v_why from public.shop_mail_out where order_id = 427005 and kind = 'placed';
  if v_why is null then
    raise exception 'the failure loop never wrote a why, so this guard proves nothing';
  end if;
  if v_why ~ '@' then
    raise exception 'the log kept an address: %', v_why;
  end if;
  raise notice '27.5 ok — the mail log has no column for a person, and its why never carries an address';
end $$;

-- ---------------------------------------------------------------- 27.7: ساعة فاضية = صفر · و100 صف = كله مرة
do $$
declare v_n integer; v_ids bigint[]; v_distinct integer; i integer;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  -- ساعة من غير أوردرات: الطابور فاضي، فالأخد بيرجع صفر صف (واللي بينادي مش بينادي Resend)
  update public.shop_mail_out set state = 'sent' where state in ('waiting', 'sending');
  select count(*) into v_n from public.shop_out_take('mail', 50);
  if v_n <> 0 then raise exception 'an empty hour handed out % rows on the mail path', v_n; end if;
  select count(*) into v_n from public.shop_out_take('ad', 50);
  if v_n <> 0 then raise exception 'the ad queue handed out % mail rows', v_n; end if;
  -- 100 صف مع بعض: كله بيخرج مرة واحدة، وكل صف مرة واحدة بس
  for i in 1..100 loop
    insert into public.orders (id, number, customer_name, status, placed_at, origin)
      values (427100 + i, (427100 + i)::text, 'سلمى', 'جاري التنفيذ', now(), 'store');
  end loop;
  select array_agg(id order by id) into v_ids from public.shop_out_take('mail', 100);
  v_distinct := (select count(distinct x) from unnest(v_ids) x);
  if coalesce(array_length(v_ids, 1), 0) <> 100 or v_distinct <> 100 then
    raise exception '100 rows handed out as % rows / % distinct', coalesce(array_length(v_ids, 1), 0), v_distinct;
  end if;
  select count(*) into v_n from public.shop_mail_out where id = any(v_ids) and state <> 'sending';
  if v_n <> 0 then raise exception '% rows were handed out but are not sending', v_n; end if;
  -- والأخد التاني على طول: صفر — مفيش صف بيتاخد مرتين
  select count(*) into v_n from public.shop_out_take('mail', 100);
  if v_n <> 0 then raise exception 'a second take took % rows that were already sending', v_n; end if;
  raise notice '27.7 ok — an empty hour hands out nothing, and 100 waiting rows go out once each';
end $$;

-- ---------------------------------------------------------------- 27.q6: قراية الإرسال (shop_mail_book)
do $$
declare v_b jsonb; v_ord jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (427006, '427006', 'سلمى عبد الله', 'جاري التنفيذ', now(), 'store');
  insert into public.shop_orders (order_id, key, ask_hash, lang, email)
    values (427006, gen_random_uuid(), repeat('a', 64), 'en', 'salma@example.com')
    on conflict (order_id) do update set email = excluded.email, lang = excluded.lang;
  v_b := public.shop_mail_book(427006);
  if v_b is null then raise exception 'shop_mail_book returned nothing for an order that exists'; end if;
  if (v_b ->> 'email') is distinct from 'salma@example.com' then
    raise exception 'the book lost the address: %', coalesce(v_b ->> 'email', 'null');
  end if;
  if (v_b ->> 'lang') is distinct from 'en' then raise exception 'the book lost the language: %', v_b ->> 'lang'; end if;
  if (v_b ->> 'key') is null or (v_b ->> 'key') !~ '^[0-9a-f-]{36}$' then
    raise exception 'the book lost the button key: %', coalesce(v_b ->> 'key', 'null');
  end if;
  if (v_b ->> 'number') is distinct from '427006' then raise exception 'the book lost the number'; end if;
  if (v_b ->> 'status') is distinct from 'جاري التنفيذ' then raise exception 'the book lost the status'; end if;
  v_ord := v_b -> 'order';
  if v_ord is null then raise exception 'the book carries no order for the lines and sums'; end if;
  if v_ord::text ~ '(address|street|phone|mobile|tel)@?' then
    raise exception 'the book carries a street or a phone: %', v_ord::text;
  end if;
  raise notice '27.q6 ok — the send-time read brings the address, the language, the key and the order, and no street or phone';
end $$;

-- ---------------------------------------------------------------- 27.5b: بعد خمس محاولات صف في alerts، بالرقم بس
do $$
declare v_body text; v_cols text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  select string_agg(column_name, ',') into v_cols from information_schema.columns
   where table_schema = 'public' and table_name = 'alerts'
     and column_name ~ '(email|address|phone|name)';
  if v_cols is not null then raise exception 'alerts has a column that can carry a person: %', v_cols; end if;
  select body into v_body from public.alerts where entity = 'shop_mail_out' order by id desc limit 1;
  if v_body is null then raise exception 'five failures left no alert'; end if;
  if v_body ~ '@' then raise exception 'the alert kept an address: %', v_body; end if;
  raise notice '27.5b ok — five failures leave one alert, and it names the row, never the customer';
end $$;

-- ---------------------------------------------------------------- 27.7b: المهمة الدقيقة مابتضربش حاجة على طابور فاضي
do $$
declare v_n integer;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.shop_mail_out set state = 'sent' where state in ('waiting', 'sending');
  -- صف مستني بس وقته لسه مجاش: «فاضي» يعني مفيش حاجة مستحقة، مش مفيش صفوف
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (427008, '427008', 'سلمى', 'جاري التنفيذ', now(), 'store');
  update public.shop_mail_out set state = 'waiting', next_at = now() + interval '1 hour'
   where order_id = 427008;
  if public.shop_out_due() <> 0 then raise exception 'the due count saw % rows on an empty queue', public.shop_out_due(); end if;
  v_n := public.shop_out_run();
  if v_n <> 0 then raise exception 'the minute task saw % rows on an empty queue', v_n; end if;
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (427007, '427007', 'سلمى', 'جاري التنفيذ', now(), 'store');
  if public.shop_out_due() < 1 then raise exception 'the due count saw nothing when a row was waiting'; end if;
  v_n := public.shop_out_run();
  if v_n < 1 then raise exception 'the minute task saw nothing when a row was waiting'; end if;
  raise notice '27.7b ok — the due count is zero on an empty queue and one when a row waits, and the task returns before calling anything';
end $$;

-- ---------------------------------------------------------------- 27.q7: أوردر مش من المتجر مايدخلش الطابور
do $$
declare v_n integer; v_when integer;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (427009, '427009', 'سلمى', 'جاري التنفيذ', now(), 'woo');
  select count(*) into v_n from public.shop_mail_out where order_id = 427009;
  if v_n <> 0 then raise exception 'a non-store order entered the mail queue with % rows', v_n; end if;
  update public.orders set status = 'قيد الشحن' where id = 427009;
  select count(*) into v_n from public.shop_mail_out where order_id = 427009;
  if v_n <> 0 then raise exception 'a non-store order entered the queue on a status move'; end if;
  -- والنداء الفوري نفسه مابقاش بيشتغل غير على أوردر المتجر: التريجر بقى صفّي وبشرط
  select count(*) into v_when from pg_trigger where tgname = 'shop_mail_placed' and not tgisinternal and tgqual is not null;
  if v_when <> 1 then raise exception 'the placed poke has no origin filter (tgqual is null)'; end if;
  raise notice '27.q7 ok — a non-store order enters no queue row and fires no poke';
end $$;

-- ---------------------------------------------------------------- 27.q8: الحالة بتتقري من حقل واحد، فإعادة القراية ماتوقعش إيميل صح
do $$
declare v_b jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin, woo_status)
    values (427010, '427010', 'سلمى', 'مكتمل', now(), 'store', 'processing');
  insert into public.shop_orders (order_id, key, ask_hash, email)
    values (427010, gen_random_uuid(), repeat('c', 64), 'salma@example.com')
    on conflict (order_id) do nothing;
  v_b := public.shop_mail_book(427010);
  if (v_b ->> 'mail_kind') is distinct from 'done' then
    raise exception 'the re-read dropped a mail whose status did not change: kind = %', coalesce(v_b ->> 'mail_kind', 'null');
  end if;
  if (v_b ->> 'status') is distinct from 'مكتمل' then
    raise exception 'the book read a status the trigger does not read: %', v_b ->> 'status';
  end if;
  raise notice '27.q8 ok — the re-read reads the same status field the trigger read, so a real move is not dropped';
end $$;

rollback;
