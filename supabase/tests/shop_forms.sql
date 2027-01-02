-- 0475 — الفورمز والتقييمات (brief-SF-030). الحراس بأرقام «خلصت لما».
begin;

-- ---------------------------------------------------------------- 30.5: العنوان من غير اسم ولا تليفون ولا إيميل
do $$
declare tid bigint; t text; d text;
begin
  delete from public.tickets; delete from public.shop_form_mark;
  tid := public.shop_form_take('contact', 'ar',
    jsonb_build_object('text', 'الاسم الأول: أحمد' || chr(10) || 'التليفون: +201234567890' || chr(10) || 'الإيميل: salma@example.com'), 'mark-0000aaaa');
  if tid is null then raise exception 'no ticket was made'; end if;
  select tk.title, tk.description into t, d from public.tickets tk where tk.id = tid;
  if t is distinct from 'رسالة من الموقع: نموذج التواصل' then raise exception 'the title is not the form’s own: %', t; end if;
  if t ~ '[0-9٠-٩]' then raise exception 'the title carries a digit (a phone or a number): %', t; end if;
  if t ~* '@' then raise exception 'the title carries an email: %', t; end if;
  if position('أحمد' in t) > 0 or position('salma' in t) > 0 then raise exception 'the title carries a name: %', t; end if;
  -- والبيانات في الوصف بس
  if position('salma@example.com' in d) = 0 then raise exception 'the description lost the customer’s words'; end if;
  raise notice '30.5 ok — العنوان عنوان الفورم بس، والبيانات كلها في الوصف';
end $$;

-- ---------------------------------------------------------------- 30.3: نفس النص 5 مرات = طلب واحد، ونص تاني = طلب تاني
do $$
declare i int; tid bigint; first_id bigint; n int;
begin
  delete from public.tickets; delete from public.shop_form_mark;
  for i in 1..5 loop
    tid := public.shop_form_take('help', 'en', jsonb_build_object('text', 'my order is late'), 'mark-1111bbbb');
    if first_id is null then first_id := tid; end if;
    if tid <> first_id then raise exception 'the same words made a second ticket: % then %', first_id, tid; end if;
  end loop;
  select count(*) into n from public.tickets tk;
  if n <> 1 then raise exception 'five sends of the same words made % tickets', n; end if;
  tid := public.shop_form_take('help', 'en', jsonb_build_object('text', 'a different question'), 'mark-2222cccc');
  select count(*) into n from public.tickets tk;
  if n <> 2 then raise exception 'different words did not make their own ticket (% tickets)', n; end if;
  -- والقراية بس: shop_form_in بتقول وصلت من غير ما تنشئ
  if (public.shop_form_in(null, 'help', 'en', 'mark-1111bbbb', null, now()) ->> 'ticket')::bigint <> first_id then
    raise exception 'shop_form_in did not find the ticket it made';
  end if;
  if (public.shop_form_in(null, 'help', 'en', 'mark-9999zzzz', null, now()) ->> 'ok')::boolean then
    raise exception 'shop_form_in said a mark that never arrived had arrived';
  end if;
  raise notice '30.3 ok — خمس رسايل بنفس النص = طلب واحد، ونص جديد = طلب جديد';
end $$;

-- ---------------------------------------------------------------- 30.2 (السيرفر): نوع مش معروف أو لغة غلط = 22023
do $$
declare hit text := '';
begin
  begin perform public.shop_form_take('nope', 'ar', jsonb_build_object('text', 'x'), 'mark-3333dddd'); exception when others then hit := sqlerrm; end;
  if hit not like '%invalid: name%' then raise exception 'an unknown form was accepted (or the wrong error): %', hit; end if;
  hit := '';
  begin perform public.shop_form_take('help', 'fr', jsonb_build_object('text', 'x'), 'mark-4444eeee'); exception when others then hit := sqlerrm; end;
  if hit not like '%invalid: lang%' then raise exception 'a language outside ar/en was accepted: %', hit; end if;
  hit := '';
  begin perform public.shop_form_take('help', 'ar', jsonb_build_object('text', '   '), 'mark-5555ffff'); exception when others then hit := sqlerrm; end;
  if hit not like '%invalid: fields%' then raise exception 'an empty message was accepted: %', hit; end if;
  raise notice '30.2س ok — النوع واللغة والنص الفاضي كلهم مرفوضين بأكوادهم';
end $$;

-- ---------------------------------------------------------------- الدور: الطلب بيتعمل، ورايح للإدارة، وتنبيه بيتفتح
do $$
declare tid bigint; role text; al record; cnt int;
begin
  delete from public.tickets; delete from public.shop_form_mark; delete from public.alerts;
  update public.roles set hidden = true where id = 'vendors_followup';
  tid := public.shop_form_take('vendor', 'en', jsonb_build_object('text', 'Brand: Sara' || chr(10) || 'Email: sara@example.com'), 'mark-6666gggg');
  if tid is null then raise exception 'the submission was dropped when its role was missing'; end if;
  select tk.assignee_role into role from public.tickets tk where tk.id = tid;
  if role is distinct from (select name from public.roles where id = 'admin') then raise exception 'the ticket did not go to admin: %', role; end if;
  select count(*) into cnt from public.alerts where alerts.kind = 'shop_form_role';
  if cnt <> 1 then raise exception 'a missing role made % alerts (expected 1)', cnt; end if;
  select * into al from public.alerts where alerts.kind = 'shop_form_role' limit 1;
  if position('vendors_followup' in al.title) = 0 then raise exception 'the alert does not name the missing role: %', al.title; end if;
  if position('1' in al.body) = 0 then raise exception 'the alert does not count what went to the fallback: %', al.body; end if;
  -- وبعد الرجوع الدور بيرجع مكانه
  update public.roles set hidden = false where id = 'vendors_followup';
  tid := public.shop_form_take('vendor', 'en', jsonb_build_object('text', 'Brand: Tarek'), 'mark-7777hhhh');
  select tk.assignee_role into role from public.tickets tk where tk.id = tid;
  if role is distinct from (select name from public.roles where id = 'vendors_followup') then raise exception 'the restored role did not take its ticket: %', role; end if;
  raise notice '30.5ب ok — دور ناقص: طلب + تنبيه فيه اسم الدور والعدد، والدور لما رجع أخد طلبه';
end $$;

-- ---------------------------------------------------------------- ترانزاكشن واحدة: الحدث التاني لو وقع، مفيش طلب
do $$
declare hit text := ''; n int;
begin
  delete from public.tickets; delete from public.shop_form_mark;
  create or replace function public.tmp_break_event() returns trigger language plpgsql as $b$
  begin
    if new.kind = 'message' then raise exception 'the second write is broken on purpose'; end if;
    return new;
  end $b$;
  create trigger tmp_break_event before insert on public.ticket_events for each row execute function public.tmp_break_event();
  begin
    perform public.shop_form_take('contact', 'ar', jsonb_build_object('text', 'رسالة'), 'mark-8888iiii');
  exception when others then hit := sqlerrm; end;
  drop trigger tmp_break_event on public.ticket_events;
  drop function public.tmp_break_event();
  if hit not like '%broken on purpose%' then raise exception 'the broken write did not stop the take: %', hit; end if;
  select count(*) into n from public.tickets tk;
  if n <> 0 then raise exception 'a ticket survived without its event (% rows)', n; end if;
  select count(*) into n from public.shop_form_mark m;
  if n <> 0 then raise exception 'the mark survived without the ticket (% rows)', n; end if;
  raise notice '30.5ج ok — الحدث التاني لو وقع: مفيش طلب ومفيش بصمة، الحاجة كلها وقعت مع بعض';
end $$;

-- ---------------------------------------------------------------- 30.7: إخفاء تقييم بيغيّر العدد والمتوسط، وبيسيب سطر في السجل
do $$
declare before_n int; after_n int; before_avg numeric; after_avg numeric; rev jsonb; p bigint; r jsonb;
begin
  reset role;
  -- أدمن: `has_perm` بيقرا البروفايل اللي `auth.uid()` بيرجّعه
  insert into auth.users (id, email) values ('33333333-3333-3333-3333-333333333333', 'rev@example.invalid')
    on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status)
    values ('33333333-3333-3333-3333-333333333333', 'تست', 'rev@example.invalid', 'admin', 'active')
    on conflict (id) do update set role_id = 'admin', status = 'active';
  perform set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333"}', true);
  select pr.id into p from public.products pr limit 1;
  if p is null then
    insert into public.products (id, name) values (990001, 'منتج للتست') returning id into p;
  end if;
  delete from public.sf_reviews r where r.product_id = p;
  insert into public.sf_reviews (id, product_id, rating, words, name, day) values
    (9001, p, 5, 'ممتاز', 'سارة', current_date),
    (9002, p, 3, 'عادي', 'محمود', current_date),
    (9003, p, 1, 'وحش', 'نور', current_date);
  select count(*), round(avg(rating)::numeric, 1) into before_n, before_avg from public.sf_reviews where product_id = p and hidden_at is null;
  rev := public.shop_review_hide(9003, true, 'سب وقلة أدب');
  select count(*), round(avg(r.rating)::numeric, 1) into after_n, after_avg from public.sf_reviews r where r.product_id = p and r.hidden_at is null;
  if after_n <> before_n - 1 then raise exception 'hiding did not lower the count: % → %', before_n, after_n; end if;
  if after_avg is not distinct from before_avg then raise exception 'hiding did not move the average: % → %', before_avg, after_avg; end if;
  if not exists (select 1 from public.activity_log where action = 'shop.review.hide' and entity_id = '9003') then
    raise exception 'no activity_log row for the hide';
  end if;
  rev := public.shop_review_hide(9003, false, 'اتظلم');
  select count(*) into after_n from public.sf_reviews r where r.product_id = p and r.hidden_at is null;
  if after_n <> before_n then raise exception 'showing it back did not restore the count: % (expected %)', after_n, before_n; end if;
  r := public.shop_reviews(jsonb_build_object('show', 'all'));
  if (r ->> 'count')::int <> before_n then raise exception 'shop_reviews counted % not %', r ->> 'count', before_n; end if;
  -- السبب مطلوب
  begin perform public.shop_review_hide(9001, true, ''); raise exception 'a hide without a reason was accepted';
  exception when others then if sqlerrm not like '%invalid: why%' then raise; end if; end;
  raise notice '30.7 ok — الإخفاء بيغيّر العدد والمتوسط، والسجل بيسجّل، والسبب مطلوب';
end $$;

-- ---------------------------------------------------------------- الفورمز للموقع: من غير أدوار
do $$
declare v jsonb;
begin
  v := public.shop_part_forms();
  if position('role' in v::text) > 0 then raise exception 'the site’s forms carry a role: %', v; end if;
  if position('"contract"' in v::text) = 0 then raise exception 'the contract link is missing from the site’s forms: %', v; end if;
  if (v -> 'kinds' -> 'vendor' ->> 'on')::boolean is distinct from true then raise exception 'vendor is off by default: %', v; end if;
  raise notice '30.1ب ok — الموقع بياخد الفورمز ولينك العقد، ومفيش أدوار';
end $$;

-- ---------------------------------------------------------------- الشكلين: في الداتابيز زي ما هم في الملف
do $$
declare f jsonb; g jsonb;
begin
  select shape into f from public.shop_shapes where kind = 'forms';
  select shape into g from public.shop_shapes where kind = 'search';
  if f is null or g is null then raise exception 'the forms/search shapes are not in shop_shapes'; end if;
  if not (f -> 'both' ? 'contract') then raise exception 'the forms shape has no contract link: %', f; end if;
  if not (f -> 'both' -> 'kinds' -> 'each' -> 'name' ? 'of') then raise exception 'the forms shape does not limit the kinds: %', f; end if;
  if not (g -> 'both' ? 'groups') then raise exception 'the search shape has no synonym groups: %', g; end if;
  if not (g -> 'ar' ? 'pins') or not (g -> 'en' ? 'popular') then raise exception 'the search shape is missing a language: %', g; end if;
  raise notice '30.1ج ok — شكل forms وشكل search في shop_shapes زي ما هم في doc-shapes';
end $$;

-- ---------------------------------------------------------------- 30.6ب: تجربة الكلمة بتلاقي اللي في المنشور وبس
do $$
declare out jsonb;
begin
  insert into public.products (id, name) values (990002, 'كرسي خشب') on conflict (id) do update set name = excluded.name;
  insert into public.sf_products (product_id, tags) values (990002, array['أثاث', 'wood'])
    on conflict (product_id) do update set tags = excluded.tags;
  out := public.shop_search_try('كرسي');
  if (out ->> 'count')::int < 1 then raise exception 'the trial found nothing for a name that is there: %', out; end if;
  out := public.shop_search_try('wood');
  if (out ->> 'count')::int < 1 then raise exception 'the trial does not read the tags: %', out; end if;
  out := public.shop_search_try('zzzznotaword');
  if (out ->> 'count')::int <> 0 then raise exception 'the trial found something for a word that is not there: %', out; end if;
  out := public.shop_search_try('  ');
  if (out ->> 'count')::int <> 0 then raise exception 'an empty word matched: %', out; end if;
  raise notice '30.6ب ok — التجربة بتلاقي الاسم والوسم، والفاضي والغريب صفر';
end $$;

rollback;
