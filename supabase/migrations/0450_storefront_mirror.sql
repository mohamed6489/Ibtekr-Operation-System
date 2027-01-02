-- 0450 — SF-005 · v5 · b16bfc7f · 29 ديسمبر 2026 — مرآة الموقع الجديد: اللي الموقع بيقرا منه ومش في `products`.
-- بريف SF-005 (الخطة المعتمدة `request-SF-005-v2.md` + `answer-SF-005-v2.md`) — تلات جداول بأول `sf_`، وقراية وكتابة من `writeProducts`
-- بس (مش من `pullProducts`)، عشان الـwebhook بيكتب المنتج في `products` الأول والسحبة بتتخطّاه.
--
-- ليه مرآة مش أعمدة في `products`: `products` بيشيل اللي الأوردرات والتقارير محتاجاه (الاسم، السعر، الحالة، `raw`). اللي الموقع الجديد
-- محتاجه زيادة — الوصفين بعد التنضيف، وعنوان ووصف SEO، والقسم المختار بترتيبه، والتاجات، وكلاس الشحن، والخصايص وترتيبها،
-- و`catalog_visibility`، و`sold_individually` — بيتغيّر كل ما المنتج يتغيّر على الموقع، ومالوش لازمة لأي شاشة جوه السيستم. عشان كده
-- في جداول لوحدها: كتابة `products` بتخلّي كل صفحة مفتوحة تقرا كل المنتجات تاني (`0104`)، والجداول دي مابتلمسهاش.
--
--   * `sf_products` — سطر لكل منتج برقمه زي ما الموقع بيعدّه: كل لغة منتج برقمها، فمفيش عمود لغة. `product_id` هو نفسه `products.id`،
--     و`on delete cascade`: المنتج اللي بيتمسح بصفوفه. `woo_modified_at` هو إصدار المنتج على الموقع، والمقارنة بيه مش بالـhash.
--   * `sf_variations` — سطر لكل تركيبة (variation): SKU والأسعار والمخزون والصورة والخيارات بـslug.
--   * `sf_terms` — سطر لكل كلمة × لغة، من كل خصايص الموقع (9) والقسم والبراند والتاج: الاسم والـslug والأب ونظيرها في اللغة التانية.
--     مفتاحها `(taxonomy, term_id, lang)`: البراند رقمه واحد في اللغتين فله سطر في كل لغة، وأرقام الكلمات في اللغتين مختلفة.
--
-- مفيش قراية ليه من العميل: `anon` والعضو مايقرروش التلاتة، والكتابة والقراية من السيرفر (`service_role`) بس.
-- و`sf_mirror_due(limit)` للسيرفر بس: المنتج اللي مالوش صف أو إصداره مختلف — 300 في التشغيلة.
-- Re-runnable.

create table if not exists public.sf_products (
  product_id bigint primary key references public.products (id) on delete cascade,
  short_description text, -- القصير بعد cleanHtml (اللي جنب السعر، ووصف جوجل في SF-008)
  description text, -- الطويل بعد cleanHtml
  seo_title text,
  seo_description text,
  chosen_categories bigint[] not null default '{}', -- «القسم المختار» من chosen_product_cat، بترتيبه
  tags text[] not null default '{}', -- بالاسم: شغلها كلام بحث
  shipping_class text,
  attributes jsonb not null default '[]'::jsonb, -- [{ slug, name, values: [], variation }] بترتيب الموقع
  default_attributes jsonb not null default '{}'::jsonb, -- { <attribute slug>: <value> }
  has_addons boolean not null default false, -- _pewc_has_extra_fields = yes
  catalog_visibility text,
  sold_individually boolean not null default false,
  woo_modified_at timestamptz, -- إصدار المنتج على الموقع: المقارنة بيه، مش بالـhash
  updated_at timestamptz not null default now()
);

create table if not exists public.sf_variations (
  variation_id bigint primary key,
  product_id bigint not null references public.products (id) on delete cascade, -- التركيبة تروح مع منتجها، أياً كانت لغته
  sku text,
  regular_price numeric(12,2),
  sale_price numeric(12,2),
  price numeric(12,2),
  manage_stock boolean,
  stock_quantity int,
  stock_status text,
  image_url text,
  options jsonb not null default '{}'::jsonb, -- { <attribute slug>: <value> }
  woo_modified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.sf_terms (
  taxonomy text not null check (taxonomy ~ '^[a-z][a-z0-9_-]{1,31}$'),
  term_id bigint not null check (term_id > 0),
  lang text not null check (lang in ('ar', 'en')),
  name text not null,
  slug text not null,
  parent_id bigint check (parent_id is null or parent_id > 0),
  twin_id bigint check (twin_id is null or twin_id > 0), -- نظيرها في اللغة التانية (WPML)؛ والبراند رقمه واحد في اللغتين فله سطرين
  updated_at timestamptz not null default now(),
  primary key (taxonomy, term_id, lang)
);

create index if not exists sf_variations_product_idx on public.sf_variations (product_id);
create index if not exists sf_products_modified_idx on public.sf_products (woo_modified_at);
create index if not exists sf_terms_lang_idx on public.sf_terms (taxonomy, lang, slug);

comment on table public.sf_products is
  'مرآة الموقع الجديد: سطر لكل منتج — الوصفين بعد التنضيف، وعنوان ووصف SEO، والقسم المختار بترتيبه، والتاجات، وكلاس الشحن، والخصايص وترتيبها، وإصدار المنتج على الموقع.';
comment on table public.sf_variations is
  'مرآة الموقع الجديد: سطر لكل تركيبة — SKU والأسعار والمخزون والصورة والخيارات بـslug.';
comment on table public.sf_terms is
  'مرآة الموقع الجديد: سطر لكل كلمة × لغة من خصايص الموقع وأقسامه وبرانداته وتاجاته — الاسم والـslug والأب ونظيرها في اللغة التانية.';

alter table public.sf_products enable row level security;
alter table public.sf_variations enable row level security;
alter table public.sf_terms enable row level security;
revoke all on public.sf_products from anon, authenticated;
revoke all on public.sf_variations from anon, authenticated;
revoke all on public.sf_terms from anon, authenticated;
grant all on public.sf_products to service_role;
grant all on public.sf_variations to service_role;
grant all on public.sf_terms to service_role;
-- ومفيش policy: مفيش قراية من العميل خالص، لا للعضو ولا لغيره — الشاشات بتقرا من `products` زي النهارده.

-- اللي لسه محتاج يتكتب في المرآة: المنتج اللي مالوش صف، أو إصداره على الموقع غير اللي في الصف. 300 في التشغيلة.
create or replace function public.sf_mirror_due(p_limit int default 300) returns setof bigint
language sql stable security definer set search_path = public as $$
  select p.id
    from public.products p
    left join public.sf_products m on m.product_id = p.id
   where p.trashed_at is null -- المحذوف ما بيتسألش عنه تاني
     and (m.product_id is null or m.woo_modified_at is distinct from p.woo_modified_at) -- عمود `products` نفسه، مش `raw`
   order by p.id
   limit greatest(1, least(coalesce(p_limit, 300), 1000))
$$;
revoke execute on function public.sf_mirror_due(int) from public, anon, authenticated;
grant execute on function public.sf_mirror_due(int) to service_role;

-- «مسح البيانات» بيمسح التلاتة مع المنتجات (طريقة 0325: التعريف بيتpatch، ما بيتكتبش من الأول)
do $wipe$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%sf_products%' then return; end if;
  d := replace(d, ') v(section, tbl)',
    $$, ('products', 'sf_products'), ('products', 'sf_variations'), ('products', 'sf_terms')$$ || ') v(section, tbl)');
  if d not like '%sf_products%' then raise exception '0450: data_wipe_map has no values list to extend'; end if;
  execute d;
end $wipe$;
