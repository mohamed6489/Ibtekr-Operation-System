-- 0458 · SF-034 · v1 · 3c62fdc94e49 · 30 ديسمبر 2026
-- الأوردر: ضغطة واحدة، أوردر واحد. الجزء الأول: الأرقام والمفتاح — اللي بيخلي إعادة الضغطة ما تعملش أوردر تاني.
-- العقد §5 و§6: التسلسلات بتبدأ من 10,000,000 و1,000,000,000,000، والأوردر بيفضل في `orders` وده سطره هو.

-- أرقام الأوردرات والسطور: بتبدأ بعيد عن أرقام ووكومرس لحد يوم النقل
create sequence if not exists public.shop_order_no start with 10000000 increment by 1;
create sequence if not exists public.shop_line_no start with 1000000000000 increment by 1;

comment on sequence public.shop_order_no is 'رقم الأوردر في المتجر الجديد: من 10,000,000، وبعيد عن أرقام ووكومرس.';
comment on sequence public.shop_line_no is 'رقم سطر الأوردر: من 1,000,000,000,000.';

-- سطر المتجر لكل أوردر: المفتاح اللي الضغطة جت بيه، وبصمة اللي اتطلب، واللي الزبون وافق عليه
create table if not exists public.shop_orders (
  order_id bigint primary key references public.orders (id) on delete cascade,
  key uuid not null unique,
  ask_hash text not null check (ask_hash ~ '^[0-9a-f]{64}$'),
  sums jsonb not null default '{}'::jsonb,
  taken jsonb not null default '[]'::jsonb,
  token_hash text,
  told_at timestamptz,
  origin text not null default 'store',
  key_at timestamptz not null default now()
);

comment on table public.shop_orders is 'سطر المتجر لكل أوردر: المفتاح، وبصمة الطلب، واللي الزبون وافق عليه.';
comment on column public.shop_orders.key is 'المفتاح اللي الصفحة عملته أول ما فتحت: نفس المفتاح = نفس الأوردر، مهما اتعادت الضغطة.';
comment on column public.shop_orders.ask_hash is
  'SHA-256 للي اتطلب (السطور والأكواد والاسم والعنوان والدفع). مختلف = المفتاح اتستعمل في طلب تاني.';
comment on column public.shop_orders.sums is 'الإجمالي والميعاد والعربون والصور زي ما الزبون وافق عليها: مفيش حاجة بتتحسب تاني بعد كده.';
comment on column public.shop_orders.taken is 'اللي اتاخد من المخزون: سطر سطر، صاحبه وأرقام اللغتين والكمية والحالة قبلها.';

alter table public.shop_orders enable row level security;
revoke all on table public.shop_orders from public, anon, authenticated;
grant select, insert, update, delete on table public.shop_orders to service_role;

-- مين ماسك المفتاح دلوقتي: أول طلب بياخده 30 ثانية، والتاني بيستنى ويسأل عن الأوردر
create table if not exists public.shop_key_holds (
  key uuid primary key,
  at timestamptz not null default now()
);

comment on table public.shop_key_holds is 'المفاتيح اللي طلب شغال عليها دلوقتي: نفس المفتاح في نفس اللحظة بيستنى، مايعملش أوردر تاني.';

alter table public.shop_key_holds enable row level security;
revoke all on table public.shop_key_holds from public, anon, authenticated;
grant select, insert, update, delete on table public.shop_key_holds to service_role;

-- الأوردر اللي اتعمل بالمفتاح ده، أو null: بيتسأل عنه قبل أي حد وقبل أي حساب
create or replace function public.shop_order_of_key(p_key uuid) returns jsonb
language sql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
  select jsonb_build_object('order_id', o.order_id, 'ask_hash', o.ask_hash, 'sums', o.sums)
  from public.shop_orders o
  where o.key = p_key
$$;

comment on function public.shop_order_of_key(uuid) is
  'الأوردر اللي اتعمل بالمفتاح ده: بيتسأل عنه أول حاجة، فإعادة الضغطة بترجّع نفس الأوردر مش واحد جديد.';

-- المفتاح لطلب واحد في المرة: true = خده، false = حد تاني شغال عليه (أو ماسكه من أقل من 30 ثانية)
create or replace function public.shop_key_take(p_key uuid) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_got boolean;
begin
  if p_key is null then
    return false;
  end if;
  insert into public.shop_key_holds as h (key, at) values (p_key, now())
  on conflict (key) do update set at = now()
  where h.at < now() - interval '30 seconds'
  returning true into v_got;
  return coalesce(v_got, false);
end;
$$;

comment on function public.shop_key_take(uuid) is
  'بياخد المفتاح لطلب واحد 30 ثانية. طلب فشل بيسيبه بـ shop_key_free، فإعادة الضغط بتشتغل.';

-- المفتاح رجع: الطلب اللي مسكه فشل أو ردّه مش أوردر
create or replace function public.shop_key_free(p_key uuid) returns boolean
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with gone as (delete from public.shop_key_holds where key = p_key returning 1)
  select exists (select 1 from gone)
$$;

comment on function public.shop_key_free(uuid) is
  'بيسيب المفتاح: أي رد مش أوردر بيسيبه، عشان الزبون يقدر يضغط تاني بنفس المفتاح.';

revoke execute on function public.shop_order_of_key(uuid) from public, anon, authenticated;
revoke execute on function public.shop_key_take(uuid) from public, anon, authenticated;
revoke execute on function public.shop_key_free(uuid) from public, anon, authenticated;
grant execute on function public.shop_order_of_key(uuid) to service_role;
grant execute on function public.shop_key_take(uuid) to service_role;
grant execute on function public.shop_key_free(uuid) to service_role;

-- الأرقام: رقم الأوردر، ورقم لكل فرعي (لو أكتر من مبتكر)، ورقم لكل سطر — محجوزين قبل الكتابة
create or replace function public.shop_numbers(p_subs int, p_lines int) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_order bigint;
  v_subs bigint[];
  v_lines bigint[];
begin
  v_order := nextval('public.shop_order_no');
  select coalesce(array_agg(nextval('public.shop_order_no') order by g), '{}')
    into v_subs from generate_series(1, greatest(coalesce(p_subs, 0), 0)) g;
  select coalesce(array_agg(nextval('public.shop_line_no') order by g), '{}')
    into v_lines from generate_series(1, greatest(coalesce(p_lines, 0), 0)) g;
  return jsonb_build_object('order', v_order, 'subs', to_jsonb(v_subs), 'lines', to_jsonb(v_lines));
end;
$$;

comment on function public.shop_numbers(int, int) is
  'بيحجز رقم الأوردر وأرقام الفرعيين وأرقام السطور قبل الكتابة. رقم ضايع من محاولة فشلت عادي.';

revoke execute on function public.shop_numbers(int, int) from public, anon, authenticated;
grant execute on function public.shop_numbers(int, int) to service_role;

-- ---------------------------------------------------------------- الأعمدة اللي الحزمة دي بتزوّدها (إضافة بس)

-- أوردر المتجر الجديد مالوش أي علاقة بووكومرس: العمود ده هو اللي بيقول السيستم يسيبه في حاله
alter table public.orders add column if not exists origin text not null default 'woo';
alter table public.orders drop constraint if exists orders_origin_check;
alter table public.orders add constraint orders_origin_check check (origin in ('woo', 'store'));

comment on column public.orders.origin is
  'من فين الأوردر: woo (القديم) أو store (المتجر الجديد). الـ triggers بتقراه عشان تعرف تلمس إيه.';

-- اللي بعد الأوردر بيتنفّذ بره الداتابيز (سحب/إرجاع من المخزن): بيتكتب هنا وينفّذه السيستم
alter table public.orders add column if not exists hub_next text;

-- السعر قبل الخصم، والخصم، والاختيارات: الفريق والمبتكر لازم يشوفوهم
alter table public.order_items add column if not exists variation_id bigint;
alter table public.order_items add column if not exists unit_price numeric(12,2);
alter table public.order_items add column if not exists discount numeric(12,2) not null default 0;
alter table public.order_items add column if not exists answers jsonb;

comment on column public.order_items.unit_price is 'سعر القطعة قبل الخصم. الإجمالي بعد الخصم في total.';
comment on column public.order_items.discount is 'الخصم على السطر: كله على حساب إبتكر.';
comment on column public.order_items.answers is 'إجابات خانات التخصيص بلا أي token: {field, label, value, add}.';

-- الفرعي: رقمه في الدفتر، وإنه اتلغى أو اتشال لوحده مش مع الأوردر
alter table public.sub_orders add column if not exists shop_no bigint;
alter table public.sub_orders add column if not exists alone boolean not null default false;
create unique index if not exists sub_orders_shop_no_key on public.sub_orders (shop_no) where shop_no is not null;

comment on column public.sub_orders.shop_no is 'رقم الفرعي في دفتر المبتكرين. woo_order_id بيفضل فاضي في أوردر المتجر.';
comment on column public.sub_orders.alone is 'الفرعي اتلغى أو اترجع أو اتمسح لوحده: حالته مابيتكتبش عليها من الأوردر.';

-- أعمدة سطر المتجر اللي العقد §5 بيسميها، واللي `shop_place` بيكتب فيها
alter table public.shop_orders add column if not exists lang text;
alter table public.shop_orders add column if not exists email text;
alter table public.shop_orders add column if not exists coupons jsonb not null default '[]'::jsonb;
alter table public.shop_orders add column if not exists source text not null default 'store';
alter table public.shop_orders add column if not exists holds boolean not null default false;
alter table public.shop_orders add column if not exists hub_next text;
alter table public.shop_orders add column if not exists terms_at timestamptz;
alter table public.shop_orders add column if not exists phone_tag text;
alter table public.shop_orders drop constraint if exists shop_orders_source_check;
alter table public.shop_orders add constraint shop_orders_source_check check (source in ('store', 'chat'));
create unique index if not exists shop_orders_token_hash_key on public.shop_orders (token_hash)
  where token_hash is not null;
create index if not exists shop_orders_phone_tag_idx on public.shop_orders (phone_tag) where phone_tag is not null;

comment on column public.shop_orders.source is 'من فين الأوردر: store (المتجر) أو chat (أوردر من الشات في SF-035).';
comment on column public.shop_orders.holds is 'الكوبونات اللي على الأوردر ده محجوزة: بيتفضّى لما الأوردر يتلغي ويرجع.';
comment on column public.shop_orders.phone_tag is 'HMAC للتليفون بمفتاح store-phone: بيه بيتعرف «أول أوردر» من غير ما الرقم يتخزن.';

-- الكوبونات اللي بتتسأل بعد ما الإجمالي اتطابق: شرط التليفون مالوش أي أثر على أي رد قبله
create or replace function public.shop_coupons_used(p_codes text[], p_phone text, p_tag text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_code text;
  v_used text[] := '{}';
  v_human text[] := '{}';
  v_n int;
  v_first boolean;
  v_any boolean;
begin
  if p_tag is null or p_tag = '' then
    raise exception 'shop: a phone tag is needed' using errcode = '22023';
  end if;
  for v_code in select distinct upper(x) from unnest(coalesce(p_codes, '{}')) x loop
    select uses_each, first_only into v_n, v_first from public.shop_coupons where code = v_code;
    if not found then continue; end if;
    if v_n is not null then v_human := v_human || v_code; end if;
    if v_first then v_human := v_human || v_code; end if;
    if v_n is not null then
      perform pg_advisory_xact_lock(hashtextextended(v_code || ':' || p_tag, 0));
      if (select count(*) from public.shop_coupon_uses u
           where u.code = v_code and u.phone_tag = p_tag) >= v_n then
        v_used := v_used || v_code;
        continue;
      end if;
    end if;
    if v_first then
      perform pg_advisory_xact_lock(hashtextextended(p_tag, 0));
      select exists (
        select 1 from public.shop_orders s join public.orders o on o.id = s.order_id
         where s.phone_tag = p_tag and o.deleted_at is null and o.status not in ('ملغي', 'فشل')
      ) into v_any;
      if v_any then v_used := v_used || v_code; end if;
    end if;
  end loop;
  return jsonb_build_object('used', to_jsonb(v_used), 'human', to_jsonb(v_human));
end;
$$;

comment on function public.shop_coupons_used(text[], text, text) is
  'الكوبونات اللي شرط التليفون بتاعها واقع، واللي محتاجة human قبل السؤال: بترجع أكوادها بس، ومقفولة على التليفون والكود.';

revoke execute on function public.shop_coupons_used(text[], text, text) from public, anon, authenticated;
grant execute on function public.shop_coupons_used(text[], text, text) to service_role;

-- ---------------------------------------------------------------- قراية الدفتر مرة واحدة لباب الزبون

-- كل اللي حساب النصيب محتاجه في نداء واحد: النسب بتواريخها، ونسب المنتجات، وشجرة الأقسام، وإعدادات الدفتر.
-- الصفوف من هنا، والمعادلة في `sharesFrom` (JavaScript) — باب الزبون ممنوع عليه `db.from()`.
create or replace function public.shop_book_facts(p_vendors uuid[], p_products bigint[], p_day date)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
with want_v as (select distinct x as id from unnest(coalesce(p_vendors, '{}'::uuid[])) x),
     want_p as (select distinct x as id from unnest(coalesce(p_products, '{}'::bigint[])) x),
     v_rate as (
       select distinct on (vendor_id) vendor_id, rate, flat, commission_type
         from public.vendor_rates
        where vendor_id in (select id from want_v) and since <= p_day
        order by vendor_id, since desc, id desc
     ),
     v_cat as (
       select distinct on (vendor_id, woo_category_id) vendor_id, woo_category_id, rate, flat
         from public.vendor_category_rates
        where vendor_id in (select id from want_v) and since <= p_day
        order by vendor_id, woo_category_id, since desc, id desc
     ),
     v_one as (
       select w.id as vendor_id, r.rate, r.flat, coalesce(r.commission_type, 'fixed') as commission_type
         from want_v w left join v_rate r on r.vendor_id = w.id
     )
select jsonb_build_object(
  'settings', (select s.data from public.settings s where s.section = 'maker_book'),
  'site', (select jsonb_build_object('percent', s.rate, 'fee', s.flat)
             from public.site_rates s where s.since <= p_day
            order by s.since desc limit 1),
  'vendors', coalesce((
    select jsonb_object_agg(v.vendor_id::text, jsonb_build_object(
      'rate', jsonb_build_object('type', v.commission_type, 'rate', v.rate, 'flat', v.flat),
      'category_rates', coalesce((
        select jsonb_agg(jsonb_build_object('woo_category_id', c.woo_category_id, 'rate', c.rate, 'flat', c.flat)
                         order by c.woo_category_id)
          from v_cat c where c.vendor_id = v.vendor_id), '[]'::jsonb)
    )) from v_one v), '{}'::jsonb),
  'products', coalesce((
    select jsonb_object_agg(p.id::text, jsonb_build_object(
      'category_ids', coalesce(to_jsonb(p.category_ids), '[]'::jsonb),
      'chosen', coalesce((select to_jsonb(f.chosen_categories) from public.sf_products f
                           where f.product_id = p.id), '[]'::jsonb),
      'commission', (select jsonb_build_object('rate', c.rate, 'type', c.type, 'fee', c.fee)
                       from public.product_commissions c where c.product_id = p.id limit 1)
    )) from public.products p where p.id in (select id from want_p)), '{}'::jsonb),
  'categories', jsonb_build_object(
    'parents', coalesce((select jsonb_object_agg(c.id::text, c.parent_id) from public.woo_categories c
                          where c.parent_id is not null), '{}'::jsonb),
    'names', coalesce((select jsonb_object_agg(c.id::text, c.name) from public.woo_categories c
                        where c.name is not null), '{}'::jsonb),
    'twin', coalesce((select jsonb_object_agg(c.ar_id::text, c.id) from public.woo_categories c
                       where c.ar_id is not null), '{}'::jsonb)
  )
);
$$;

comment on function public.shop_book_facts(uuid[], bigint[], date) is
  'كل قراية حساب النصيب في نداء واحد: نسب المبتكرين يوم الأوردر، ونسب المنتجات، وشجرة الأقسام، وإعدادات الدفتر.';

revoke execute on function public.shop_book_facts(uuid[], bigint[], date) from public, anon, authenticated;
grant execute on function public.shop_book_facts(uuid[], bigint[], date) to service_role;

-- 0393 · الإجابات في صفحة الشكر وصفحة الأوردر: كل إجابة معاها اسم الخانة بلغتيها، والصفحة تقرا لغتها.
-- الدالة دي بديل `shop_order_view` من 0461 — نفس الجسم بالحرف، والفرق الوحيد سطر `answers`: كان
-- `[{field, value}]` وبقى `[{field, label: {ar, en}, value}]`. 0461 مالمسها حد.
create or replace function public.shop_order_view(p_order bigint) returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select jsonb_build_object(
    'number', o.number,
    'first', case when o.placed_at > now() - interval '90 days'
                  then split_part(o.customer_name, ' ', 1) else null end,
    'at', o.placed_at,
    'status', coalesce(o.woo_status, o.status),
    'pay', jsonb_build_object('kind', coalesce(o.payment_method, 'cod'), 'words', o.payment_title),
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at', x.n - 1,
        'id', i.product_id,
        'variation', i.variation_id,
        'qty', coalesce(i.qty_set, i.qty),
        'name', i.name,
        'path', i.store->>'path',
        'pic', i.store->'pic',
        'picked', coalesce(i.store->'picked', '[]'::jsonb),
        'answers', coalesce((
          select jsonb_agg(jsonb_build_object('field', t.a->>'field',
            'label', jsonb_build_object('ar', coalesce(f.label_ar, t.a->>'field'),
                                        'en', coalesce(f.label_en, t.a->>'field')),
            'value', t.a->'value') order by t.n)
            from jsonb_array_elements(coalesce(i.answers, '[]'::jsonb)) with ordinality as t(a, n)
            left join lateral (select s.label_ar, s.label_en from public.shop_fields s
                                where s.id = t.a->>'field' and s.is_on
                                order by (s.products is not null and i.product_id = any (s.products)) desc,
                                         s.sort, s.id limit 1) f on true), '[]'::jsonb),
        'unit', coalesce(i.unit_price, i.total),
        'was', i.store->'was',
        'sum', coalesce(i.total_set, i.total),
        'off', coalesce(i.discount, 0),
        'store', i.store->>'store',
        'days', i.store->'days',
        'eta', i.store->'eta',
        'left', i.store->'left',
        'say', null
      ) order by x.n)
        from (select id, row_number() over (order by id) as n from public.order_items
               where order_id = o.id and not removed) x
        join public.order_items i on i.id = x.id), '[]'::jsonb),
    -- المبالغ: من shop_orders لما تكون موجودة. الأوردر اللي مالوش صف هناك (ووكومرس، أو صف اتزرع) بتحسب من
    -- سطوره: المنتجات = مجموع السطور، واللي اتخصم صفر، والتوصيل = الإجمالي − المنتجات، فالأرقام بتجمع للإجمالي
    'sums', case when s.sums is null then jsonb_build_object(
      'goods', coalesce((select sum(coalesce(i.total_set, i.total)) from public.order_items i
                          where i.order_id = o.id and not removed), 0),
      'off', 0,
      'ship', greatest(coalesce(o.total, 0) - coalesce((select sum(coalesce(i.total_set, i.total))
                          from public.order_items i where i.order_id = o.id and not removed), 0), 0),
      'total', coalesce(o.total, 0)
    ) else jsonb_build_object(
      'goods', coalesce((s.sums->'sums'->>'goods')::numeric, 0),
      'off', coalesce((s.sums->'sums'->>'off')::numeric, 0),
      'ship', coalesce((s.sums->'sums'->>'ship')::numeric, 0),
      'total', o.total
    ) end,
    'deposit', o.deposit,
    'to', jsonb_build_object(
      'name', coalesce(o.customer_name, ''),
      'phone', case when coalesce(o.customer_phone, '') = '' then ''
                    else left(o.customer_phone, 2) || '•••••' || right(o.customer_phone, 4) end,
      'state', o.customer_state,
      'city', o.customer_city,
      'street', case when coalesce(o.customer_address, '') = '' then ''
                     else left(o.customer_address, 10) || '…' end
    ),
    'eta', s.sums->'eta',
    'parts', coalesce((
      select jsonb_agg(jsonb_build_object('store', v.name, 'status', so.woo_status) order by so.id)
        from public.sub_orders so left join public.vendors v on v.id = so.vendor_id
       where so.order_id = o.id), '[]'::jsonb),
    'ship', jsonb_build_object('url', s.sums->'ship'->>'url')
  )
    from public.orders o
    left join public.shop_orders s on s.order_id = o.id
   where o.id = p_order;
$$;

comment on function public.shop_order_view(bigint) is
  'شكل الأوردر للزبون (العقد §4): سطوره ومبالغه، والاسم الأول والتليفون والشارع مغطّيين فوق 90 يوم. الأوردر القديم بيمشي من نفس الدالة.';

revoke execute on function public.shop_order_view(bigint) from public, anon, authenticated;
grant execute on function public.shop_order_view(bigint) to service_role;

-- الشكر: الـ hash صح، والأوردر عمره أقل من 30 يوم، و`fresh` صح أول مرة بس
create or replace function public.shop_thanks(p_order bigint, p_hash text) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_ok boolean;
  v_fresh boolean;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return null; end if;
  select exists (
    select 1 from public.shop_orders s join public.orders o on o.id = s.order_id
     where s.order_id = p_order and s.token_hash = p_hash
       and o.placed_at > now() - interval '30 days'
  ) into v_ok;
  if not v_ok then return null; end if;
  update public.shop_orders s set told_at = now()
   where s.order_id = p_order and s.told_at is null
  returning true into v_fresh;
  return jsonb_build_object(
    'order', public.shop_order_view(p_order),
    'fresh', coalesce(v_fresh, false)
  );
end;
$$;

comment on function public.shop_thanks(bigint, text) is
  'صفحة الشكر: بترجع الأوردر لو الـ token صح وعمره أقل من 30 يوم، و`fresh` صح مرة واحدة بس.';

revoke execute on function public.shop_thanks(bigint, text) from public, anon, authenticated;
grant execute on function public.shop_thanks(bigint, text) to service_role;

create or replace function public.shop_place(p jsonb) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_key uuid := (p->>'key')::uuid;
  v_lang text := case when p->>'lang' = 'ar' then 'ar' else 'en' end;
  v_quote jsonb := coalesce(p->'quote', '{}'::jsonb);
  v_nums jsonb;
  v_rows jsonb;
  v_order bigint;
  v_subs bigint[];
  v_lines bigint[];
  v_first jsonb;
  v_taken jsonb := '[]'::jsonb;
  v_line jsonb;
  v_owner text;
  v_ids bigint[];
  v_left int;
  v_back boolean;
  v_was int;
  v_qty int;
  v_total numeric := 0;
  v_code text;
  v_holds boolean := false;
  v_vendor uuid;
  v_sub_id bigint;
  v_status text;
  v_place jsonb;
  v_vendors int := 0;
  v_i int := 0;
  v_hash text;
  v_claimed int;
  v_photo uuid;
  v_photos jsonb := '{}'::jsonb;
begin
  if v_key is null then raise exception 'shop: a place with no key' using errcode = '22023'; end if;
  if jsonb_typeof(p->'lines') is distinct from 'array' then
    raise exception 'shop: a place with no lines' using errcode = '22023';
  end if;
  -- SF-037: the kit opens here, once, and everything after this line counts rows rather than cart lines
  v_rows := public.sf_lines_expand(p->'lines');
  select coalesce((select system_status from public.status_map where system_status = 'جاري التنفيذ'),
                  (select system_status from public.status_map order by sort nulls last limit 1))
    into v_status;

  -- 1 · الأرقام، وبعدها صف الأوردر: الـ shop_orders هو اللي بيقول المفتاح اتستعمل ولا لأ
  v_nums := public.shop_numbers(jsonb_array_length(v_rows) - 1, jsonb_array_length(v_rows));
  v_order := (v_nums->>'order')::bigint;
  select coalesce(array_agg(t.x::bigint), '{}') into v_subs from jsonb_array_elements_text(v_nums->'subs') as t(x);
  select coalesce(array_agg(t.x::bigint), '{}') into v_lines from jsonb_array_elements_text(v_nums->'lines') as t(x);

  insert into public.orders (id, number, customer_name, customer_phone, customer_state, customer_city,
    customer_address, bosta_district, payment_method, payment_title, status, woo_status, confirm, deposit, total,
    note, placed_at, origin, raw)
  values (v_order, v_order::text, coalesce(p->'person'->>'name', ''), coalesce(p->'person'->>'phone', ''),
    p->'to'->>'state', p->'to'->>'area', p->'to'->>'street', nullif(p->'to'->>'areaId', ''),
    coalesce(p->'pay'->>'kind', 'cod'), coalesce(v_quote->'pay'->>'words', 'الدفع عند الاستلام'),
    v_status, 'processing', 'غير مؤكد', coalesce((v_quote->>'deposit')::numeric, 0), 0,
    nullif(p->>'note', ''), now(), 'store', coalesce(p->'raw', '{}'::jsonb));

  insert into public.shop_orders (order_id, key, ask_hash, sums, lang, email, coupons, source, terms_at, phone_tag,
    token_hash)
  values (v_order, v_key, p->>'ask_hash', v_quote, v_lang, nullif(p->'person'->>'email', ''),
    coalesce(p->'coupons', '[]'::jsonb), coalesce(p->>'source', 'store'),
    case when (p->>'terms')::boolean then now() end, nullif(p->>'phone_tag', ''), p->>'token_hash')
  on conflict (key) do nothing;
  if not found then
    delete from public.orders where id = v_order;
    select jsonb_build_object('number', s.order_id::text, 'token', null) into v_first
      from public.shop_orders s where s.key = v_key;
    if v_first is null or (select ask_hash from public.shop_orders where key = v_key) <> p->>'ask_hash' then
      return jsonb_build_object('error', 'twice', 'status', 409);
    end if;
    return jsonb_build_object('number', v_first->>'number', 'again', true);
  end if;

  -- 2 · المخزون: القفل على صاحب المخزون في اللغتين، بترتيب الرقم
  for v_owner, v_qty in
    select l.value->>'owner', sum((l.value->>'qty')::int)
      from jsonb_array_elements(v_rows) l
     where l.value->>'owner' is not null and l.value->>'owner' <> ''
     group by 1 order by 1
  loop
    v_ids := '{}';
    select coalesce(array_agg(pr.id order by pr.id), '{}') into v_ids
      from public.products pr
     where pr.id = substring(v_owner from 3)::bigint
        or (pr.translation_ids->>'ar')::bigint = substring(v_owner from 3)::bigint
        or (pr.translation_ids->>'en')::bigint = substring(v_owner from 3)::bigint;
    perform 1 from public.products pr where pr.id = any (v_ids) order by pr.id for update;
    select min(coalesce(pr.stock_quantity, 0)), bool_or(coalesce(pr.backorders, 'no') <> 'no')
      into v_left, v_back
      from public.products pr where pr.id = any (v_ids) and coalesce(pr.manage_stock, false);
    if v_left is null then continue; end if;
    if v_qty > v_left and not coalesce(v_back, false) then
      raise exception 'shop: not enough stock for %', v_owner using errcode = '23514';
    end if;
    select coalesce(min(pr.stock_quantity), 0) into v_was from public.products pr
     where pr.id = any (v_ids) and coalesce(pr.manage_stock, false);
    update public.products set stock_quantity = greatest(coalesce(stock_quantity, 0) - v_qty, 0),
           stock_status = case when coalesce(stock_quantity, 0) - v_qty <= 0 then 'outofstock' else stock_status end,
           updated_at = now()
     where id = any (v_ids) and coalesce(manage_stock, false);
    v_taken := v_taken || jsonb_build_object('item', v_owner, 'owner', v_owner, 'ids', to_jsonb(v_ids),
                                             'qty', v_qty, 'was', v_was);
  end loop;

  update public.shop_orders set taken = v_taken, hub_next = 'pull' where order_id = v_order;

  -- 3 · الكوبون: عدّاد الاستعمال مقفول، والكود اللي فاضي استعماله بيرفع
  for v_code in select distinct upper(t.x) from jsonb_array_elements_text(coalesce(p->'coupons', '[]'::jsonb)) as t(x) loop
    update public.shop_coupons set used = used + 1
     where code = v_code and (uses is null or used < uses);
    if not found then raise exception 'shop: the coupon % has no use left', v_code using errcode = '23514'; end if;
    v_holds := true;
    insert into public.shop_coupon_uses (code, order_id, phone_tag)
    values (v_code, v_order::text, nullif(p->>'phone_tag', ''))
    on conflict (code, order_id) do nothing;
  end loop;
  if v_holds then update public.shop_orders set holds = true where order_id = v_order; end if;

  -- 4 · الأوردر: الإجمالي من الحساب اللي الزبون وافق عليه، والفرعيون لو أكتر من مبتكر
  v_total := coalesce((v_quote->'sums'->>'total')::numeric, 0);
  update public.orders set total = v_total,
         deposit = round(v_total * coalesce((v_quote->>'deposit')::numeric, 0) / 100, 2)
   where id = v_order;

  select count(distinct (l.value->>'vendor')) into v_vendors
    from jsonb_array_elements(v_rows) l where l.value->>'vendor' is not null;
  if v_vendors > 1 then
    for v_vendor in select distinct (l.value->>'vendor')::uuid from jsonb_array_elements(v_rows) l
       where l.value->>'vendor' is not null order by 1
    loop
      v_i := v_i + 1;
      insert into public.sub_orders (order_id, vendor_id, woo_status, total, shop_no, alone)
      values (v_order, v_vendor, 'processing',
        coalesce((select sum(coalesce((q.value->>'sum')::numeric, 0))
                    from jsonb_array_elements(v_rows) l
                    join jsonb_array_elements(v_quote->'lines') q
                      on (q.value->>'at')::int = (l.value->>'at')::int
                   where (l.value->>'vendor')::uuid = v_vendor), 0),
        v_subs[v_i], false);
    end loop;
  end if;

  -- 5 · الصور الأول: كل صورة في السطور بتتاخد على الأوردر قبل ما السطور تتكتب، ولو واحدة ناقصة الأوردر كله بيرجع.
  --     والحجز بيشترط بصمة الجهاز (tag) مع التوكن: توكن اتسرّب من زائر مابيتحجزش في أوردر زائر تاني. الدالة كلها
  --     معاملة واحدة، فأي raise بيرجّع الحجز — وإعادة المحاولة بتلاقي الصور لسه قابلة للحجز.
  v_photos := '{}'::jsonb;
  for v_hash in select jsonb_array_elements_text(coalesce(l.value->'photos', '[]'::jsonb))
                  from jsonb_array_elements(p->'lines') l
  loop
    v_photo := null;
    update public.shop_uploads u set order_id = v_order
     where u.token_hash = v_hash and u.state = 'ready' and u.order_id is null
       and u.tag is not null and u.tag = (p->>'device')
    returning u.id into v_photo;
    if v_photo is null then
      raise exception 'shop: a photo is not ready' using errcode = 'P0001';
    end if;
    v_photos := v_photos || jsonb_build_object(v_hash, v_photo::text);
  end loop;

  -- 6 · السطور: بعد الأوردر (الـ triggers بتقراه)، والاسم والسعر مختومين زي الحساب
  v_i := 0;
  for v_line in select l.value from jsonb_array_elements(v_rows) l order by (l.value->>'at')::int loop
    v_i := v_i + 1;
    v_vendor := (v_line->>'vendor')::uuid;
    insert into public.order_items (id, order_id, sub_order_id, product_id, variation_id, sku, name, qty, total,
      vendor_id, unit_price, discount, answers, store, design_id)
    values (v_lines[v_i], v_order,
      (select s.id from public.sub_orders s where s.order_id = v_order and s.vendor_id = v_vendor),
      (v_line->>'id')::bigint,
      case when (v_line->>'variation') ~ '^[0-9]{1,18}$' then (v_line->>'variation')::bigint end,
      v_line->>'sku', coalesce(v_line->>'name', ''), (v_line->>'qty')::int,
      coalesce((v_line->>'sum')::numeric, 0), v_vendor,
      coalesce((v_line->>'unit')::numeric, 0), coalesce((v_line->>'off')::numeric, 0),
      case when jsonb_array_length(coalesce(v_line->'answers', '[]'::jsonb)) = 0 then null
           else public.shop_answers_ids(v_line->'answers', v_photos) end,
      jsonb_build_object('path', v_line->>'path', 'pic', v_line->'pic', 'picked', v_line->'picked',
                         'was', v_line->'was', 'store', v_line->>'store', 'days', v_line->'days',
                         'eta', v_line->'eta', 'left', v_line->'left'),
      -- SF-037: the design this line carries. The signature was checked before the call (store-checkout, against the
      -- shop's `store-design` key); what arrives here is an id, and a line with no design writes none
      case when (v_line->>'design_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then (v_line->>'design_id')::uuid end);
  end loop;

  return jsonb_build_object(
    'number', v_order::text, 'order', v_order, 'total', v_total, 'taken', v_taken,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'product', i.product_id,
        'price', i.unit_price, 'qty', coalesce(i.qty_set, i.qty), 'discount', i.discount,
        'vendor', i.vendor_id) order by i.id)
      from public.order_items i where i.order_id = v_order), '[]'::jsonb),
    'subs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'vendor', s.vendor_id,
        'shop_no', s.shop_no) order by s.id)
      from public.sub_orders s where s.order_id = v_order), '[]'::jsonb));
end;
$$;

comment on function public.shop_place(jsonb) is
  'أوردر كامل في transaction واحدة: المفتاح، والمخزون في اللغتين، والكوبون، والأوردر، والفرعيين، والسطور، والصور (SF-020)';

revoke execute on function public.shop_place(jsonb) from public, anon, authenticated;
grant execute on function public.shop_place(jsonb) to service_role;

-- تنبيه من باب المتجر: الباب ممنوع عليه `db.from()`، فالتنبيه بيدخل من هنا
create or replace function public.shop_alert(p_kind text, p_title text, p_body text, p_entity text, p_entity_id text)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_id bigint;
begin
  insert into public.alerts (kind, title, body, entity, entity_id)
  values (coalesce(p_kind, 'store'), p_title, p_body, p_entity, p_entity_id)
  returning id into v_id;
  return v_id;
end;
$$;

comment on function public.shop_alert(text, text, text, text, text) is
  'صف في التنبيهات من باب المتجر: نصيب أوردر محتاج مراجعة، وأي حاجة الباب بيلاقيها مكسورة.';

revoke execute on function public.shop_alert(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_alert(text, text, text, text, text) to service_role;

-- ---------------------------------------------------------------- shop_stock_back: الرجوع للمخزون

-- بترجّع كمية السطور دي للمخزون في اللغتين وبتعلّمها `back: true` في `taken`، أو بتاخدها تاني (p_back = false)
-- لما الأوردر يرجع من الإلغاء. اللي عليه `back` مابيرجعش مرتين، واللي اتاخد تاني بيتشال منه العلامة.
create or replace function public.shop_stock_back(p_order bigint, p_items bigint[], p_back boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_taken jsonb;
  v_out jsonb := '[]'::jsonb;
  v_one record;
  v_idx int;
  v_ids bigint[];
  v_was int;
  v_have int;
begin
  select taken into v_taken from public.shop_orders where order_id = p_order for update;
  if v_taken is null then return v_out; end if;
  for v_one in
    select 'p:' || least(pr.id, coalesce((pr.translation_ids->>'ar')::bigint, pr.id),
                         coalesce((pr.translation_ids->>'en')::bigint, pr.id)) as owner,
           sum(coalesce(i.qty_set, i.qty))::int as qty
      from public.order_items i join public.products pr on pr.id = i.product_id
     where i.order_id = p_order and i.id = any (coalesce(p_items, '{}'::bigint[]))
     group by 1
  loop
    select t.ord - 1 into v_idx
      from jsonb_array_elements(v_taken) with ordinality as t(elem, ord)
     where t.elem->>'item' = v_one.owner
       and coalesce(t.elem->>'back', 'false') <> coalesce(p_back, true)::text
     limit 1;
    if v_idx is null then continue; end if;
    v_ids := '{}';
    select coalesce(array_agg(pr.id order by pr.id), '{}') into v_ids
      from public.products pr
     where pr.id = substring(v_one.owner from 3)::bigint
        or (pr.translation_ids->>'ar')::bigint = substring(v_one.owner from 3)::bigint
        or (pr.translation_ids->>'en')::bigint = substring(v_one.owner from 3)::bigint;
    perform 1 from public.products pr where pr.id = any (v_ids) order by pr.id for update;
    v_was := coalesce((v_taken->v_idx->>'was')::int, 0);
    if p_back then
      update public.products set stock_quantity = coalesce(stock_quantity, 0) + v_one.qty,
             stock_status = case when v_was > 0 then 'instock' else stock_status end, updated_at = now()
       where id = any (v_ids) and coalesce(manage_stock, false);
    else
      select min(coalesce(pr.stock_quantity, 0)) into v_have from public.products pr
       where pr.id = any (v_ids) and coalesce(pr.manage_stock, false);
      update public.products set stock_quantity = greatest(coalesce(stock_quantity, 0) - v_one.qty, 0),
             stock_status = case when coalesce(stock_quantity, 0) - v_one.qty <= 0 then 'outofstock'
                                 else stock_status end, updated_at = now()
       where id = any (v_ids) and coalesce(manage_stock, false);
    end if;
    v_taken := jsonb_set(v_taken, array[v_idx::text],
                         (v_taken->v_idx) || jsonb_build_object('back', (p_back is not false)::text));
    v_out := v_out || jsonb_build_object('item', v_one.owner, 'ids', to_jsonb(v_ids), 'qty', v_one.qty,
                                         'was', v_was, 'back', (p_back is not false)::text);
  end loop;
  update public.shop_orders set taken = v_taken where order_id = p_order;
  return v_out;
end;
$$;

comment on function public.shop_stock_back(bigint, bigint[], boolean) is
  'ترجيع أو إعادة أخذ كمية سطور الأوردر من المخزون في اللغتين، مع علامة back في taken عشان مايتعملش مرتين.';

revoke execute on function public.shop_stock_back(bigint, bigint[], boolean) from public, anon, authenticated;
grant execute on function public.shop_stock_back(bigint, bigint[], boolean) to service_role;

-- ---------------------------------------------------------------- بعد الأوردر: الحالة بتتغيّر (§5)

-- كلمة الحالة اللي ووكومرس بيعرفها: من `status_map`، ومن غيرها الحالة نفسها
create or replace function public.shop_status_word(p_status text) returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce((select m.woo_status from public.status_map m where m.system_status = p_status), p_status);
$$;

comment on function public.shop_status_word(text) is 'كلمة الحالة في ووكومرس من الحالة العربية، ولو مفيش الصف الحالة نفسها.';

-- تغيير حالة أوردر المتجر: الكلمة للفرعيين، والدفتر، والمخزون، والكوبون، وحجز المخزن.
-- كله في بلوك `exception`: غلطة هنا = صف في التنبيهات، وعمرها ما تمنع تغيير الحالة.
create or replace function public.shop_order_status() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_word text;
  v_gone boolean;
  v_was_gone boolean;
  v_day date;
  v_ids bigint[];
  v_codes text[];
begin
  if new.origin is distinct from 'store' then return new; end if;
  begin
    v_word := public.shop_status_word(new.status);
    v_gone := new.deleted_at is not null or new.status in ('ملغي', 'فشل', 'استرجاع');
    v_was_gone := old.deleted_at is not null or old.status in ('ملغي', 'فشل', 'استرجاع');
    v_day := (now() at time zone 'Africa/Cairo')::date;
    if new.woo_status is distinct from v_word then
      update public.orders set woo_status = v_word where id = new.id;
    end if;
    update public.sub_orders set woo_status = v_word where order_id = new.id and not alone;
    if exists (select 1 from public.sub_orders s where s.order_id = new.id) then
      perform public.mk_status(s.shop_no, v_word, v_day) from public.sub_orders s where s.order_id = new.id;
    else
      perform public.mk_status(new.id, v_word, v_day);
    end if;
    select coalesce(array_agg(i.id), '{}') into v_ids
      from public.order_items i where i.order_id = new.id and not i.removed;
    select coalesce(array_agg(t.x), '{}') into v_codes
      from jsonb_array_elements_text(coalesce((select coupons from public.shop_orders where order_id = new.id),
                                              '[]'::jsonb)) as t(x);
    if v_gone and not v_was_gone then
      perform public.shop_stock_back(new.id, v_ids, true);
      update public.shop_coupons set used = greatest(used - 1, 0) where code = any (v_codes);
      delete from public.shop_coupon_uses where order_id = new.id::text;
      update public.shop_orders set holds = false where order_id = new.id;
      update public.orders set hub_next = 'release' where id = new.id;
    elsif v_was_gone and not v_gone then
      perform public.shop_stock_back(new.id, v_ids, false);
      update public.shop_coupons set used = used + 1
       where code = any (v_codes) and (uses is null or used < uses);
    end if;
  exception when others then
    perform public.shop_alert('store', 'حالة الأوردر IB-' || new.id || ' محتاجة مراجعة', sqlerrm, 'orders',
                              new.id::text);
  end;
  return new;
end;
$$;

comment on function public.shop_order_status() is
  'حالة أوردر المتجر: كلمة ووكومرس للفرعيين، ونصيب الدفتر، والمخزون والكوبون، وحجز المخزن — والغلط بيتكتب في التنبيهات.';

revoke execute on function public.shop_order_status() from public, anon, authenticated;

drop trigger if exists shop_order_status on public.orders;
create trigger shop_order_status
  after update of status, deleted_at on public.orders
  for each row execute function public.shop_order_status();

-- فرعي اتغيّر لوحده: بيتعلّم `alone` وحالته هي اللي بتتكتب، والأوردر مابيمسحهاش
create or replace function public.shop_sub_status() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_origin text;
  v_word text;
  v_day date;
  v_ids bigint[];
begin
  select o.origin into v_origin from public.orders o where o.id = new.order_id;
  if v_origin is distinct from 'store' then return new; end if;
  begin
    update public.sub_orders set alone = true where id = new.id and woo_status is distinct from old.woo_status;
    v_word := coalesce(new.woo_status, public.shop_status_word((select status from public.orders where id = new.order_id)));
    v_day := (now() at time zone 'Africa/Cairo')::date;
    perform public.mk_status(new.shop_no, v_word, v_day);
    if v_word in ('cancelled', 'failed', 'refunded') then
      select coalesce(array_agg(i.id), '{}') into v_ids from public.order_items i
       where i.sub_order_id = new.id and not i.removed;
      perform public.shop_stock_back(new.order_id, v_ids, true);
    end if;
  exception when others then
    perform public.shop_alert('store', 'حالة فرعي في الأوردر IB-' || new.order_id || ' محتاجة مراجعة', sqlerrm,
                              'sub_orders', new.id::text);
  end;
  return new;
end;
$$;

comment on function public.shop_sub_status() is
  'الفرعي اللي حالته اتغيّرت لوحده: بيتعلّم alone، ودفتره ومخزونه هما اللي بيتغيّروا.';

revoke execute on function public.shop_sub_status() from public, anon, authenticated;

drop trigger if exists shop_sub_status on public.sub_orders;
create trigger shop_sub_status
  after update of woo_status on public.sub_orders
  for each row execute function public.shop_sub_status();

-- `origin` مابيتغيّرش بعد الإضافة
create or replace function public.shop_origin_keep() returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.origin is distinct from old.origin then
    raise exception 'shop: an order does not change where it came from' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists shop_origin_keep on public.orders;
create trigger shop_origin_keep
  before update of origin on public.orders
  for each row execute function public.shop_origin_keep();

-- الدوال المساعدة والـ triggers: محدش بينادي عليهم من برّه
revoke execute on function public.shop_status_word(text) from public, anon, authenticated;
revoke execute on function public.shop_origin_keep() from public, anon, authenticated;
grant execute on function public.shop_status_word(text) to service_role;
