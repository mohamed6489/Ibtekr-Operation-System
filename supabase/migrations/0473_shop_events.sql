-- 0473 — أحداث الإعلانات (brief-SF-028 §2/§3): صف لكل (أوردر، منصة) في نفس معاملة الأوردر، والإرسال بطابور SF-027.
-- اللي بيتكتب: الرقم والمنصة والحالة وبس — مفيش اسم ولا عنوان ولا IP ولا إجابة تخصيص. القيم بتتحسب وقت الإرسال.

create table if not exists public.shop_event_out (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  platform text not null check (platform in ('meta', 'tiktok', 'ga4')),
  event_id text not null,
  state text not null default 'waiting' check (state in ('waiting', 'sending', 'sent', 'dropped', 'failed', 'trial')),
  tries integer not null default 0 check (tries >= 0),
  next_at timestamptz not null default now(),
  sent_at timestamptz,
  why text check (why is null or char_length(why) <= 200),
  created_at timestamptz not null default now(),
  unique (order_id, platform)
);
create index if not exists shop_event_out_due_idx on public.shop_event_out (state, next_at) where state = 'waiting';

/**
 * مفاتيح رسالة المنصة — **قايمة مكتوبة**. مفيش مفتاح بيتحسب برّه دي، ومفيش اسم ولا عنوان ولا IP.
 * @returns الأسامي المسموحة في رسالة الإعلان.
 */
create or replace function public.shop_ads_keys() returns text[]
language sql immutable as $$
  select array['email', 'phone', 'fbp', 'fbc', 'ttclid', 'ua', 'event_source_url'];
$$;

/**
 * القيمة المشفّرة اللي المنصة بتطلبها: SHA-256 بعد التوحيد اللي هي طالباه.
 * التليفون: أرقام بس، وبعدين «00» بتتشال، والصفر اللي في الأول بيتحوّل لكود البلد 20.
 * الإيميل: حروف صغيرة وبعد شيل المسافات.
 * @param p_kind `email` أو `phone`.
 * @param p_value القيمة زي ما الزبون كتبها.
 * @returns 64 حرف hex، أو null لو القيمة مش صالحة.
 */
create or replace function public.shop_ads_hash(p_kind text, p_value text) returns text
language plpgsql immutable as $$
declare v text;
begin
  if p_kind = 'email' then
    v := lower(btrim(coalesce(p_value, '')));
    if v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then return null; end if;
  elsif p_kind = 'phone' then
    v := regexp_replace(coalesce(p_value, ''), '[^0-9]', '', 'g');
    if v like '00%' then v := substr(v, 3); end if;
    if v like '0%' then v := '20' || substr(v, 2); end if;
    if length(v) < 10 or length(v) > 15 then return null; end if;
  else
    return null;
  end if;
  return encode(sha256(convert_to(v, 'UTF8')), 'hex');
end $$;

/**
 * شكل رقم كل منصة — والرقم اللي في اللوحة بيتحفظ بنفس الشكل ده (brief §3 · 28.5).
 * ميتا 10–20 رقم · تيك توك حروف كبيرة وأرقام 15–30 · ‏GA4 ‏`G-` + 6–12 · الإعلانات `AW-` + 6–12 · Clarity 6–14 حرف صغير/رقم.
 * @param p_platform `meta` · `tiktok` · `ga4` · `ads` · `clarity`.
 * @param p_value الرقم زي ما اتكتب.
 * @returns true لو شكله صح — و`GTM-` مرفوض في كل الحالات.
 */
create or replace function public.shop_pixel_ok(p_platform text, p_value text) returns boolean
language sql immutable as $$
  select case
    when p_value is null then false
    when p_platform = 'meta' then p_value ~ '^[0-9]{10,20}$'
    when p_platform = 'tiktok' then p_value ~ '^[A-Z0-9]{15,30}$'
    when p_platform = 'ga4' then p_value ~ '^G-[A-Z0-9]{6,12}$'
    when p_platform = 'ads' then p_value ~ '^AW-[0-9]{6,12}$'
    when p_platform = 'clarity' then p_value ~ '^[a-z0-9]{6,14}$'
    else false
  end
$$;

/**
 * الأوردر اتسجل: صف لكل منصة شغّالة، في نفس المعاملة. التريجر جوّه `exception` — مشكلة في الطابور عمرها ما توقّف أوردر.
 * @returns null دايماً.
 */
create or replace function public.shop_event_touch() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_doc jsonb; v_platform text;
begin
  begin
    if coalesce(new.origin, 'woo') <> 'store' then return null; end if;
    select live into v_doc from public.shop_docs where kind = 'tracking' and key = '';
    -- مفيش مستند أو مفيش رقم للمنصة = المنصة مش شغّالة، ومفيش صف
    for v_platform in select p from unnest(array['meta', 'tiktok', 'ga4']) p loop
      if coalesce((v_doc #>> array['both', v_platform]), '') <> '' then
        insert into public.shop_event_out (order_id, platform, event_id, state, next_at)
        values (new.id, v_platform, 'order-' || new.number, 'waiting', now())
        on conflict (order_id, platform) do nothing;
      end if;
    end loop;
  exception when others then
    return null;
  end;
  return null;
end $$;
revoke execute on function public.shop_event_touch() from public, anon, authenticated;
drop trigger if exists shop_event_placed on public.orders;
create trigger shop_event_placed after insert on public.orders
  for each row when (new.origin = 'store') execute function public.shop_event_touch();

revoke execute on function public.shop_ads_keys() from public, anon;
revoke execute on function public.shop_ads_hash(text, text) from public, anon;
revoke execute on function public.shop_pixel_ok(text, text) from public, anon;
grant execute on function public.shop_ads_keys() to authenticated, service_role;
grant execute on function public.shop_ads_hash(text, text) to service_role;
grant execute on function public.shop_pixel_ok(text, text) to authenticated, service_role;
revoke all on public.shop_event_out from public, anon, authenticated;
grant select, insert, update, delete on public.shop_event_out to service_role;


-- ---------------------------------------------------------------- السياسة في مكان واحد: سلم الإعادة وقرار الاستسلام
/**
 * وقت الإعادة بعد محاولة فاشلة — **السياسة الوحيدة** اللي الطابورين بيقروا منها (إيميلات وأحداث).
 * @param p_tries عدد المحاولات اللي اتعملت.
 * @returns المدة لحد المحاولة الجاية.
 */
create or replace function public.shop_out_next(p_tries integer) returns interval
language sql immutable as $$
  select case coalesce(p_tries, 0)
           when 1 then interval '1 minute'
           when 2 then interval '5 minutes'
           when 3 then interval '30 minutes'
           else interval '3 hours'
         end;
$$;

/**
 * خلاص نستسلم؟ (وبعدها صف في `alerts`). نفس القرار للطابورين.
 * @param p_tries عدد المحاولات.
 * @returns true لو عدّى الحد.
 */
create or replace function public.shop_out_gave_up(p_tries integer) returns boolean
language sql immutable as $$ select coalesce(p_tries, 0) >= 5 $$;
revoke execute on function public.shop_out_next(integer) from public, anon, authenticated;
revoke execute on function public.shop_out_gave_up(integer) from public, anon, authenticated;
grant execute on function public.shop_out_next(integer) to service_role;
grant execute on function public.shop_out_gave_up(integer) to service_role;

-- ---------------------------------------------------------------- أسامي الأسرار: توكنين جداد، والقايمة تفضل مقفولة
create or replace function public.app_secret_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name in ('woo', 'anthropic', 'openai', 'gemini', 'elevenlabs', 'higgsfield', 'magnific_api', 'resend',
                    'airtable', 'sheets', 'paymob', 'bosta', 'n8n', 'github', 'figma',
                    'meta_capi', 'tiktok_events')
      or p_name ~ '^(mcp|custom)_[a-z0-9][a-z0-9_]{0,39}$'
$$;
revoke execute on function public.app_secret_name_ok(text) from public, anon;
grant execute on function public.app_secret_name_ok(text) to authenticated, service_role;

-- ---------------------------------------------------------------- الأخذ والنتيجة: نفس سلم الإعادة بتاع طابور الإيميل
/**
 * اللي مستحق من أحداث الإعلانات، بـ`for update skip locked`. زي `shop_out_take` بالحرف.
 * @param p_most أقصى عدد.
 * @returns الصفوف اللي اتاخدت (في وضع التجربة بتتقفل `trial` ومابتناديش حاجة).
 */
create or replace function public.shop_event_take(p_most integer default 20)
returns setof public.shop_event_out
language plpgsql volatile security definer set search_path = public as $$
declare v_live boolean; v_ids bigint[];
begin
  select coalesce((s.data ->> 'live')::boolean, false) into v_live from public.settings s where s.section = 'shop_mode';
  select array_agg(x.id) into v_ids from (
    select e.id from public.shop_event_out e
     where e.state = 'waiting' and e.next_at <= now()
     order by e.next_at, e.id
     limit greatest(1, least(coalesce(p_most, 20), 100))
     for update skip locked) x;
  if v_ids is null then return; end if;
  if not coalesce(v_live, false) then
    update public.shop_event_out set state = 'trial', why = 'trial' where id = any(v_ids);
    return query select * from public.shop_event_out where id = any(v_ids);
    return;
  end if;
  update public.shop_event_out e
     set state = 'sending', tries = e.tries + 1, next_at = now() + interval '10 minutes'
   where e.id = any(v_ids);
  return query select * from public.shop_event_out where id = any(v_ids);
end $$;
revoke execute on function public.shop_event_take(integer) from public, anon, authenticated;
grant execute on function public.shop_event_take(integer) to service_role;

/**
 * نتيجة الإرسال: `sent` · `failed` (إعادة بعد 1 و5 و30 دقيقة و3 ساعات، وبعد خمس محاولات `failed` وصف في alerts) · `dropped`.
 * @returns عدد الصفوف اللي اتغيّرت.
 */
create or replace function public.shop_event_done(p_id bigint, p_state text, p_why text default null) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_back interval; v_tries integer; v_platform text; v_order bigint;
begin
  if p_state is null or p_state not in ('sent', 'failed', 'dropped') then
    raise exception 'invalid: state' using errcode = '22023';
  end if;
  select tries, platform, order_id into v_tries, v_platform, v_order from public.shop_event_out where id = p_id;
  if not found then return 0; end if;
  if p_state = 'failed' then
    v_back := public.shop_out_next(v_tries);
    update public.shop_event_out
       set state = case when public.shop_out_gave_up(v_tries) then 'failed' else 'waiting' end,
           next_at = now() + v_back, why = left(coalesce(p_why, 'failed'), 200)
     where id = p_id;
    if public.shop_out_gave_up(v_tries) then
      insert into public.alerts (kind, title, body, entity, entity_id)
      values ('shop_event', 'حدث إعلان ماطلعش', 'صف ' || p_id || ' · ' || v_platform, 'shop_event_out', p_id::text);
    end if;
  else
    update public.shop_event_out set state = p_state, sent_at = case when p_state = 'sent' then now() end,
           why = left(p_why, 200) where id = p_id;
  end if;
  return 1;
end $$;
revoke execute on function public.shop_event_done(bigint, text, text) from public, anon, authenticated;
grant execute on function public.shop_event_done(bigint, text, text) to service_role;

/** عدد المستحق — صفر يعني مفيش نداء (نفس قاعدة 27.7). */
create or replace function public.shop_event_due() returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::integer from public.shop_event_out where state = 'waiting' and next_at <= now();
$$;
revoke execute on function public.shop_event_due() from public, anon, authenticated;
grant execute on function public.shop_event_due() to service_role;

/** المهمة الدقيقة بتاعة الإعلانات: بتشوف العدّاد، ولو صفر مابتناديش حاجة. */
create or replace function public.shop_event_run() returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_due integer;
begin
  v_due := public.shop_event_due();
  if v_due = 0 then return 0; end if;
  begin
    perform public.shop_out_poke('ad');
  exception when others then null;
  end;
  return v_due;
end $$;
revoke execute on function public.shop_event_run() from public, anon, authenticated;
grant execute on function public.shop_event_run() to service_role;

-- المهمة كل دقيقة — نفس نمط shop-out-run في 0472 (و0056): لو pg_cron مش موجود مابنعملش حاجة
do $$
begin
  if to_regnamespace('cron') is null then
    raise notice '0473: pg_cron is not here — shop-event-run is not scheduled';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'shop-event-run') then perform cron.unschedule('shop-event-run'); end if;
  perform cron.schedule('shop-event-run', '* * * * *', 'select public.shop_event_run()');
end $$;

-- ---------------------------------------------------------------- قراية وقت الإرسال: الرقم والقيمة والأوردر وأرقام المنصات
/**
 * كل اللي رسالة الإعلان محتاجاه عن أوردر، وقت الإرسال — قراية واحدة. الأوردر من `shop_order_view`
 * بشيل الشارع والتليفون والاسم الكامل (زي `shop_mail_book`)، وأرقام المنصات من مستند `tracking` المنشور.
 * @param p_order رقم الأوردر.
 * @returns الكائن، أو null لو الأوردر مش موجود.
 */
create or replace function public.shop_ads_book(p_order bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'number', o.number,
    'value', (s.sums ->> 'total')::numeric,
    'at', o.placed_at,
    'order', (public.shop_order_view(s.order_id) #- '{to,street}' #- '{to,phone}' #- '{to,name}'),
    -- مصدر الزيارة من `orders.raw` (SF-034 بيكتبه من `sf:from` + الكوكيز)، مش من `shop_orders.source` (نص: 'store'/'woo')
    'from', jsonb_build_object(
      'fbp', o.raw #>> '{meta_data,fbp}', 'fbc', o.raw #>> '{meta_data,fbc}',
      'ttclid', o.raw #>> '{meta_data,ttclid}', 'ua', o.raw #>> '{meta_data,ua}',
      'url', o.raw #>> '{meta_data,url}'),
    'pixels', jsonb_build_object(
      'meta', nullif(t.live #>> '{both,meta}', ''),
      'tiktok', nullif(t.live #>> '{both,tiktok}', ''),
      'ga4', nullif(t.live #>> '{both,ga4}', '')))
  from public.shop_orders s
  join public.orders o on o.id = s.order_id
  left join public.shop_docs t on t.kind = 'tracking' and t.key = ''
  where s.order_id = p_order;
$$;
revoke execute on function public.shop_ads_book(bigint) from public, anon, authenticated;
grant execute on function public.shop_ads_book(bigint) to service_role;

-- ---------------------------------------------------------------- الفيدز: 500 منتج في المرة، والباقي بيتحسب ويُقال
/**
 * منتجات فيد واحد، صفحة صفحة — الـ Worker بيطلّعها `stream` من غير ما يجمّعها في الذاكرة.
 * نفس قواعد `feed-row.js` بالحرف: مخفي/مسودّة/في المهملات = لأ · من غير سعر = لأ · من غير صورة = لأ.
 * @param p_name اسم الفيد (من مستند `feeds`: `list[].path`).
 * @param p_page رقم الصفحة (1 = أول 500).
 * @returns صفوف: ترتيب ثابت (`seq`) والمنتج كما هو في المِرور — الشكل بيتعمل في `feed-row.js`.
 */
create or replace function public.sf_feed(p_name text, p_page integer default 1)
returns table (seq bigint, product jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  with feed as (
    select coalesce(l.elem ->> 'lang', 'ar') as lang, coalesce((l.elem ->> 'on')::boolean, true) as on_off
      from public.shop_docs d, jsonb_array_elements(coalesce(d.live -> 'both' -> 'list', '[]'::jsonb)) as l(elem)
     where d.kind = 'feeds' and d.key = '' and l.elem ->> 'path' = p_name
     limit 1
  ), pick as (
    select p.id,
           row_number() over (order by p.id) as n,
           jsonb_build_object(
             'id', p.id, 'sku', p.sku, 'name', p.name, 'permalink', p.permalink,
             'description', p.raw #>> '{description}',
             'image', p.image_url, 'images', coalesce(p.photos, '[]'::jsonb),
             'price', p.price, 'regular_price', p.regular_price, 'sale_price', p.sale_price,
             'stock_status', p.stock_status, 'manage_stock', p.manage_stock, 'stock_quantity', p.stock_quantity,
             'backorders', p.backorders, 'parent_id', p.raw #>> '{parent_id}',
             'color', p.attrs #>> '{pa_color}', 'size', p.attrs #>> '{pa_size}',
             'material', p.attrs #>> '{pa_material}', 'style', p.attrs #>> '{pa_style}') as product
      from public.products p, feed f
     where coalesce(f.on_off, true)
       and p.trashed_at is null
       and coalesce(p.status, 'publish') not in ('draft', 'trash', 'private')
       and coalesce(p.sale_price, p.regular_price, p.price) > 0
       and coalesce(p.image_url, '') <> ''
       and (f.lang = 'ar' or p.lang is null or p.lang = f.lang)
  )
  select n, product from pick
   where n > (greatest(coalesce(p_page, 1), 1) - 1) * 500 and n <= greatest(coalesce(p_page, 1), 1) * 500
   order by n;
$$;
revoke execute on function public.sf_feed(text, integer) from public, anon;
grant execute on function public.sf_feed(text, integer) to authenticated, service_role;

/**
 * الشاشة بتقول كام دخل وكام لأ وليه — من نفس الشروط اللي `sf_feed` بيقرا بيها.
 * @param p_name اسم الفيد.
 * @returns `{in, out, why:{hidden, no_price, no_image, off}}`.
 */
create or replace function public.sf_feed_say(p_name text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with feed as (
    select coalesce(l.elem ->> 'lang', 'ar') as lang, coalesce((l.elem ->> 'on')::boolean, true) as on_off
      from public.shop_docs d, jsonb_array_elements(coalesce(d.live -> 'both' -> 'list', '[]'::jsonb)) as l(elem)
     where d.kind = 'feeds' and d.key = '' and l.elem ->> 'path' = p_name
     limit 1
  ), all_p as (
    select p.*, f.lang as feed_lang, coalesce(f.on_off, true) as feed_on from public.products p, feed f
  )
  select jsonb_build_object(
    'in', count(*) filter (where feed_on and trashed_at is null and coalesce(status, 'publish') not in ('draft','trash','private')
                              and coalesce(sale_price, regular_price, price) > 0 and coalesce(image_url, '') <> ''),
    'out', count(*) filter (where not (feed_on and trashed_at is null and coalesce(status, 'publish') not in ('draft','trash','private')
                              and coalesce(sale_price, regular_price, price) > 0 and coalesce(image_url, '') <> '')),
    'why', jsonb_build_object(
      'off', count(*) filter (where not feed_on),
      'hidden', count(*) filter (where feed_on and (trashed_at is not null or coalesce(status, 'publish') in ('draft','trash','private'))),
      'no_price', count(*) filter (where feed_on and trashed_at is null and coalesce(status, 'publish') not in ('draft','trash','private')
                                    and coalesce(sale_price, regular_price, price) is null),
      'no_image', count(*) filter (where feed_on and trashed_at is null and coalesce(status, 'publish') not in ('draft','trash','private')
                                    and coalesce(sale_price, regular_price, price) > 0 and coalesce(image_url, '') = '')))
  from all_p;
$$;
revoke execute on function public.sf_feed_say(text) from public, anon;
grant execute on function public.sf_feed_say(text) to authenticated, service_role;

-- ---------------------------------------------------------------- أرقام المنصات وقت الحفظ: الشكل في الداتابيز كمان
/**
 * مستند «التتبع» بيتحفظ بأرقام شكلها صح بس — نفس `shop_pixel_ok`. الشاشة بتسأل قبله، والباب بيسأل هنا،
 * فالرقم الغلط بيترفض **باسم الخانة** (`both.meta`)، ومابيتحفظش.
 * @returns null — تريجر before، وبيرمي استثناء لو الرقم غلط.
 */
create or replace function public.shop_tracking_ok() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; v text;
begin
  if new.kind <> 'tracking' then return new; end if;
  foreach k in array array['meta', 'tiktok', 'ga4', 'ads', 'clarity'] loop
    v := new.live #>> array['both', k];
    if coalesce(v, '') <> '' and not public.shop_pixel_ok(k, v) then
      raise exception 'shop_docs.both.% — not-a-number', k using errcode = '22023';
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.shop_tracking_ok() from public, anon, authenticated;
drop trigger if exists shop_tracking_ok on public.shop_docs;
create trigger shop_tracking_ok before insert or update on public.shop_docs
  for each row execute function public.shop_tracking_ok();


-- ---------------------------------------------------------------- الدوال بتقرا التوكنين الجداد من Vault
-- (نسخة من 0056 بالحرف + حالتين جداد: meta_capi → META_CAPI · tiktok_events → TIKTOK_EVENTS)
create or replace function public.app_secret_env() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_out jsonb := '{}'::jsonb;
  r record;
  v jsonb;
begin
  if coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  if to_regclass('vault.decrypted_secrets') is null then return v_out; end if;
  for r in select s.name, s.decrypted_secret from vault.decrypted_secrets s where s.name like 'app\_%' loop
    begin v := r.decrypted_secret::jsonb; exception when others then v := null; end;
    if v is null or jsonb_typeof(v) <> 'object' then continue; end if;
    case r.name
      when 'app_woo' then
        v_out := v_out || jsonb_strip_nulls(jsonb_build_object('WOO_URL', v ->> 'url', 'WOO_CK', v ->> 'ck', 'WOO_CS', v ->> 'cs',
                   'WOO_WP_USER', v ->> 'wp_user', 'WOO_WP_APP_PASSWORD', v ->> 'wp_app_password',
                   'WOO_PUSH_ENABLED', case when v ? 'push' then case when (v ->> 'push') in ('1', 'true') then '1' else '0' end end));
      when 'app_anthropic' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('ANTHROPIC_API_KEY', v ->> 'key'));
      when 'app_openai' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('OPENAI_API_KEY', v ->> 'key'));
      when 'app_gemini' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('GEMINI_API_KEY', v ->> 'key'));
      when 'app_elevenlabs' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('ELEVENLABS_API_KEY', v ->> 'key'));
      when 'app_higgsfield' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('HIGGSFIELD_API_KEY', v ->> 'key', 'HIGGSFIELD_API_SECRET', v ->> 'secret'));
      when 'app_magnific_api' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('MAGNIFIC_API_KEY', v ->> 'key'));
      when 'app_resend' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('RESEND_API_KEY', v ->> 'key', 'RESEND_FROM', v ->> 'from'));
      when 'app_meta_capi' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('META_CAPI', v ->> 'key'));
      when 'app_tiktok_events' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('TIKTOK_EVENTS', v ->> 'key'));
      else null;
    end case;
  end loop;
  return v_out;
end
$$;
revoke execute on function public.app_secret_get(text) from public, anon, authenticated;
revoke execute on function public.app_secret_set(text, text) from public, anon, authenticated;
revoke execute on function public.app_secret_env() from public, anon, authenticated;
grant execute on function public.app_secret_env() to service_role;
