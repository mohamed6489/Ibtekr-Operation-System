-- 0488 · SF-025 · v1 · 1 يناير 2027
-- الكتالوج في السيستم: أرقام المنتجات، وكتابة المنتج باللغتين في دالة واحدة، والفحص قبل النشر.
-- **الرقم 0488 مش `0399` اللي في بريف SF-025:** `0464`–`0403` خدهم SF-037، و`0470` خدها SF-022، و`0478`–`0487` خدهم
--   SF-038 وSF-023 وSF-026 وSF-024. (والقاعدة: رقم مابيتعادش ومابيتعدّلش.)
-- **اقرا:** العقد §5 و§6 (الأرقام) و§11 · بريف SF-025 §3 و§4 · 0450 (المرآة) · 0470 (`shop_history` و`shop_history_of`).
--
-- **تصحيح اسم من العقد §6:** الجدول بيقول `shop_catalog_no` للكتالوج من 100,000,000، وSF-023 خدت الاسم ده لأرقام الصفحات
--   (`shop_page_no_seq` من 1000). هنا الاسم بيرجع لمعناه في العقد، والصفحات بقى ليها `shop_page_no()`، و`shop_page_put`
--   بتتنادى من جديد (نفس الجسم، سطر واحد اتغيّر). مفيش رقم بيتغيّر لمستند اتكتب قبل كده.

-- ---------------------------------------------------------------- الأرقام (العقد §6)

create sequence if not exists public.shop_catalog_no_seq start with 100000000 increment by 1;

create or replace function public.shop_catalog_no()
returns bigint language sql volatile set search_path = public as $$
  select nextval('public.shop_catalog_no_seq')
$$;

comment on function public.shop_catalog_no() is
  'رقم الكتالوج (العقد §6): منتج وتركيبة وقسم وبراند وكلمة ومبتكر في السيستم — من 100,000,000. الصفحات ليها shop_page_no.';
grant execute on function public.shop_catalog_no() to authenticated, service_role;

-- `shop_page_put` زي ما هي في 0482 بالحرف — وأول رقم بقى من `shop_page_no()`، **والباب بقى صلاحية العضو**:
--   لحد 0482 كانت بتتأكد إن اللي بينادي `service_role`، وده كان بيمنع العضو وبيدّي أي حد بيعدّي من دالة سيرفر
--   (زى `settings-admin`) حق الكتابة على الصفحة من غير `store.edit`. البابين بقوا واحد للعضو وواحد للمهمة:
--   `shop_page_put` = العضو بـ`store.edit = F`، و`shop_page_put_job` = `service_role` بس (المهام اللي مالهاش عضو).
create or replace function public.shop_page_write(p jsonb, p_by text, p_publish boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_no bigint := nullif(p ->> 'no', '')::bigint;
  v_kind text := coalesce(p ->> 'kind', 'page');
begin
  if v_no is null then
    v_no := public.shop_page_no();
    p := jsonb_set(p, '{no}', to_jsonb(v_no), true);
  end if;
  insert into public.shop_docs (kind, key, live, live_at, live_by, version)
  values (v_kind, v_no::text, case when p_publish then p else null end, case when p_publish then now() end,
          case when p_publish then p_by end, 1)
  on conflict (kind, key) do update set
    live = case when p_publish then excluded.live else public.shop_docs.live end,
    live_at = case when p_publish then now() else public.shop_docs.live_at end,
    live_by = case when p_publish then p_by else public.shop_docs.live_by end,
    version = public.shop_docs.version + 1;
  if not p_publish then return jsonb_build_object('no', v_no, 'draft_only', true); end if;
  return public.shop_put_page(p, p_by);
end $$;

/** باب المهمة: مفيش عضو (نشر مدونة، تصليح من السيرفر) — `service_role` بس، وباسمه، ومش بيتنادى من المتصفح. */
create or replace function public.shop_page_put_job(p jsonb, p_by text default 'system', p_publish boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  -- `current_user` جوه دالة `security definer` هو مالك الدالة مش اللي بينادي (وده اللي خلّى حارس 0482 مايمنعش حد)،
  -- فالباب بيتقري من الدور اللي جاي في الـJWT — نفس سطر المشروع في 0029 و0035 و0043
  if nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'no permission: shop_page_put_job' using errcode = '42501';
  end if;
  return public.shop_page_write(p, p_by, p_publish);
end $$;

revoke execute on function public.shop_page_put(jsonb, text, boolean) from public, anon;
grant execute on function public.shop_page_put(jsonb, text, boolean) to authenticated, service_role;
revoke execute on function public.shop_page_write(jsonb, text, boolean) from public, anon, authenticated;
revoke execute on function public.shop_page_put_job(jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.shop_page_write(jsonb, text, boolean) to service_role;
grant execute on function public.shop_page_put_job(jsonb, text, boolean) to service_role;
-- أرقام الصفحات مش سر، والعضو بيسأل عنها لما بيعمل صفحة. أرقام الكتالوج لأ: دي بتتاخد جوه الدوال بس.
grant usage on sequence public.shop_page_no_seq to authenticated;

-- ---------------------------------------------------------------- النوع `product` في السجل

insert into public.shop_kinds (kind, read_key, write_key) values
  ('product', 'products.view', 'products.edit')
on conflict (kind) do update set read_key = excluded.read_key, write_key = excluded.write_key;

-- ---------------------------------------------------------------- المساعدة: العنوان من الاسم

/**
 * عنوان المنتج الحر: الأساس زي ما هو لو مش مستعمل، وإلا `-2` و`-3` لحد ما يبقى حر.
 * `p_skip` هو رقم المنتج اللي بيتعدّل، فمابيتحسبش على نفسه.
 */
create or replace function public.shop_product_slug(p_base text, p_skip bigint default null)
returns text language plpgsql stable set search_path = public as $$
declare
  v_base text := coalesce(nullif(btrim(p_base), ''), 'product');
  v_try text := v_base;
  v_n int := 1;
begin
  while exists (select 1 from public.products p
                 where p.id is distinct from p_skip
                   and p.permalink is not null
                   and public.sf_path_of(p.permalink) = '/product/' || v_try || '/') loop
    v_n := v_n + 1;
    v_try := v_base || '-' || v_n;
  end loop;
  return v_try;
end $$;

-- ---------------------------------------------------------------- الفحص (§4)

/** اللي بيمنع النشر: الاسم والسعر والصورة والقسم والمبتكر، والسعر بعد الخصم، والـ SKU المتكرر. */
create or replace function public.shop_product_check_missing(p jsonb, p_bundle boolean default false)
returns table(field text, word text, stops boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  f jsonb := coalesce(p -> 'fields', '{}'::jsonb);
  ar jsonb := coalesce(p -> 'ar', '{}'::jsonb);
  v_sku text := btrim(coalesce(f ->> 'sku', ''));
  v_id bigint := nullif(p ->> 'id', '')::bigint;
  v_reg numeric := nullif(f ->> 'regular_price', '')::numeric;
  v_sale numeric := nullif(f ->> 'sale_price', '')::numeric;
begin
  if btrim(coalesce(f ->> 'name', '')) = '' and btrim(coalesce(ar ->> 'name', '')) = '' then
    return query select 'name'::text, 'name_missing'::text, true;
  end if;
  -- **الطقم مالوش سعر مخزّن** (SF-041 §5): سعره بيتحسب وقت النداء من قطعه وخصمه (`bundle-rules.js`)،
  --   فطلب `regular_price` منه كان بيحوّله مسودة في صمت. والصورة مش شرط للطقم (زي أي منتج تاني: شرط للبسيط).
  --   العلامة في المستند نفسه: `bundle` بكائنه كائن — وهي اللي `shop_bundle_publish` بتحطها.
  -- **الطقم مالوش سعر مخزّن ولا صورة** (SF-041 §5): سعره بيتحسب وقت النداء من قطعه وخصمه (`bundle-rules.js`).
  --   والفлаг `p_bundle` **حجة على الدالة**، مش خانة في المستند: `shop_product_write` بتبعت `true` لما يبقى
  --   معاها طقم متحقَّق منه (الشكل والقطع المنشورة)، وأي كتابة تانية — بما فيها `product_save` من الشاشة —
  --   بتبعت `false`. مستند فيه `bundle: {}` مابيشتريش الإعفاء.
  if not coalesce(p_bundle, false) then
    if coalesce(v_sale, v_reg) is null then
      return query select 'regular_price'::text, 'price_missing'::text, true;
    end if;
    if coalesce(jsonb_array_length(coalesce(f -> 'pictures', '[]'::jsonb)), 0) = 0 then
      return query select 'pictures'::text, 'picture_missing'::text, true;
    end if;
  end if;
  if coalesce(jsonb_array_length(coalesce(f -> 'categories', '[]'::jsonb)), 0) = 0 then
    return query select 'categories'::text, 'category_missing'::text, true;
  end if;
  -- الطقم بيتباع من المتجر نفسه، فمالوش مبتكر واحد (قطعه هي اللي عليها مبتكرينها) — SF-041 §5
  if not coalesce(p_bundle, false)
     and coalesce(nullif(p ->> 'vendor_id', ''), nullif(f ->> 'vendor_id', '')) is null then
    return query select 'vendor_id'::text, 'maker_missing'::text, true;
  end if;
  if v_reg is not null and v_sale is not null and v_sale >= v_reg then
    return query select 'sale_price'::text, 'sale_not_below'::text, true;
  end if;
  if v_sku <> '' and exists (select 1 from public.products p2
                              where p2.sku = v_sku and p2.id is distinct from v_id and p2.trashed_at is null) then
    return query select 'sku'::text, 'sku_taken'::text, true;
  end if;
end $$;

/** اللي بيمنع النشر في الاختيارات: اختيار من غير تركيبة، وتركيبة من غير سعر، وتركيبتين زي بعض، وقيمة ناقصة في لغة. */
create or replace function public.shop_product_check_variations(p jsonb)
returns table(field text, word text, stops boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  f jsonb := coalesce(p -> 'fields', '{}'::jsonb);
  v_list jsonb := coalesce(p -> 'variations', '[]'::jsonb);
  v_n int := jsonb_array_length(v_list);
  a jsonb;
  v_seen text[] := '{}';
  v_key text;
begin
  for a in select * from jsonb_array_elements(coalesce(f -> 'attributes', '[]'::jsonb)) loop
    if coalesce((a ->> 'variation')::boolean, false) then
      if v_n = 0 then
        return query select 'attributes'::text, 'choice_no_variation'::text, true;
      end if;
      -- قيمة خاصية ناقصة في لغة من الاتنين: الشاشة بتختار أرقام كلمات، والكلمة لازم يكون لها اسم في اللغتين
      if exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'terms', '[]'::jsonb)) t(id)
                  where (select count(*) from public.sf_terms s where s.term_id = t.id::bigint) > 0
                    and (select count(distinct s.lang) from public.sf_terms s where s.term_id = t.id::bigint) < 2) then
        return query select 'attributes'::text, 'option_missing_lang'::text, true;
      end if;
    end if;
  end loop;
  for a in select * from jsonb_array_elements(v_list) loop
    if nullif(a ->> 'regular_price', '') is null and nullif(a ->> 'sale_price', '') is null then
      return query select 'variations'::text, 'variation_no_price'::text, true;
    end if;
    v_key := coalesce(a -> 'options', '{}'::jsonb)::text;
    if v_key = any (v_seen) then
      return query select 'variations'::text, 'variation_twice'::text, true;
    end if;
    v_seen := v_seen || v_key;
  end loop;
end $$;

/** تحذير بس: من غير وصف، وخصم فوق 70% أو فرق 1,000 بالظبط، وصورة أقل من 800 بكسل، وكلاس شحن فاضي لمنتج وزنه كبير. */
create or replace function public.shop_product_check_warn(p jsonb)
returns table(field text, word text, stops boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  f jsonb := coalesce(p -> 'fields', '{}'::jsonb);
  ar jsonb := coalesce(p -> 'ar', '{}'::jsonb);
  v_reg numeric := nullif(f ->> 'regular_price', '')::numeric;
  v_sale numeric := nullif(f ->> 'sale_price', '')::numeric;
  v_weight numeric := nullif(f ->> 'weight', '')::numeric;
  v_pic jsonb;
begin
  if btrim(coalesce(f ->> 'description', '')) = '' and btrim(coalesce(ar ->> 'description', '')) = '' then
    return query select 'description'::text, 'no_description'::text, false;
  end if;
  if v_reg is not null and v_sale is not null and v_reg > 0
     and ((v_reg - v_sale) / v_reg > 0.7 or (v_reg - v_sale) = 1000) then
    return query select 'sale_price'::text, 'discount_deep'::text, false;
  end if;
  for v_pic in select * from jsonb_array_elements(coalesce(f -> 'pictures', '[]'::jsonb)) loop
    if exists (select 1 from public.shop_media m where m.id::text = v_pic #>> '{}' and m.w is not null and m.w < 800) then
      return query select 'pictures'::text, 'picture_small'::text, false;
    end if;
  end loop;
  if v_weight is not null and v_weight >= 30 and btrim(coalesce(f ->> 'shipping_class', '')) = '' then
    return query select 'shipping_class'::text, 'shipping_class_empty'::text, false;
  end if;
end $$;

/**
 * كل مشاكل المنتج، سطر لكل واحدة: `{ field, word, stops }`. `stops: true` = يتحفظ مسودة ومايتنشرش.
 * البريف: brief-SF-025-v1.md §4.
 */
create or replace function public.shop_product_check(p jsonb, p_bundle boolean default false)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('field', x.field, 'word', x.word, 'stops', x.stops) order by x.stops desc, x.field), '[]'::jsonb)
    from (select * from public.shop_product_check_missing(p, p_bundle)
          union all select * from public.shop_product_check_variations(p)
          union all select * from public.shop_product_check_warn(p)) x
$$;

revoke execute on function public.shop_product_check_missing(jsonb, boolean) from public, anon;
revoke execute on function public.shop_product_check_variations(jsonb) from public, anon;
revoke execute on function public.shop_product_check_warn(jsonb) from public, anon;
grant execute on function public.shop_product_check_missing(jsonb, boolean) to authenticated, service_role;
grant execute on function public.shop_product_check_variations(jsonb) to authenticated, service_role;
grant execute on function public.shop_product_check_warn(jsonb) to authenticated, service_role;

comment on function public.shop_product_check(jsonb, boolean) is
  'فحص المنتج قبل النشر (SF-025 §4): قايمة {field, word, stops} — والكلام المصري لكل `word` في app/js/pages/product-words.js.';

-- ---------------------------------------------------------------- المنتج زي ما هو في الداتابيز

/**
 * المنتج المخزّن بشكل طلب الكتابة نفسه (`fields` + `ar` + `variations` + `vendor_id`)، فالفحص والقراية بيشتغلوا عليه.
 * `null` لو المنتج مش موجود. مابيقراش `raw` ولا العمولة ولا التكلفة.
 */
create or replace function public.shop_product_doc(p_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'vendor_id', p.vendor_id, 'permalink', p.permalink, 'modified', p.updated_at,
    'total_sales', coalesce(p.total_sales, 0), 'type', p.type, 'status', p.status,
    'fields', jsonb_build_object(
      'name', p.name, 'sku', p.sku, 'status', p.status, 'type', p.type,
      'regular_price', p.regular_price, 'sale_price', p.sale_price,
      'manage_stock', p.manage_stock, 'stock_quantity', p.stock_quantity, 'stock_status', p.stock_status,
      'backorders', p.backorders, 'low_stock_amount', p.low_stock_amount,
      'categories', to_jsonb(coalesce(p.category_ids, '{}'::bigint[])),
      'brands', to_jsonb(coalesce(p.brand_ids, '{}'::bigint[])),
      'weight', p.weight, 'featured', p.featured,
      'short_description', m.short_description, 'description', m.description,
      'seo_title', m.seo_title, 'seo_description', m.seo_description,
      'tags', to_jsonb(coalesce(m.tags, '{}'::text[])), 'shipping_class', m.shipping_class,
      'attributes', coalesce(m.attributes, '[]'::jsonb),
      'pictures', coalesce((select jsonb_agg(x.id::text order by x.at) from public.shop_media x
                             where x.post_id = p.id::text and x.kind = 'picture'), '[]'::jsonb)),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', x.id::text, 'src', x.url, 'name', coalesce(x.alt_en, ''))
                                          order by x.at)
                          from public.shop_media x where x.post_id = p.id::text and x.kind = 'picture'), '[]'::jsonb),
    'ar', (select jsonb_build_object('id', q.id, 'status', q.status, 'name', q.name, 'short_description', ma.short_description,
                                     'description', ma.description, 'seo_title', ma.seo_title,
                                     'seo_description', ma.seo_description)
             from public.products q left join public.sf_products ma on ma.product_id = q.id
            where q.id = coalesce(nullif(p.translation_ids ->> 'ar', '')::bigint, p.id)),
    'variations', coalesce((select jsonb_agg(jsonb_build_object(
        'id', v.variation_id, 'sku', v.sku, 'regular_price', v.regular_price, 'sale_price', v.sale_price,
        'manage_stock', v.manage_stock, 'stock_quantity', v.stock_quantity, 'stock_status', v.stock_status,
        'options', v.options) order by v.variation_id)
      from public.sf_variations v where v.product_id = p.id), '[]'::jsonb))
  from public.products p left join public.sf_products m on m.product_id = p.id
  where p.id = p_id
$$;

revoke execute on function public.shop_product_doc(bigint) from public, anon;
grant execute on function public.shop_product_doc(bigint) to authenticated, service_role;

/** «منتجات فيها مشكلة» (§4): نفس الفحص على كل المنشور، بصفحة 50، والعدد الكلي معاها. */
create or replace function public.shop_product_problems(p_page int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_off int := (greatest(coalesce(p_page, 1), 1) - 1) * 50;
  v_out jsonb;
  v_total int;
begin
  if public.has_perm('products.view') = 'N' then
    raise exception 'no permission: products.view' using errcode = '42501';
  end if;
  -- **العدد الكلي مع الصفحة** (SF-041 §4): `count(*) over ()` بيتحسب قبل الـ`limit`، فبيرجع في نفس الاستعلام
  --   من غير رحلة تانية — «صفحة 3 من 12» بقت ممكنة، ومن غيرها اللي شايف 5,000 منتج مش عارف 60 مشكلة ولا 600.
  select coalesce(jsonb_agg(x), '[]'::jsonb), max(r.total) into v_out, v_total from (
    select jsonb_build_object('id', p.id, 'name', p.name, 'checks', public.shop_product_check(public.shop_product_doc(p.id))) as x,
           count(*) over () as total
      from public.products p
     where p.status = 'publish' and p.trashed_at is null and p.lang is distinct from 'ar'
       and jsonb_array_length(public.shop_product_check(public.shop_product_doc(p.id))) > 0
     order by p.id
     limit 50 offset v_off) r;
  return jsonb_build_object('page', greatest(coalesce(p_page, 1), 1), 'total', coalesce(v_total, 0), 'rows', v_out);
end $$;

revoke execute on function public.shop_product_problems(int) from public, anon;
grant execute on function public.shop_product_problems(int) to authenticated, service_role;

-- ---------------------------------------------------------------- الكتابة (§3)

/**
 * الطلب زي ما هو ← القيم اللي بتتكتب، مرة واحدة للغتين. مفتاح `ids` فيه رقم كل لغة (جديد أو موجود).
 * الأسعار والكميات أرقام من الطلب، والصورة الرئيسية عنوانها من `shop_media` (مفيش عنوان بيتكتب بالإيد).
 */
create or replace function public.shop_product_norm(p jsonb, p_ids jsonb)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  f jsonb := coalesce(p -> 'fields', '{}'::jsonb);
  ar jsonb := coalesce(p -> 'ar', '{}'::jsonb);
  v_pics jsonb := coalesce(f -> 'pictures', '[]'::jsonb);
  v_first text;
begin
  select m.url into v_first from public.shop_media m
   where m.id::text = coalesce(v_pics ->> 0, '') and m.kind = 'picture';
  return jsonb_build_object(
    'ids', p_ids,
    'sku', nullif(btrim(coalesce(f ->> 'sku', '')), ''),
    'status', coalesce(nullif(f ->> 'status', ''), 'draft'),
    'type', case when jsonb_array_length(coalesce(p -> 'variations', '[]'::jsonb)) > 0 then 'variable' else 'simple' end,
    'regular_price', nullif(f ->> 'regular_price', '')::numeric,
    'sale_price', nullif(f ->> 'sale_price', '')::numeric,
    'price', coalesce(nullif(f ->> 'sale_price', '')::numeric, nullif(f ->> 'regular_price', '')::numeric),
    'manage_stock', coalesce((f ->> 'manage_stock')::boolean, false),
    'stock_quantity', nullif(f ->> 'stock_quantity', '')::int,
    'stock_status', coalesce(nullif(f ->> 'stock_status', ''), 'instock'),
    'backorders', coalesce(nullif(f ->> 'backorders', ''), 'no'),
    'low_stock_amount', nullif(f ->> 'low_stock_amount', '')::int,
    'categories', to_jsonb(array(select jsonb_array_elements_text(coalesce(f -> 'categories', '[]'::jsonb)))::bigint[]),
    'brands', to_jsonb(array(select jsonb_array_elements_text(coalesce(f -> 'brands', '[]'::jsonb)))::bigint[]),
    'pictures', v_pics,
    'image_url', v_first,
    'tags', to_jsonb(array(select jsonb_array_elements_text(coalesce(f -> 'tags', '[]'::jsonb)))::text[]),
    'attributes', coalesce(f -> 'attributes', '[]'::jsonb),
    'shipping_class', nullif(f ->> 'shipping_class', ''),
    'weight', nullif(f ->> 'weight', ''),
    'featured', coalesce((f ->> 'featured')::boolean, false),
    'vendor_id', nullif(coalesce(p ->> 'vendor_id', f ->> 'vendor_id'), '')::uuid,
    'en', jsonb_build_object('name', coalesce(nullif(btrim(coalesce(f ->> 'name', '')), ''), btrim(coalesce(ar ->> 'name', ''))),
      'slug', nullif(f ->> 'slug', ''), 'short_description', f -> 'short_description', 'description', f -> 'description',
      'seo_title', f -> 'seo_title', 'seo_description', f -> 'seo_description'),
    'ar', jsonb_build_object('name', coalesce(nullif(btrim(coalesce(ar ->> 'name', '')), ''), btrim(coalesce(f ->> 'name', ''))),
      'slug', nullif(ar ->> 'slug', ''), 'short_description', ar -> 'short_description', 'description', ar -> 'description',
      'seo_title', ar -> 'seo_title', 'seo_description', ar -> 'seo_description'));
end $$;

/**
 * سطر المنتج في لغة واحدة + سطره في المرآة. `true` لو فيه فرق اتكتب، و`false` لو الصف زي ما هو (مفيش كتابة ولا إشارة).
 * العنوان بيتحسب حر، ولو اتغيّر على منتج منشور القديم بيبقى 301 في `sf_redirects`.
 */
create or replace function public.shop_product_put_one(p_norm jsonb, p_lang text)
returns boolean language plpgsql set search_path = public as $$
declare
  r jsonb := p_norm -> p_lang;
  v_id bigint := (p_norm -> 'ids' ->> p_lang)::bigint;
  v_slug text := public.shop_product_slug(coalesce(nullif(r ->> 'slug', ''), 'product-' || v_id), v_id);
  v_path text := case when p_lang = 'ar' then '/ar/product/' || v_slug || '/' else '/product/' || v_slug || '/' end;
  v_tr jsonb := jsonb_build_object('en', (p_norm -> 'ids' ->> 'en')::bigint, 'ar', (p_norm -> 'ids' ->> 'ar')::bigint);
  v_name text := r ->> 'name';
  v_status text := p_norm ->> 'status';
  v_old record;
begin
  select p.name, p.sku, p.price, p.status, p.lang, p.permalink, p.translation_ids, p.type, p.regular_price, p.sale_price,
         p.stock_quantity, p.stock_status, p.manage_stock, p.backorders, p.low_stock_amount, p.category_ids, p.brand_ids,
         p.image_count, p.weight, p.featured, p.vendor_id, p.image_url into v_old
    from public.products p where p.id = v_id;
  -- كل عمود بيتكتب داخل المقارنة: صف زي ما هو = مفيش كتابة ولا إشارة (25.4)
  if found
     and row(v_old.name, v_old.sku, v_old.price, v_old.status, v_old.lang, v_old.permalink, v_old.translation_ids,
             v_old.type, v_old.regular_price, v_old.sale_price, v_old.stock_quantity, v_old.stock_status, v_old.manage_stock,
             v_old.backorders, v_old.low_stock_amount, v_old.category_ids, v_old.brand_ids, v_old.image_count, v_old.weight,
             v_old.featured, v_old.vendor_id, v_old.image_url)
         is not distinct from
         row(v_name, case when p_lang = 'en' then p_norm ->> 'sku' end, (p_norm ->> 'price')::numeric, v_status, p_lang, v_path,
             v_tr, p_norm ->> 'type', (p_norm ->> 'regular_price')::numeric, (p_norm ->> 'sale_price')::numeric,
             (p_norm ->> 'stock_quantity')::int, p_norm ->> 'stock_status', (p_norm ->> 'manage_stock')::boolean,
             p_norm ->> 'backorders', (p_norm ->> 'low_stock_amount')::int,
             (select array_agg(x::bigint) from jsonb_array_elements_text(p_norm -> 'categories') x),
             (select array_agg(x::bigint) from jsonb_array_elements_text(p_norm -> 'brands') x),
             jsonb_array_length(p_norm -> 'pictures'), p_norm ->> 'weight', (p_norm ->> 'featured')::boolean,
             (p_norm ->> 'vendor_id')::uuid, p_norm ->> 'image_url') then
    return false;
  end if;
  if v_old.permalink is not null and v_old.permalink <> v_path and v_old.status = 'publish' and v_status = 'publish' then
    insert into public.sf_redirects (path_from, path_to) values (v_old.permalink, v_path)
    on conflict (path_from) do update set path_to = excluded.path_to;
  end if;
  insert into public.products (id, sku, name, image_url, vendor_id, price, status, lang, translation_ids, type, regular_price,
      sale_price, stock_quantity, stock_status, manage_stock, backorders, low_stock_amount, category_ids, brand_ids, image_count,
      weight, featured, desc_filled, short_desc_filled, permalink, woo_modified_at, updated_at)
  values (v_id, case when p_lang = 'en' then p_norm ->> 'sku' end, v_name, p_norm ->> 'image_url', (p_norm ->> 'vendor_id')::uuid,
      (p_norm ->> 'price')::numeric, v_status, p_lang, v_tr, p_norm ->> 'type',
      (p_norm ->> 'regular_price')::numeric, (p_norm ->> 'sale_price')::numeric, (p_norm ->> 'stock_quantity')::int,
      p_norm ->> 'stock_status', (p_norm ->> 'manage_stock')::boolean, p_norm ->> 'backorders', (p_norm ->> 'low_stock_amount')::int,
      (select array_agg(x::bigint) from jsonb_array_elements_text(p_norm -> 'categories') x),
      (select array_agg(x::bigint) from jsonb_array_elements_text(p_norm -> 'brands') x),
      jsonb_array_length(p_norm -> 'pictures'), p_norm ->> 'weight', (p_norm ->> 'featured')::boolean,
      btrim(coalesce(r ->> 'description', '')) <> '', btrim(coalesce(r ->> 'short_description', '')) <> '',
      v_path, clock_timestamp(), clock_timestamp())
  on conflict (id) do update set sku = excluded.sku, name = excluded.name, image_url = excluded.image_url,
    vendor_id = excluded.vendor_id, price = excluded.price, status = excluded.status, lang = excluded.lang,
    translation_ids = excluded.translation_ids, type = excluded.type, regular_price = excluded.regular_price,
    sale_price = excluded.sale_price, stock_quantity = excluded.stock_quantity, stock_status = excluded.stock_status,
    manage_stock = excluded.manage_stock, backorders = excluded.backorders, low_stock_amount = excluded.low_stock_amount,
    category_ids = excluded.category_ids, brand_ids = excluded.brand_ids, image_count = excluded.image_count,
    weight = excluded.weight, featured = excluded.featured, desc_filled = excluded.desc_filled,
    short_desc_filled = excluded.short_desc_filled, permalink = excluded.permalink,
    woo_modified_at = excluded.woo_modified_at, updated_at = excluded.updated_at;
  insert into public.sf_products (product_id, short_description, description, seo_title, seo_description, chosen_categories,
      tags, shipping_class, attributes, default_attributes, catalog_visibility, sold_individually, woo_modified_at, updated_at)
  values (v_id, nullif(r ->> 'short_description', ''), nullif(r ->> 'description', ''), nullif(r ->> 'seo_title', ''),
      nullif(r ->> 'seo_description', ''),
      (select coalesce(array_agg(x::bigint), '{}'::bigint[]) from jsonb_array_elements_text(p_norm -> 'categories') x),
      (select coalesce(array_agg(x), '{}'::text[]) from jsonb_array_elements_text(p_norm -> 'tags') x),
      p_norm ->> 'shipping_class', p_norm -> 'attributes', coalesce((select jsonb_object_agg(a ->> 'key', a -> 'terms' ->> 0)
        from jsonb_array_elements(p_norm -> 'attributes') a where a ->> 'key' is not null), '{}'::jsonb),
      'visible', false, clock_timestamp(), clock_timestamp())
  on conflict (product_id) do update set short_description = excluded.short_description, description = excluded.description,
    seo_title = excluded.seo_title, seo_description = excluded.seo_description, chosen_categories = excluded.chosen_categories,
    tags = excluded.tags, shipping_class = excluded.shipping_class, attributes = excluded.attributes,
    default_attributes = excluded.default_attributes, woo_modified_at = excluded.woo_modified_at, updated_at = excluded.updated_at;
  return true;
end $$;

/**
 * التركيبات: بتتلاقى بشكلها (`options`) تحت المنتج، والجديد بياخد رقم من الكتالوج، واللي اتشال بيتشال.
 * الأرقام لكل لغة برقمها — كل لغة منتج في السيستم منتج برقمه وتركيبته، زي ما المرآة متعوّدة.
 * `@returns` عدد صفوف التركيبات اللي فضلت.
 */
create or replace function public.shop_product_put_variations(p jsonb, p_norm jsonb)
returns int language plpgsql set search_path = public as $$
declare
  v_keep bigint[] := '{}';
  v_one jsonb;
  v_opts jsonb;
  v_vid bigint;
  v_parent bigint;
begin
  for v_parent in select unnest(array[(p_norm -> 'ids' ->> 'en')::bigint, (p_norm -> 'ids' ->> 'ar')::bigint]) loop
    for v_one in select * from jsonb_array_elements(coalesce(p -> 'variations', '[]'::jsonb)) loop
      v_opts := coalesce(v_one -> 'options', '{}'::jsonb);
      select v.variation_id into v_vid from public.sf_variations v
       where v.product_id = v_parent and v.options = v_opts limit 1;
      if v_vid is null then v_vid := public.shop_catalog_no(); end if;
      insert into public.sf_variations (variation_id, product_id, sku, regular_price, sale_price, price, manage_stock,
          stock_quantity, stock_status, options, woo_modified_at, updated_at)
      values (v_vid, v_parent, nullif(v_one ->> 'sku', ''), nullif(v_one ->> 'regular_price', '')::numeric,
          nullif(v_one ->> 'sale_price', '')::numeric,
          coalesce(nullif(v_one ->> 'sale_price', '')::numeric, nullif(v_one ->> 'regular_price', '')::numeric),
          coalesce((v_one ->> 'manage_stock')::boolean, false), nullif(v_one ->> 'stock_quantity', '')::int,
          coalesce(nullif(v_one ->> 'stock_status', ''), 'instock'), v_opts, clock_timestamp(), clock_timestamp())
      on conflict (variation_id) do update set sku = excluded.sku, regular_price = excluded.regular_price,
        sale_price = excluded.sale_price, price = excluded.price, manage_stock = excluded.manage_stock,
        stock_quantity = excluded.stock_quantity, stock_status = excluded.stock_status, options = excluded.options,
        woo_modified_at = excluded.woo_modified_at, updated_at = excluded.updated_at;
      v_keep := v_keep || v_vid;
    end loop;
  end loop;
  delete from public.sf_variations v
   where v.product_id in ((p_norm -> 'ids' ->> 'en')::bigint, (p_norm -> 'ids' ->> 'ar')::bigint)
     and not (v.variation_id = any (v_keep));
  return coalesce(array_length(v_keep, 1), 0);
end $$;

/**
 * كتابة منتج واحد في transaction واحدة: الصلاحية، ونفس الـ SKU = نفس المنتج، وحد تاني عدّله (`stale`)،
 * وبعدين الصفين والمرآة والتركيبات والتاريخ. `p_seen` = آخر `updated_at` الشاشة شافته.
 * @returns {{ ok: boolean, id?: bigint, ar_id?: bigint, wrote?: boolean, status?: string, error?: string }}
 */
create or replace function public.shop_product_write(p jsonb, p_seen timestamptz default null, p_bundle jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := nullif(p ->> 'id', '')::bigint;
  v_sku text := nullif(btrim(coalesce(p -> 'fields' ->> 'sku', '')), '');
  v_en bigint;
  v_ar bigint;
  v_norm jsonb;
  v_changed boolean := false;
  v_stamp timestamptz;
  v_ver int;
  v_piece jsonb;
  v_missing jsonb := '[]'::jsonb;
begin
  -- **الطقم بيتحقّق منه هنا، والسيرفر هو اللي بيعرف إنه طقم** (SF-041 §5): الشكل، وكل قطعة موجودة ومنشورة.
  --   الإعفاء من السعر والصورة والمبتكر بيتفتح بالحجة دي بس، وبعد التحقق.
  if p_bundle is not null then
    if not public.sf_bundle_ok(p_bundle) then
      return jsonb_build_object('ok', false, 'error', 'bad_bundle');
    end if;
    for v_piece in select * from jsonb_array_elements(p_bundle -> 'pieces') loop
      if not exists (
        select 1 from public.products pr
         where pr.id = (v_piece ->> 'product')::bigint and pr.trashed_at is null and pr.status = 'publish'
      ) then
        v_missing := v_missing || to_jsonb((v_piece ->> 'product')::bigint);
      end if;
    end loop;
    if jsonb_array_length(v_missing) > 0 then
      return jsonb_build_object('ok', false, 'error', 'piece_missing', 'products', v_missing);
    end if;
  end if;
  if v_sku is not null then perform pg_advisory_xact_lock(hashtext('shop_product:' || v_sku)); end if;
  if v_id is null and v_sku is not null then
    select p2.id into v_id from public.products p2
     where p2.sku = v_sku and p2.trashed_at is null and p2.lang is distinct from 'ar'
     order by p2.id limit 1;
  end if;
  if v_id is null then
    if public.has_perm('products.add') <> 'F' then
      raise exception 'no permission: products.add' using errcode = '42501';
    end if;
  elsif public.has_perm('products.edit') <> 'F' then
    raise exception 'no permission: products.edit' using errcode = '42501';
  end if;
  if v_id is not null and p_seen is not null then
    select p2.updated_at into v_stamp from public.products p2 where p2.id = v_id;
    if v_stamp is not null and v_stamp <> p_seen then
      return jsonb_build_object('ok', false, 'error', 'stale', 'id', v_id);
    end if;
  end if;
  if v_id is null then
    v_en := public.shop_catalog_no();
    v_ar := public.shop_catalog_no();
  else
    select p2.id, nullif(p2.translation_ids ->> 'ar', '')::bigint into v_en, v_ar from public.products p2 where p2.id = v_id;
    v_ar := coalesce(v_ar, public.shop_catalog_no());
  end if;
  p := jsonb_set(p, '{id}', to_jsonb(v_en), true);
  v_norm := public.shop_product_norm(p, jsonb_build_object('en', v_en, 'ar', v_ar));
  if exists (select 1 from jsonb_array_elements(public.shop_product_check(p, p_bundle is not null)) c where (c ->> 'stops')::boolean) then
    v_norm := jsonb_set(v_norm, '{status}', '"draft"');
  end if;
  v_changed := public.shop_product_put_one(v_norm, 'en');
  v_changed := public.shop_product_put_one(v_norm, 'ar') or v_changed;
  perform public.shop_product_put_variations(p, v_norm);
  if v_changed then
    v_ver := coalesce((select max(h.version) + 1 from public.shop_history h where h.kind = 'product' and h.key = v_en::text), 1);
    insert into public.shop_history (kind, key, version, live, by_who, why)
    values ('product', v_en::text, v_ver, p - 'raw', coalesce(auth.uid()::text, 'system'), nullif(p ->> 'why', ''));
    delete from public.shop_history h where h.kind = 'product' and h.key = v_en::text
       and h.version <= v_ver - 10;
  end if;
  -- القطع والخصم على المرآة — السيرفر كتبهم هنا، والشاشة مابتبعتهمش
  if p_bundle is not null then
    update public.sf_products s set bundle = p_bundle where s.product_id = v_en;
  end if;
  return jsonb_build_object('ok', true, 'id', v_en, 'ar_id', v_ar, 'wrote', v_changed, 'status', v_norm ->> 'status');
end $$;

comment on function public.shop_product_write(jsonb, timestamptz, jsonb) is
  'كتابة منتج في السيستم (SF-025 §3): الصلاحية، ونفس الـ SKU = نفس المنتج، و`stale`، والصفين والمرآة والتركيبات والتاريخ.';

revoke execute on function public.shop_product_write(jsonb, timestamptz, jsonb) from public, anon;
grant execute on function public.shop_product_write(jsonb, timestamptz, jsonb) to authenticated, service_role;

/** الرجوع لنسخة قديمة: النسخة بترجع منتج، والفحص بيشتغل عليها تاني. `products.edit = F`. */
create or replace function public.shop_product_version_back(p_history bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  h public.shop_history;
begin
  select * into h from public.shop_history where id = p_history and kind = 'product';
  if not found then raise exception 'no such history: %', p_history using errcode = '22023'; end if;
  if public.has_perm('products.edit') <> 'F' then
    raise exception 'no permission: products.edit' using errcode = '42501';
  end if;
  return public.shop_product_write(h.live, null);
end $$;

revoke execute on function public.shop_product_version_back(bigint) from public, anon;
grant execute on function public.shop_product_version_back(bigint) to authenticated, service_role;

-- ---------------------------------------------------------------- السلة والرجوع والمبتكر والنسخة

/** السلة (25.9): مفيش مسح نهائي من الشاشة — الحالة `trash` والوقت، والمنتج بيخرج من الموقع زي ما ووكومرس بيعمل. 100 في المرة. */
create or replace function public.shop_product_trash(p_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ids bigint[] := (select array_agg(distinct x) from unnest(coalesce(p_ids, '{}'::bigint[])) x where x > 0);
  v_done bigint[];
begin
  if public.has_perm('products.trash') <> 'F' then
    raise exception 'no permission: products.trash' using errcode = '42501';
  end if;
  if v_ids is null or array_length(v_ids, 1) > 100 then
    raise exception 'at most 100 products at once' using errcode = '22023';
  end if;
  with hit as (
    update public.products p set status = 'trash', trashed_at = clock_timestamp(), updated_at = clock_timestamp()
     where p.id = any (v_ids) and p.trashed_at is null
     returning p.id)
  select array_agg(id) into v_done from hit;
  return jsonb_build_object('ok', true, 'trashed', coalesce(array_length(v_done, 1), 0), 'ids', to_jsonb(coalesce(v_done, '{}'::bigint[])));
end $$;

/** الرجوع من السلة: الحالة `draft` — مش `publish`: النشر قرار تاني. */
create or replace function public.shop_product_restore(p_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ids bigint[] := (select array_agg(distinct x) from unnest(coalesce(p_ids, '{}'::bigint[])) x where x > 0);
  v_done bigint[];
begin
  if public.has_perm('products.trash') <> 'F' then
    raise exception 'no permission: products.trash' using errcode = '42501';
  end if;
  if v_ids is null or array_length(v_ids, 1) > 100 then
    raise exception 'at most 100 products at once' using errcode = '22023';
  end if;
  with hit as (
    update public.products p set status = 'draft', trashed_at = null, updated_at = clock_timestamp()
     where p.id = any (v_ids) and p.trashed_at is not null
     returning p.id)
  select array_agg(id) into v_done from hit;
  return jsonb_build_object('ok', true, 'restored', coalesce(array_length(v_done, 1), 0), 'ids', to_jsonb(coalesce(v_done, '{}'::bigint[])));
end $$;

/** «نقل لمبتكر تاني» (25.4): `products.bulk` بس، والمنتج اللي له مبتكر تاني مابيتغيّرش بالرفع. */
create or replace function public.shop_product_vendor(p_ids bigint[], p_vendor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ids bigint[] := (select array_agg(distinct x) from unnest(coalesce(p_ids, '{}'::bigint[])) x where x > 0);
  v_done bigint[];
begin
  if public.has_perm('products.bulk') <> 'F' then
    raise exception 'no permission: products.bulk' using errcode = '42501';
  end if;
  if v_ids is null or p_vendor is null then
    raise exception 'bad_request' using errcode = '22023';
  end if;
  with hit as (
    update public.products p set vendor_id = p_vendor, updated_at = clock_timestamp()
     where p.id = any (v_ids)
     returning p.id)
  select array_agg(id) into v_done from hit;
  return jsonb_build_object('ok', true, 'moved', coalesce(array_length(v_done, 1), 0), 'ids', to_jsonb(coalesce(v_done, '{}'::bigint[])));
end $$;

revoke execute on function public.shop_product_trash(bigint[]) from public, anon;
revoke execute on function public.shop_product_restore(bigint[]) from public, anon;
revoke execute on function public.shop_product_vendor(bigint[], uuid) from public, anon;
grant execute on function public.shop_product_trash(bigint[]) to authenticated, service_role;
grant execute on function public.shop_product_restore(bigint[]) to authenticated, service_role;
grant execute on function public.shop_product_vendor(bigint[], uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- نسخة جديدة، وصور المنتج

/**
 * «تكرار كمنتج جديد» (T2، و25.4): نسخة **مسودة** من المنتج بنفس البيانات والصور والتركيبات، بـ SKU جديد ورقم جديد
 * ولينك جديد. مفيش عمولة ولا تكلفة بتتنقل: النسخة بتتكتب من `shop_product_doc` اللي مابيقراش غير اللي بيبان.
 */
create or replace function public.shop_product_duplicate(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_doc jsonb;
  v_new jsonb;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  v_doc := public.shop_product_doc(p_id);
  if v_doc is null then raise exception 'no such product: %', p_id using errcode = '22023'; end if;
  v_doc := v_doc - 'id';
  v_doc := jsonb_set(v_doc, '{fields,status}', '"draft"');
  v_doc := jsonb_set(v_doc, '{fields,name}', to_jsonb((v_doc #>> '{fields,name}') || ' (نسخة)'));
  v_doc := jsonb_set(v_doc, '{fields,slug}', to_jsonb((v_doc #>> '{fields,name}')));
  v_doc := jsonb_set(v_doc, '{fields,sku}', to_jsonb(coalesce(v_doc #>> '{fields,sku}', '') || '-copy'));
  v_doc := jsonb_set(v_doc, '{ar,name}', to_jsonb(coalesce(v_doc #>> '{ar,name}', '') || ' (نسخة)'));
  v_new := public.shop_product_write(v_doc, null);
  return v_new;
end $$;

/** صور المنتج: بتتضاف بترتيبها (رقم `shop_media`)، وأول صورة في الطلب هي الرئيسية. `products.edit = F`. */
create or replace function public.shop_product_pictures_add(p_id bigint, p_pictures uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[] := coalesce(p_pictures, '{}'::uuid[]);
  v_ok uuid[];
  v_main text;
begin
  if public.has_perm('products.edit') <> 'F' then
    raise exception 'no permission: products.edit' using errcode = '42501';
  end if;
  if p_id is null or array_length(v_ids, 1) is null or array_length(v_ids, 1) > 30 then
    raise exception 'bad_request' using errcode = '22023';
  end if;
  with hit as (
    update public.shop_media m set post_id = p_id::text
     where m.id = any (v_ids) and m.kind = 'picture'
     returning m.id)
  select array_agg(id) into v_ok from hit;
  select m.url into v_main from public.shop_media m where m.id = v_ids[1];
  update public.products p set image_url = coalesce(v_main, p.image_url),
      image_count = (select count(*) from public.shop_media m where m.post_id = p.id::text and m.kind = 'picture'),
      updated_at = clock_timestamp()
   where p.id = p_id;
  return jsonb_build_object('ok', true, 'added', coalesce(array_length(v_ok, 1), 0));
end $$;

/** صور منتجات بأرقامها — للتقارير وللشاشة، من غير أي عنوان من برّه. `products.view <> N`. */
create or replace function public.shop_product_photos(p_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.has_perm('products.view') = 'N' then
    raise exception 'no permission: products.view' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.post_id::bigint, 'src', m.url, 'w', m.w, 'h', m.h) order by m.at)
                     from public.shop_media m
                    where m.kind = 'picture' and m.post_id ~ '^[0-9]+$' and m.post_id::bigint = any (coalesce(p_ids, '{}'::bigint[]))),
                  '[]'::jsonb);
end $$;

revoke execute on function public.shop_product_duplicate(bigint) from public, anon;
revoke execute on function public.shop_product_pictures_add(bigint, uuid[]) from public, anon;
revoke execute on function public.shop_product_photos(bigint[]) from public, anon;
grant execute on function public.shop_product_duplicate(bigint) to authenticated, service_role;
grant execute on function public.shop_product_pictures_add(bigint, uuid[]) to authenticated, service_role;
grant execute on function public.shop_product_photos(bigint[]) to authenticated, service_role;
