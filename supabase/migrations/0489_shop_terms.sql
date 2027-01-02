-- 0489 · SF-040 · v1 · 1 يناير 2027
-- الكلمات: اللون والمقاس والخامة والستايل — قايمة واحدة لكل خاصية، والكلمة باللغتين ومعاها لونها أو صورتها.
-- **الرقم 0489 مش `0411` اللي في بريف SF-040:** `0411` فاضي على الشجرة، بس الحزمة دي مبنية على `shop_catalog_no`
--   و`shop_kinds` اللي اتولدوا في 0488 (SF-025) — وترحيل رقمه 0411 بيتطبّق **قبل** 0488 على داتابيز فاضية، فمش لاقيهم.
--   (والقاعدة: رقم مابيتعادش ومابيتعدّلش، والترتيب بيمشي بالرقم.)
-- **اقرا:** بريف SF-040 §2 و§5 · العقد §5 و§6 · 0450 (`sf_terms` — مرآة الموقع) · 0488 (`shop_catalog_no`) · 0470 (`shop_history`).
--
-- **الشكل اللي SF-025 خلّته جاهز:** المنتج بيمشي على `fields.attributes` = `[{ key, terms: [أرقام], variation }]`
--   (`_shared/catalog-product.js` · `attributesOf`). يعني الكلمة في المنتج **رقم**، والاسم والـ slug بيتكتبوا من هنا.
--
-- **اسم الجدول `shop_terms` مش `sf_terms`:** `sf_terms` موجودة من 0450 وهي **مرآة الموقع** (سطر لكل كلمة × لغة،
--   لـ`service_role` بس، ومفيش قراية من العميل). الكتابة بتحصل في الاتنين: `shop_terms` للوحة، والصفّين في `sf_terms`
--   للموقع — زي ما البريف قال «`sf_terms` بيتكتب معاهم».

-- ---------------------------------------------------------------- العمود اللي SF-025 سابته

-- `shop_product_norm` بيحسب `attributes` من الطلب، و`shop_product_put_one` مابيكتبهاش في أي مكان — `public.products`
--   ماعندهاش العمود أصلًا (اللي عندها `attributes` هي المرآة `sf_products`). فالكلمات مالهاش أرض تتقري منها.
alter table public.products add column if not exists attributes jsonb not null default '[]'::jsonb;
comment on column public.products.attributes is
  'خانات المنتج (SF-040): [{ key, terms: [أرقام shop_terms], variation }] — نفس الشكل اللي `cleanProduct` بياخده.';

-- ---------------------------------------------------------------- الكلمات

-- **قيم `taxonomy` هي قيم المرآة نفسها**: خصايص الموقع `pa_color` · `pa_size` · `pa_material` · `pa_style` (زي صفوف 0454
--   و`labels` في 0453)، والأقسام `product_cat` والبراندات `product_brand`.
--   (المسار = `/` || substr(taxonomy, 4) || `/` || slug || `/`)، والأقسام `product_cat` والبراندات `product_brand`.
--   كتابة اسم تاني هنا بتخلي الـ301 بتاع اللمّ يطلع مسار غلط.

create table if not exists public.shop_terms (
  id bigint primary key,
  taxonomy text not null,
  slug text not null,
  name_en text not null,
  name_ar text not null,
  color text,
  image_url text,
  sort int not null default 0,
  at timestamptz not null default now(),
  by_who uuid,
  updated_at timestamptz,
  updated_by uuid,
  constraint shop_terms_taxonomy_key check (taxonomy ~ '^[a-z][a-z0-9_-]{1,31}$'),
  constraint shop_terms_slug_key check (slug ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  constraint shop_terms_color_key check (color is null or color ~ '^#[0-9a-f]{6}$'),
  constraint shop_terms_name_key check (btrim(name_en) <> '' and btrim(name_ar) <> '')
);
create unique index if not exists shop_terms_taxonomy_slug_idx on public.shop_terms (taxonomy, slug);
create index if not exists shop_terms_taxonomy_idx on public.shop_terms (taxonomy, sort, id);

alter table public.shop_terms enable row level security;
drop policy if exists shop_terms_select on public.shop_terms;
create policy shop_terms_select on public.shop_terms for select to authenticated
  using ((select public.has_perm('products.view')) <> 'N' or (select public.has_perm('products.add')) = 'F');
grant select on public.shop_terms to authenticated;
grant select, insert, update, delete on public.shop_terms to service_role;
revoke all on public.shop_terms from anon;

comment on table public.shop_terms is
  'الكلمات (SF-040): اللون والمقاس والخامة والستايل — صف واحد لكل كلمة، باللغتين، برقم من shop_catalog_no.';

-- التطبيع اللي بيقارن بيه «فيه بني موجودة؟»: ى/ي · ة/ه · أإآ/ا · التشكيل والتطويل · المسافات
create or replace function public.shop_term_norm(p text)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p, '')), 'ىةأإآًٌٍَُِّْـ', 'يهاإا'),
    '\s+', ' ', 'g'))
$$;

comment on function public.shop_term_norm(text) is
  'تطبيع الكلمة للمقارنة (SF-040 §2): ى/ي · ة/ه · أ/ا · المسافات — مش للعرض.';

/** الـ slug من الاسم الإنجليزي — نفس قواعد `slugOf` في `_shared/catalog-product.js`. */
create or replace function public.shop_term_slug(p text)
returns text language sql immutable set search_path = public as $$
  select nullif(btrim(regexp_replace(regexp_replace(lower(btrim(coalesce(p, ''))), '[\s_]+', '-', 'g'), '[^a-z0-9-]+', '', 'g'), '-'), '')
$$;

/** مين بيستعمل الكلمة — من `attributes` على المنتج (`[].terms`)، بكل اللغات. */
create or replace function public.shop_term_uses(p_id bigint)
returns table (product_id bigint, sku text, lang text)
language sql stable security definer set search_path = public as $$
  select p.id, p.sku, p.lang
    from public.products p
   where p.trashed_at is null
     and exists (
       select 1 from jsonb_array_elements(coalesce(p.attributes, '[]'::jsonb)) a
        where exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) t
                       where t = p_id::text))
$$;

/**
 * كلمة: إنشاء أو تعديل. عضو بـ`products.add = F` (زي الستايلات في woo-sync).
 * جديدة لازم **باللغتين**؛ ولو فيه كلمة شبهها في نفس الخاصية بترجع `similar` بأرقامها قبل ما تتكتب،
 * إلا لو `p_force` («أنا عارف، عايزها منفصلة»). والكتابة بتمشي للمرآة `sf_terms` كمان (سطر لكل لغة).
 * @returns {{ ok: boolean, id?: bigint, slug?: string, error?: string, field?: string, similar?: jsonb }}
 */
create or replace function public.shop_term_save(p jsonb, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := nullif(p ->> 'id', '')::bigint;
  v_tax text := nullif(btrim(coalesce(p ->> 'taxonomy', p ->> 'attribute', '')), '');
  v_slug text := nullif(btrim(coalesce(p ->> 'slug', '')), '');
  v_en text := nullif(btrim(coalesce(p ->> 'name_en', '')), '');
  v_ar text := nullif(btrim(coalesce(p ->> 'name_ar', '')), '');
  v_color text := nullif(btrim(coalesce(p ->> 'color', '')), '');
  v_img text := nullif(btrim(coalesce(p ->> 'image_url', '')), '');
  v_sort int := coalesce(nullif(p ->> 'sort', '')::int, 0);
  v_row public.shop_terms;
  v_similar jsonb;
  v_slug2 text;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if v_id is null then
    if v_en is null then return jsonb_build_object('ok', false, 'error', 'missing_language', 'field', 'name_en'); end if;
    if v_ar is null then return jsonb_build_object('ok', false, 'error', 'missing_language', 'field', 'name_ar'); end if;
    if v_tax is null or v_tax !~ '^[a-z][a-z0-9_-]{1,31}$' then
      return jsonb_build_object('ok', false, 'error', 'bad_taxonomy', 'field', 'taxonomy');
    end if;
    -- «فيه بني موجودة، تستعملها؟» — بنفس الخاصية، بعد التطبيع، في أي لغة
    if not p_force then
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name_en', t.name_en, 'name_ar', t.name_ar) order by t.id), '[]'::jsonb)
        into v_similar
        from public.shop_terms t
       where t.taxonomy = v_tax
         and (public.shop_term_norm(t.name_en) = public.shop_term_norm(v_en)
           or public.shop_term_norm(t.name_ar) = public.shop_term_norm(v_ar)
           or public.shop_term_norm(t.name_en) = public.shop_term_norm(v_ar)
           or public.shop_term_norm(t.name_ar) = public.shop_term_norm(v_en));
      if jsonb_array_length(v_similar) > 0 then
        return jsonb_build_object('ok', false, 'error', 'similar', 'similar', v_similar);
      end if;
    end if;
    v_id := public.shop_catalog_no();
    v_slug2 := coalesce(v_slug, public.shop_term_slug(v_en));
    if v_slug2 is null or v_slug2 !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
      return jsonb_build_object('ok', false, 'error', 'bad_slug', 'field', 'slug');
    end if;
    if v_color is not null and v_color !~ '^#[0-9a-f]{6}$' then
      return jsonb_build_object('ok', false, 'error', 'bad_color', 'field', 'color');
    end if;
    insert into public.shop_terms (id, taxonomy, slug, name_en, name_ar, color, image_url, sort, by_who)
    values (v_id, v_tax, v_slug2, v_en, v_ar, v_color, v_img, v_sort, auth.uid());
    perform public.shop_term_mirror(v_id);
    return jsonb_build_object('ok', true, 'id', v_id, 'slug', v_slug2);
  end if;
  select * into v_row from public.shop_terms t where t.id = v_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', v_id); end if;
  if v_en is null or v_ar is null then
    return jsonb_build_object('ok', false, 'error', 'missing_language', 'field', case when v_en is null then 'name_en' else 'name_ar' end);
  end if;
  if v_slug is not null and v_slug <> v_row.slug and exists
     (select 1 from public.shop_terms t where t.taxonomy = v_row.taxonomy and t.slug = v_slug and t.id <> v_id) then
    return jsonb_build_object('ok', false, 'error', 'slug_taken', 'field', 'slug');
  end if;
  if v_color is not null and v_color !~ '^#[0-9a-f]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_color', 'field', 'color');
  end if;
  update public.shop_terms set slug = coalesce(v_slug, slug), name_en = v_en, name_ar = v_ar, color = v_color,
      image_url = v_img, sort = v_sort, updated_at = clock_timestamp(), updated_by = auth.uid()
   where id = v_id;
  perform public.shop_term_mirror(v_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'slug', coalesce(v_slug, v_row.slug));
end $$;

/** الكلمة في مرآة الموقع: سطر لكل لغة، ورقم واحد للاتنين (زي البراند في 0450) — والـ slug هو هو في اللغتين. */
create or replace function public.shop_term_mirror(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_row public.shop_terms;
begin
  select * into v_row from public.shop_terms t where t.id = p_id;
  if not found then return; end if;
  insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id, twin_id, updated_at)
  values (v_row.taxonomy, v_row.id, 'en', v_row.name_en, v_row.slug, null, null, clock_timestamp()),
         (v_row.taxonomy, v_row.id, 'ar', v_row.name_ar, v_row.slug, null, null, clock_timestamp())
  on conflict (taxonomy, term_id, lang) do update
    set name = excluded.name, slug = excluded.slug, updated_at = excluded.updated_at;
end $$;

/** مسح كلمة: ممنوع لو عليها منتجات — بنفس كلمة الرد بتاعة الأقسام، والمرآة بتمشي معاها. */
create or replace function public.shop_term_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if exists (select 1 from public.shop_term_uses(p_id)) then
    return jsonb_build_object('ok', false, 'error', 'has_products');
  end if;
  delete from public.sf_terms t where t.term_id = p_id;
  delete from public.shop_terms t where t.id = p_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.shop_term_norm(text) to authenticated, service_role;
grant execute on function public.shop_term_slug(text) to authenticated, service_role;
grant execute on function public.shop_term_uses(bigint) to authenticated, service_role;
grant execute on function public.shop_term_save(jsonb, boolean) to authenticated, service_role;
grant execute on function public.shop_term_mirror(bigint) to service_role;
grant execute on function public.shop_term_delete(bigint) to authenticated, service_role;

-- ---------------------------------------------------------------- «خلّيهم واحدة» (SF-040 §2 · 40.3)


-- ---------------------------------------------------------------- الأقسام (SF-040 §3 · 40.4)

-- القسم في المرآة `woo_categories` (0014 · 0088 الصورة · 0108 الترتيب · 0121 `ar_id`)، والاسم العربي مكانه هنا:
--   المرآة بتحفظ الإنجليزي بس، والقسم في اللوحة بيتكتب باللغتين مع بعض.
alter table public.woo_categories add column if not exists name_ar text;

/** مسار القسم في المرآة، زي `sf_term_path` بالحرف (نفس `/product-category/` و`/ar`). */
create or replace function public.shop_category_path(p_id bigint, p_lang text)
returns text language sql stable set search_path = public as $$
  with recursive chain as (
    select c.id, c.slug, c.parent_id, 0 as depth from public.woo_categories c where c.id = p_id
    union all
    select c.id, c.slug, c.parent_id, s.depth + 1 from public.woo_categories c join chain s on c.id = s.parent_id where s.depth < 12
  )
  select (case when p_lang = 'ar' then '/ar' else '' end) || '/product-category/' ||
         string_agg(chain.slug, '/' order by chain.depth desc) || '/'
    from chain
$$;

/** القسم في مرآة الموقع (`sf_terms` · `product_cat`)، باللغتين، وبأبوه — واللي تحت القسم بيتحدّث معاه. */
create or replace function public.shop_category_mirror(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_row public.woo_categories;
begin
  select * into v_row from public.woo_categories c where c.id = p_id;
  if not found then return; end if;
  insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id, twin_id, updated_at)
  values ('product_cat', v_row.id, 'en', v_row.name, v_row.slug, v_row.parent_id, v_row.ar_id, clock_timestamp()),
         ('product_cat', v_row.id, 'ar', coalesce(v_row.name_ar, v_row.name), v_row.slug, v_row.parent_id, v_row.ar_id, clock_timestamp())
  on conflict (taxonomy, term_id, lang) do update
    set name = excluded.name, slug = excluded.slug, parent_id = excluded.parent_id, updated_at = excluded.updated_at;
end $$;

/**
 * نقل قسم تحت قسم تاني (SF-040 §3 · 40.4): عناوين اللي تحته كلهم بيتغيّروا في **نفس الـtransaction**،
 * وكل عنوان قديم بياخد 301 **للعنوان الجديد مباشرة** — ولو كان فيه 301 قديم كان بيوجّه لعنوان اتغيّر، بيتحدّث للجديد
 * (مش سلسلة: النقل التاني بيسحب عنوان النقل الأول لحد ما يوصل لآخر مكان). القسم مايبقاش أبو نفسه، ولا تحت ولاده.
 * @returns {{ ok: boolean, error?: string, moved?: int, redirects?: jsonb }}
 */
create or replace function public.shop_category_move(p_id bigint, p_parent bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_row public.woo_categories;
  v_sub record;
  v_old jsonb := '{}'::jsonb;   -- «<id>|<lang>» → العنوان قبل النقل
  v_old_path text;
  v_new text;
  v_lang text;
  v_red jsonb := '[]'::jsonb;
  v_moved int := 0;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  select * into v_row from public.woo_categories c where c.id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_id); end if;
  if p_parent is not null then
    if p_parent = p_id then return jsonb_build_object('ok', false, 'error', 'own_parent'); end if;
    if not exists (select 1 from public.woo_categories c where c.id = p_parent) then
      return jsonb_build_object('ok', false, 'error', 'no_parent', 'id', p_parent);
    end if;
    if exists (with recursive down as (
                 select c.id from public.woo_categories c where c.parent_id = p_id
                 union all select c.id from public.woo_categories c join down d on c.parent_id = d.id)
               select 1 from down where id = p_parent) then
      return jsonb_build_object('ok', false, 'error', 'own_child', 'id', p_parent);
    end if;
  end if;
  -- **كل العناوين القديمة بتتقري قبل أي تغيير** — لو قريت واحدة بعد ما الأب اتنقل، بتبقى هي الجديدة ومفيش 301
  for v_sub in
    with recursive sub as (
      select c.id, 0 as depth from public.woo_categories c where c.id = p_id
      union all select c.id, s.depth + 1 from public.woo_categories c join sub s on c.parent_id = s.id where s.depth < 12)
    select sub.id, sub.depth from sub order by sub.depth
  loop
    foreach v_lang in array array['en', 'ar'] loop
      v_old := v_old || jsonb_build_object(v_sub.id::text || '|' || v_lang, public.shop_category_path(v_sub.id, v_lang));
    end loop;
  end loop;
  update public.woo_categories c set parent_id = p_parent, updated_at = clock_timestamp() where c.id = p_id;
  for v_sub in
    with recursive sub as (
      select c.id, 0 as depth from public.woo_categories c where c.id = p_id
      union all select c.id, s.depth + 1 from public.woo_categories c join sub s on c.parent_id = s.id where s.depth < 12)
    select sub.id, sub.depth from sub order by sub.depth
  loop
    perform public.shop_category_mirror(v_sub.id);
    foreach v_lang in array array['en', 'ar'] loop
      v_old_path := v_old ->> (v_sub.id::text || '|' || v_lang);
      v_new := public.shop_category_path(v_sub.id, v_lang);
      if v_old_path is not null and v_new is not null and v_old_path <> v_new then
        insert into public.sf_redirects (path_from, path_to) values (v_old_path, v_new)
        on conflict (path_from) do update set path_to = excluded.path_to;
        -- واللي كان بيوجّه للعنوان القديم (نقل سابق) بيوجّه للجديد مباشرة
        update public.sf_redirects r set path_to = v_new where r.path_to = v_old_path and r.path_from <> v_old_path;
        v_red := v_red || to_jsonb(v_old_path);
      end if;
    end loop;
    v_moved := v_moved + 1;
  end loop;
  return jsonb_build_object('ok', true, 'moved', v_moved, 'redirects', v_red);
end $$;

/** مسح قسم: ممنوع لو تحته أقسام أو عليه منتجات أو مبتكرين — بنفس كلمات الرد الموجودة في woo-sync. */
create or replace function public.shop_category_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if exists (select 1 from public.woo_categories c where c.parent_id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'has_children');
  end if;
  if exists (select 1 from public.products p where p.trashed_at is null and p_id = any (coalesce(p.category_ids, '{}'::bigint[]))) then
    return jsonb_build_object('ok', false, 'error', 'has_products');
  end if;
  if exists (select 1 from public.vendors v where p_id = any (coalesce(v.main_categories, '{}'::int[]))) then
    return jsonb_build_object('ok', false, 'error', 'has_makers');
  end if;
  delete from public.sf_terms t where t.taxonomy = 'product_cat' and t.term_id = p_id;
  delete from public.woo_categories c where c.id = p_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.shop_category_path(bigint, text) to authenticated, service_role;
grant execute on function public.shop_category_mirror(bigint) to service_role;
grant execute on function public.shop_category_move(bigint, bigint) to authenticated, service_role;
grant execute on function public.shop_category_delete(bigint) to authenticated, service_role;

-- ---------------------------------------------------------------- المبتكر الجديد (SF-040 §4 · 40.4)

/**
 * مبتكر جديد على `system` — من غير أي نداء لـDokan:
 *   رقمه من `shop_catalog_no` في `woo_vendor_id`، و`store_url` = `/store/<slug>/` وفريد،
 *   وصفحته بتفتح لوحدها أول ما ينزله منتج (`shop_vendor_live`).
 * عضو بـ`vendors.edit = F` (نفس قاعدة `push_vendor` في woo-sync).
 * @returns {{ ok: boolean, id?: uuid, woo_vendor_id?: bigint, store_url?: string, error?: string, field?: string }}
 */
create or replace function public.shop_vendor_create(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_name text := nullif(btrim(coalesce(p ->> 'name', '')), '');
  v_slug text := nullif(btrim(coalesce(p ->> 'slug', '')), '');
  v_id uuid;
  v_no bigint;
  v_url text;
begin
  if public.has_perm('vendors.edit') <> 'F' then
    raise exception 'no permission: vendors.edit' using errcode = '42501';
  end if;
  if v_name is null then return jsonb_build_object('ok', false, 'error', 'missing_name', 'field', 'name'); end if;
  v_slug := coalesce(v_slug, public.shop_term_slug(v_name));
  if v_slug is null or v_slug !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_slug', 'field', 'slug');
  end if;
  -- العنوان فريد: عنوان مبتكر بيغطّي صفحة موجودة مرفوض، مش بيتصلّح في صمت
  if exists (select 1 from public.vendors v where v.store_url = '/store/' || v_slug || '/') then
    return jsonb_build_object('ok', false, 'error', 'slug_taken', 'field', 'slug', 'slug', v_slug);
  end if;
  if public.sf_links() ? ('/store/' || v_slug || '/') then
    return jsonb_build_object('ok', false, 'error', 'path_taken', 'field', 'slug', 'slug', v_slug);
  end if;
  v_no := public.shop_catalog_no();
  v_url := '/store/' || v_slug || '/';
  insert into public.vendors (name, phone, email, status, woo_vendor_id, store_url)
  values (v_name, nullif(p ->> 'phone', ''), nullif(p ->> 'email', ''), 'active', v_no, v_url)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'woo_vendor_id', v_no, 'store_url', v_url);
end $$;

/** صفحة المبتكر بتفتح لوحدها أول ما ينزله منتج: منتج منشور واحد على الأقل وهو `active`. */
create or replace function public.shop_vendor_live(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vendors v where v.id = p_id and v.status = 'active')
     and exists (select 1 from public.products p where p.vendor_id = p_id and p.status = 'publish' and p.trashed_at is null)
$$;

grant execute on function public.shop_vendor_create(jsonb) to authenticated, service_role;
grant execute on function public.shop_vendor_live(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- البراندات (SF-040 §3)

/**
 * براند: صف في `woo_brands` (مصدر الشاشات زي ما هو) + صفّين في مرآة الموقع (`product_brand`، لغتين، ورقم واحد).
 * `brand_site` في woo-sync بتحط براند المبتكر على الموقع — الكتابة هنا هي نفسها، بالرقم.
 */
create or replace function public.shop_brand_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := nullif(p ->> 'id', '')::bigint;
  v_name text := nullif(btrim(coalesce(p ->> 'name', '')), '');
  v_ar text := nullif(btrim(coalesce(p ->> 'name_ar', '')), '');
  v_slug text := nullif(btrim(coalesce(p ->> 'slug', '')), '');
  v_row public.woo_brands;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if v_name is null then return jsonb_build_object('ok', false, 'error', 'missing_name', 'field', 'name'); end if;
  v_slug := coalesce(v_slug, public.shop_term_slug(v_name));
  if v_slug is null or v_slug !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_slug', 'field', 'slug');
  end if;
  if v_id is null then
    if exists (select 1 from public.woo_brands b where b.slug = v_slug) then
      return jsonb_build_object('ok', false, 'error', 'slug_taken', 'field', 'slug', 'slug', v_slug);
    end if;
    v_id := public.shop_catalog_no();
    insert into public.woo_brands (id, name, slug) values (v_id, v_name, v_slug);
  else
    select * into v_row from public.woo_brands b where b.id = v_id;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', v_id); end if;
    if v_slug <> v_row.slug and exists (select 1 from public.woo_brands b where b.slug = v_slug and b.id <> v_id) then
      return jsonb_build_object('ok', false, 'error', 'slug_taken', 'field', 'slug', 'slug', v_slug);
    end if;
    update public.woo_brands b set name = v_name, slug = v_slug, updated_at = clock_timestamp() where b.id = v_id;
  end if;
  insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id, twin_id, updated_at)
  values ('product_brand', v_id, 'en', v_name, v_slug, null, null, clock_timestamp()),
         ('product_brand', v_id, 'ar', coalesce(v_ar, v_name), v_slug, null, null, clock_timestamp())
  on conflict (taxonomy, term_id, lang) do update
    set name = excluded.name, slug = excluded.slug, updated_at = excluded.updated_at;
  return jsonb_build_object('ok', true, 'id', v_id, 'slug', v_slug);
end $$;

/** مسح براند: ممنوع لو عليه منتجات — والمسح بيشيله من المرآة كمان (زي `brand_delete` في woo-sync). */
create or replace function public.shop_brand_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if exists (select 1 from public.products p where p.trashed_at is null and p_id = any (coalesce(p.brand_ids, '{}'::bigint[]))) then
    return jsonb_build_object('ok', false, 'error', 'has_products');
  end if;
  delete from public.sf_terms t where t.taxonomy = 'product_brand' and t.term_id = p_id;
  delete from public.woo_brands b where b.id = p_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.shop_brand_save(jsonb) to authenticated, service_role;
grant execute on function public.shop_brand_delete(bigint) to authenticated, service_role;

/** قسم جديد أو تعديله: **باللغتين مع بعض**، بصورته وترتيبه وأبوه — والمرآة بتتكتب معاه. */
create or replace function public.shop_category_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := nullif(p ->> 'id', '')::bigint;
  v_en text := nullif(btrim(coalesce(p ->> 'name', p ->> 'name_en', '')), '');
  v_ar text := nullif(btrim(coalesce(p ->> 'name_ar', '')), '');
  v_slug text := nullif(btrim(coalesce(p ->> 'slug', '')), '');
  v_parent bigint := nullif(p ->> 'parent', '')::bigint;
  v_img text := nullif(btrim(coalesce(p ->> 'image_url', '')), '');
  v_sort int := coalesce(nullif(p ->> 'menu_order', '')::int, 0);
  v_row public.woo_categories;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if v_en is null then return jsonb_build_object('ok', false, 'error', 'missing_language', 'field', 'name'); end if;
  if v_ar is null then return jsonb_build_object('ok', false, 'error', 'missing_language', 'field', 'name_ar'); end if;
  if v_img is not null and v_img !~ '^https://' then return jsonb_build_object('ok', false, 'error', 'bad_image', 'field', 'image_url'); end if;
  v_slug := coalesce(v_slug, public.shop_term_slug(v_en));
  if v_slug is null or v_slug !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_slug', 'field', 'slug');
  end if;
  if v_parent is not null and not exists (select 1 from public.woo_categories c where c.id = v_parent) then
    return jsonb_build_object('ok', false, 'error', 'no_parent', 'id', v_parent);
  end if;
  if v_id is null then
    if exists (select 1 from public.woo_categories c where c.slug = v_slug and c.parent_id is not distinct from v_parent) then
      return jsonb_build_object('ok', false, 'error', 'slug_taken', 'field', 'slug', 'slug', v_slug);
    end if;
    v_id := public.shop_catalog_no();
    insert into public.woo_categories (id, name, slug, parent_id, name_ar, image_url, menu_order)
    values (v_id, v_en, v_slug, v_parent, v_ar, v_img, v_sort);
  else
    select * into v_row from public.woo_categories c where c.id = v_id;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', v_id); end if;
    if v_parent = v_id then return jsonb_build_object('ok', false, 'error', 'own_parent'); end if;
    update public.woo_categories c set name = v_en, name_ar = v_ar, slug = v_slug, parent_id = v_parent,
        image_url = v_img, menu_order = v_sort, updated_at = clock_timestamp() where c.id = v_id;
  end if;
  perform public.shop_category_mirror(v_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'slug', v_slug, 'path', public.shop_category_path(v_id, 'en'));
end $$;

grant execute on function public.shop_category_save(jsonb) to authenticated, service_role;

/** قسم واحد للشاشة: اسمه باللغتين، وأبوه، وصورته، وترتيبه، وعنوانه — و`not_found` لو مش موجود. */
create or replace function public.shop_category_read(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_row public.woo_categories;
begin
  select * into v_row from public.woo_categories c where c.id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object('ok', true, 'category', jsonb_build_object(
    'id', v_row.id, 'name', v_row.name, 'name_ar', v_row.name_ar, 'slug', v_row.slug,
    'parent', v_row.parent_id, 'image', v_row.image_url, 'order', v_row.menu_order,
    'path', public.shop_category_path(v_row.id, 'en')));
end $$;

grant execute on function public.shop_category_read(bigint) to authenticated, service_role;

/** براندات الموقع للشاشة: الرقم والاسم والـslug — من `woo_brands` (مصدر الشاشات زي ما هو). */
create or replace function public.shop_brands_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'slug', b.slug) order by b.name), '[]'::jsonb)
    from public.woo_brands b
$$;

/** ترتيب الأقسام (SF-040 §3): الأرقام بترتيبها، و`menu_order` بيتكتب على كل واحد. */
create or replace function public.shop_category_order(p_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_i int := 0;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if p_ids is null or array_length(p_ids, 1) > 200 then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  foreach v_id in array p_ids loop
    v_i := v_i + 1;
    update public.woo_categories c set menu_order = v_i, updated_at = clock_timestamp() where c.id = v_id;
  end loop;
  return jsonb_build_object('ok', true, 'ordered', v_i);
end $$;

grant execute on function public.shop_brands_list() to authenticated, service_role;
grant execute on function public.shop_category_order(bigint[]) to authenticated, service_role;

/** عنوان متجر المبتكر (SF-040 §4): `/store/<slug>/`، فريد، ومش بيغطّي لينك موجود — بيتغيّر من غير ما المنتجات تتلمس. */
create or replace function public.shop_vendor_store(p_id uuid, p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_slug text := nullif(btrim(coalesce(p_slug, '')), ''); v_url text;
begin
  if public.has_perm('vendors.edit') <> 'F' then
    raise exception 'no permission: vendors.edit' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vendors v where v.id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_id);
  end if;
  if v_slug is null or v_slug !~ '^[a-z0-9][a-z0-9-]{0,63}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_slug', 'field', 'slug');
  end if;
  v_url := '/store/' || v_slug || '/';
  if exists (select 1 from public.vendors v where v.store_url = v_url and v.id <> p_id) then
    return jsonb_build_object('ok', false, 'error', 'slug_taken', 'field', 'slug', 'slug', v_slug);
  end if;
  -- **`sf_links()` مابتغطّيش `/store/`:** بترجّع مسارات الأقسام والبراندات والخصايص والصفحات، ومفيش فيها عنوان متجر.
  --   فالتفرّد بين المبتكرين هو الحارس هنا، ومفيش تعارض ممكن مع صفحة (بادئة مختلفة). البريف قال «فحص `sf_links`»
  --   لعنوان بيغطّي صفحة موجودة — وده بيخص الأقسام مش المتاجر، واتسجّل سؤال.
  update public.vendors v set store_url = v_url, updated_at = clock_timestamp() where v.id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'store_url', v_url);
end $$;

grant execute on function public.shop_vendor_store(uuid, text) to authenticated, service_role;

/** صورة المبتكر وبانره (SF-040 §4): من مكتبة الصور (`shop_media`)، والرابط هو اللي بيتحفظ. */
create or replace function public.shop_vendor_photo(p_id uuid, p_photo uuid, p_banner uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_photo text; v_banner text;
begin
  if public.has_perm('vendors.edit') <> 'F' then
    raise exception 'no permission: vendors.edit' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vendors v where v.id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_id);
  end if;
  if p_photo is not null then
    select m.url into v_photo from public.shop_media m where m.id = p_photo and m.kind = 'picture';
    if v_photo is null then return jsonb_build_object('ok', false, 'error', 'no_picture', 'field', 'photo'); end if;
  end if;
  if p_banner is not null then
    select m.url into v_banner from public.shop_media m where m.id = p_banner and m.kind = 'picture';
    if v_banner is null then return jsonb_build_object('ok', false, 'error', 'no_picture', 'field', 'banner'); end if;
  end if;
  update public.vendors v set logo_url = coalesce(v_photo, v.logo_url), banner_url = coalesce(v_banner, v.banner_url),
      updated_at = clock_timestamp() where v.id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'photo', v_photo, 'banner', v_banner);
end $$;

/** مسح مبتكر (SF-040 §4 · `vendor_delete`): **الأدمن بس**، وممنوع لو عليه منتجات — والبيانات بتروح معاه. */
create or replace function public.shop_vendor_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() is not true then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vendors v where v.id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_id);
  end if;
  if exists (select 1 from public.products p where p.vendor_id = p_id and p.trashed_at is null) then
    return jsonb_build_object('ok', false, 'error', 'has_products');
  end if;
  delete from public.vendors v where v.id = p_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.shop_vendor_photo(uuid, uuid, uuid) to authenticated, service_role;
grant execute on function public.shop_vendor_delete(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- الستايلات (SF-040 §2 · `pa_style`)

/** ستايلات الموقع للشاشة: `[{ id, en, ar }]` — نفس شكل `styles` في woo-sync. */
create or replace function public.shop_styles_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'en', t.name_en, 'ar', t.name_ar) order by t.sort, t.id), '[]'::jsonb)
    from public.shop_terms t
   where t.taxonomy = 'pa_style'
$$;

/**
 * ستايل جديد أو تعديله (زي `style_create` / `style_update` في woo-sync): الجديد **باللغتين**، والتعديل بياخد اللي جه
 * ويكمّل الناقص من الصف — **ومفيش مسح** (زي woo-sync: «المسح لا»). عضو بـ`products.add = F`.
 */
create or replace function public.shop_style_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := nullif(p ->> 'id', '')::bigint;
  v_en text := nullif(btrim(coalesce(p ->> 'en', '')), '');
  v_ar text := nullif(btrim(coalesce(p ->> 'ar', '')), '');
  v_row public.shop_terms;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if v_id is null then
    if v_en is null then return jsonb_build_object('ok', false, 'error', 'bad_request', 'field', 'en'); end if;
    if v_ar is null then return jsonb_build_object('ok', false, 'error', 'bad_request', 'field', 'ar'); end if;
    return public.shop_term_save(jsonb_build_object('taxonomy', 'pa_style', 'name_en', v_en, 'name_ar', v_ar), false);
  end if;
  select * into v_row from public.shop_terms t where t.id = v_id and t.taxonomy = 'pa_style';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', v_id); end if;
  if v_en is null and v_ar is null then return jsonb_build_object('ok', false, 'error', 'bad_request', 'field', 'nothing'); end if;
  return public.shop_term_save(jsonb_build_object('id', v_id,
    'name_en', coalesce(v_en, v_row.name_en), 'name_ar', coalesce(v_ar, v_row.name_ar)), false);
end $$;

grant execute on function public.shop_styles_list() to authenticated, service_role;
grant execute on function public.shop_style_save(jsonb) to authenticated, service_role;

-- (الخريطة بعد الأقسام: `shop_term_path` بتنادي `shop_category_path`، والدالة `sql` بتتحقق وقت الإنشاء)
/**
 * مسار الكلمة على الموقع — **بخريطة أسماء، مش `substr`**. `sf_term_path` (0451) بتبني مسار الخصايص بـ`substr(taxonomy, 4)`،
 * وده بيطلع `color` من `pa_color` بالحظ (٣ حروف بس). الخريطة هنا بتسمّي كل خاصية، واللي مش فيها **مالهاش مسار** بدل
 * مسار غلط — فاللمّ بيسيب 301 على خاصية مش معروفة بدل ما يوجّه لمكان مش موجود.
 */
create or replace function public.shop_term_path(p_taxonomy text, p_id bigint, p_lang text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when p_taxonomy = 'product_cat' then public.shop_category_path(p_id, p_lang)
    when p_taxonomy = 'product_brand' then (case when p_lang = 'ar' then '/ar' else '' end) || '/brand/' ||
      (select t.slug from public.sf_terms t where t.taxonomy = 'product_brand' and t.term_id = p_id and t.lang = p_lang) || '/'
    when p_taxonomy in ('pa_color', 'pa_colors', 'pa_size', 'pa_material', 'pa_style', 'pa_weight', 'pa_dimensions', 'pa_typee')
      then (case when p_lang = 'ar' then '/ar' else '' end) || '/' ||
        (case p_taxonomy when 'pa_colors' then 'colors' when 'pa_typee' then 'typee' else substr(p_taxonomy, 4) end) || '/' ||
        (select t.slug from public.sf_terms t where t.taxonomy = p_taxonomy and t.term_id = p_id and t.lang = p_lang) || '/'
    else null
  end
$$;

/** بديل أرقام الكلمة في `attributes`: `p_from` بيتشال و`p_to` بيتحط، والخانة اللي مفيهاش `p_from` زي ما هي. */
create or replace function public.shop_term_swap(p_attributes jsonb, p_from bigint, p_to bigint)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(
    case when exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) t where t = p_from::text)
      then jsonb_set(a, '{terms}', coalesce((select jsonb_agg(distinct v::bigint order by v::bigint) from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) v
                                             where v <> p_from::text), '[]'::jsonb) || jsonb_build_array(p_to))
      else a end order by ord), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_attributes, '[]'::jsonb)) with ordinality as e(a, ord)
$$;

/**
 * لمّ كلمتين: كل منتج شايل `p_drop` في `attributes` بياخد `p_keep` مكانه، والقديم بيتشال، والاتنين في **نفس الـtransaction** —
 * والعنوان القديم 301 للجديد في اللغتين.
 * **بيقف** لو منتج شايل الاتنين في نفس الخاصية (التحويل ساعتها بيعمل قيمتين زي بعض على منتج واحد)، والمنتج بيتقال باسمه.
 * صف في `shop_history` (النوع `terms`) بيرجّع اللي حصل بـ`shop_terms_unmerge`.
 * **اللي لسه مش هنا:** خيارات التركيبات (`sf_variations.options`) بتتكتب بالأسماء مش بالأرقام، فتحويلها في اللمّ لسه شغل
 *   الحزمة اللي بعدها — والصف في `shop_history` فيه `variations: false` لحد ما يتم.
 */
create or replace function public.shop_terms_merge(p_keep bigint, p_drop bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_keep public.shop_terms;
  v_drop public.shop_terms;
  v_prod record;
  v_ids jsonb := '[]'::jsonb;
  v_red jsonb := '[]'::jsonb;
  v_path_from text;
  v_path_to text;
  v_hist bigint;
  v_ver int;
  v_lang text;
  v_moved int := 0;
  v_now timestamptz := clock_timestamp();
  v_var jsonb := '[]'::jsonb;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  if p_keep is null or p_drop is null or p_keep = p_drop then
    return jsonb_build_object('ok', false, 'error', 'bad_pair');
  end if;
  select * into v_keep from public.shop_terms t where t.id = p_keep;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_keep); end if;
  select * into v_drop from public.shop_terms t where t.id = p_drop;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_drop); end if;
  if v_keep.taxonomy <> v_drop.taxonomy then return jsonb_build_object('ok', false, 'error', 'different_taxonomy'); end if;
  for v_prod in
    select p.id, p.sku from public.products p
     where p.trashed_at is null
       and exists (select 1 from jsonb_array_elements(coalesce(p.attributes, '[]'::jsonb)) a
                    where exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) t where t = p_drop::text)
                      and exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) t where t = p_keep::text))
  loop
    return jsonb_build_object('ok', false, 'error', 'would_duplicate', 'product_id', v_prod.id, 'sku', v_prod.sku);
  end loop;
  -- **بيقف لو الكلمة على منتج فيه تركيبات:** خيارات التركيبة متخزنة بالأسماء مش بالأرقام، فاللمّ بيسيبها على الاسم القديم
  --   والمنتج يبقى في حالة محدش اختارها. الرفض بيقول المنتجات، واللي عايز يلمّ يظبّطهم أو يستنى التحويل.
  for v_prod in
    select p.id, p.sku from public.products p
     where p.trashed_at is null
       and exists (select 1 from public.sf_variations v where v.product_id = p.id)
       and exists (select 1 from jsonb_array_elements(coalesce(p.attributes, '[]'::jsonb)) a
                    where exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) t where t = p_drop::text))
  loop
    v_var := v_var || jsonb_build_object('id', v_prod.id, 'sku', v_prod.sku);
  end loop;
  if jsonb_array_length(v_var) > 0 then
    return jsonb_build_object('ok', false, 'error', 'has_variations', 'products', v_var);
  end if;
  for v_prod in
    update public.products p
       set attributes = public.shop_term_swap(p.attributes, p_drop, p_keep), updated_at = v_now
     where p.trashed_at is null
       and exists (select 1 from jsonb_array_elements(coalesce(p.attributes, '[]'::jsonb)) a
                    where exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) t where t = p_drop::text))
    returning p.id, p.sku
  loop
    v_ids := v_ids || to_jsonb(v_prod.id);
    v_moved := v_moved + 1;
  end loop;
  foreach v_lang in array array['en', 'ar'] loop
    v_path_from := public.shop_term_path(v_drop.taxonomy, v_drop.id, v_lang);
    v_path_to := public.shop_term_path(v_keep.taxonomy, v_keep.id, v_lang);
    if v_path_from is not null and v_path_to is not null and v_path_from <> v_path_to then
      insert into public.sf_redirects (path_from, path_to) values (v_path_from, v_path_to)
      on conflict (path_from) do update set path_to = excluded.path_to;
      v_red := v_red || to_jsonb(v_path_from);
    end if;
  end loop;
  select coalesce(max(h.version), 0) + 1 into v_ver from public.shop_history h
   where h.kind = 'terms' and h.key = p_keep::text || ':' || p_drop::text;
  insert into public.shop_history (kind, key, version, live, by_who, why)
  values ('terms', p_keep::text || ':' || p_drop::text, v_ver,
    jsonb_build_object('keep', to_jsonb(v_keep), 'drop', to_jsonb(v_drop), 'products', v_ids, 'redirects', v_red,
                       'variations', false, 'moved_at', v_now), auth.uid(), 'merge')
  returning id into v_hist;
  delete from public.sf_terms t where t.term_id = p_drop;
  delete from public.shop_terms t where t.id = p_drop;
  return jsonb_build_object('ok', true, 'moved', v_moved, 'history', v_hist);
end $$;

/**
 * رجوع اللمّ: الكلمة القديمة بترجع بصفها، والمنتجات اللي اتغيّرت **بعد** اللمّ بتتساب (وبيتقال اسمها)،
 * والـ301 اللي اللمّ عمله بيتشال ما دام لسه بيوجّه للجديد.
 */
create or replace function public.shop_terms_unmerge(p_history bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_h public.shop_history;
  v_keep public.shop_terms;
  v_drop jsonb;
  v_drop_id bigint;
  v_prod record;
  v_restored jsonb := '[]'::jsonb;
  v_skipped jsonb := '[]'::jsonb;
  v_path text;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  select * into v_h from public.shop_history h where h.id = p_history and h.kind = 'terms';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_history); end if;
  v_drop := v_h.live -> 'drop';
  v_drop_id := (v_drop ->> 'id')::bigint;
  if v_drop_id is null then return jsonb_build_object('ok', false, 'error', 'bad_history'); end if;
  if exists (select 1 from public.shop_terms t where t.id = v_drop_id) then
    return jsonb_build_object('ok', false, 'error', 'already_back', 'id', v_drop_id);
  end if;
  -- كلمة اتعملت بعد اللمّ وخدت نفس الـ slug: الرجوع بيقف ويقول، مش بيغيّر عنوان حد في صمت
  if exists (select 1 from public.shop_terms t where t.taxonomy = (v_drop ->> 'taxonomy') and t.slug = (v_drop ->> 'slug')) then
    return jsonb_build_object('ok', false, 'error', 'slug_taken', 'slug', v_drop ->> 'slug');
  end if;
  insert into public.shop_terms (id, taxonomy, slug, name_en, name_ar, color, image_url, sort, by_who)
  values (v_drop_id, v_drop ->> 'taxonomy', v_drop ->> 'slug', v_drop ->> 'name_en', v_drop ->> 'name_ar',
          nullif(v_drop ->> 'color', ''), nullif(v_drop ->> 'image_url', ''), coalesce((v_drop ->> 'sort')::int, 0), auth.uid());
  perform public.shop_term_mirror(v_drop_id);
  select * into v_keep from public.shop_terms t where t.id = (v_h.live -> 'keep' ->> 'id')::bigint;
  for v_prod in
    select p.id from public.products p
     where p.trashed_at is null
       and p.id in (select (jsonb_array_elements_text(coalesce(v_h.live -> 'products', '[]'::jsonb)))::bigint)
  loop
    -- «اتغيّر بعد اللمّ» بيتقاس على وقت اللمّ نفسه (اللي اتكتب على المنتجات)، مش على وقت صف التاريخ
    if (select p.updated_at from public.products p where p.id = v_prod.id) > coalesce((v_h.live ->> 'moved_at')::timestamptz, v_h.at) then
      v_skipped := v_skipped || to_jsonb(v_prod.id);
      continue;
    end if;
    update public.products p
       set attributes = public.shop_term_swap(p.attributes, v_keep.id, v_drop_id), updated_at = clock_timestamp()
     where p.id = v_prod.id;
    v_restored := v_restored || to_jsonb(v_prod.id);
  end loop;
  for v_path in select jsonb_array_elements_text(coalesce(v_h.live -> 'redirects', '[]'::jsonb)) loop
    delete from public.sf_redirects r where r.path_from = v_path
       and r.path_to = public.shop_term_path(v_keep.taxonomy, v_keep.id, case when v_path like '/ar/%' then 'ar' else 'en' end);
  end loop;
  return jsonb_build_object('ok', true, 'restored', v_restored, 'skipped', v_skipped);
end $$;

grant execute on function public.shop_term_path(text, bigint, text) to authenticated, service_role;

grant execute on function public.shop_term_swap(jsonb, bigint, bigint) to authenticated, service_role;
grant execute on function public.shop_terms_merge(bigint, bigint) to authenticated, service_role;
grant execute on function public.shop_terms_unmerge(bigint) to authenticated, service_role;

/**
 * حقول المبتكر (SF-040 §4 · نفس `push_vendor` في woo-sync): الاسم والتليفون والإيميل — على `system` بتتكتب عندنا
 * بدل ما تتبعت لدكان. الرد بيقول اللي اتقبل واللي اترفض بنفس شكل woo-sync.
 */
create or replace function public.shop_vendor_fields(p_id uuid, p_fields jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_row public.vendors;
  v_take jsonb := '{}'::jsonb;
  v_refused jsonb := '[]'::jsonb;
  v_key text;
  v_val text;
begin
  if public.has_perm('vendors.edit') <> 'F' then
    raise exception 'no permission: vendors.edit' using errcode = '42501';
  end if;
  select * into v_row from public.vendors v where v.id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'id', p_id); end if;
  for v_key in select jsonb_object_keys(coalesce(p_fields, '{}'::jsonb)) loop
    v_val := nullif(btrim(coalesce(p_fields ->> v_key, '')), '');
    if v_key = 'name' and v_val is not null then v_take := v_take || jsonb_build_object('name', v_val);
    elsif v_key = 'phone' then v_take := v_take || jsonb_build_object('phone', v_val);
    elsif v_key = 'email' and (v_val is null or v_val ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then v_take := v_take || jsonb_build_object('email', v_val);
    else v_refused := v_refused || to_jsonb(v_key);
    end if;
  end loop;
  if v_take = '{}'::jsonb then return jsonb_build_object('ok', false, 'error', 'nothing'); end if;
  update public.vendors v set name = coalesce(v_take ->> 'name', v.name), phone = coalesce(v_take ->> 'phone', v.phone),
      email = coalesce(v_take ->> 'email', v.email), updated_at = clock_timestamp() where v.id = p_id;
  return jsonb_build_object('ok', true, 'accepted', (select jsonb_agg(k) from jsonb_object_keys(v_take) k), 'refused', v_refused);
end $$;

grant execute on function public.shop_vendor_fields(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- شاشة الكلمات (SF-040 §2)

/**
 * كل الكلمات للشاشة: الرقم والخاصية والاسمين واللون وعدد المنتجات — و`similar` = مجموعات الكلمات اللي بتتطابق
 * بعد التطبيع في نفس الخاصية (مفتاحها الرقم الأصغر)، عشان الشاشة تقول «شبه بعض» من نفس اللي الحارس بيقارن بيه.
 */
create or replace function public.shop_terms_list()
returns jsonb language sql stable security definer set search_path = public as $$
  with base as (
    select t.id, t.taxonomy, t.slug, t.name_en, t.name_ar, t.color, t.image_url, t.sort,
           (select count(distinct p.id) from public.products p
             where p.trashed_at is null
               and exists (select 1 from jsonb_array_elements(coalesce(p.attributes, '[]'::jsonb)) a
                            where exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) x
                                           where x = t.id::text))) as uses
      from public.shop_terms t
  ), twin as (
    select b.id, min(b2.id) over (partition by b.taxonomy, public.shop_term_norm(b.name_ar)) as k1,
                  min(b2.id) over (partition by b.taxonomy, public.shop_term_norm(b.name_en)) as k2
      from base b join base b2 on b2.taxonomy = b.taxonomy
       and (public.shop_term_norm(b2.name_ar) = public.shop_term_norm(b.name_ar)
         or public.shop_term_norm(b2.name_en) = public.shop_term_norm(b.name_en))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'taxonomy', b.taxonomy, 'slug', b.slug, 'name_en', b.name_en, 'name_ar', b.name_ar,
      'color', b.color, 'image', b.image_url, 'sort', b.sort, 'uses', b.uses,
      'similar_key', case when least(t.k1, t.k2) = b.id then null else least(t.k1, t.k2) end
    ) order by b.taxonomy, b.sort, b.id), '[]'::jsonb)
    from base b left join twin t on t.id = b.id
$$;

grant execute on function public.shop_terms_list() to authenticated, service_role;
