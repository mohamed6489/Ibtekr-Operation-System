-- 0475 · SF-030 · v1 · 3c62fdc94e49
-- الفورمز (أربعة أنواع)، ومستند البحث، والتقييمات (قراية وإخفاء).
-- مفيش كتابة على الموقع الحقيقي من هنا: الدوال دي بتتنادى من الـ Worker (`store-forms`) أو من اللوحة.
--
-- مين بيفحص إيه: الفحص بالحرف (فاضي · غلط · طويل · مفتاح زيادة) في `form-kinds.js` — نفس الملف في الصفحة
-- والسيرفر — والـ Worker بيفحص قبل ما ينادي. الدالة هنا هي الكاتب: بتتأكد من النوع واللغة والحدود العامة،
-- وبتحوّل النص لطلب واحد، وبتمنع نفس الرسالة تاني. الحدود (الجهاز/الموقع) في `shop_rate_take` قبل كده.

-- ============ 1. نفس الرسالة مرة واحدة ============
-- المفتاح: اليوم (بتوقيت القاهرة) · الفورم · اللغة · بصمة النص. نفس النص في نفس اليوم = نفس الطلب.
create table if not exists public.shop_form_mark (
  day date not null,
  name text not null check (name in ('help', 'short', 'contact', 'vendor')),
  lang text not null check (lang in ('ar', 'en')),
  mark text not null check (char_length(mark) between 8 and 128),
  ticket_id bigint not null references public.tickets (id) on delete cascade,
  fallback boolean not null default false,
  at timestamptz not null default now(),
  primary key (day, name, lang, mark)
);
comment on table public.shop_form_mark is 'بصمة كل رسالة وصلت من الفورمز: يوم وفورم ولغة وبصمة، والطلب اللي اتولد منها.';
comment on column public.shop_form_mark.fallback is 'الطلب ده راح للإدارة لأن دوره مش موجود — بيتعدّ عشان التنبيه يقول كام واحد.';
alter table public.shop_form_mark enable row level security;
revoke all on table public.shop_form_mark from public, anon, authenticated;

/** يوم القاهرة للوقت ده: البصمة بتتقفل على اليوم بتوقيتنا، مش بتوقيت السيرفر. */
create or replace function public.shop_form_day(p_at timestamptz) returns date
language sql immutable as $day$ select (coalesce(p_at, now()) at time zone 'Africa/Cairo')::date $day$;

-- ============ 2. عنوان الطلب: من غير اسم ولا تليفون ولا إيميل ============
/**
 * عنوان الطلب من نوع الفورم بس. مفيش أي خانة من خانات الزبون بتدخل هنا — العنوان هو اللي بيبان في كل
 * قايمة وكل تنبيه، فأي اسم أو رقم جواه هو اللي بيتسرّب.
 */
create or replace function public.shop_form_title(p_name text) returns text
language sql immutable as $title$
  select case p_name
    when 'help' then 'رسالة من الموقع: نموذج المساعدة'
    when 'short' then 'رسالة من الموقع: نموذج سريع'
    when 'contact' then 'رسالة من الموقع: نموذج التواصل'
    when 'vendor' then 'رسالة من الموقع: نموذج المبتكرين'
  end
$title$;

-- ============ 3. وصلت قبل كده؟ ============
/**
 * بصمة الرسالة دي وصلت النهاردة؟ `{ ok: true, ticket }` لو وصلت، و`{ ok: false }` لو جديدة.
 * القراية بس — مابتنشئش ولا بتعدّل حاجة.
 */
create or replace function public.shop_form_in(p_id bigint, p_name text, p_lang text, p_mark text, p_ticket_id bigint, p_at timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public set jit = off
as $in$
declare
  v_ticket bigint;
begin
  select m.ticket_id into v_ticket
  from public.shop_form_mark m
  where m.day = public.shop_form_day(p_at)
    and m.name = p_name and m.lang = p_lang and m.mark = p_mark;
  if v_ticket is null then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'ticket', v_ticket);
end $in$;
revoke execute on function public.shop_form_in(bigint, text, text, text, bigint, timestamptz) from public, anon;
grant execute on function public.shop_form_in(bigint, text, text, text, bigint, timestamptz) to service_role;

-- ============ 4. الاستقبال ============
/**
 * رسالة فورم → طلب واحد في «طلبات الفريق»، وحدثين عليه. كله في ترانزاكشن واحدة: لو الحدث التاني وقع،
 * الطلب مابيفضلش — طلب من غير حدث أو حدث من غير طلب أسوأ من مفيش طلب.
 *
 * الدور: من `sf_site.data.forms.kinds.<النوع>.role` (افتراضيًا cs للثلاثة وvendors_followup للمبتكرين)،
 * والاسم من `ticket_label_canon` — لأن عمود `assignee_role` بيتحقق على أسماء الأدوار مش على معرّفاتها.
 * **دور مش موجود = الطلب بيتعمل، ورايح للإدارة، وتنبيه بيتفتح** فيه اسم الدور الناقص وعدد اللي راح للإدارة
 * النهاردة. الزبون مايتوهش، والفريق يعرف إن في دور بايظ.
 *
 * @param p_fields خانات الزبون (بعد الفحص) — بتتحول لنص الطلب.
 * @param p_mark بصمة نص الرسالة (HMAC) — بتمنع نفس الرسالة تتحوّل لطلبين.
 * @returns رقم الطلب.
 */
create or replace function public.shop_form_take(p_name text, p_lang text, p_fields jsonb, p_mark text)
returns bigint
language plpgsql security definer set search_path = public set jit = off
as $take$
declare
  v_day date := public.shop_form_day(now());
  v_title text := public.shop_form_title(p_name);
  v_role_id text;
  v_role text;
  v_fallback boolean := false;
  v_ticket bigint;
  v_old bigint;
  v_text text;
  v_who int;
  v_desc text;
begin
  if v_title is null then
    raise exception 'invalid: name' using errcode = '22023';
  end if;
  if p_lang not in ('ar', 'en') then
    raise exception 'invalid: lang' using errcode = '22023';
  end if;
  if p_mark is null or char_length(p_mark) < 8 then
    raise exception 'invalid: mark' using errcode = '22023';
  end if;

  -- نفس الرسالة النهاردة؟ نفس الطلب، من غير كتابة.
  select m.ticket_id into v_old from public.shop_form_mark m
  where m.day = v_day and m.name = p_name and m.lang = p_lang and m.mark = p_mark;
  if v_old is not null then
    return v_old;
  end if;

  v_text := btrim(coalesce(p_fields ->> 'text', ''));
  if char_length(v_text) < 1 then
    raise exception 'invalid: fields' using errcode = '22023';
  end if;
  if char_length(v_text) > 4000 then
    v_text := left(v_text, 4000);
  end if;

  -- الدور من الإعدادات، والافتراضي بحسب النوع
  v_role_id := coalesce(
    nullif(btrim(coalesce((select s.data -> 'forms' -> 'kinds' -> p_name ->> 'role' from public.sf_site s where s.lang = 'ar'), '')), ''),
    case p_name when 'vendor' then 'vendors_followup' else 'cs' end
  );
  -- الاسم من الأدوار نفسها: `ticket_label_canon` بتفهم الأسماء القديمة والمعرّفات القديمة، مش كل معرّف
  select r.name into v_role from public.roles r where r.id = v_role_id and not coalesce(r.hidden, false);
  if v_role is null then
    -- الدور مش موجود: الطلب بيتعمل، والتنبيه بيقول مين الناقص وكام واحد راح مكانه
    v_fallback := true;
    select r.name into v_role from public.roles r where r.id = 'admin';
    select count(*) into v_who from public.shop_form_mark m where m.day = v_day and m.fallback;
    insert into public.alerts (kind, title, body, role_id)
    values ('shop_form_role',
      'دور فورم مش موجود: ' || v_role_id,
      'الفورم «' || p_name || '» بيدور على دور «' || v_role_id || '» وهو مش موجود، فطلباته بتروح للإدارة. النهاردة: ' || (v_who + 1) || ' رسالة.',
      'admin');
  end if;

  -- العنوان نفسه بيبدأ بـ«رسالة من الموقع: …»، فمابنكرّرش البادئة في الوصف
  v_desc := v_title || ' (' || p_lang || ')' || E'\n' || v_text;

  insert into public.tickets (type, title, description, priority, assignee_role,
      created_by, created_by_name, created_by_role, status, created_at, last_update)
  values ('internal', left(v_title, 80), left(v_desc, 5000), 'normal', v_role,
      null, 'الموقع', 'الموقع', 'open', now(), now())
  returning id into v_ticket;

  insert into public.ticket_events (ticket_id, kind, actor, actor_name, actor_role, text, at) values
    (v_ticket, 'event', null, 'الموقع', 'الموقع', 'الموقع فتح الطلب وعيّنه لدور «' || v_role || '»', now()),
    (v_ticket, 'message', null, 'الموقع', 'الموقع', left(v_desc, 5000), now());

  insert into public.shop_form_mark (day, name, lang, mark, ticket_id, fallback, at)
  values (v_day, p_name, p_lang, p_mark, v_ticket, v_fallback, now());

  return v_ticket;
end $take$;
revoke execute on function public.shop_form_take(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.shop_form_take(text, text, jsonb, text) to service_role;

-- ============ 5. اللي الموقع بيقراه: الفورمز الشغّالة ولينك العقد ============
/** الفورمز اللي بتتعرض على الموقع، ولينك عقد المبتكر. **مفيش أدوار هنا** — الأدوار داخلية. */
create or replace function public.shop_part_forms() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off
as $part$
declare
  v jsonb;
  v_kinds jsonb;
begin
  select s.data -> 'forms' into v from public.sf_site s where s.lang = 'ar';
  v_kinds := coalesce(v -> 'kinds', '{}'::jsonb);
  return jsonb_build_object(
    'contract', coalesce(v ->> 'contract', ''),
    'kinds', jsonb_build_object(
      'help', jsonb_build_object('on', coalesce((v_kinds -> 'help' ->> 'on')::boolean, true)),
      'short', jsonb_build_object('on', coalesce((v_kinds -> 'short' ->> 'on')::boolean, true)),
      'contact', jsonb_build_object('on', coalesce((v_kinds -> 'contact' ->> 'on')::boolean, true)),
      'vendor', jsonb_build_object('on', coalesce((v_kinds -> 'vendor' ->> 'on')::boolean, true))
    )
  );
end $part$;
revoke execute on function public.shop_part_forms() from public, anon;
grant execute on function public.shop_part_forms() to authenticated, service_role;


-- ============ 6ب. تجربة كلمة: النتايج بالمنشور جنب المسودة ============
/**
 * «جرّب كلمة» في شاشة البحث: عدد المنتجات اللي الكلمة بتلاقيها في المنشور، وأرقامها (50 بالكتير).
 * **دي تجربة على اسم المنتج ووسومه** (`sf_products.tags` = «كلام بحث»)، مش محرّك بحث الموقع كله — المحرّك
 * في الـ Worker وبيقرا المستند المنشور. البريف بيطلب الخانة دي جنب المسودة، والفرق مكتوب هنا عشان مايتوهش.
 */
create or replace function public.shop_search_try(p_word text) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off
as $try$
declare
  w text := lower(btrim(coalesce(p_word, '')));
  ids jsonb;
  n int;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  if w = '' then
    return jsonb_build_object('count', 0, 'ids', '[]'::jsonb);
  end if;
  select coalesce(jsonb_agg(x.product_id order by x.product_id), '[]'::jsonb), count(*) into ids, n from (
    select sp.product_id
    from public.sf_products sp
    join public.products p on p.id = sp.product_id
    where lower(coalesce(p.name, '')) like '%' || w || '%'
       or lower(coalesce(sp.seo_title, '')) like '%' || w || '%'
       or exists (select 1 from unnest(sp.tags) t where lower(t) like '%' || w || '%')
    limit 50
  ) x;
  return jsonb_build_object('count', n, 'ids', ids);
end $try$;
revoke execute on function public.shop_search_try(text) from public, anon;
grant execute on function public.shop_search_try(text) to authenticated, service_role;

-- ============ 6. التقييمات: قراية، وإخفاء بسبب ============
/**
 * تقييمات المنتجات للوحة: العدد والمتوسط وكل تقييم بحالته. **`customer_ratings` مش هنا ومابيتعرضش أبدًا** —
 * دي تقييم الفريق للزبون، ومكانها مش الموقع.
 */
create or replace function public.shop_reviews(p_ask jsonb) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off
as $rev$
declare
  v_show text := coalesce(p_ask ->> 'show', 'all');
  v_q text := btrim(coalesce(p_ask ->> 'q', ''));
  v_page int := greatest(1, coalesce((p_ask ->> 'page')::int, 1));
  v_size int := least(50, greatest(1, coalesce((p_ask ->> 'size')::int, 20)));
  v_items jsonb;
  v_total int;
  v_avg numeric;
  v_all int;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  select count(*), round(avg(r.rating)::numeric, 1) into v_all, v_avg from public.sf_reviews r where r.hidden_at is null;
  select count(*) into v_total
  from public.sf_reviews r
  where (v_show = 'all'
      or (v_show = 'shown' and r.hidden_at is null)
      or (v_show = 'hidden' and r.hidden_at is not null))
    and (v_q = '' or r.words ilike '%' || v_q || '%' or r.name ilike '%' || v_q || '%' or r.product_id::text = v_q);
  select coalesce(jsonb_agg(x order by x_day desc, x_id desc), '[]'::jsonb) into v_items from (
    select r.id as x_id, r.day as x_day,
      jsonb_build_object('id', r.id, 'product', r.product_id, 'rating', r.rating, 'words', coalesce(r.words, ''),
        'name', coalesce(r.name, ''), 'day', r.day, 'hidden', r.hidden_at is not null,
        'why', coalesce(r.hidden_why, '')) as x
    from public.sf_reviews r
    where (v_show = 'all'
        or (v_show = 'shown' and r.hidden_at is null)
        or (v_show = 'hidden' and r.hidden_at is not null))
      and (v_q = '' or r.words ilike '%' || v_q || '%' or r.name ilike '%' || v_q || '%' or r.product_id::text = v_q)
    order by r.day desc nulls last, r.id desc
    limit v_size offset (v_page - 1) * v_size
  ) t;
  return jsonb_build_object('ok', true, 'count', v_all, 'average', coalesce(v_avg, 0),
    'total', v_total, 'page', v_page, 'pages', greatest(1, (v_total + v_size - 1) / v_size), 'items', v_items);
end $rev$;
revoke execute on function public.shop_reviews(jsonb) from public, anon;
grant execute on function public.shop_reviews(jsonb) to authenticated, service_role;

/**
 * إخفاء تقييم أو رجوعه، بسببه. السبب مطلوب في الحالتين — الإخفاء من غير سبب بيبان زي الحذف،
 * والرجوع من غير سبب بيسيب اللي بعده مش عارف ليه اتشال. وسطر في `activity_log` بالرقم.
 */
create or replace function public.shop_review_hide(p_id bigint, p_hide boolean, p_why text) returns jsonb
language plpgsql security definer set search_path = public set jit = off
as $hide$
declare
  v_why text := btrim(coalesce(p_why, ''));
  v_old public.sf_reviews;
begin
  if public.has_perm('store.edit') = 'N' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  if char_length(v_why) < 3 then
    raise exception 'invalid: why' using errcode = '22023';
  end if;
  select * into v_old from public.sf_reviews r where r.id = p_id;
  if v_old.id is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  update public.sf_reviews r set
    hidden_at = case when p_hide then now() else null end,
    hidden_by = case when p_hide then coalesce(auth.uid()::text, 'اللوحة') else null end,
    hidden_why = case when p_hide then left(v_why, 200) else left('اتشال بسبب: ' || v_why, 200) end,
    updated_at = now()
  where r.id = p_id;
  insert into public.activity_log (at, actor, action, entity, entity_id, old_value, new_value)
  values (now(), auth.uid(), case when p_hide then 'shop.review.hide' else 'shop.review.show' end,
    'sf_reviews', p_id::text,
    jsonb_build_object('hidden', v_old.hidden_at is not null, 'why', coalesce(v_old.hidden_why, '')),
    jsonb_build_object('hidden', p_hide, 'why', v_why));
  return jsonb_build_object('ok', true, 'id', p_id, 'hidden', p_hide);
end $hide$;
revoke execute on function public.shop_review_hide(bigint, boolean, text) from public, anon;
grant execute on function public.shop_review_hide(bigint, boolean, text) to authenticated, service_role;

-- ============ 7. شكلين جديدين للوحة: الفورمز والبحث ============
-- نفس الشكل اللي في `doc-shapes.js` (التلاتة نسخة واحدة). الشكل هنا عشان `shop_doc_ok` في الداتابيز تفحص بيه.
insert into public.shop_shapes (kind, shape, money, site, tell) values
  ('forms', '{"both": {"contract": {"t": "link", "label": "لينك عقد المبتكر", "max": 300}, "kinds": {"t": "list", "max": 4, "label": "الفورمز", "each": {"name": {"t": "choice", "req": true, "of": ["help", "short", "contact", "vendor"], "label": "الفورم"}, "on": {"t": "bool", "label": "شغّال"}, "role": {"t": "words", "label": "الدور اللي بيستقبل", "max": 40}}}}}'::jsonb, false, true, true),
  ('search', '{"both": {"groups": {"t": "list", "max": 60, "label": "كلام مرادف", "each": {"words": {"t": "list", "max": 12, "label": "الكلمات", "each": {"word": {"t": "words", "req": true, "max": 40}}}}}}, "en": {"pins": {"t": "list", "max": 10, "label": "نتايج مثبّتة", "each": {"words": {"t": "words", "req": true, "max": 100, "label": "الكلمة"}, "ids": {"t": "words", "max": 200, "label": "أرقام المنتجات"}}}, "popular": {"t": "list", "max": 12, "label": "الأقسام الأشهر", "each": {"label": {"t": "words", "req": true, "max": 40, "label": "الاسم"}, "to": {"t": "link", "req": true, "label": "الرابط"}, "pic": {"t": "pic", "label": "الصورة"}}}}, "ar": {"pins": {"t": "list", "max": 10, "label": "نتايج مثبّتة", "each": {"words": {"t": "words", "req": true, "max": 100, "label": "الكلمة"}, "ids": {"t": "words", "max": 200, "label": "أرقام المنتجات"}}}, "popular": {"t": "list", "max": 12, "label": "الأقسام الأشهر", "each": {"label": {"t": "words", "req": true, "max": 40, "label": "الاسم"}, "to": {"t": "link", "req": true, "label": "الرابط"}, "pic": {"t": "pic", "label": "الصورة"}}}}}'::jsonb, false, true, true)
on conflict (kind) do update
  set shape = excluded.shape, money = excluded.money, site = excluded.site, tell = excluded.tell;
