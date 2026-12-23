-- 0294_design_link — «اعمل تصميمك»، المرحلة 1: رقم التصميم من الموقع لسطر الأوردر.
-- الخطة: docs/superpowers/plans/2026-12-23-design-editor.md (صاحب المشروع وافق 23 ديسمبر 2026). آمنة إنها تتطبّق مرتين.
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
