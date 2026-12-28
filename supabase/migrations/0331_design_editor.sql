-- 0331_design_editor — «اعمل تصميمك»، المرحلة 2أ: المج السحري كامل (PLAN القسم 9، INSTRUCTIONS الجزء P2).
-- أماكن الطباعة والقوالب والمناسبات والخطوط وصور العملاء وحد الطلبات، والمستند المحفوظ بنسخته. آمنة إنها تتطبّق مرتين.
-- بيعتمد على 0001 (has_perm) و0104 (المزامنة اللحظية) و0117 (مسح البيانات) و0132/0257 (المسح بعد المدة) و0310 (الربط).

-- ---------------------------------------------------------------- أماكن الطباعة
-- مكان واحد أو أكتر لكل منتج. المقاسات بالمللي (PLAN القسم 9)، والصورة بالنسبة (0..1) على صورة المنتج السادة.
create table if not exists public.design_areas (
  id uuid primary key default gen_random_uuid(),
  design_product_id uuid not null references public.design_products (id) on delete cascade,
  side text not null default 'front',
  name_ar text not null default '',
  name_en text not null default '',
  w_mm numeric(7, 2) not null check (w_mm > 0 and w_mm <= 2000),
  h_mm numeric(7, 2) not null check (h_mm > 0 and h_mm <= 2000),
  clip text not null default 'rect' check (clip in ('rect', 'circle', 'arch', 'heart')),
  locked boolean not null default false,          -- مقفول: العميل مايحرّكش فيه حاجة
  extra_price integer not null default 0 check (extra_price >= 0),
  img_x numeric(5, 4), img_y numeric(5, 4), img_w numeric(5, 4), img_h numeric(5, 4),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (design_product_id, side)
);
create index if not exists design_areas_product_idx on public.design_areas (design_product_id, position);

-- ---------------------------------------------------------------- القوالب
-- القالب باسم مقروء (اسم المنتج-اسم القالب) عشان اللينكات والتقارير تفضل مفهومة. الرسمة SVG من عندنا، والعناصر JSON بالشكل اللي في
-- supabase/functions/_shared/design-doc.js. الأرشفة بدل المسح: تصميم العميل بياخد نسخة كاملة وقت ما يختار.
create table if not exists public.design_templates (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name_ar text not null default '',
  name_en text not null default '',
  occasions text[] not null default '{}',
  bg text check (bg is null or bg ~ '^#[0-9A-Fa-f]{6}$'),
  artwork text,                                     -- رسمة القالب (SVG) — بترسمها صفحة العميل، ومابتتنزّلش للعميل الأصلي
  elements jsonb not null default '[]'::jsonb,      -- عناصر البداية: كلام وأماكن صور
  pinned boolean not null default false,
  archived boolean not null default false,
  used_count integer not null default 0 check (used_count >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- المقاس اللي عناصر القالب (x y w h z mw) مكتوبة بيه بالمللي، والرسمة بترسم بـ viewBox بوحداتها هي (size في ملف الـ seed).
-- القالب بيتظبط على أي منتج بنفس النسبة: العناصر تتقاس من w_mm/h_mm لمساحة المنتج، والرسمة تتحط في الـ viewBox بتاعها.
alter table public.design_templates add column if not exists w_mm numeric check (w_mm is null or w_mm > 0);
alter table public.design_templates add column if not exists h_mm numeric check (h_mm is null or h_mm > 0);
-- وحدات الرسمة نفسها (viewBox): الرسمة بتترسم بمقاسها الأصلي، مش بمللي المساحة
alter table public.design_templates add column if not exists size_w numeric check (size_w is null or size_w > 0);
alter table public.design_templates add column if not exists size_h numeric check (size_h is null or size_h > 0);
-- رسمة فوق الصور: في 3 قوالب الرسمة جزء منها بيتحط فوق صورة العميل مش تحتها
alter table public.design_templates add column if not exists artwork_over text;
create index if not exists design_templates_live_idx on public.design_templates (archived, pinned desc, used_count desc);

create table if not exists public.design_product_templates (
  design_product_id uuid not null references public.design_products (id) on delete cascade,
  template_id text not null references public.design_templates (id) on delete cascade,
  active boolean not null default true,
  primary key (design_product_id, template_id)
);

-- ---------------------------------------------------------------- المناسبات والخطوط
create table if not exists public.design_occasions (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}$'),
  name_ar text not null default '',
  name_en text not null default '',
  starts_on date,
  ends_on date,
  position integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.design_fonts (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}$'),
  name_ar text not null default '',
  name_en text not null default '',
  family text not null,
  weight integer not null default 400 check (weight between 100 and 900),
  file_path text,                                   -- ملف الخط في bucket design-lib (نسخة ثابتة عندنا، مش من جوجل)
  position integer not null default 0,
  active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
-- خط أساسي واحد بس
create unique index if not exists design_fonts_one_default on public.design_fonts ((is_default)) where is_default;

-- ---------------------------------------------------------------- صور العملاء
-- الملف في bucket designs، والصف هنا. الأصل بيتشال بعد المدة (PLAN القسم 9)، والصورة الصغيرة بتفضل للمعاينة.
create table if not exists public.design_assets (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs (id) on delete cascade,
  storage_path text not null check (storage_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$'),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes integer not null check (bytes > 0 and bytes <= 52428800),
  w integer check (w is null or (w > 0 and w <= 40000)),
  h integer check (h is null or (h > 0 and h <= 40000)),
  kind text not null default 'original' check (kind in ('original', 'thumb')),
  created_at timestamptz not null default now(),
  unique (design_id, storage_path)
);
-- الصورة اللي العميل مسحها: الصف بيفضل (عشان «تراجع» يرجّعها) بس بيتشال من الحساب ومن القراية، وملفها بيتمسح مع تأكيد التصميم.
-- w فاضي = رفع لسه ماخلصش (أو رفع اترفض): مايتقريش ومايتحسبش من الـ 8.
alter table public.design_assets add column if not exists removed_at timestamptz;
create index if not exists design_assets_design_idx on public.design_assets (design_id);

-- ---------------------------------------------------------------- حد الطلبات
-- نافذة زمنية لكل مفتاح (بصمة عنوان الشبكة أو التصميم) ولكل أكشن. العنوان نفسه مابيتخزنش، بصمته بس.
create table if not exists public.design_rate (
  key text not null check (key ~ '^[0-9a-f]{64}$'),
  action text not null check (action in ('start', 'save', 'photo', 'confirm')),
  window_at timestamptz not null,
  n integer not null default 0 check (n >= 0),
  primary key (key, action, window_at)
);
create index if not exists design_rate_old_idx on public.design_rate (window_at);

-- ---------------------------------------------------------------- التصميم نفسه
-- المستند المحفوظ ونسخته (الحفظ بيتقارن بالنسخة: تابين مفتوحين مابيكتبوش على بعض)، والنسخة اللي العميل أكّدها،
-- والملاحظات اللي شافها وكمّل بيها (PLAN القسم 4).
alter table public.designs add column if not exists doc jsonb;
alter table public.designs add column if not exists doc_version integer not null default 0 check (doc_version >= 0);
alter table public.designs add column if not exists doc_at timestamptz;
alter table public.designs add column if not exists area_id uuid references public.design_areas (id) on delete set null;
alter table public.designs add column if not exists confirmed_version integer check (confirmed_version is null or confirmed_version >= 0);
alter table public.designs add column if not exists confirmed_at timestamptz;
alter table public.designs add column if not exists notes jsonb not null default '[]'::jsonb;
create index if not exists designs_cleanup_idx on public.designs (updated_at) where order_item_id is null;

-- ---------------------------------------------------------------- الملفات
-- التلاتة buckets: تصميمات العملاء (مقفول)، وملفات الطباعة (مقفول)، ومكتبة القوالب والخطوط (قراية عامة).
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public) values
    ('designs', 'designs', false), ('design-print', 'design-print', false), ('design-lib', 'design-lib', true)
  on conflict (id) do nothing;
  -- الحد على الـ bucket نفسه كمان، مش على photo_start بس: 50 ميجا (سقف الإعداد)، وتلات أنواع صور بس.
  update storage.buckets set file_size_limit = 52428800,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
   where id = 'designs';
end $$;

-- ---------------------------------------------------------------- الحفظ برقم النسخة
-- تابين مفتوحين على نفس التصميم: اللي بيحفظ بعد التاني بياخد «النسخة اتغيّرت» ومعاها آخر رقم، مش بيكتب فوق شغل حد.
-- التوكن بيتقارن ببصمته، وتصميم مش موجود وتوكن غلط نفس الرد.
create or replace function public.design_save(p_id uuid, p_hash text, p_version integer, p_doc jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.designs; v integer;
begin
  if p_id is null or p_hash is null or p_version is null or p_version < 0 or p_doc is null then
    return jsonb_build_object('ok', false, 'reason', 'args');
  end if;
  select * into d from public.designs x where x.id = p_id and x.token_hash = p_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if d.locked_at is not null then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  if d.doc_version <> p_version then
    return jsonb_build_object('ok', false, 'reason', 'version', 'version', d.doc_version);
  end if;
  v := d.doc_version + 1;
  update public.designs set doc = p_doc, doc_version = v, doc_at = now(), updated_at = now()
   where id = p_id and doc_version = p_version;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'version', 'version', (select x.doc_version from public.designs x where x.id = p_id));
  end if;
  return jsonb_build_object('ok', true, 'version', v);
end $$;
revoke execute on function public.design_save(uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.design_save(uuid, text, integer, jsonb) to service_role;

-- ---------------------------------------------------------------- التأكيد
-- جملة «راجعت التصميم» بتثبّت النسخة اللي هتتطبع، ومعاها الملاحظات اللي العميل شافها وكمّل. تعديل بعد كده مابيثبتش لوحده.
create or replace function public.design_confirm(p_id uuid, p_hash text, p_version integer, p_notes jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.designs;
begin
  if p_id is null or p_hash is null or p_version is null or p_version < 0 then
    return jsonb_build_object('ok', false, 'reason', 'args');
  end if;
  select * into d from public.designs x where x.id = p_id and x.token_hash = p_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if d.locked_at is not null then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  if d.doc_version <> p_version then
    return jsonb_build_object('ok', false, 'reason', 'version', 'version', d.doc_version);
  end if;
  update public.designs
     set confirmed_version = p_version, confirmed_at = now(),
         notes = coalesce(p_notes, '[]'::jsonb), updated_at = now()
   where id = p_id and doc_version = p_version;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'version', 'version', (select x.doc_version from public.designs x where x.id = p_id));
  end if;
  return jsonb_build_object('ok', true, 'version', p_version);
end $$;
revoke execute on function public.design_confirm(uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.design_confirm(uuid, text, integer, jsonb) to service_role;

-- ---------------------------------------------------------------- حد الطلبات
-- نافذة من الدقايق لكل مفتاح: بيرجّع «لسه في الحد» أو لأ. المفتاح بصمة، والعنوان نفسه مابيتخزنش (PLAN القسم 14).
create or replace function public.design_rate_take(p_key text, p_action text, p_limit integer, p_minutes integer)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
-- v_n / v_w مش n / w: العمود اسمه n، و«column reference "n" is ambiguous» كانت بتوقع الدالة كلها على Postgres
declare v_w timestamptz; v_n integer;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_action not in ('start', 'save', 'photo', 'confirm') then return false; end if;
  if p_limit is null or p_limit < 1 or p_minutes is null or p_minutes < 1 then return false; end if;
  v_w := to_timestamp(floor(extract(epoch from now()) / (p_minutes * 60)) * (p_minutes * 60));
  insert into public.design_rate as r (key, action, window_at, n) values (p_key, p_action, v_w, 1)
  on conflict (key, action, window_at) do update set n = r.n + 1
  returning r.n into v_n;
  return v_n <= p_limit;
end $$;
revoke execute on function public.design_rate_take(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.design_rate_take(text, text, integer, integer) to service_role;

-- ---------------------------------------------------------------- المسح بعد المدة
-- التصميم اللي مااتطلبش: الخطة (المسارات اللي تتشال من Storage)، وبعد ما تتشال: الصفوف. اللي بقى أوردر عمره ما يدخل هنا،
-- واللي في السلة لسه بيتجدد (updated_at) فمابيتاخدش.
create or replace function public.design_cleanup(p_days integer default 30, p_limit integer default 200)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_days integer := greatest(1, least(coalesce(p_days, 30), 730));
        v_lim integer := greatest(1, least(coalesce(p_limit, 200), 1000));
        out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'files', coalesce(a.files, '[]'::jsonb))), '[]'::jsonb) into out
    from (select x.id from public.designs x
           where x.order_item_id is null and x.order_id is null and x.status in ('draft', 'in_cart')
             and x.updated_at < now() - make_interval(days => v_days)
           order by x.updated_at limit v_lim) d
    left join lateral (select jsonb_agg(s.storage_path) as files from public.design_assets s where s.design_id = d.id) a on true;
  return out;
end $$;
revoke execute on function public.design_cleanup(integer, integer) from public, anon, authenticated;
grant execute on function public.design_cleanup(integer, integer) to service_role;

create or replace function public.design_cleanup_done(p_ids uuid[])
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n integer := 0;
begin
  if p_ids is null or array_length(p_ids, 1) is null then return jsonb_build_object('designs', 0); end if;
  delete from public.designs x
   where x.id = any (p_ids) and x.order_item_id is null and x.order_id is null and x.status in ('draft', 'in_cart');
  get diagnostics n = row_count;
  return jsonb_build_object('designs', n);
end $$;
revoke execute on function public.design_cleanup_done(uuid[]) from public, anon, authenticated;
grant execute on function public.design_cleanup_done(uuid[]) to service_role;

-- ---------------------------------------------------------------- مين يشوف
-- الفريق بس، وبالصلاحية. العميل عمره ما بيوصل لجدول: كل حاجة من الـ function. الكتابة للسيرفر لوحده.
alter table public.design_areas enable row level security;
alter table public.design_templates enable row level security;
alter table public.design_product_templates enable row level security;
alter table public.design_occasions enable row level security;
alter table public.design_fonts enable row level security;
alter table public.design_assets enable row level security;
alter table public.design_rate enable row level security;

drop policy if exists design_areas_select on public.design_areas;
create policy design_areas_select on public.design_areas for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N' or (select public.has_perm('orders.view')) <> 'N');
drop policy if exists design_templates_select on public.design_templates;
create policy design_templates_select on public.design_templates for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N' or (select public.has_perm('orders.view')) <> 'N');
drop policy if exists design_product_templates_select on public.design_product_templates;
create policy design_product_templates_select on public.design_product_templates for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N' or (select public.has_perm('orders.view')) <> 'N');
drop policy if exists design_occasions_select on public.design_occasions;
create policy design_occasions_select on public.design_occasions for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N' or (select public.has_perm('orders.view')) <> 'N');
drop policy if exists design_fonts_select on public.design_fonts;
create policy design_fonts_select on public.design_fonts for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N' or (select public.has_perm('orders.view')) <> 'N');
-- صور العميل: صاحب الصلاحية بيشوف صور تصميم بقى أوردر بس، مش مسودات العملاء
drop policy if exists design_assets_select on public.design_assets;
create policy design_assets_select on public.design_assets for select to authenticated
  using ((select public.has_perm('orders.view')) <> 'N'
         and exists (select 1 from public.designs d where d.id = design_assets.design_id and d.order_id is not null));
-- حد الطلبات: مفيش وصول للفريق ولا للعميل، السيرفر بس
drop policy if exists design_rate_none on public.design_rate;
create policy design_rate_none on public.design_rate for select to authenticated using (false);

revoke all on public.design_areas, public.design_templates, public.design_product_templates, public.design_occasions,
  public.design_fonts, public.design_assets, public.design_rate from anon, authenticated;
grant select (id, design_product_id, side, name_ar, name_en, w_mm, h_mm, clip, locked, extra_price, position)
  on public.design_areas to authenticated;
grant select (id, name_ar, name_en, occasions, bg, artwork, pinned, archived, used_count)
  on public.design_templates to authenticated;
grant select (design_product_id, template_id, active) on public.design_product_templates to authenticated;
grant select (slug, name_ar, name_en, starts_on, ends_on, position, active) on public.design_occasions to authenticated;
grant select (slug, name_ar, name_en, family, weight, file_path, position, active, is_default) on public.design_fonts to authenticated;
grant select (id, design_id, storage_path, mime, bytes, w, h, kind, created_at) on public.design_assets to authenticated;
grant all on public.design_areas, public.design_templates, public.design_product_templates, public.design_occasions,
  public.design_fonts, public.design_assets, public.design_rate to service_role;

-- المستند نفسه مابيتقراش من الجدول: العميل بياخده من الـ function، والفريق من RPCs بصلاحية العضو (P6). الأعمدة اللي بتدير
-- النسخة بس هي اللي بتتقرا هنا.
grant select (area_id, doc_version, confirmed_version) on public.designs to authenticated;

-- ---------------------------------------------------------------- المزامنة اللحظية
-- كل جدول الفريق بيشوفه بيبعت إشارة (0104). التصميمات نفسها بتنبّه «orders» من 0330.
do $$
declare t text;
begin
  if to_regprocedure('public.live_changed()') is null then return; end if;
  foreach t in array array['design_areas', 'design_templates', 'design_product_templates', 'design_occasions', 'design_fonts'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_live', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each statement execute function public.live_changed(%L)', t || '_live', t, 'design');
  end loop;
end $$;

-- ---------------------------------------------------------------- «امسح كل حاجة»
-- المنتجات مع منتجاتها القابلة للتصميم وأماكنها وقوالبها وخطوطها ومناسباتها، والصور مع التصميمات، والحد مع اللوجات.
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%design_templates%' then return; end if;
  d := replace(d, '(''orders'', ''designs'')', '(''orders'', ''design_assets''), (''orders'', ''designs'')');
  d := replace(d, '(''products'', ''design_products'')', '(''products'', ''design_product_templates''), (''products'', ''design_templates''), (''products'', ''design_areas''), (''products'', ''design_products''), (''products'', ''design_occasions''), (''products'', ''design_fonts'')');
  if d not like '%design_assets%' or d not like '%design_templates%' then raise exception '0331: data_wipe_map has no designs / design_products to sit next to'; end if;
  execute d;
end $$;
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%design_rate%' then return; end if;
  if d like '%(''logs'', ''login_failures'')%' then
    d := replace(d, '(''logs'', ''login_failures'')', '(''logs'', ''login_failures''), (''logs'', ''design_rate'')');
    execute d;
  end if;
end $$;

do $$
declare d text;
begin
  select pg_get_functiondef('public.wipe_file_buckets()'::regprocedure) into d;
  if d is null or d like '%''design-lib''%' then return; end if;
  d := replace(d, '''order-files''', '''order-files'', ''designs'', ''design-print'', ''design-lib''');
  if d not like '%''design-lib''%' then raise exception '0331: wipe_file_buckets has no order-files to sit next to'; end if;
  execute d;
end $$;
