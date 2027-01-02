-- 0456 · SF-015 · v1 · 3c62fdc94e49 · 30 ديسمبر 2026
-- قواعد الفلوس: مستندات المتجر (الشحن والدفع)، وخانات التخصيص، والكوبونات واستخداماتها.
-- مفيش policy: `service_role` بس. الكوبونات مالهاش بداية هنا — أكوادها فلوس، والريبو عام، وبتتنقل يوم النقل من اللوحة.

create table if not exists public.shop_docs (
  kind text not null,
  key text not null default '',
  live jsonb,
  live_at timestamptz,
  live_by text,
  version int not null default 0,
  primary key (kind, key)
);

comment on table public.shop_docs is 'مستندات المتجر: الشحن والدفع، والنسخة اللي على الهوا.';
comment on column public.shop_docs.version is 'بتزيد مع كل كتابة، عشان اللي بيقرا يعرف إن المستند اتغيّر.';

create table if not exists public.shop_fields (
  id text primary key,
  kind text not null check (kind in ('size', 'text', 'photos', 'number', 'choice')),
  label_en text, label_ar text, note_en text, note_ar text,
  required boolean not null default false,
  rules jsonb not null default '{}'::jsonb,
  price jsonb not null default '{"kind":"none"}'::jsonb,
  products bigint[], categories bigint[],
  sort int not null default 0,
  is_on boolean not null default true
);

comment on table public.shop_fields is 'خانات التخصيص: الخمس أنواع، وحدودها، وسعرها.';

create table if not exists public.shop_coupons (
  code text primary key check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,30}$'),
  kind text not null check (kind in ('percent', 'cart')),
  amount numeric not null check (amount > 0),
  starts_at timestamptz, ends_at timestamptz,
  least numeric, most numeric,
  alone boolean not null default false,
  no_sale boolean not null default false,
  categories bigint[], not_categories bigint[], products bigint[],
  uses int, uses_each int,
  used int not null default 0,
  first_only boolean not null default false,
  is_public boolean not null default false,
  is_on boolean not null default true,
  note text, created_by text, created_at timestamptz not null default now(),
  constraint shop_coupons_percent_max check (kind <> 'percent' or amount <= 100),
  constraint shop_coupons_least_most check (least is null or most is null or least <= most)
);

comment on table public.shop_coupons is 'الكوبونات. النسبة فوق 100 مرفوضة هنا، والكود بحروف كبيرة بس.';

create table if not exists public.shop_coupon_uses (
  code text not null references public.shop_coupons (code) on delete cascade,
  order_id text not null,
  phone_tag text,
  at timestamptz not null default now(),
  primary key (code, order_id)
);

comment on column public.shop_coupon_uses.phone_tag is 'HMAC للتليفون بمفتاح store-phone — مش الرقم.';

alter table public.shop_docs enable row level security;
alter table public.shop_fields enable row level security;
alter table public.shop_coupons enable row level security;
alter table public.shop_coupon_uses enable row level security;
revoke all on public.shop_docs from anon, authenticated;
revoke all on public.shop_fields from anon, authenticated;
revoke all on public.shop_coupons from anon, authenticated;
revoke all on public.shop_coupon_uses from anon, authenticated;
grant all on public.shop_docs to service_role;
grant all on public.shop_fields to service_role;
grant all on public.shop_coupons to service_role;
grant all on public.shop_coupon_uses to service_role;

-- الشحن: سبع مناطق بس اللي ليها محافظات، والـmade- متألّف للاختبار ومايدخلش
insert into public.shop_docs (kind, key, live) values ('shipping', '', jsonb_build_object(
  'zones', jsonb_build_array(
    jsonb_build_object('key', 'cairo', 'name', 'القاهرة والجيزة',
      'states', '["EG-01","EG-25"]'::jsonb, 'cost', 150, 'plain', 0,
      'classes', '{"heavy":245,"furniture":1000}'::jsonb, 'sum', false),
    jsonb_build_object('key', 'alexandria', 'name', 'الإسكندرية والبحيرة',
      'states', '["EG-02","EG-04"]'::jsonb, 'cost', null, 'plain', 160,
      'classes', '{"heavy":255,"furniture":800}'::jsonb, 'sum', true),
    jsonb_build_object('key', 'delta', 'name', 'الدلتا والقناة',
      'states', '["EG-05","EG-06","EG-07","EG-08","EG-09","EG-10","EG-11","EG-12","EG-13","EG-14"]'::jsonb, 'cost', null, 'plain', 166,
      'classes', '{"heavy":260,"furniture":800}'::jsonb, 'sum', false),
    jsonb_build_object('key', 'upper-north', 'name', 'شمال الصعيد',
      'states', '["EG-15","EG-16","EG-17","EG-18","EG-19"]'::jsonb, 'cost', null, 'plain', 182,
      'classes', '{"heavy":280,"furniture":1000}'::jsonb, 'sum', false),
    jsonb_build_object('key', 'upper-south', 'name', 'جنوب الصعيد والبحر الأحمر ومطروح',
      'states', '["EG-20","EG-21","EG-22","EG-23","EG-28"]'::jsonb, 'cost', null, 'plain', 200,
      'classes', '{"heavy":300,"furniture":1000}'::jsonb, 'sum', true),
    jsonb_build_object('key', 'north-coast', 'name', 'الساحل الشمالي',
      'states', '["EG-03"]'::jsonb, 'cost', null, 'plain', 206,
      'classes', '{"heavy":303,"furniture":1000}'::jsonb, 'sum', false),
    jsonb_build_object('key', 'sinai', 'name', 'سيناء والوادي الجديد',
      'states', '["EG-24","EG-26"]'::jsonb, 'cost', null, 'plain', 224,
      'classes', '{"heavy":321,"furniture":1000}'::jsonb, 'sum', false)
  ), 'free', '{"open":false,"from":20000,"or_coupon":true,"before_discount":true}'::jsonb))
on conflict (kind, key) do update set live = excluded.live;

-- الدفع: المحافظات بالعربي والإنجليزي، والعربون، وكلام الدفع عند الاستلام والخطوات التلاتة
insert into public.shop_docs (kind, key, live) values ('checkout', '', jsonb_build_object(
  'states', jsonb_build_array(
    jsonb_build_object('code', 'EG-01', 'ar', 'القاهرة', 'en', 'Cairo'),
    jsonb_build_object('code', 'EG-02', 'ar', 'الإسكندرية', 'en', 'Alexandria'),
    jsonb_build_object('code', 'EG-03', 'ar', 'الساحل الشمالي', 'en', 'the North Coast'),
    jsonb_build_object('code', 'EG-04', 'ar', 'البحيرة', 'en', 'Beheira'),
    jsonb_build_object('code', 'EG-05', 'ar', 'الدقهلية', 'en', 'Dakahlia'),
    jsonb_build_object('code', 'EG-06', 'ar', 'القليوبية', 'en', 'Qalyubia'),
    jsonb_build_object('code', 'EG-07', 'ar', 'الغربية', 'en', 'Gharbia'),
    jsonb_build_object('code', 'EG-08', 'ar', 'كفر الشيخ', 'en', 'Kafr El Sheikh'),
    jsonb_build_object('code', 'EG-09', 'ar', 'المنوفية', 'en', 'Monufia'),
    jsonb_build_object('code', 'EG-10', 'ar', 'الشرقية', 'en', 'Sharqia'),
    jsonb_build_object('code', 'EG-11', 'ar', 'الإسماعيلية', 'en', 'Ismailia'),
    jsonb_build_object('code', 'EG-12', 'ar', 'السويس', 'en', 'Suez'),
    jsonb_build_object('code', 'EG-13', 'ar', 'بورسعيد', 'en', 'Port Said'),
    jsonb_build_object('code', 'EG-14', 'ar', 'دمياط', 'en', 'Damietta'),
    jsonb_build_object('code', 'EG-15', 'ar', 'الفيوم', 'en', 'Fayoum'),
    jsonb_build_object('code', 'EG-16', 'ar', 'بني سويف', 'en', 'Beni Suef'),
    jsonb_build_object('code', 'EG-17', 'ar', 'أسيوط', 'en', 'Assiut'),
    jsonb_build_object('code', 'EG-18', 'ar', 'سوهاج', 'en', 'Sohag'),
    jsonb_build_object('code', 'EG-19', 'ar', 'المنيا', 'en', 'Minya'),
    jsonb_build_object('code', 'EG-20', 'ar', 'قنا', 'en', 'Qena'),
    jsonb_build_object('code', 'EG-21', 'ar', 'أسوان', 'en', 'Aswan'),
    jsonb_build_object('code', 'EG-22', 'ar', 'الأقصر', 'en', 'Luxor'),
    jsonb_build_object('code', 'EG-23', 'ar', 'البحر الأحمر', 'en', 'the Red Sea'),
    jsonb_build_object('code', 'EG-24', 'ar', 'الوادي الجديد', 'en', 'the New Valley'),
    jsonb_build_object('code', 'EG-25', 'ar', 'الجيزة', 'en', 'Giza'),
    jsonb_build_object('code', 'EG-26', 'ar', 'جنوب سيناء', 'en', 'South Sinai'),
    jsonb_build_object('code', 'EG-27', 'ar', 'شمال سيناء', 'en', 'شمال سيناء'),
    jsonb_build_object('code', 'EG-28', 'ar', 'مطروح', 'en', 'Matrouh')
  ), 'deposit', '{"usual":30,"custom":50}'::jsonb,
  'cod', jsonb_build_object('ar', 'عربون لحد 30% · ضمان 6 شهور · معاينة قبل الاستلام',
    'en', 'A deposit of up to 30% · a 6-month guarantee · inspection before delivery'),
  'steps', jsonb_build_object('ar', '["سلة التسوق","الدفع","الطلب مكتمل"]'::jsonb,
    'en', '["Cart","Checkout","Order complete"]'::jsonb)))
on conflict (kind, key) do update set live = excluded.live;

-- خانة المقاس: قواعدها JSON واحد (أجزاء وحدود)، وسطرها طويل لأن القيمة كلها قيمة واحدة
insert into public.shop_fields (id, kind, label_en, label_ar, note_en, note_ar, required, rules, price,
  products, categories, sort, is_on)
values
  ('size', 'size', 'Add your size (optional)', 'أضف الأبعاد (اختياري)',
   '', '', false,
   jsonb_build_object('least', 1, 'most', 2000, 'parts', jsonb_build_object(
     'length', jsonb_build_object('least', 1, 'most', 2000, 'step', 1,
       'label', jsonb_build_object('en', 'Length (cm)', 'ar', 'الطول (سم)')),
     'width', jsonb_build_object('least', 1, 'most', 300, 'step', 1,
       'label', jsonb_build_object('en', 'Width (cm)', 'ar', 'العرض (سم)')))),
   '{"kind":"area","meter":1235}'::jsonb, array[
     137924,137932,161177,161179,161181,161183,161185,167528,
     167533,167538,167543,167548,167553,167558,167563,167568,
     167573,167578,167583,167588,167593,167598,167603,167613,
     167618,167623,167633,167643,167648,167653,167658,167673]::bigint[], null, 1, true),
  ('name', 'text', 'Write your name', 'اكتب اسمك',
   'A 50% deposit is required to confirm the order.', 'مطلوب عربون 50% لتأكيد الطلب.', true,
   '{"least":1,"most":10}'::jsonb,
   '{"kind":"none"}'::jsonb, array[113770,113855]::bigint[], array[5673,5674]::bigint[], 2, true),
  ('photo', 'photos', 'Upload your photos', 'ارفع الصور',
   'A 50% deposit is required to confirm the order.', 'مطلوب عربون 50% لتأكيد الطلب.', true,
   '{"least":1,"most":5}'::jsonb,
   '{"kind":"none"}'::jsonb, null, array[5672,5675]::bigint[], 3, true)
on conflict (id) do update set kind = excluded.kind, label_en = excluded.label_en, label_ar = excluded.label_ar,
  note_en = excluded.note_en, note_ar = excluded.note_ar, required = excluded.required, rules = excluded.rules,
  price = excluded.price, products = excluded.products, categories = excluded.categories, sort = excluded.sort;


-- خانات التخصيص على المنتج: اللي على المنتج نفسه، واللي على أي قسم منه أو على أب ليه، بلغة الصفحة.
-- الشكل زي العقد §4: التسمية والملاحظة بلغة واحدة، والحدود، والمقاسات، والسعر.
create or replace function public.sf_fields(product_id bigint, tree bigint[], lang text) returns jsonb
language sql stable security definer set search_path = public set jit = off as $fn$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'kind', f.kind,
    'label', coalesce(case when lang = 'ar' then f.label_ar else f.label_en end, f.label_en, f.label_ar, ''),
    'note', coalesce(case when lang = 'ar' then f.note_ar else f.note_en end, ''),
    'required', f.required,
    'least', (f.rules->>'least')::int, 'most', (f.rules->>'most')::int,
    'parts', case when f.rules ? 'parts' then (
      select jsonb_object_agg(p.key, jsonb_build_object(
        'label', coalesce(case when lang = 'ar' then p.value->'label'->>'ar' else p.value->'label'->>'en' end, ''),
        'least', (p.value->>'least')::int, 'most', (p.value->>'most')::int))
      from jsonb_each(f.rules->'parts') p) else null end,
    'price', jsonb_build_object('kind', coalesce(f.price->>'kind', 'none'),
      'amount', coalesce((f.price->>'amount')::int, 0), 'meter', coalesce((f.price->>'meter')::int, 0)))
    order by f.sort, f.id), '[]'::jsonb)
    from public.shop_fields f
   where f.is_on
     and ((f.products is not null and product_id = any (f.products))
       or (f.categories is not null and f.categories && coalesce(tree, '{}'::bigint[])));
$fn$;
revoke execute on function public.sf_fields(bigint, bigint[], text) from public, anon, authenticated;
-- دالة جوه البيت: `sf_product` بتناديها وهي security definer، فمفيش داعي تفتح لـanon
-- (sf_reads.sql بيرفض أي دالة مفتوحة مش في القايمة)
grant execute on function public.sf_fields(bigint, bigint[], text) to service_role;
