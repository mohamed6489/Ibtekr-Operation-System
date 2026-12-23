# Ibtekr Design Editor — الـ migrations المقترحة

تابع `docs/superpowers/plans/2026-12-23-design-editor.md`. **اقتراح بس: مفيش حاجة منهم في `supabase/migrations/` ومفيش حاجة اتطبّقت على الحي.** بعد الموافقة كل واحدة بتتنقل لملفها في المرحلة بتاعتها، بأول رقم فاضي ساعتها على `main` وعلى الحي (دلوقتي `0294`).

## اتجرّبوا إزاي

على Postgres محلي عليه كل الـ migrations لحد `0293`:

- كل واحدة اتطبّقت مرتين ورا بعض من غير خطأ.
- اختباراتهم الأربعة (آخر الملف) نجحت، ومعاهم schema وهمي للـ Storage عشان قواعد الملفات تتجرّب.
- اختبارات قاعدة البيانات الـ 245 بتاعة المشروع نجحت بعدهم.

اللي اتأكد منه في الاختبارات:

- رقم تصميم غلط مابيمنعش الأوردر، ونفس التصميم في سطرين بيبقى نسختين، والمزامنة مابتغيّرش أول رقم اتسجّل.
- توكن غلط، ونسخة قديمة، وتصميم مقفول: الحفظ بيترفض.
- لينك السلة مرة واحدة، ولينك التعديل بيفتح ويقفل صح.
- عضو من غير الصلاحية مابيعتمدش، ومسودات العملاء مابتبانش للفريق، وبصمة التوكن مابتتقريش.
- الاعتماد من غير ملف أو بملف نسخة قديمة بيترفض، والملف بمقاس غلط أو شكل مساحة اتغيّر بيترفض.
- المبتكر بيشوف تصميماته هو بس بعد الاعتماد، ومابيشوفش الملغي.
- مسح الـ 30 يوم مابيلمسش أي تصميم بقى أوردر أو ليه نسخة، و«امسح كل حاجة» بيمسح التصميمات مع الأوردرات.

لسه محتاج تجربة على Supabase حقيقي (فرع مؤقت) في المرحلة 1: قواعد الـ Storage، والإشارة اللحظية.

## 1. `design_link` — المرحلة 1

```sql
-- (مقترح) design_link — المرحلة 1: رقم التصميم من الموقع لسطر الأوردر.
-- بيعتمد على 0001 (has_perm) و0007 (الأوردرات) و0021 (ترجمات WPML) و0104 (المزامنة اللحظية) و0117 (مسح البيانات).

-- المنتجات اللي عليها «اعمل تصميمك». الصف على المنتج الإنجليزي، والعربي بيوصل لنفس الصف (design_product_of)
create table if not exists public.design_products (
  id uuid primary key default gen_random_uuid(),
  product_id bigint not null unique references public.products (id) on delete cascade,
  shape text not null default 'full'
    check (shape in ('full', 'pieces', 'engrave', 'options', 'name', 'steps', 'pages', 'photo', 'album')),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity (start with 1001) unique,            -- الرقم اللي بيتقال: D-1001
  design_product_id uuid not null references public.design_products (id) on delete restrict,
  variation_id bigint,                                                         -- اختيار ووكومرس (اللون والمقاس)، والسعر منه
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  status text not null default 'draft'
    check (status in ('draft', 'in_cart', 'pending_review', 'needs_changes', 'approved', 'printed')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),       -- بصمة التوكن بس، التوكن نفسه عند العميل
  order_id bigint references public.orders (id) on delete set null,
  order_item_id bigint unique references public.order_items (id) on delete set null,
  copied_from uuid references public.designs (id) on delete restrict,          -- نفس التصميم اتطلب في سطر تاني
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists designs_order_idx on public.designs (order_id) where order_id is not null;
create index if not exists designs_review_idx on public.designs (updated_at) where status = 'pending_review';
create index if not exists designs_loose_idx on public.designs (updated_at) where order_item_id is null;

-- اللينكات المؤقتة: «للسلة» مرة واحدة لمدة دقايق، و«تعديل» للعميل لمدة أيام. البصمة بس بتتحفظ
create table if not exists public.design_links (
  hash text primary key check (hash ~ '^[0-9a-f]{64}$'),
  design_id uuid not null references public.designs (id) on delete cascade,
  kind text not null check (kind in ('cart', 'edit')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists design_links_design_idx on public.design_links (design_id);

-- الـ meta بتاع السطر على الموقع (_ibtekr_design_id) بيتكتب هنا. من غير مفتاح ربط عن قصد: رقم غلط مايضيّعش سطر من الأوردر
alter table public.order_items add column if not exists design_id uuid;
grant select (design_id) on public.order_items to authenticated;
grant select, insert, update (design_id) on public.order_items to service_role;

-- المزامنة بتكتب السطر كل مرة: أول رقم اتسجّل بيفضل
create or replace function public.order_items_keep_design() returns trigger
language plpgsql set search_path = public as $$
begin
  new.design_id := coalesce(old.design_id, new.design_id);
  return new;
end $$;
revoke execute on function public.order_items_keep_design() from public, anon, authenticated;
drop trigger if exists order_items_keep_design on public.order_items;
create trigger order_items_keep_design before update on public.order_items
  for each row execute function public.order_items_keep_design();

-- سطر وصل بتصميم، من الـ webhook أو من المزامنة الاحتياطية (الاتنين بيكتبوا نفس الجدول): اربط واقفل واستنى المراجعة.
-- أي غلط هنا بيتسجّل وبس. عمره ما يمنع الأوردر إنه يتسجّل
create or replace function public.order_items_take_design() returns trigger
language plpgsql security definer set search_path = public as $$
declare d public.designs;
begin
  if exists (select 1 from public.designs x where x.order_item_id = new.id) then return null; end if;
  select * into d from public.designs x where x.id = new.design_id for update;
  if not found then
    insert into public.woo_sync_log (kind, direction, entity, entity_id, action, result, detail)
    values ('sync', 'in', 'design', new.design_id::text, 'link', 'error', jsonb_build_object('reason', 'design_missing', 'order_id', new.order_id));
  elsif d.order_item_id is null then
    update public.designs set order_id = new.order_id, order_item_id = new.id, status = 'pending_review',
           locked_at = coalesce(locked_at, now()), updated_at = now() where id = d.id;
  else
    insert into public.designs (design_product_id, variation_id, lang, status, token_hash, order_id, order_item_id, copied_from, locked_at)
    values (d.design_product_id, d.variation_id, d.lang, 'pending_review',
            encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), -- نسخة مالهاش توكن عند حد
            new.order_id, new.id, coalesce(d.copied_from, d.id), now());
  end if;
  return null;
exception when others then
  begin
    insert into public.woo_sync_log (kind, direction, entity, entity_id, action, result, detail)
    values ('sync', 'in', 'design', new.design_id::text, 'link', 'error', jsonb_build_object('reason', sqlstate, 'order_id', new.order_id));
  exception when others then null; end;
  return null;
end $$;
revoke execute on function public.order_items_take_design() from public, anon, authenticated;
drop trigger if exists order_items_take_design on public.order_items;
create trigger order_items_take_design after insert or update of design_id on public.order_items
  for each row when (new.design_id is not null) execute function public.order_items_take_design();

-- رقم أي منتج من الموقع (عربي أو إنجليزي) ← صفه هنا لو شغّال
create or replace function public.design_product_of(p_product bigint) returns uuid
language sql stable security definer set search_path = public as $$
  select dp.id from public.design_products dp
   where dp.active and (dp.product_id = p_product
      or dp.product_id = (select (p.translation_ids ->> 'en')::bigint from public.products p where p.id = p_product))
   limit 1
$$;

-- لينك مؤقت: «للسلة» بيتاخد مرة واحدة، و«تعديل» بيفتح لحد ما وقته يخلص
create or replace function public.design_link_take(p_hash text, p_kind text) returns uuid
language sql volatile security definer set search_path = public as $$
  update public.design_links set used_at = now()
   where hash = p_hash and kind = p_kind and expires_at > now() and (used_at is null or kind = 'edit')
  returning design_id
$$;
revoke execute on function public.design_product_of(bigint), public.design_link_take(text, text) from public, anon, authenticated;
grant execute on function public.design_product_of(bigint), public.design_link_take(text, text) to service_role;

-- مين يشوف: الفريق بيشوف التصميم اللي بقى أوردر بس (مش مسودات العملاء)، والكتابة للسيرفر، وبصمة التوكن مابتتقريش
alter table public.design_products enable row level security;
alter table public.designs enable row level security;
alter table public.design_links enable row level security;
drop policy if exists design_products_select on public.design_products;
create policy design_products_select on public.design_products for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N' or (select public.has_perm('orders.view')) <> 'N');
drop policy if exists designs_select on public.designs;
create policy designs_select on public.designs for select to authenticated
  using (order_id is not null and (select public.has_perm('orders.view')) <> 'N');
revoke all on public.design_products, public.designs, public.design_links from anon, authenticated;
grant select on public.design_products to authenticated;
grant select (id, no, design_product_id, variation_id, lang, status, order_id, order_item_id, copied_from, locked_at, created_at, updated_at)
  on public.designs to authenticated;
grant all on public.design_products, public.designs, public.design_links to service_role;

-- صفحة الأوردرات المفتوحة بتتحدّث لوحدها لما التصميم يتغيّر (0104)
drop trigger if exists designs_live_ins on public.designs;
create trigger designs_live_ins after insert on public.designs referencing new table as live_rows
  for each statement execute function public.live_orders('order_id');
drop trigger if exists designs_live_upd on public.designs;
create trigger designs_live_upd after update on public.designs referencing new table as live_rows
  for each statement execute function public.live_orders('order_id');

-- «امسح كل حاجة»: التصميمات مع الأوردرات، والمنتجات القابلة للتصميم مع المنتجات
do $$
declare d text := pg_get_functiondef('public.data_wipe_map()'::regprocedure);
begin
  if d like '%design_products%' then return; end if;
  d := replace(d, '(''orders'', ''orders'')', '(''orders'', ''orders''), (''orders'', ''designs''), (''orders'', ''design_links'')');
  d := replace(d, '(''products'', ''products'')', '(''products'', ''products''), (''products'', ''design_products'')');
  if d not like '%design_links%' or d not like '%design_products%' then raise exception 'data_wipe_map: the sections were not found'; end if;
  execute d;
end $$;
```

## 2. `design_editor` — المرحلتين 2 و3

```sql
-- (مقترح) design_editor — المرحلتين 2 و3: كل أشكال الصفحات، الحفظ، الصور، والمسح بعد 30 يوم. بيعتمد على design_link.

-- إعدادات المنتج: كل اللي بيفرّق شكل عن شكل بيانات هنا، مش كود
alter table public.design_products
  add column if not exists tools text[] not null default '{design,photo,text,bg}'
    check (tools <@ '{item,design,photo,text,bg}'::text[]),
  add column if not exists print_dpi int not null default 300 check (print_dpi between 72 and 1200),   -- دقة ملف الطباعة
  add column if not exists warn_dpi int not null default 150 check (warn_dpi between 30 and 600),      -- أقل منها العميل بيتنبّه
  add column if not exists file_type text not null default 'png' check (file_type in ('png', 'jpeg', 'pdf')),
  add column if not exists one_file boolean not null default false,            -- كل الصفحات في ملف PDF واحد (النتيجة والقصة والألبوم)
  add column if not exists mirror boolean not null default false,              -- ورق السبليميشن بيتطبع معكوس عند بعض المطابع
  add column if not exists rules jsonb not null default '{}'::jsonb,           -- حبر واحد · حروف بحد أقصى · أقل وأكتر عدد صور · نسخ على الباقي
  add column if not exists options jsonb not null default '[]'::jsonb,         -- كل اختيار بخاصيته في ووكومرس (pa_color …)
  add column if not exists questions jsonb not null default '[]'::jsonb,       -- شكل «أسئلة خطوة بخطوة»
  add column if not exists notes jsonb not null default '{}'::jsonb;           -- السطر اللي تحت المعاينة، عربي وإنجليزي
alter table public.design_products drop constraint if exists design_products_json_check;
alter table public.design_products add constraint design_products_json_check
  check (jsonb_typeof(rules) = 'object' and jsonb_typeof(options) = 'array' and jsonb_typeof(questions) = 'array' and jsonb_typeof(notes) = 'object');

-- أماكن الطباعة: وش المج، أو وشوش الكارت الأربعة، أو 13 صفحة نتيجة. المقاسات بالمللي هنا بس
create table if not exists public.design_areas (
  id uuid primary key default gen_random_uuid(),
  design_product_id uuid not null references public.design_products (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_-]{1,24}$' and key <> 'all'),
  name_ar text not null check (char_length(name_ar) between 1 and 60),
  name_en text not null check (char_length(name_en) between 1 and 60),
  kind text check (kind ~ '^[a-z0-9_-]{1,24}$'),                               -- وش الكارت ليه تصميمات غير اللي جوه
  width_mm numeric(7, 2) not null check (width_mm between 3 and 2000),
  height_mm numeric(7, 2) not null check (height_mm between 3 and 2000),
  bleed_mm numeric(5, 2) not null default 3 check (bleed_mm between 0 and 30),
  safe_mm numeric(5, 2) not null default 3 check (safe_mm between 0 and 50),   -- الكلام الأقرب من كده للحافة بيتنبّه عليه
  outline text check (outline is null or (char_length(outline) <= 4000 and outline ~ '^[MLHVCSQTAZmlhvcsqtaz0-9 ,.-]+$')), -- شكل القص بالمللي
  only_for jsonb check (only_for is null or jsonb_typeof(only_for) = 'object'), -- بيظهر مع اختيار معيّن (اللوحة بالعرض)
  mock jsonb not null default '{}'::jsonb check (jsonb_typeof(mock) = 'object'), -- صورة المنتج ومكان الطباعة عليها، أو مجسم المج
  sort int not null default 0,
  unique (design_product_id, key)
);

-- التصميمات الجاهزة: خلفية ورسمة وأماكن صور وكلام عربي وإنجليزي. الأماكن نسب من المساحة، فالتصميم الواحد بيركب على كذا منتج
create table if not exists public.design_templates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9-]{2,40}$'),
  name_ar text not null check (char_length(name_ar) between 1 and 60),
  name_en text not null check (char_length(name_en) between 1 and 60),
  occasion text check (occasion ~ '^[a-z_]{2,24}$'),
  kind text check (kind ~ '^[a-z0-9_-]{1,24}$'),
  doc jsonb not null check (jsonb_typeof(doc) = 'object' and octet_length(doc::text) <= 60000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.design_product_templates (
  design_product_id uuid not null references public.design_products (id) on delete cascade,
  template_id uuid not null references public.design_templates (id) on delete cascade,
  sort int not null default 0,
  primary key (design_product_id, template_id)
);

-- تصميم جاهز اتعمل مابيتغيّرش رسمه: تصميمات العملاء بتشاور عليه. التعديل = تصميم جديد، والقديم active = false
create or replace function public.design_templates_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.doc is distinct from old.doc then raise exception 'invalid: template' using errcode = '22023'; end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.design_templates_fixed() from public, anon, authenticated;
drop trigger if exists design_templates_fixed on public.design_templates;
create trigger design_templates_fixed before update on public.design_templates for each row execute function public.design_templates_fixed();

-- التصميم نفسه: doc = آخر حفظ تلقائي، final_doc = اللي العميل أكّد إنه راجعه، وهو ده اللي بيتطبع
alter table public.designs
  add column if not exists version int not null default 0,
  add column if not exists doc jsonb not null default '{}'::jsonb check (jsonb_typeof(doc) = 'object' and octet_length(doc::text) <= 400000),
  add column if not exists options jsonb not null default '{}'::jsonb check (jsonb_typeof(options) = 'object' and octet_length(options::text) <= 4000),
  add column if not exists final_doc jsonb,
  add column if not exists final_options jsonb,
  add column if not exists final_areas jsonb,                                   -- مقاس كل مكان وقت ما العميل أكّد: {"wrap": [205, 90]}
  add column if not exists final_version int,
  add column if not exists confirmed_at timestamptz,
  add column if not exists preview_path text;
grant select (version, final_doc, final_options, final_areas, final_version, confirmed_at, preview_path) on public.designs to authenticated;

-- صور العميل: الأصل للطباعة ونسخة صغيرة للشاشة. ok = السيرفر قرا أول الملف بنفسه ولقاه صورة فعلًا
create table if not exists public.design_assets (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs (id) on delete cascade,
  path text not null unique,
  small_path text unique,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes int not null check (bytes between 1 and 20971520),
  width int not null check (width between 1 and 20000),
  height int not null check (height between 1 and 20000),
  ok boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists design_assets_design_idx on public.design_assets (design_id);

-- حد الطلبات من الصفحة العامة: بصمة العنوان مع ملح السيرفر، بالساعة (زي imagine_rate). العنوان نفسه مابيتخزنش
create table if not exists public.design_rate (
  tag text not null check (tag ~ '^[0-9a-f]{64}$'),
  hour timestamptz not null,
  n int not null default 0,
  primary key (tag, hour)
);
create or replace function public.design_rate_take(p_tag text, p_max int, p_all int) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare h timestamptz := date_trunc('hour', now()); z text := repeat('0', 64); a int; b int;
begin
  if p_tag is null or p_tag !~ '^[0-9a-f]{64}$' or p_tag = z then return false; end if;
  if coalesce((select r.n from public.design_rate r where r.tag = z and r.hour = h), 0) >= p_all then return false; end if;
  insert into public.design_rate (tag, hour, n) values (p_tag, h, 1) on conflict (tag, hour) do update set n = public.design_rate.n + 1 returning n into a;
  if random() < 0.02 then delete from public.design_rate where hour < now() - interval '1 day'; end if;
  if a > p_max then return false; end if;
  insert into public.design_rate (tag, hour, n) values (z, h, 1) on conflict (tag, hour) do update set n = public.design_rate.n + 1 returning n into b;
  return b <= p_all;
end $$;

-- الحفظ التلقائي: لصاحب التوكن، قبل الأوردر بس، ومن غير ما تابين مفتوحين يكتبوا على بعض
create or replace function public.design_save(p_id uuid, p_token_hash text, p_version int, p_doc jsonb, p_options jsonb, p_variation bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.designs;
begin
  select * into d from public.designs where id = p_id for update;
  if not found or d.token_hash is distinct from p_token_hash then return jsonb_build_object('error', 'not_found'); end if;
  if d.status not in ('draft', 'in_cart', 'needs_changes') or (d.locked_at is not null and d.status <> 'needs_changes') then
    return jsonb_build_object('error', 'locked');
  end if;
  if p_version is distinct from d.version then return jsonb_build_object('error', 'stale', 'version', d.version); end if;
  update public.designs set doc = p_doc, options = coalesce(p_options, '{}'::jsonb), variation_id = coalesce(p_variation, variation_id),
         version = version + 1, updated_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'version', d.version + 1);
end $$;

-- «راجعت التصميم»: اللي اتأكد هو اللي بيتطبع. تعديل بعد طلب الفريق بيرجع للمراجعة ويتقفل تاني
create or replace function public.design_confirm(p_id uuid, p_token_hash text, p_version int, p_preview text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.designs;
begin
  select * into d from public.designs where id = p_id for update;
  if not found or d.token_hash is distinct from p_token_hash then return jsonb_build_object('error', 'not_found'); end if;
  if d.status not in ('draft', 'in_cart', 'needs_changes') or (d.locked_at is not null and d.status <> 'needs_changes') then
    return jsonb_build_object('error', 'locked');
  end if;
  if p_version is distinct from d.version then return jsonb_build_object('error', 'stale', 'version', d.version); end if;
  if p_preview is null or p_preview !~ ('^' || p_id || '/preview-[a-z0-9]{1,40}\.(png|jpg|webp)$') then return jsonb_build_object('error', 'preview'); end if;
  if exists (select 1 from public.design_assets a where a.design_id = p_id and not a.ok) then return jsonb_build_object('error', 'photos'); end if;
  update public.designs x set final_doc = doc, final_options = options, final_version = version,
         final_areas = (select jsonb_object_agg(a.key, jsonb_build_array(a.width_mm, a.height_mm)) from public.design_areas a where a.design_product_id = x.design_product_id and x.doc -> 'a' ? a.key),
         confirmed_at = now(), preview_path = p_preview,
         status = case when status = 'needs_changes' then 'pending_review' else status end,
         locked_at = case when status = 'needs_changes' then now() else locked_at end, updated_at = now()
   where x.id = p_id returning * into d;
  return jsonb_build_object('ok', true, 'status', d.status, 'no', d.no);
end $$;

-- نسخة «اطلب تاني» بتاخد التصميم المؤكد كله. صورها بتتقري من الأصل، فالأصل مابيتمسحش طول ما ليه نسخة
create or replace function public.designs_copy_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.designs;
begin
  if new.copied_from is null or new.final_doc is not null then return new; end if;
  select * into s from public.designs where id = new.copied_from;
  new.doc := s.doc; new.options := s.options; new.version := s.version; new.final_doc := s.final_doc; new.final_options := s.final_options;
  new.final_areas := s.final_areas; new.final_version := s.final_version; new.confirmed_at := s.confirmed_at; new.preview_path := s.preview_path;
  return new;
end $$;
drop trigger if exists designs_copy_fill on public.designs;
create trigger designs_copy_fill before insert on public.designs for each row execute function public.designs_copy_fill();

-- مسح اللي مااتطلبش بعد 30 يوم. pg_cron بيشغّل notify كل ربع ساعة، وهو بيمسح الملفات بالـ Storage API
-- (Supabase مابيسمحش بمسح ملف من SQL) وبعدها يسلّم الأرقام هنا فالصفوف تتمسح
create or replace function public.designs_expired(p_limit int default 100) returns table (design_id uuid, files text[])
language sql stable security definer set search_path = public as $$
  select x.id, array_remove(array_agg(distinct f.path), null)
    from (select d.id, d.preview_path from public.designs d
           where d.order_item_id is null and d.order_id is null and d.locked_at is null and d.status in ('draft', 'in_cart')
             and d.updated_at < now() - interval '30 days'
             and not exists (select 1 from public.designs c where c.copied_from = d.id)
           order by d.updated_at limit greatest(1, least(coalesce(p_limit, 100), 500))) x
    left join lateral (select a.path from public.design_assets a where a.design_id = x.id
                       union all select a.small_path from public.design_assets a where a.design_id = x.id
                       union all select x.preview_path) f on true
   group by x.id
$$;
create or replace function public.designs_expired_done(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  delete from public.designs d where d.id = any (coalesce(p_ids, '{}'))
     and d.order_item_id is null and d.order_id is null and d.locked_at is null and d.status in ('draft', 'in_cart')
     and d.updated_at < now() - interval '30 days'
     and not exists (select 1 from public.designs c where c.copied_from = d.id);
  get diagnostics v = row_count;
  return v;
end $$;

revoke execute on function public.design_rate_take(text, int, int), public.design_save(uuid, text, int, jsonb, jsonb, bigint),
  public.design_confirm(uuid, text, int, text), public.designs_copy_fill(), public.designs_expired(int), public.designs_expired_done(uuid[])
  from public, anon, authenticated;
grant execute on function public.design_rate_take(text, int, int), public.design_save(uuid, text, int, jsonb, jsonb, bigint),
  public.design_confirm(uuid, text, int, text), public.designs_expired(int), public.designs_expired_done(uuid[]) to service_role;

alter table public.design_areas enable row level security;
alter table public.design_templates enable row level security;
alter table public.design_product_templates enable row level security;
alter table public.design_assets enable row level security;
alter table public.design_rate enable row level security;   -- مالوش policy: السيرفر بس
do $$
declare t text;
begin
  foreach t in array array['design_areas', 'design_templates', 'design_product_templates'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_perm(''products.view'')) <> ''N'' or (select public.has_perm(''orders.view'')) <> ''N'')', t || '_select', t);
  end loop;
end $$;
drop policy if exists design_assets_select on public.design_assets;
create policy design_assets_select on public.design_assets for select to authenticated
  using (exists (select 1 from public.designs d where d.id = design_id)); -- بقاعدة designs نفسها: اللي بقى أوردر بس
revoke all on public.design_areas, public.design_templates, public.design_product_templates, public.design_assets, public.design_rate from anon, authenticated;
grant select on public.design_areas, public.design_templates, public.design_product_templates, public.design_assets to authenticated;
grant all on public.design_areas, public.design_templates, public.design_product_templates, public.design_assets, public.design_rate to service_role;

-- صور العملاء: bucket مقفول، صور بس، 20 ميجا. العميل بيرفع بلينك موقّع السيرفر بيعمله لملف واحد، ومفيش رفع ولا قراية مباشرة
do $storage$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('designs', 'designs', false, 20971520, '{image/jpeg,image/png,image/webp}')
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  drop policy if exists designs_files_select on storage.objects;
  create policy designs_files_select on storage.objects for select to authenticated
    using (bucket_id = 'designs' and exists (select 1 from public.designs d where d.id::text = split_part(objects.name, '/', 1)));
end $storage$;

do $$
declare d text := pg_get_functiondef('public.data_wipe_map()'::regprocedure); w text := pg_get_functiondef('public.wipe_file_buckets()'::regprocedure);
begin
  if d not like '%design_assets%' then
    d := replace(d, '(''orders'', ''designs'')', '(''orders'', ''designs''), (''orders'', ''design_assets''), (''logs'', ''design_rate'')');
    d := replace(d, '(''products'', ''design_products'')', '(''products'', ''design_products''), (''products'', ''design_areas''), (''products'', ''design_templates''), (''products'', ''design_product_templates'')');
    if d not like '%design_assets%' or d not like '%design_areas%' then raise exception 'data_wipe_map: the sections were not found'; end if;
    execute d;
  end if;
  if w not like '%''designs''%' then
    w := replace(w, '''order-files''', '''order-files'', ''designs''');
    if w not like '%''designs''%' then raise exception 'wipe_file_buckets: order-files was not found'; end if;
    execute w;
  end if;
end $$;
```

## 3. `design_review` — المرحلة 4

```sql
-- (مقترح) design_review — المرحلة 4: المراجعة وملف الطباعة وبوابة المبتكر. بيعتمد على design_editor و0182 (الأرشيف).

-- ملف الطباعة: واحد لكل مكان طباعة، أو ملف PDF واحد لكل الصفحات (area_key = all). القاعدة بتتأكد إن المقاس هو المقاس قبل ما تسجّله
create table if not exists public.design_files (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs (id) on delete cascade,
  area_key text not null,
  version int not null,                          -- نسخة التصميم اللي الملف اترسم منها
  path text not null unique,
  file_type text not null check (file_type in ('png', 'jpeg', 'pdf')),
  pages int not null default 1 check (pages between 1 and 200),
  width_px int not null check (width_px between 1 and 32000),
  height_px int not null check (height_px between 1 and 32000),
  width_mm numeric(7, 2) not null,               -- بالزيادة اللي بتتقص (bleed)
  height_mm numeric(7, 2) not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (design_id, area_key)
);

-- مين عمل إيه وإمتى، وكلام طلب التعديل اللي العميل بيشوفه
create table if not exists public.design_events (
  id bigint generated always as identity primary key,
  design_id uuid not null references public.designs (id) on delete cascade,
  at timestamptz not null default now(),
  who text not null check (who in ('customer', 'member', 'maker', 'system')),
  actor uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('ordered', 'approved', 'changes', 'resent', 'file', 'printed')),
  note text check (note is null or (char_length(note) between 1 and 500 and note !~ '[<>]'))
);
create index if not exists design_events_design_idx on public.design_events (design_id, at);

-- كل تغيير حالة بيتسجّل لوحده مهما كان مين عمله (المزامنة، العميل، الفريق، المبتكر)
create or replace function public.designs_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('pending_review', 'approved', 'needs_changes', 'printed') then
    insert into public.design_events (design_id, who, actor, kind, note)
    values (new.id,
            case when auth.uid() is not null then 'member' when new.status = 'printed' then 'maker' when old.status = 'needs_changes' then 'customer' else 'system' end,
            auth.uid(),
            case new.status when 'pending_review' then case when old.status = 'needs_changes' then 'resent' else 'ordered' end
                            when 'approved' then 'approved' when 'needs_changes' then 'changes' else 'printed' end,
            nullif(current_setting('ib.design_note', true), ''));
  end if;
  return null;
end $$;
revoke execute on function public.designs_log() from public, anon, authenticated;
drop trigger if exists designs_log on public.designs;
create trigger designs_log after update of status on public.designs for each row execute function public.designs_log();

-- أوردر اتلغى أو رجع، أو منتج «ملغي»: التصميم بيختفي من عند المبتكر ومحدش بيعتمده
create or replace function public.design_order_open(p_item bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id
                  where i.id = p_item and not i.removed and i.status is distinct from 'ملغي' and o.deleted_at is null and o.status not in ('ملغي', 'استرجاع', 'فشل'))
$$;

-- تصميم على أوردر العضو يقدر يغيّره: orders.status كاملة، والأوردر موجود ومش في الأرشيف، والسطر لسه فيه
create or replace function public.design_editable(p_design uuid) returns public.designs
language plpgsql security definer set search_path = public as $$
declare d public.designs;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select x.* into d from public.designs x join public.orders o on o.id = x.order_id join public.order_items i on i.id = x.order_item_id
   where x.id = p_design and o.deleted_at is null and not i.removed for update of x;
  if not found then raise exception 'missing' using errcode = 'P0002'; end if;
  if (select o.archived_at from public.orders o where o.id = d.order_id) is not null then raise exception 'archived' using errcode = '42501'; end if;
  if not public.design_order_open(d.order_item_id) then raise exception 'invalid: closed' using errcode = '22023'; end if;
  return d;
end $$;

-- «جهّز ملف الطباعة»: متصفح الموظف رفع الملف، وهنا بيتسجّل لو مقاسه بالبكسل = المللي × الدقة
create or replace function public.design_file_put(p_design uuid, p_area text, p_path text, p_width int, p_height int) returns uuid
language plpgsql security definer set search_path = public as $$
declare d public.designs := public.design_editable(p_design); p public.design_products; a public.design_areas; w numeric; h numeric; v uuid; there boolean := true;
begin
  if d.final_doc is null then raise exception 'invalid: not confirmed' using errcode = '22023'; end if;
  select * into p from public.design_products where id = d.design_product_id;
  if p.one_file <> (p_area = 'all') then raise exception 'invalid: area' using errcode = '22023'; end if;
  select * into a from public.design_areas where design_product_id = p.id and d.final_doc -> 'a' ? key and (key = p_area or p.one_file) order by sort limit 1;
  if not found then raise exception 'invalid: area' using errcode = '22023'; end if;
  if p.one_file and exists (select 1 from public.design_areas x where x.design_product_id = p.id and d.final_doc -> 'a' ? x.key   -- ملف واحد = صفحات بمقاس واحد
       and (x.width_mm, x.height_mm, x.bleed_mm) is distinct from (a.width_mm, a.height_mm, a.bleed_mm)) then raise exception 'invalid: pages' using errcode = '22023'; end if;
  -- حد غيّر شكل المساحة بعد ما العميل أكّد: التصميم مش هيطلع زي ما شافه (تصحيح مقاس بنفس النسبة بيعدّي)
  if d.final_areas ? a.key and abs((a.width_mm / a.height_mm) / ((d.final_areas -> a.key ->> 0)::numeric / (d.final_areas -> a.key ->> 1)::numeric) - 1) > 0.01 then
    raise exception 'invalid: area changed' using errcode = '22023';
  end if;
  w := a.width_mm + 2 * a.bleed_mm; h := a.height_mm + 2 * a.bleed_mm;
  if abs(p_width - w * p.print_dpi / 25.4) > 1.5 or abs(p_height - h * p.print_dpi / 25.4) > 1.5 then raise exception 'invalid: size' using errcode = '22023'; end if;
  if p_path is null or p_path !~ ('^' || d.id || '/[a-z0-9_-]{1,60}\.(png|jpg|pdf)$') then raise exception 'invalid: path' using errcode = '22023'; end if;
  if to_regclass('storage.objects') is not null then
    execute 'select exists (select 1 from storage.objects where bucket_id = ''design-print'' and name = $1)' into there using p_path;
  end if;
  if not there then raise exception 'invalid: file' using errcode = '22023'; end if;
  insert into public.design_files (design_id, area_key, version, path, file_type, pages, width_px, height_px, width_mm, height_mm, created_by)
  values (d.id, p_area, d.final_version, p_path, p.file_type, case when p.one_file then (select count(*) from jsonb_object_keys(d.final_doc -> 'a')) else 1 end,
          p_width, p_height, w, h, auth.uid())
  on conflict (design_id, area_key) do update set version = excluded.version, path = excluded.path, file_type = excluded.file_type, pages = excluded.pages, width_px = excluded.width_px,
     height_px = excluded.height_px, width_mm = excluded.width_mm, height_mm = excluded.height_mm, created_by = excluded.created_by, created_at = now()
  returning id into v;
  insert into public.design_events (design_id, who, actor, kind, note) values (d.id, 'member', auth.uid(), 'file', p_area);
  return v;
end $$;

-- «اعتمد»: لازم ملف جاهز لكل مكان في التصميم المؤكد، من نفس النسخة. ساعتها بس المبتكر بيشوفه
create or replace function public.design_approve(p_design uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d public.designs := public.design_editable(p_design);
begin
  if d.status <> 'pending_review' then raise exception 'invalid: status' using errcode = '22023'; end if;
  if d.final_doc is null or exists (
       select 1 from jsonb_object_keys(coalesce(d.final_doc -> 'a', '{}'::jsonb)) k
        where not exists (select 1 from public.design_files f where f.design_id = d.id and f.area_key in (k, 'all') and f.version = d.final_version))
     or not exists (select 1 from public.design_files f where f.design_id = d.id) then
    raise exception 'invalid: files' using errcode = '22023';
  end if;
  update public.designs set status = 'approved', updated_at = now() where id = d.id;
end $$;

-- «اطلب تعديل»: كلام للعميل ولينك بيفتح تصميمه 7 أيام. التوكن بيرجع للموظف مرة واحدة، واللي بيتحفظ بصمته
create or replace function public.design_ask_changes(p_design uuid, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare d public.designs := public.design_editable(p_design); t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); n text := btrim(coalesce(p_note, ''));
begin
  if d.status not in ('pending_review', 'approved', 'needs_changes') then raise exception 'invalid: status' using errcode = '22023'; end if;
  if char_length(n) not between 3 and 500 or n ~ '[<>]' then raise exception 'invalid: note' using errcode = '22023'; end if;
  delete from public.design_links where design_id = d.id and kind = 'edit';                       -- لينك واحد شغّال بس
  insert into public.design_links (hash, design_id, kind, expires_at, created_by)
  values (encode(sha256(convert_to(t, 'UTF8')), 'hex'), d.id, 'edit', now() + interval '7 days', auth.uid());
  perform set_config('ib.design_note', n, true);
  update public.designs set status = 'needs_changes', updated_at = now() where id = d.id;
  if d.status = 'needs_changes' then insert into public.design_events (design_id, who, actor, kind, note) values (d.id, 'member', auth.uid(), 'changes', n); end if;
  perform set_config('ib.design_note', '', true);
  return t;
end $$;

-- «اتطبع» من البوابة (السيرفر بيبعت رقم المبتكر من الجلسة بتاعته)، ومن الفريق
create or replace function public.design_printed_by_maker(p_vendor uuid, p_design uuid) returns boolean
language sql volatile security definer set search_path = public as $$
  with u as (
    update public.designs d set status = 'printed', updated_at = now() from public.order_items i
     where d.id = p_design and d.status = 'approved' and i.id = d.order_item_id and i.vendor_id = p_vendor and public.design_order_open(i.id) returning 1)
  select exists (select 1 from u)
$$;
create or replace function public.design_printed(p_design uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d public.designs := public.design_editable(p_design);
begin
  if d.status <> 'approved' then raise exception 'invalid: status' using errcode = '22023'; end if;
  update public.designs set status = 'printed', updated_at = now() where id = d.id;
end $$;

-- اللي المبتكر بيشوفه: تصميمات سطوره هو، بعد الاعتماد بس، ومن غير أي حاجة عن العميل. (doc للسيرفر: بياخد منه الكلام والخط واللون سطر مواصفات للحفر والتطريز)
create or replace function public.design_maker_list(p_vendor uuid) returns table (design_id uuid, no bigint, order_item_id bigint, status text, preview_path text, files jsonb, options jsonb, doc jsonb)
language sql stable security definer set search_path = public as $$
  select d.id, d.no, d.order_item_id, d.status, d.preview_path,
         (select jsonb_agg(jsonb_build_object('area', coalesce(a.name_ar, 'كل الصفحات'), 'area_en', coalesce(a.name_en, 'All pages'), 'path', f.path, 'type', f.file_type,
                                              'w', f.width_mm, 'h', f.height_mm) order by a.sort)
            from public.design_files f left join public.design_areas a on a.design_product_id = d.design_product_id and a.key = f.area_key
           where f.design_id = d.id and f.version = d.final_version), d.final_options, d.final_doc
    from public.designs d join public.order_items i on i.id = d.order_item_id
   where i.vendor_id = p_vendor and d.status in ('approved', 'printed') and public.design_order_open(i.id)
$$;

-- بعد الطباعة: صور العميل الأصلية بتتمسح بعد المدة دي (سؤال 5 في الخطة)، والمعاينة وملف الطباعة بيفضلوا. ومعاهم أي ملف طباعة قديم اترسم بداله ملف جديد
create or replace function public.design_photo_keep_days() returns int language sql immutable set search_path = public as $$ select 90 $$;
create or replace function public.design_files_due(p_limit int default 200) returns table (bucket text, path text)
language plpgsql stable security definer set search_path = public as $$
begin
  return query select 'designs', f.p from public.design_assets a join public.designs d on d.id = a.design_id
      cross join lateral (values (a.path), (a.small_path)) f(p)
     where f.p is not null and d.status = 'printed' and d.updated_at < now() - make_interval(days => public.design_photo_keep_days())
       and not exists (select 1 from public.designs c where c.copied_from = d.id and c.status <> 'printed')
     limit p_limit;
  if to_regclass('storage.objects') is null then return; end if;
  return query execute 'select ''design-print'', o.name from storage.objects o where o.bucket_id = ''design-print'' and o.created_at < now() - interval ''1 day''
     and not exists (select 1 from public.design_files f where f.path = o.name) limit $1' using p_limit;
end $$;
create or replace function public.design_files_due_done(p_paths text[]) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  delete from public.design_assets a using public.designs d where d.id = a.design_id and d.status = 'printed'
     and a.path = any (coalesce(p_paths, '{}')) and (a.small_path is null or a.small_path = any (p_paths));
  get diagnostics v = row_count;
  return v;
end $$;

revoke execute on function public.design_order_open(bigint), public.design_editable(uuid), public.design_file_put(uuid, text, text, int, int), public.design_approve(uuid),
  public.design_ask_changes(uuid, text), public.design_printed(uuid), public.design_printed_by_maker(uuid, uuid), public.design_maker_list(uuid),
  public.design_photo_keep_days(), public.design_files_due(int), public.design_files_due_done(text[]) from public, anon, authenticated;
grant execute on function public.design_file_put(uuid, text, text, int, int), public.design_approve(uuid), public.design_ask_changes(uuid, text),
  public.design_printed(uuid) to authenticated, service_role;
grant execute on function public.design_order_open(bigint), public.design_editable(uuid), public.design_printed_by_maker(uuid, uuid), public.design_maker_list(uuid),
  public.design_photo_keep_days(), public.design_files_due(int), public.design_files_due_done(text[]) to service_role;

-- تاب «التصميم» في صفحة المنتج: اللي يعدّل المنتجات بالكامل بيظبط المساحات والتصميمات الجاهزة. مفيش مسح لتصميم جاهز (بيتوقف بس)
do $$
declare t text;
begin
  foreach t in array array['design_products', 'design_areas', 'design_templates', 'design_product_templates'] loop
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.has_perm(''products.edit'')) = ''F'') with check ((select public.has_perm(''products.edit'')) = ''F'')', t || '_write', t);
  end loop;
end $$;
grant insert, update on public.design_products, public.design_areas, public.design_templates, public.design_product_templates to authenticated;
grant delete on public.design_areas, public.design_product_templates to authenticated;

alter table public.design_files enable row level security;
alter table public.design_events enable row level security;
drop policy if exists design_files_select on public.design_files;
create policy design_files_select on public.design_files for select to authenticated using (exists (select 1 from public.designs d where d.id = design_id));
drop policy if exists design_events_select on public.design_events;
create policy design_events_select on public.design_events for select to authenticated using (exists (select 1 from public.designs d where d.id = design_id));
revoke all on public.design_files, public.design_events from anon, authenticated;
grant select on public.design_files, public.design_events to authenticated;
grant all on public.design_files, public.design_events to service_role;

-- ملفات الطباعة: bucket مقفول لوحده، وصور المنتجات السادة (اللي التصميم بيتعرض عليها) في فولدر mock جوه designs. الموظف اللي يغيّر حالة الأوردر بيرفع، والمبتكر بياخد لينك مؤقت من السيرفر
do $storage$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('design-print', 'design-print', false, 104857600, '{image/png,image/jpeg,application/pdf}')
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  drop policy if exists design_print_select on storage.objects;
  create policy design_print_select on storage.objects for select to authenticated
    using (bucket_id = 'design-print' and exists (select 1 from public.designs d where d.id::text = split_part(objects.name, '/', 1)));
  drop policy if exists design_mock_insert on storage.objects;
  create policy design_mock_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'designs' and split_part(name, '/', 1) = 'mock' and (select public.has_perm('products.edit')) = 'F');
  drop policy if exists design_mock_select on storage.objects;
  create policy design_mock_select on storage.objects for select to authenticated
    using (bucket_id = 'designs' and split_part(name, '/', 1) = 'mock' and (select public.has_perm('products.view')) <> 'N');
  drop policy if exists design_print_insert on storage.objects;
  create policy design_print_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'design-print' and (select public.has_perm('orders.status')) = 'F'
                and exists (select 1 from public.designs d where d.id::text = split_part(objects.name, '/', 1)));
end $storage$;

do $$
declare d text := pg_get_functiondef('public.data_wipe_map()'::regprocedure); w text := pg_get_functiondef('public.wipe_file_buckets()'::regprocedure);
begin
  if d not like '%design_files%' then
    d := replace(d, '(''orders'', ''design_assets'')', '(''orders'', ''design_assets''), (''orders'', ''design_files''), (''orders'', ''design_events'')');
    if d not like '%design_files%' then raise exception 'data_wipe_map: the sections were not found'; end if;
    execute d;
  end if;
  if w not like '%design-print%' then
    w := replace(w, '''designs''', '''designs'', ''design-print''');
    if w not like '%design-print%' then raise exception 'wipe_file_buckets: designs was not found'; end if;
    execute w;
  end if;
end $$;
```

## الاختبارات

بتتنقل لـ `supabase/tests/rls_design_*.sql` وقت التنفيذ. كل ملف transaction واحدة وبيترجع فيها في الآخر. الاختبار التالت محتاج الـ schema الوهمي اللي قبله.

<details><summary>design_link</summary>

```sql
\set ON_ERROR_STOP 1
set client_min_messages = notice;
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5a01','d-ops@x.local','0100d5a01'),('00000000-0000-4000-8000-0000000d5a02','d-no@x.local','0100d5a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
 ('00000000-0000-4000-8000-0000000d5a01','ops','d-ops@x.local','0100d5a01','ops','active','{"orders.view":"F","orders.status":"F"}'),
 ('00000000-0000-4000-8000-0000000d5a02','no','d-no@x.local','0100d5a02','viewer','active','{"orders.view":"N","products.view":"N"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000d50a1','maker A'),('00000000-0000-4000-8000-0000000d50a2','maker B');
insert into public.products (id, name, lang, translation_ids) values (9900001,'Magic mug','en','{"en":9900001,"ar":9900002}'),(9900002,'المج السحري','ar','{"en":9900001,"ar":9900002}'),(9900003,'other','en',null);
insert into public.design_products (id, product_id, active) values ('00000000-0000-4000-8000-0000000dd001', 9900001, true);
do $$ begin
  if public.design_product_of(9900001) is distinct from public.design_product_of(9900002) or public.design_product_of(9900002) is null then raise exception 'ar/en reach the same row'; end if;
  if public.design_product_of(9900003) is not null then raise exception 'other product'; end if;
end $$;
insert into public.designs (id, design_product_id, token_hash) values
 ('00000000-0000-4000-8000-0000000de001','00000000-0000-4000-8000-0000000dd001', repeat('a',64)),
 ('00000000-0000-4000-8000-0000000de002','00000000-0000-4000-8000-0000000dd001', repeat('b',64));
insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910001,'9910001','عميل','جاري التنفيذ','processing',250, now()),(9910002,'9910002','عميل','جاري التنفيذ','processing',250, now());
set local role service_role;
-- the webhook path: insert … on conflict update, exactly the shape of the shared writer
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, removed, design_id) values (9920001, 9910001, 9900001,'Magic mug',1,250,'00000000-0000-4000-8000-0000000d50a1',false,'00000000-0000-4000-8000-0000000de001')
 on conflict (id) do update set name = excluded.name, qty = excluded.qty, design_id = excluded.design_id;
do $$ declare d record; begin
  select * into d from public.designs where id = '00000000-0000-4000-8000-0000000de001';
  if d.status <> 'pending_review' or d.order_item_id <> 9920001 or d.order_id <> 9910001 or d.locked_at is null then raise exception 'linked: %', d; end if;
end $$;
-- the backup sync writes the same line again, then once without the number
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, removed, design_id) values (9920001, 9910001, 9900001,'Magic mug',2,500,'00000000-0000-4000-8000-0000000d50a1',false,'00000000-0000-4000-8000-0000000de001')
 on conflict (id) do update set name = excluded.name, qty = excluded.qty, design_id = excluded.design_id;
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, removed, design_id) values (9920001, 9910001, 9900001,'Magic mug',2,500,'00000000-0000-4000-8000-0000000d50a1',false,null)
 on conflict (id) do update set name = excluded.name, qty = excluded.qty, design_id = excluded.design_id;
do $$ begin
  if (select design_id from public.order_items where id = 9920001) is distinct from '00000000-0000-4000-8000-0000000de001' then raise exception 'the number stays'; end if;
  if (select count(*) from public.designs) <> 2 then raise exception 'no copy from a repeat'; end if;
end $$;
-- a number nobody knows: the line is written all the same, and the log says so
insert into public.order_items (id, order_id, name, qty, total, design_id) values (9920002, 9910001,'x',1,10,'00000000-0000-4000-8000-0000000dffff') on conflict (id) do update set design_id = excluded.design_id;
do $$ begin
  if not exists (select 1 from public.order_items where id = 9920002) then raise exception 'the line is kept'; end if;
  if not exists (select 1 from public.woo_sync_log where entity = 'design' and result = 'error' and detail ->> 'reason' = 'design_missing') then raise exception 'logged'; end if;
end $$;
-- «اطلب تاني»: the same design on another line = its own copy
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) values (9920003, 9910002, 9900001,'Magic mug',1,250,'00000000-0000-4000-8000-0000000d50a2','00000000-0000-4000-8000-0000000de001') on conflict (id) do update set design_id = excluded.design_id;
do $$ declare c record; begin
  select * into c from public.designs where order_item_id = 9920003;
  if c.copied_from <> '00000000-0000-4000-8000-0000000de001' or c.status <> 'pending_review' or c.order_id <> 9910002 then raise exception 'copy: %', c; end if;
end $$;
-- the links
insert into public.design_links (hash, design_id, kind, expires_at) values (repeat('c',64),'00000000-0000-4000-8000-0000000de002','cart', now() + interval '10 minutes'),(repeat('d',64),'00000000-0000-4000-8000-0000000de002','edit', now() + interval '7 days'),(repeat('e',64),'00000000-0000-4000-8000-0000000de002','edit', now() - interval '1 minute');
do $$ begin
  if public.design_link_take(repeat('c',64),'cart') is null then raise exception 'first take'; end if;
  if public.design_link_take(repeat('c',64),'cart') is not null then raise exception 'second take'; end if;
  if public.design_link_take(repeat('d',64),'edit') is null or public.design_link_take(repeat('d',64),'edit') is null then raise exception 'edit opens again'; end if;
  if public.design_link_take(repeat('e',64),'edit') is not null then raise exception 'expired'; end if;
  if public.design_link_take(repeat('d',64),'cart') is not null then raise exception 'other kind'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a01","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.designs) <> 2 then raise exception 'the member sees the ordered designs only (%)', (select count(*) from public.designs); end if;
  begin perform token_hash from public.designs limit 1; raise exception 'the token print is readable'; exception when insufficient_privilege then null; end;
  begin update public.designs set status = 'approved'; raise exception 'a member writes'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.design_links; raise exception 'links readable'; exception when insufficient_privilege then null; end;
  begin perform public.design_product_of(9900001); raise exception 'server function'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a02","role":"authenticated"}';
do $$ begin if (select count(*) from public.designs) <> 0 or (select count(*) from public.design_products) <> 0 then raise exception 'without the permission'; end if; end $$;
reset role;
set local role anon;
do $$ begin begin perform 1 from public.designs; raise exception 'anon'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin raise notice 'A: ok'; end $$;
rollback;
```

</details>

<details><summary>design_editor</summary>

```sql
\set ON_ERROR_STOP 1
set client_min_messages = notice;
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5a01','d-ops@x.local','0100d5a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values ('00000000-0000-4000-8000-0000000d5a01','ops','d-ops@x.local','0100d5a01','ops','active','{"orders.view":"F","orders.status":"F"}');
insert into public.products (id, name, lang) values (9900001,'Magic mug','en');
insert into public.design_products (id, product_id, active) values ('00000000-0000-4000-8000-0000000dd001', 9900001, true);
insert into public.design_areas (design_product_id, key, name_ar, name_en, width_mm, height_mm, outline) values ('00000000-0000-4000-8000-0000000dd001','wrap','المج','Mug',205,90,'M0 0H205V90H0Z');
do $$ begin
  begin insert into public.design_areas (design_product_id, key, name_ar, name_en, width_mm, height_mm) values ('00000000-0000-4000-8000-0000000dd001','x','a','b',0,90); raise exception 'zero width'; exception when check_violation then null; end;
  begin insert into public.design_areas (design_product_id, key, name_ar, name_en, width_mm, height_mm, outline) values ('00000000-0000-4000-8000-0000000dd001','x','a','b',10,90,'M0 0"/><script>'); raise exception 'outline with markup'; exception when check_violation then null; end;
end $$;
insert into public.designs (id, design_product_id, token_hash) values ('00000000-0000-4000-8000-0000000de001','00000000-0000-4000-8000-0000000dd001', repeat('a',64)),('00000000-0000-4000-8000-0000000de002','00000000-0000-4000-8000-0000000dd001', repeat('b',64)),('00000000-0000-4000-8000-0000000de003','00000000-0000-4000-8000-0000000dd001', repeat('c',64));
insert into public.design_assets (id, design_id, path, small_path, mime, bytes, width, height) values ('00000000-0000-4000-8000-0000000df001','00000000-0000-4000-8000-0000000de001','00000000-0000-4000-8000-0000000de001/1.jpg','00000000-0000-4000-8000-0000000de001/1s.jpg','image/jpeg',500000,3000,2000);
do $$ begin begin insert into public.design_assets (design_id, path, mime, bytes, width, height) values ('00000000-0000-4000-8000-0000000de001','x.svg','image/svg+xml',10,10,10); raise exception 'svg'; exception when check_violation then null; end; end $$;
set local role service_role;
do $$ declare r jsonb; i uuid := '00000000-0000-4000-8000-0000000de001'; pv text := '00000000-0000-4000-8000-0000000de001/preview-1.webp'; begin
  r := public.design_save(i, repeat('z',64), 0, '{"a":1}', '{}'); if r ->> 'error' <> 'not_found' then raise exception 'wrong token %', r; end if;
  r := public.design_save('00000000-0000-4000-8000-0000000d0000', repeat('a',64), 0, '{}', '{}'); if r ->> 'error' <> 'not_found' then raise exception 'no such design %', r; end if;
  r := public.design_save(i, repeat('a',64), 0, '{"a":1}', '{"color":"red"}', 55); if (r ->> 'version')::int <> 1 then raise exception 'saved %', r; end if;
  r := public.design_save(i, repeat('a',64), 0, '{"a":2}', '{}'); if r ->> 'error' <> 'stale' then raise exception 'the older tab %', r; end if;
  r := public.design_confirm(i, repeat('a',64), 1, pv); if r ->> 'error' <> 'photos' then raise exception 'a photo the server has not checked %', r; end if;
  update public.design_assets set ok = true where design_id = i;
  r := public.design_confirm(i, repeat('a',64), 1, '../x/preview-1.webp'); if r ->> 'error' <> 'preview' then raise exception 'someone else''s path %', r; end if;
  r := public.design_confirm(i, repeat('a',64), 1, pv); if r ->> 'ok' <> 'true' then raise exception 'confirmed %', r; end if;
  -- changed in the cart after confirming, not confirmed again: the confirmed one is what the order takes
  r := public.design_save(i, repeat('a',64), 1, '{"a":3}', '{}');
  if (select final_doc from public.designs where id = i) <> '{"a":1}' then raise exception 'the confirmed doc stays'; end if;
end $$;
insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910001,'9910001','عميل','جاري التنفيذ','processing',250, now()),(9910002,'9910002','عميل','جاري التنفيذ','processing',250, now());
insert into public.order_items (id, order_id, product_id, name, qty, total, design_id) values (9920001, 9910001, 9900001,'Magic mug',1,250,'00000000-0000-4000-8000-0000000de001'),(9920003, 9910002, 9900001,'Magic mug',1,250,'00000000-0000-4000-8000-0000000de001');
do $$ declare r jsonb; c record; begin
  r := public.design_save('00000000-0000-4000-8000-0000000de001', repeat('a',64), 2, '{"a":9}', '{}'); if r ->> 'error' <> 'locked' then raise exception 'locked after the order %', r; end if;
  select * into c from public.designs where order_item_id = 9920003; if c.final_doc <> '{"a":1}' or c.preview_path is null then raise exception 'the copy carries the confirmed design %', c; end if;
end $$;
-- 30 days: only what was never ordered
update public.designs set updated_at = now() - interval '31 days' where id in ('00000000-0000-4000-8000-0000000de002','00000000-0000-4000-8000-0000000de001');
update public.designs set updated_at = now() - interval '29 days' where id = '00000000-0000-4000-8000-0000000de003';
insert into public.design_assets (design_id, path, small_path, mime, bytes, width, height, ok) values ('00000000-0000-4000-8000-0000000de002','de002/1.jpg','de002/1s.jpg','image/jpeg',5,30,20,true);
do $$ declare n int; f text[]; begin
  select count(*), max(files) into n, f from public.designs_expired(100); if n <> 1 or cardinality(f) <> 2 then raise exception 'expired % %', n, f; end if;
  n := public.designs_expired_done(array['00000000-0000-4000-8000-0000000de001','00000000-0000-4000-8000-0000000de002','00000000-0000-4000-8000-0000000de003']::uuid[]);
  if n <> 1 or exists (select 1 from public.design_assets where path = 'de002/1.jpg') then raise exception 'only the loose one goes %', n; end if;
  if not public.design_rate_take(repeat('1',64), 2, 3) or not public.design_rate_take(repeat('1',64), 2, 3) or public.design_rate_take(repeat('1',64), 2, 3) then raise exception 'the caller''s limit'; end if;
  if not public.design_rate_take(repeat('2',64), 2, 3) or public.design_rate_take(repeat('3',64), 2, 3) then raise exception 'everyone''s limit'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a01","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.design_assets) <> 1 or (select count(*) from public.design_areas) <> 1 then raise exception 'the member reads the ordered design''s photos'; end if;
  begin perform doc from public.designs; raise exception 'the draft is readable'; exception when insufficient_privilege then null; end;
  begin perform public.design_save('00000000-0000-4000-8000-0000000de001', repeat('a',64), 2, '{}', '{}'); raise exception 'server function'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin raise notice 'B: ok'; end $$;
rollback;
```

</details>

<details><summary>schema وهمي للـ Storage (محلي بس)</summary>

```sql
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, service_role, anon; grant all on storage.objects, storage.buckets to authenticated, service_role;
```

</details>

<details><summary>design_review</summary>

```sql
\set ON_ERROR_STOP 1
set client_min_messages = notice;
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5a01','d-ops@x.local','0100d5a01'),('00000000-0000-4000-8000-0000000d5a02','d-v@x.local','0100d5a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values ('00000000-0000-4000-8000-0000000d5a01','ops','d-ops@x.local','0100d5a01','ops','active','{"orders.view":"F","orders.status":"F"}'),('00000000-0000-4000-8000-0000000d5a02','v','d-v@x.local','0100d5a02','viewer','active','{"orders.view":"F","orders.status":"N"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000d50a1','maker A'),('00000000-0000-4000-8000-0000000d50a2','maker B');
insert into public.products (id, name, lang) values (9900001,'Magic mug','en');
insert into public.design_products (id, product_id, active) values ('00000000-0000-4000-8000-0000000dd001', 9900001, true);
insert into public.design_areas (design_product_id, key, name_ar, name_en, width_mm, height_mm) values ('00000000-0000-4000-8000-0000000dd001','wrap','المج','Mug',205,90);
insert into public.designs (id, design_product_id, token_hash) values ('00000000-0000-4000-8000-0000000de001','00000000-0000-4000-8000-0000000dd001', repeat('a',64)),('00000000-0000-4000-8000-0000000de002','00000000-0000-4000-8000-0000000dd001', repeat('b',64));
insert into public.design_assets (design_id, path, small_path, mime, bytes, width, height, ok) values ('00000000-0000-4000-8000-0000000de001','00000000-0000-4000-8000-0000000de001/1.jpg','00000000-0000-4000-8000-0000000de001/1s.jpg','image/jpeg',5,30,20,true);
set local role service_role;
do $$ declare i uuid := '00000000-0000-4000-8000-0000000de001'; r jsonb; begin
  r := public.design_save(i, repeat('a',64), 0, '{"a":{"wrap":{"objs":[]}}}', '{}'); r := public.design_confirm(i, repeat('a',64), 1, i || '/preview-1.webp'); if r ->> 'ok' <> 'true' then raise exception '%', r; end if;
end $$;
insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910001,'9910001','عميل','جاري التنفيذ','processing',250, now());
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) values (9920001, 9910001, 9900001,'Magic mug',1,250,'00000000-0000-4000-8000-0000000d50a1','00000000-0000-4000-8000-0000000de001');
do $$ begin if (select count(*) from public.design_maker_list('00000000-0000-4000-8000-0000000d50a1')) <> 0 then raise exception 'the maker sees nothing before the approval'; end if; end $$;
reset role;
insert into storage.objects (bucket_id, name) values ('design-print','00000000-0000-4000-8000-0000000de001/wrap-v1-ab.png');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a02","role":"authenticated"}';
do $$ begin begin perform public.design_approve('00000000-0000-4000-8000-0000000de001'); raise exception 'a viewer approves'; exception when insufficient_privilege then null; end; end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a01","role":"authenticated"}';
do $$ declare i uuid := '00000000-0000-4000-8000-0000000de001'; t text; begin
  begin perform public.design_approve(i); raise exception 'approved without a file'; exception when invalid_parameter_value then null; end;
  begin perform public.design_file_put(i, 'wrap', i || '/wrap-v1-ab.png', 1000, 500); raise exception 'the wrong size'; exception when invalid_parameter_value then null; end;
  begin perform public.design_file_put(i, 'wrap', i || '/nothing.png', 2492, 1134); raise exception 'a file that is not there'; exception when invalid_parameter_value then null; end;
  begin perform public.design_file_put(i, 'wrap', '00000000-0000-4000-8000-0000000de002/wrap-v1-ab.png', 2492, 1134); raise exception 'another design''s path'; exception when invalid_parameter_value then null; end;
  perform public.design_file_put(i, 'wrap', i || '/wrap-v1-ab.png', 2492, 1134);   -- (205 + 6) mm and (90 + 6) mm at 300 dpi
  begin perform public.design_file_put('00000000-0000-4000-8000-0000000de002', 'wrap', 'x', 1, 1); raise exception 'a draft with no order'; exception when no_data_found then null; end;
  perform public.design_approve(i);
  if (select status from public.designs where id = i) <> 'approved' then raise exception 'approved'; end if;
  t := public.design_ask_changes(i, 'الاسم مكتوب غلط'); if t !~ '^[0-9a-f]{64}$' then raise exception 'token %', t; end if;
  if (select status from public.designs where id = i) <> 'needs_changes' then raise exception 'asked'; end if;
  perform set_config('t.tok', t, true);
end $$;
reset role; set local role service_role; set local request.jwt.claims = '';
do $$ declare i uuid := '00000000-0000-4000-8000-0000000de001'; r jsonb; h text := encode(sha256(convert_to(current_setting('t.tok'), 'UTF8')), 'hex'); begin
  if public.design_link_take(h, 'edit') is distinct from i then raise exception 'the customer''s link opens it'; end if;
  if (select count(*) from public.design_maker_list('00000000-0000-4000-8000-0000000d50a1')) <> 0 then raise exception 'back with the customer: hidden from the maker'; end if;
  r := public.design_save(i, repeat('a',64), 1, '{"a":{"wrap":{"objs":[1]}}}', '{}'); if r ->> 'ok' <> 'true' then raise exception 'opened for the customer %', r; end if;
  r := public.design_confirm(i, repeat('a',64), 2, i || '/preview-2.webp'); if r ->> 'status' <> 'pending_review' then raise exception 'resent %', r; end if;
  r := public.design_save(i, repeat('a',64), 2, '{}', '{}'); if r ->> 'error' <> 'locked' then raise exception 'closed again %', r; end if;
end $$;
reset role; insert into storage.objects (bucket_id, name) values ('design-print','00000000-0000-4000-8000-0000000de001/wrap-v2-cd.png');
set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a01","role":"authenticated"}';
do $$ declare i uuid := '00000000-0000-4000-8000-0000000de001'; begin
  begin perform public.design_approve(i); raise exception 'approved with the old version''s file'; exception when invalid_parameter_value then null; end;
  perform public.design_file_put(i, 'wrap', i || '/wrap-v2-cd.png', 2492, 1134); perform public.design_approve(i);
  if (select string_agg(kind || ':' || who, ' ' order by id) from public.design_events) <> 'ordered:system file:member approved:member changes:member resent:customer file:member approved:member' then raise exception 'history: %', (select string_agg(kind || ':' || who, ' ' order by id) from public.design_events); end if;
  if (select note from public.design_events where kind = 'changes') <> 'الاسم مكتوب غلط' then raise exception 'the note'; end if;
  if (select count(*) from storage.objects) <> 2 then raise exception 'the member reads the files (%)', (select count(*) from storage.objects); end if;
end $$;
reset role; set local role service_role; set local request.jwt.claims = '';
do $$ declare i uuid := '00000000-0000-4000-8000-0000000de001'; m record; n int; begin
  select * into m from public.design_maker_list('00000000-0000-4000-8000-0000000d50a1'); if m.design_id <> i or m.files -> 0 ->> 'w' <> '211.00' then raise exception 'the maker''s own: %', m; end if;
  if m.doc is null or m.options is null or jsonb_array_length(m.files) <> 1 then raise exception 'words and options for the server: %', m; end if;
  if (select count(*) from public.design_maker_list('00000000-0000-4000-8000-0000000d50a2')) <> 0 then raise exception 'another maker'; end if;
  if public.design_printed_by_maker('00000000-0000-4000-8000-0000000d50a2', i) then raise exception 'another maker prints'; end if;
  update public.order_items set status = 'ملغي' where id = 9920001;
  if (select count(*) from public.design_maker_list('00000000-0000-4000-8000-0000000d50a1')) <> 0 or public.design_printed_by_maker('00000000-0000-4000-8000-0000000d50a1', i) then raise exception 'a cancelled product'; end if;
  update public.order_items set status = 'مؤكد' where id = 9920001;
  if not public.design_printed_by_maker('00000000-0000-4000-8000-0000000d50a1', i) then raise exception 'printed'; end if;
  update public.designs set updated_at = now() - interval '91 days' where id = i; update storage.objects set created_at = now() - interval '2 days';
  select count(*) into n from public.design_files_due(); if n <> 3 then raise exception 'due: the photo, its small copy and the old print file, not %', n; end if;
  if public.design_files_due_done(array(select path from public.design_files_due())) <> 1 then raise exception 'done'; end if;
end $$;
reset role;
-- the product's setup: for who edits products fully; a ready design's drawing never changes; a new shape of the area stops the old confirmations
insert into public.design_templates (id, code, name_ar, name_en, doc) values ('00000000-0000-4000-8000-0000000d7001','kilim','كليم','Kilim','{"bg":"#005642"}');
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5a03','d-p@x.local','0100d5a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values ('00000000-0000-4000-8000-0000000d5a03','p','d-p@x.local','0100d5a03','viewer','active','{"products.view":"F","products.edit":"F","orders.view":"N"}');
set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a02","role":"authenticated"}';
do $$ begin
  begin insert into public.design_products (product_id) values (9900001); raise exception 'a viewer sets a product up'; exception when insufficient_privilege then null; end;
  update public.design_areas set width_mm = 1000; if found then raise exception 'a viewer resizes'; end if;
  begin insert into storage.objects (bucket_id, name) values ('designs','mock/x.png'); raise exception 'a viewer uploads a mock'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a03","role":"authenticated"}';
do $$ begin
  update public.design_areas set height_mm = 120 where key = 'wrap'; if not found then raise exception 'who edits products resizes'; end if;
  insert into public.design_product_templates values ('00000000-0000-4000-8000-0000000dd001','00000000-0000-4000-8000-0000000d7001', 0);
  insert into storage.objects (bucket_id, name) values ('designs','mock/x.png');
  begin insert into storage.objects (bucket_id, name) values ('designs','00000000-0000-4000-8000-0000000de001/x.png'); raise exception 'a customer''s folder'; exception when insufficient_privilege then null; end;
  update public.design_templates set active = false;
  begin update public.design_templates set doc = '{"bg":"#000000"}'; raise exception 'a ready design was redrawn'; exception when invalid_parameter_value then null; end;
  begin delete from public.design_templates; raise exception 'a ready design was deleted'; exception when insufficient_privilege then null; end;
  if exists (select 1 from public.designs) then raise exception 'no orders.view: no designs'; end if;
end $$;
reset role; update public.designs set status = 'pending_review' where id = '00000000-0000-4000-8000-0000000de001';
set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a01","role":"authenticated"}';
do $$ begin perform public.design_file_put('00000000-0000-4000-8000-0000000de001','wrap','00000000-0000-4000-8000-0000000de001/wrap-v2-cd.png',2492,1488); raise exception 'another shape than the confirmed one'; exception when invalid_parameter_value then if sqlerrm <> 'invalid: area changed' then raise; end if; end $$;
reset role; update public.design_areas set height_mm = 90.5 where key = 'wrap'; set local role authenticated;
do $$ begin perform public.design_file_put('00000000-0000-4000-8000-0000000de001','wrap','00000000-0000-4000-8000-0000000de001/wrap-v2-cd.png',2492,1140); end $$;   -- a small correction passes
reset role;
-- a calendar: 13 pages in one PDF of one page size
insert into public.products (id, name, lang) values (9900002,'Calendar','en');
insert into public.design_products (id, product_id, active, shape, file_type, one_file) values ('00000000-0000-4000-8000-0000000dd002', 9900002, true, 'pages', 'pdf', true);
insert into public.design_areas (design_product_id, key, name_ar, name_en, width_mm, height_mm, sort) select '00000000-0000-4000-8000-0000000dd002','p' || g,'صفحة','Page',210,297,g from generate_series(0, 12) g;
insert into public.designs (id, design_product_id, token_hash, status, order_id, order_item_id, version, final_version, final_doc, final_options, confirmed_at)
  select '00000000-0000-4000-8000-0000000de003','00000000-0000-4000-8000-0000000dd002', repeat('c',64), 'pending_review', 9910001, null, 1, 1, jsonb_build_object('a', jsonb_object_agg('p' || g, '{}'::jsonb)), '{}', now() from generate_series(0, 12) g;
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id) values (9920002, 9910001, 9900002,'Calendar',1,400,'00000000-0000-4000-8000-0000000d50a1');
update public.designs set order_item_id = 9920002 where id = '00000000-0000-4000-8000-0000000de003';
insert into storage.objects (bucket_id, name) values ('design-print','00000000-0000-4000-8000-0000000de003/all-v1.pdf');
set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a01","role":"authenticated"}';
do $$ declare i uuid := '00000000-0000-4000-8000-0000000de003'; begin
  begin perform public.design_file_put(i, 'p0', i || '/all-v1.pdf', 2551, 3579); raise exception 'one page of a one-file product'; exception when invalid_parameter_value then null; end;
  perform public.design_file_put(i, 'all', i || '/all-v1.pdf', 2551, 3579); perform public.design_approve(i);
  if (select pages from public.design_files where design_id = i) <> 13 then raise exception 'pages'; end if;
end $$;
reset role;
do $$ begin if (select files -> 0 ->> 'area' from public.design_maker_list('00000000-0000-4000-8000-0000000d50a1') where design_id = '00000000-0000-4000-8000-0000000de003') <> 'كل الصفحات' then raise exception 'the maker''s one file'; end if; end $$;
update public.orders set status = 'ملغي', woo_status = 'cancelled' where id = 9910001;
do $$ begin if exists (select 1 from public.design_maker_list('00000000-0000-4000-8000-0000000d50a1')) then raise exception 'a cancelled order'; end if; end $$;
set local role authenticated;
do $$ begin perform public.design_printed('00000000-0000-4000-8000-0000000de003'); raise exception 'a cancelled order goes on'; exception when invalid_parameter_value then if sqlerrm <> 'invalid: closed' then raise; end if; end $$;
reset role;
do $$ begin raise notice 'C: ok'; end $$;
rollback;
```

</details>

<details><summary>«امسح كل حاجة»</summary>

```sql
\set ON_ERROR_STOP 1
-- «امسح كل حاجة» مع وجود تصميمات ونسخ منها
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5b01','w-adm@x.local','0100d5b01');
insert into public.profiles (id, name, email, phone, role_id, status) values ('00000000-0000-4000-8000-0000000d5b01','adm','w-adm@x.local','0100d5b01','admin','active');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000d50b1','maker W');
insert into public.products (id, name, lang) values (9900011,'Magic mug W','en');
insert into public.design_products (id, product_id, active) values ('00000000-0000-4000-8000-0000000dd011', 9900011, true);
insert into public.designs (id, design_product_id, token_hash) values ('00000000-0000-4000-8000-0000000de011','00000000-0000-4000-8000-0000000dd011', repeat('d',64));
insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910011,'9910011','عميل','جاري التنفيذ','processing',250, now());
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) values (9920011, 9910011, 9900011,'a',1,250,'00000000-0000-4000-8000-0000000d50b1','00000000-0000-4000-8000-0000000de011'),(9920012, 9910011, 9900011,'b',1,250,'00000000-0000-4000-8000-0000000d50b1','00000000-0000-4000-8000-0000000de011');
do $$ begin if (select count(*) from public.designs where copied_from is not null) <> 1 then raise exception 'a copy'; end if; end $$;
set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5b01","role":"authenticated","aal":"aal2"}';
select public.data_wipe(array['orders'], 'حذف الداتا من السيستم بشكل نهائي', false) as orders;
reset role;
do $$ begin
  if exists (select 1 from public.designs) or exists (select 1 from public.orders) then raise exception 'left something'; end if;
  if not exists (select 1 from public.design_products) then raise exception 'the products'' setup stays with the products'; end if;
end $$;
set local role authenticated;
select public.data_wipe(array['products'], 'حذف الداتا من السيستم بشكل نهائي', false) as products;
reset role;
do $$ begin if exists (select 1 from public.design_products) then raise exception 'setup left'; end if; raise notice 'W: ok'; end $$;
rollback;
```

</details>
