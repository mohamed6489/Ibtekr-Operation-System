-- 0491 · SF-031 · v1 · 2 يناير 2027
-- **الرقم 0491 مش `0418` اللي في بريف SF-031:** الحزمة دي بتعيد تعريف/بتلمس `shop_product_write` (اللي بقت في
--   `0488`)، و`0418` بيتطبّق **قبل** 0488، فنسخة 0488 هي اللي بتفوز وأي تعديل في 0418 بيتمسح بصمت. نفس السبب اللي
--   خلّى SF-041 تاخد `0490` مش `0412` (شوف رأس 0490). القاعدة واحدة: رقم مابيتعادش، والترتيب بيمشي بالرقم.
-- **اقرا:** بريف SF-031 §3–§5 · 0450 (`sf_products.attributes`) · 0451 (`sf_list` بيقرا `{slug, values}`) ·
--   `_shared/catalog-product.js` (`cleanProduct` بيثبّت `{key, terms}`) · 0488 (`shop_product_write`) · 0489 (`shop_terms`).
--
-- **العيب اللي الملف ده بيقفله (اتكشف بحماية 31.1 قبل أي كود):** الشاشة بتكتب الخصايص بشكل
--   `[{key:'pa_style', terms:[9201]}]`، و`shop_product_write` بتخزّنه زي ما هو في `sf_products.attributes`،
--   و`sf_list` بتقرا نفس الخانة بشكل تاني خالص `[{slug:'pa_style', values:['Rustic']}]`. النتيجة: **كل منتج
--   بيتكتب من الاستوديو أو اللوحة مش بيبان في ولا فلتر خصيصة** — لون ولا مقاس ولا خامة ولا ستايل. اتحقق على
--   نفس المنتج ونفس الكلمة: شكل الشاشة ← مجموعة فاضية، شكل الموقع ← الكلمة ظاهرة بعددها.
--   التصليح هنا **مرة واحدة للفئة كلها**: trigger بيحوّل الشكل عند الكتابة، وbackfill بيصلّح الصفوف القديمة.

-- ---------------------------------------------------------------- 1. شكل واحد للخصايص

/**
 * خصايص المنتج بالشكل اللي الموقع بيقرا منه: `[{slug, name, values: [أسماء]}]`.
 *  · عنصر فيه `slug` و`values` (شكل الموقع) → بيمشي زي ما هو، ومفيش أي تغيير.
 *  · عنصر فيه `key` و`terms` (شكل الشاشة) → بينضاف له `slug` = key، و`values` = أسماء الكلمات بلغة الصف
 *    (ولو الكلمة مش في اللغة دي، بياخد نظيرها — زي ما المرآة متعوّدة)، و`name` = اسم المجموعة من
 *    `sf_site.data.facets` وإلا الـkey نفسه.
 *  · عنصر فيه الاتنين مع بعض → **بيتحفظ الشكلين** (مفيش اختيار): بيتزاد عليه الناقص بس.
 *  · الدالة idempotent: تشغيلها على ناتجها مابيغيّرش حاجة، ومابتلمسش عنصر شكله سليم.
 * @returns jsonb القايمة بعد التحويل (نفس الترتيب ونفس العدد).
 */
create or replace function public.shop_attrs_site(p_attrs jsonb, p_lang text default 'en')
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(
           case
             when not (elem ? 'key') or coalesce(jsonb_typeof(elem -> 'terms'), '') <> 'array' then elem
             else (
               with want as (
                 select t.ord, t.id
                   from jsonb_array_elements_text(elem -> 'terms') with ordinality t(id, ord)
                  where t.id ~ '^[0-9]{1,18}$'
               ), named as (
                 select w.ord,
                        coalesce(
                          (select s.name from public.sf_terms s
                            where s.taxonomy = (elem ->> 'key') and s.term_id = w.id::bigint and s.lang = lang.v limit 1),
                          (select s.name from public.sf_terms s
                            where s.taxonomy = (elem ->> 'key') and s.term_id = w.id::bigint
                            order by case when s.lang = lang.v then 0 else 1 end, s.lang limit 1)
                        ) as name
                   from want w, (select case when p_lang = 'ar' then 'ar' else 'en' end as v) lang
               )
               select elem || jsonb_build_object(
                 'slug', coalesce(elem ->> 'slug', elem ->> 'key'),
                 'name', coalesce(elem ->> 'name',
                   (select fac.one ->> 'label' from public.sf_site s, jsonb_array_elements(coalesce(s.data -> 'facets', '[]'::jsonb)) fac(one)
                     where s.lang = case when p_lang = 'ar' then 'ar' else 'en' end
                       and (fac.one ->> 'taxonomy') = (elem ->> 'key') limit 1),
                   elem ->> 'key'),
                 'values', coalesce(elem -> 'values',
                   (select coalesce(jsonb_agg(n.name order by n.ord) filter (where n.name is not null), '[]'::jsonb)
                      from named n))
               )
             )
           end order by e.ord) , '[]'::jsonb)
    from jsonb_array_elements(case when jsonb_typeof(p_attrs) = 'array' then p_attrs else '[]'::jsonb end) with ordinality e(elem, ord);
$$;
comment on function public.shop_attrs_site(jsonb, text) is
  'خصايص المنتج بشكل الموقع ({slug, name, values}) من شكل الشاشة ({key, terms}) — idempotent، وبيحفظ الشكلين لو الاتنين موجودين.';
revoke execute on function public.shop_attrs_site(jsonb, text) from public, anon, authenticated;
grant execute on function public.shop_attrs_site(jsonb, text) to service_role;

/** هل القايمة فيها عنصر محتاج تحويل؟ الفحص ده بيخلّي الـtrigger يخرج بسرعة على الصفوف السليمة. */
create or replace function public.shop_attrs_need_site(p_attrs jsonb)
returns boolean language sql immutable set search_path = public as $$
  select exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p_attrs) = 'array' then p_attrs else '[]'::jsonb end) e(elem)
     where (e.elem ? 'key') and jsonb_typeof(e.elem -> 'terms') = 'array'
       and (not (e.elem ? 'slug') or not (e.elem ? 'values')));
$$;
revoke execute on function public.shop_attrs_need_site(jsonb) from public, anon, authenticated;
grant execute on function public.shop_attrs_need_site(jsonb) to service_role;

-- ---------------------------------------------------------------- 2. الشكل بيتظبط عند الكتابة

/**
 * الـtrigger: أي كتابة على `sf_products` بتخلي الخصايص بشكل الموقع. مابيكتبش في `sf_products` نفسه، فمفيش
 * recursion، وبيرجع بسرعة لو مفيش عنصر محتاج تحويل (المزامنة بتكتب شكل الموقع أصلًا).
 * لغة الصف بتتقرا من `products.lang` بتاع المنتج — مش من اللغة اللي الكاتب شايفها.
 */
create or replace function public.sf_products_attrs_site() returns trigger
language plpgsql set search_path = public as $$
declare
  v_lang text;
begin
  if not public.shop_attrs_need_site(new.attributes) then
    return new;
  end if;
  select case when p.lang = 'ar' then 'ar' else 'en' end into v_lang from public.products p where p.id = new.product_id;
  new.attributes := public.shop_attrs_site(new.attributes, coalesce(v_lang, 'en'));
  return new;
end $$;
revoke execute on function public.sf_products_attrs_site() from public, anon, authenticated;

drop trigger if exists sf_products_attrs_site on public.sf_products;
create trigger sf_products_attrs_site before insert or update of attributes on public.sf_products
for each row execute function public.sf_products_attrs_site();

-- ---------------------------------------------------------------- 3. الصفوف اللي اتكتبت قبل كده

/**
 * مرة واحدة: بيمشي على الصفوف اللي خصايصها لسه بشكل الشاشة ويحوّلها. بيرجّع الأعداد عشان الحارس يتحقق
 * منها (كام صف اتحوّل، وكام كان سليم واتساب زي ما هو)، ومابيلمسش اللي شكله سليم.
 * @returns {{ converted: int, untouched: int }}
 */
create or replace function public.shop_attrs_backfill()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_converted int := 0;
  v_untouched int := 0;
  v_row record;
begin
  for v_row in
    select m.product_id, m.attributes, coalesce(case when p.lang = 'ar' then 'ar' else 'en' end, 'en') as lang
      from public.sf_products m left join public.products p on p.id = m.product_id
     where public.shop_attrs_need_site(m.attributes)
  loop
    update public.sf_products set attributes = public.shop_attrs_site(v_row.attributes, v_row.lang),
        updated_at = clock_timestamp()
     where product_id = v_row.product_id;
    v_converted := v_converted + 1;
  end loop;
  select count(*) into v_untouched from public.sf_products m where not public.shop_attrs_need_site(m.attributes);
  return jsonb_build_object('converted', v_converted, 'untouched', v_untouched);
end $$;
revoke execute on function public.shop_attrs_backfill() from public, anon, authenticated;
grant execute on function public.shop_attrs_backfill() to service_role;

-- ---------------------------------------------------------------- 4. التشغيل والرجوع (بريف SF-031 §4)

/**
 * تشغيلة تغيير ستايلات: بتتكتب **قبل** أول تغيير، وفيها لكل منتج قيمته الأصلية زي ما كانت
 * (`[{ sku, before: {en, ar}, after: {en, ar} }]` — `before` فاضية أو كلمة برّه القايمة زي ما هي).
 * `undone_at` بيتكتب لما الرجوع يخلص. الصف بيفضل للأبد: اللي بيتغيّر بيبان في `shop_style_run_done`.
 */
create table if not exists public.shop_style_runs (
  id bigint generated always as identity primary key,
  by_member uuid,
  at timestamptz not null default now(),
  rows jsonb not null check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) <= 5000),
  undone_at timestamptz
);
comment on table public.shop_style_runs is
  'تشغيلة تغيير ستايلات (SF-031 §4): الصف بيتكتب قبل أول تغيير، و`before` فيها القيم الأصلية للمنتج ونظيره، والرجوع بيقراها من هنا مش من الصفحة.';
alter table public.shop_style_runs enable row level security;
revoke all on public.shop_style_runs from anon, authenticated;
grant all on public.shop_style_runs to service_role;

/**
 * بداية تشغيلة: بيتأكد من الصلاحية (`products.bulk`)، ومن إن كل سطر فيه `sku` و`before` و`after`،
 * وبيرجّع رقمها. **الكتابة على المنتجات مش بتحصل هنا** — الشاشة بتفتح التشغيلة الأول، وبعدها بتنادي `products_batch`.
 * @returns bigint رقم التشغيلة
 */
create or replace function public.shop_style_run_open(p_rows jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_one jsonb;
begin
  if public.has_perm('products.bulk') <> 'F' then
    raise exception 'no permission: products.bulk' using errcode = '42501';
  end if;
  -- الفحص على مرحلتين: `jsonb_typeof(null)` بترجع NULL، و`NULL <> 'array'` هي NULL — فالشرط بيسقط،
  -- و`jsonb_array_length` على مش-قايمة بترمي. (نفس فصيلة 31.5ب.)
  if coalesce(jsonb_typeof(p_rows), '') <> 'array' then
    raise exception 'shop_style_runs: bad rows' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 5000 then
    raise exception 'shop_style_runs: bad rows' using errcode = '22023';
  end if;
  for v_one in select * from jsonb_array_elements(p_rows) loop
    -- coalesce حول jsonb_typeof: الخانة الغايبة بترجع NULL، وNULL <> 'object' هي NULL — والشرط بيسقط
    -- بصمت (اتكشف بحارس 31.5ب)
    if jsonb_typeof(v_one) is distinct from 'object' or coalesce(btrim(v_one ->> 'sku'), '') = ''
       or coalesce(jsonb_typeof(v_one -> 'before'), '') <> 'object'
       or coalesce(jsonb_typeof(v_one -> 'after'), '') <> 'object' then
      raise exception 'shop_style_runs: a row needs sku, before and after' using errcode = '22023';
    end if;
  end loop;
  insert into public.shop_style_runs (by_member, rows) values (auth.uid(), p_rows) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.shop_style_run_open(jsonb) from public, anon;
grant execute on function public.shop_style_run_open(jsonb) to authenticated, service_role;

/** تشغيلة برقمها — الصفحة بتقرا منها، والرجوع بياخد القيم منها. */
create or replace function public.shop_style_run_of(p_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'at', r.at, 'undone_at', r.undone_at, 'rows', r.rows)
    from public.shop_style_runs r where r.id = p_id;
$$;
revoke execute on function public.shop_style_run_of(bigint) from public, anon;
grant execute on function public.shop_style_run_of(bigint) to authenticated, service_role;

/**
 * قفل التشغيلة: `p_undone` = true لما الرجوع يخلص. بترجّع عدد الصفوف اللي اتقفلت (0 أو 1)،
 * ومابتفشلش لو اتقفلت قبل كده — الرجوع مرتين مش بيغيّر حاجة.
 */
create or replace function public.shop_style_run_done(p_id bigint, p_undone boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  if public.has_perm('products.bulk') <> 'F' then
    raise exception 'no permission: products.bulk' using errcode = '42501';
  end if;
  update public.shop_style_runs set undone_at = case when p_undone then coalesce(undone_at, now()) else undone_at end
   where id = p_id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function public.shop_style_run_done(bigint, boolean) from public, anon;
grant execute on function public.shop_style_run_done(bigint, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- 5. الأسماء ← أرقام الكلمات

/**
 * أسماء الستايلات كما كتبها العضو أو الشيت ← أرقام كلمات `pa_style` في الموقع، بلغة المنتج.
 * الاسم اللي الموقع مش عارفه بيرجع في `unknown` ومش بيتخترع، واللي فوق التلاتة بيرجع في `over`.
 * @returns {{ terms: bigint[], unknown: text[], over: boolean }}
 */
create or replace function public.shop_style_terms(p_names jsonb, p_lang text default 'en')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_lang text := case when p_lang = 'ar' then 'ar' else 'en' end;
  v_name text;
  v_key text;
  v_id bigint;
  v_terms bigint[] := '{}';
  v_unknown text[] := '{}';
  v_names text[] := '{}';
begin
  for v_name in select btrim(x) from jsonb_array_elements_text(case when jsonb_typeof(p_names) = 'array' then p_names else '[]'::jsonb end) x where btrim(x) <> '' loop
    if not (v_name = any (v_names)) then v_names := v_names || v_name; end if;
  end loop;
  for v_name in select unnest(v_names) loop
    v_key := lower(regexp_replace(v_name, '[^[:alnum:]]', '', 'g'));
    select t.term_id into v_id from public.sf_terms t
     where t.taxonomy = 'pa_style' and t.lang = v_lang
       and lower(regexp_replace(t.name, '[^[:alnum:]]', '', 'g')) = v_key
     limit 1;
    if v_id is null then
      select t.term_id into v_id from public.sf_terms t
       where t.taxonomy = 'pa_style'
         and lower(regexp_replace(t.name, '[^[:alnum:]]', '', 'g')) = v_key
       order by case when t.lang = v_lang then 0 else 1 end, t.lang limit 1;
    end if;
    if v_id is null then v_unknown := v_unknown || v_name;
    elsif not (v_id = any (v_terms)) then v_terms := v_terms || v_id;
    end if;
  end loop;
  return jsonb_build_object('terms', to_jsonb(v_terms), 'unknown', to_jsonb(v_unknown),
    'over', coalesce(array_length(v_terms, 1), 0) > 3 or coalesce(array_length(v_names, 1), 0) > 3);
end $$;
revoke execute on function public.shop_style_terms(jsonb, text) from public, anon;
grant execute on function public.shop_style_terms(jsonb, text) to authenticated, service_role;

-- ---------------------------------------------------------------- 7. الرجوع بيكتب الأسماء زي ما كانت

/**
 * الرجوع بيكتب **الأسماء** اللي كانت في التشغيلة، مش أرقام كلمات: القيمة القديمة ممكن تكون فاضية أو كلمة
 * الموقع مابقاش عارفها («Vintage»)، فمسار `shop_product_write` (اللي بياخد `key` + `terms`) مش بيمشي عليها.
 * الدالة دي بتكتب الخصيصة بشكل الموقع مباشرة، والصلاحية `products.bulk` بتتحرس هنا كمان.
 * @returns عدد الصفوف اللي اتغيّرت (0 أو 1)
 */
create or replace function public.shop_style_write(p_sku text, p_names jsonb, p_names_ar jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_twin bigint;
  v_attrs jsonb;
  v_values jsonb;
  v_count integer := 0;
begin
  if public.has_perm('products.bulk') <> 'F' then
    raise exception 'no permission: products.bulk' using errcode = '42501';
  end if;
  -- المنتج الإنجليزي برقم الـSKU، وتوأمه العربي برقمه (التوأم مابيبقاش له SKU — الكتابة بتحط الـSKU للإنجليزي بس)
  select p.id, coalesce(nullif(p.translation_ids ->> 'ar', '')::bigint, null) into v_id, v_twin
    from public.products p
   where p.sku = p_sku and p.trashed_at is null and coalesce(p.lang, 'en') = 'en'
   order by p.id limit 1;
  if v_id is null then
    return jsonb_build_object('rows', 0, 'twin', 'none');
  end if;
  v_values := coalesce((select jsonb_agg(btrim(x)) from jsonb_array_elements_text(
                 case when jsonb_typeof(p_names) = 'array' then p_names else '[]'::jsonb end) x where btrim(x) <> ''), '[]'::jsonb);
  select coalesce(jsonb_agg(case when e.elem ->> 'slug' = 'pa_style' or e.elem ->> 'key' = 'pa_style'
             then jsonb_build_object('slug', 'pa_style', 'name', coalesce(e.elem ->> 'name', 'Style'),
                                     'values', v_values, 'variation', coalesce((e.elem ->> 'variation')::boolean, false))
             else e.elem end order by e.ord), '[]'::jsonb) into v_attrs
    from jsonb_array_elements(coalesce((select m.attributes from public.sf_products m where m.product_id = v_id), '[]'::jsonb)) with ordinality e(elem, ord);
  if not exists (select 1 from jsonb_array_elements(v_attrs) e(elem) where e.elem ->> 'slug' = 'pa_style') then
    v_attrs := v_attrs || jsonb_build_array(jsonb_build_object('slug', 'pa_style', 'name', 'Style', 'values', v_values, 'variation', false));
  end if;
  update public.sf_products set attributes = v_attrs, updated_at = clock_timestamp() where product_id = v_id;
  get diagnostics v_count = row_count;
  -- والتوأم العربي بيترجع معاه: الرجوع النصّ نصّ أسوأ من مفيش رجوع (الإنجليزي يرجع والعربي يفضل على الجديد)
  -- والتوأم: لو الصف طالب قيم عربية ومفيش توأم، ده **مش** نجاح — بيتقال للنداء عشان السطر يفشل،
  -- مش يرجع 1 وهو رجّع نصّ نصّ (اتكشف بسؤال على الدالة نفسها)
  if v_twin is null or v_twin = v_id then
    if coalesce(array_length(array(select 1 from jsonb_array_elements_text(
         case when jsonb_typeof(p_names_ar) = 'array' then p_names_ar else '[]'::jsonb end) x where btrim(x) <> ''), 1), 0) > 0 then
      return jsonb_build_object('rows', v_count, 'twin', 'missing');
    end if;
    return jsonb_build_object('rows', v_count, 'twin', 'none');
  end if;
  v_count := v_count + public.shop_style_write_one(v_twin,
    coalesce((select jsonb_agg(btrim(x)) from jsonb_array_elements_text(
      case when jsonb_typeof(p_names_ar) = 'array' then p_names_ar else '[]'::jsonb end) x where btrim(x) <> ''), '[]'::jsonb));
  return jsonb_build_object('rows', v_count, 'twin', 'written');
end $$;
revoke execute on function public.shop_style_write(text, jsonb, jsonb) from public, anon;
grant execute on function public.shop_style_write(text, jsonb, jsonb) to authenticated, service_role;

/** كتابة ستايل صف واحد بأسماء صريحة (بشكل الموقع) — بتستعملها `shop_style_write` للمنتج وتوأمه. */
create or replace function public.shop_style_write_one(p_id bigint, p_values jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_attrs jsonb;
  v_count integer := 0;
begin
  select coalesce(jsonb_agg(case when e.elem ->> 'slug' = 'pa_style' or e.elem ->> 'key' = 'pa_style'
             then jsonb_build_object('slug', 'pa_style', 'name', coalesce(e.elem ->> 'name', 'Style'),
                                     'values', p_values, 'variation', coalesce((e.elem ->> 'variation')::boolean, false))
             else e.elem end order by e.ord), '[]'::jsonb) into v_attrs
    from jsonb_array_elements(coalesce((select m.attributes from public.sf_products m where m.product_id = p_id), '[]'::jsonb)) with ordinality e(elem, ord);
  if not exists (select 1 from jsonb_array_elements(v_attrs) e(elem) where e.elem ->> 'slug' = 'pa_style') then
    v_attrs := v_attrs || jsonb_build_array(jsonb_build_object('slug', 'pa_style', 'name', 'Style', 'values', p_values, 'variation', false));
  end if;
  update public.sf_products set attributes = v_attrs, updated_at = clock_timestamp() where product_id = p_id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function public.shop_style_write_one(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.shop_style_write_one(bigint, jsonb) to service_role;
