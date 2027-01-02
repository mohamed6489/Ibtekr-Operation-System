-- 0490 · SF-041 · v1 · 1 يناير 2027
-- الرفع كله من عندنا: الدفعات بتكمّل من مكانها، والمخزون بيتطبّق، والأطقم.
-- **الرقم 0490 مش `0412` اللي في بريف SF-041:** 0412 فاضي على الشجرة، بس الحزمة دي مبنية على `shop_product_write`
--   و`shop_upload_rows` بتقرا `studio_batches.state` اللي شكله من 0023 و`products.attributes` من 0489 — وترحيل 0412
--   بيتطبّق **قبل** 0488 و0432 على داتابيز فاضية. (القاعدة: رقم مابيتعادش، والترتيب بيمشي بالرقم.)
-- **اقرا:** بريف SF-041 §3 و§4 · بريف SF-026 §2 · 0023 (`studio_batches`) · 0488 (`shop_product_write`) · 0273
--   (`product_stock_due`) · 0450 (`sf_variations`).
--
-- **القاعدة اللي بتحكم الملف كله:** الموضع اللي الدفعة واقفة عنده **في صف الدفعة في القاعدة**، مش في المتصفح.
--   المتصفح بيتقفل، والدالة بتموت، والشبكة بتقع — واللي فاضل في دماغ العميل بيضيع معاهم. الصفوف بتتنسخ مرة واحدة
--   وقت البداية (`shop_upload_rows`)، والكتابة بتقرا من النسخة دي بس، وكل صف بيتعلّم `done` بعد ما يتكتب،
--   وإعادة الكتابة على نفس الصف بترجّع `wrote: false` بدل ما تكتب تاني.

-- ---------------------------------------------------------------- حد الحالة

-- `studio_batches.state` كان 2 ميجا. ألفين سطر بأسامي ووصف كامل باللغتين مابيدخلوش فيه، والبريف رفعه لـ12.
alter table public.studio_batches drop constraint if exists studio_batches_state_check;
alter table public.studio_batches add constraint studio_batches_state_check
  check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 12000000);


-- ---------------------------------------------------------------- تنضيف الاسم والـSKU في الدفعة

/**
 * نفس تنضيف الشاشة (`plain()` في `_shared/catalog-product.js`) — أحرف التحكم وعلامات الاتجاه بتتشال،
 * والسطر والتاب مسافة، والمسافات بتتلمّ. الدفعة بتكتب من غير ما تعدّي على الشاشة، فلازم التنضيف يبقى هنا كمان.
 */
create or replace function public.shop_text_clean(p text)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(
    translate(
      regexp_replace(coalesce(p, ''), '[--]', ' ', 'g'),
      U&'\200E\200F\202A\202B\202C\202D\202E\2066\2067\2068\2069', ''),
    '\s+', ' ', 'g'))
$$;

comment on function public.shop_text_clean(text) is
  'تنضيف الاسم في الدفعة (SF-041 §6): تحكم واتجاه بيتشالوا، والسطر والتاب مسافة — نفس قاعدة الشاشة.';

grant execute on function public.shop_text_clean(text) to authenticated, service_role;

-- ---------------------------------------------------------------- صفوف الدفعة

-- صف واحد لكل سطر في الشيت، منسوخ وقت البداية: `item` هو اللي هيتكتب، و`may` صلاحيات اللي بدأ،
-- و`state` هو الموضع. الكتابة مابتقراش `studio_batches.state` خالص بعد البداية — عشان 41.10:
-- عضو عنده `products.add` يقدر يعدّل حالة الدفعة، فلو الكتابة كانت بتقرا منها، حد يقدر يغيّر سعر في دفعة غيره وهي شغالة.
create table if not exists public.shop_upload_rows (
  batch_id uuid not null references public.studio_batches(id) on delete cascade,
  row int not null check (row >= 0),
  at timestamptz not null,
  may jsonb not null default '{}'::jsonb,
  state text not null default 'wait' check (state in ('wait', 'writing', 'done', 'failed')),
  why text,
  product bigint,
  by_who uuid,
  taken_at timestamptz,
  done_at timestamptz,
  item jsonb not null default '{}'::jsonb,
  primary key (batch_id, row)
);
create index if not exists shop_upload_rows_state_idx on public.shop_upload_rows (batch_id, state, row);

alter table public.shop_upload_rows enable row level security;
-- القراية للشاشة بس (عدّاد التقدم)، والكتابة للسيرفر: نفس سبب النسخة.
drop policy if exists shop_upload_rows_select on public.shop_upload_rows;
create policy shop_upload_rows_select on public.shop_upload_rows for select to authenticated
  using ((select public.has_perm('products.add')) = 'F');
grant select on public.shop_upload_rows to authenticated;
grant select, insert, update, delete on public.shop_upload_rows to service_role;
revoke all on public.shop_upload_rows from anon;

comment on table public.shop_upload_rows is
  'صفوف دفعة الرفع (SF-041 §3): نسخة البداية، وصلاحيات اللي بدأ، والموضع. الكتابة من هنا بس.';

/**
 * بداية الدفعة: بتنسخ سطورها من `studio_batches.state.items` مرة واحدة، بالصلاحيات اللي مع اللي بدأ.
 * **آمنة تتكرر:** لو الصفوف موجودة بترجّع اللي اتنسخ (`begun: false`) ومابتنسخش تاني.
 * البداية فعل العضو اللي بدأ (لازم `products.add = F`)، والصلاحيات بتتقرا منه وقتها وبتتنسخ.
 * **بعد كده** هو ممكن يفقدها أو يسيب الشركة — والسطور لسه بتتكتب بصلاحيته وقت البداية.
 * @returns {{ ok: boolean, begun: boolean, rows: int, at?: string }}
 */
create or replace function public.shop_upload_begin(p_batch uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_n int;
  v_at timestamptz;
  v_items jsonb;
  v_by uuid := auth.uid();
  v_may jsonb;
  v_unknown text[];
  v_item jsonb;
  v_i int := 0;
begin
  if public.has_perm('products.add') <> 'F' then
    raise exception 'no permission: products.add' using errcode = '42501';
  end if;
  select count(*), min(r.at) into v_n, v_at from public.shop_upload_rows r where r.batch_id = p_batch;
  if v_n > 0 then return jsonb_build_object('ok', true, 'begun', false, 'rows', v_n, 'at', v_at); end if;
  select b.state -> 'items' into v_items from public.studio_batches b where b.id = p_batch;
  if v_items is null or jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'no_items');
  end if;
  -- صلاحيات اللي بدأ، مقروضة **مرة واحدة** دلوقتي: بعد كده هو ممكن يفقدها أو يسيب الشركة، والسطور لسه بتتكتب
  v_may := jsonb_build_object(
    'products.add', public.has_perm('products.add'),
    'products.edit', public.has_perm('products.edit'),
    'vendors.edit', public.has_perm('vendors.edit'));
  -- **الحدود هنا:** عمود مش معروف بيوقف الدفعة باسمه، بدل ما يتخزن ويختفي.
  v_unknown := public.shop_upload_unknown(v_items);
  if array_length(v_unknown, 1) > 0 then
    -- الرفض بيقول اللي يتعمل: الأعمدة الغريبة بالاسم، واللي الشيت ممكن يستعمله بالاسم كمان
    return jsonb_build_object('ok', false, 'error', 'bad_column', 'columns', to_jsonb(v_unknown),
      'known', to_jsonb(public.shop_upload_columns()));
  end if;
  v_at := clock_timestamp();
  for v_item in select * from jsonb_array_elements(v_items) loop
    insert into public.shop_upload_rows (batch_id, row, at, may, state, by_who, item)
    values (p_batch, v_i, v_at, v_may, 'wait', v_by, v_item);
    v_i := v_i + 1;
  end loop;
  return jsonb_build_object('ok', true, 'begun', true, 'rows', v_i, 'at', v_at);
end $$;

revoke execute on function public.shop_upload_begin(uuid) from public, anon;
grant execute on function public.shop_upload_begin(uuid) to authenticated, service_role;

/**
 * الصفوف اللي بعدها: الأقدم `wait` الأول، وبتتعلّم `writing` في نفس اللحظة (قفل على الصف).
 * **الموضع من `state` هنا**، مش من `studio_batches` — فدالة ماتت في النص مابتضيّعش حاجة: اللي اتكتب `done`،
 * واللي كان `writing` بيرجع `wait` بالـ`shop_upload_reap`، والباقي زي ما هو.
 */
create or replace function public.shop_upload_take(p_batch uuid, p_limit int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_out jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then return jsonb_build_object('ok', false, 'error', 'bad_limit'); end if;
  with pick as (
    select r.row from public.shop_upload_rows r
     where r.batch_id = p_batch and r.state = 'wait'
     order by r.row
     limit p_limit
     for update skip locked
  ), upd as (
    update public.shop_upload_rows r set state = 'writing', taken_at = clock_timestamp()
      from pick where r.batch_id = p_batch and r.row = pick.row
    returning r.row, r.item, r.may, r.by_who
  )
  select coalesce(jsonb_agg(jsonb_build_object('row', u.row, 'item', u.item, 'may', u.may, 'by', u.by_who) order by u.row), '[]'::jsonb)
    into v_out from upd u;
  return jsonb_build_object('ok', true, 'rows', v_out);
end $$;

revoke execute on function public.shop_upload_take(uuid, int) from public, anon, authenticated;
grant execute on function public.shop_upload_take(uuid, int) to service_role;


/**
 * الأعمدة اللي الشيت ممكن يجيبها — **قايمة مسموحة عند الحدود**. أي عمود تاني بيترفض باسمه، مش بيتخزن في `fields`
 * ويختفي في صمت. (الوصف العربي كان بيضيع كده بالظبط قبل ما يتصلح في 41.2b.)
 * **القايمة دي وعد:** كل عمود فيها لازم قيمته توصل لمكان باين. `price` و`image_url` اتشالوا منها لأنهم مش أعمدة شيت —
 * الكاتب بيشتق `price` من `sale_price`/`regular_price` و`image_url` من أول `pictures`؛ وجودهم كان بيوعد التاجر بحاجة مابتحصلش.
 * الحارس على الوعد ده: `supabase/tests/shop_uploads_columns.sql`.
 * @returns أسماء الأعمدة اللي الكاتب بيفهمها.
 */
create or replace function public.shop_upload_columns() returns text[]
language sql immutable set search_path = public as $$
  select array['sku', 'name', 'name_ar', 'slug', 'slug_ar', 'description', 'description_ar',
    'short_description', 'short_description_ar', 'seo_title', 'seo_title_ar', 'seo_description',
    'seo_description_ar', 'status', 'regular_price', 'sale_price', 'stock_status', 'stock_quantity',
    'manage_stock', 'backorders', 'low_stock_amount', 'categories', 'brands', 'tags', 'pictures',
    'attributes', 'shipping_class', 'weight', 'featured', 'vendor_id']::text[];
$$;

/**
 * الأعمدة اللي الشيت بيبعتها والكاتب مايعرفهاش — بالاسم، عشان الرفض يقول للمبتكر أي عمود يشيل.
 * @returns أسماء الأعمدة الغريبة (فاضية لو الشيت كله معروف).
 */
create or replace function public.shop_upload_unknown(p_items jsonb) returns text[]
language sql immutable set search_path = public as $$
  -- عمود **فاضي في كل السطور** مش عمود غريب: إكسل بيسيب `Column1` في الآخر، ورفض الدفعة عشانه
  -- بيمنع الاستعمال العادي وهو بيحميه. الغريب هو اللي فيه بيانات والكاتب مايعرفهوش.
  select coalesce(array_agg(distinct kv.key order by kv.key), '{}'::text[])
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e,
         lateral jsonb_each(coalesce(e -> 'fields', e)) kv
   where not (kv.key = any (public.shop_upload_columns()))
     and kv.value is not null
     and kv.value <> 'null'::jsonb
     and btrim(coalesce(kv.value #>> '{}', '')) <> '';
$$;

/**
 * مستند المنتج من سطر الشيت: الشيت بيجي مسطّح (`name` · `name_ar` · `description` · `description_ar`)،
 * و`shop_product_write` بيقرا `{ fields, ar }`. من غير الخريطة دي الصف العربي بيتعمل **باسم إنجليزي وبلا وصف**،
 * والرفعة بترجع `ok` — الشيت بيقول حاجتين والموقع بيعرض واحدة.
 * @returns مستند `{ fields, ar }` — `ar` فاضي لو السطر مافيهوش عربي.
 */
create or replace function public.shop_upload_doc(p_item jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'fields', coalesce(p_item -> 'fields', p_item) - 'name_ar' - 'description_ar' - 'short_description_ar'
      - 'seo_title_ar' - 'seo_description_ar' - 'slug_ar',
    'ar', jsonb_strip_nulls(jsonb_build_object(
      'name', nullif(btrim(coalesce(p_item -> 'fields' ->> 'name_ar', p_item ->> 'name_ar', '')), ''),
      'slug', nullif(btrim(coalesce(p_item -> 'fields' ->> 'slug_ar', p_item ->> 'slug_ar', '')), ''),
      'description', nullif(btrim(coalesce(p_item -> 'fields' ->> 'description_ar', p_item ->> 'description_ar', '')), ''),
      'short_description', nullif(btrim(coalesce(p_item -> 'fields' ->> 'short_description_ar',
        p_item ->> 'short_description_ar', '')), ''),
      'seo_title', nullif(btrim(coalesce(p_item -> 'fields' ->> 'seo_title_ar', p_item ->> 'seo_title_ar', '')), ''),
      'seo_description', nullif(btrim(coalesce(p_item -> 'fields' ->> 'seo_description_ar',
        p_item ->> 'seo_description_ar', '')), ''))));
$$;

comment on function public.shop_upload_doc(jsonb) is
  'سطر الشيت المسطّح → مستند `{fields, ar}`: العربي من `name_ar`/`description_ar`، مش نسخة من الإنجليزي.';


/**
 * كتابة صف واحد: بيقرا **من النسخة** (`shop_upload_rows.item`)، وبيعلّم الصف `done` في نفس المعاملة.
 * **البيانات متجمّدة والصلاحية بتتقرا كل مرة:** الشيت مايتغيّرش بعد البداية (41.10)، لكن `has_perm` بتتحسب
 *   **دلوقتي** للي بدأ — فلو فقد `products.add` والدفعة شغالة، السطر اللي بعده بيقف بـ`no_permission`
 *   بدل ما يفضل يكتب منتجات لواحد مابقاش مسموح له. `may` هو سجل اللي كان معاه وقت البداية، مش البوابة.
 * **آمن يتكرر:** صف `done` بيرجع `wrote: false` من غير ما يكتب تاني — فالدفعة اللي بتكمّل مابتكررش سطر.
 * الصلاحية الناقصة بترجّع `no_permission` والصف `failed` بالسبب، والباقي بيكمّل.
 * @returns {{ ok: boolean, row: int, wrote: boolean, product?: bigint, status?: string, skipped?: string, error?: string }}
 */
create or replace function public.shop_upload_row_write(p_batch uuid, p_row int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_row public.shop_upload_rows;
  v_out jsonb;
  v_claims text;
begin
  select * into v_row from public.shop_upload_rows r
   where r.batch_id = p_batch and r.row = p_row for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found', 'row', p_row); end if;
  if v_row.state = 'done' then
    return jsonb_build_object('ok', true, 'row', p_row, 'wrote', false, 'skipped', 'done', 'product', v_row.product);
  end if;
  -- **الـSKU مفتاح:** لو التنضيف هيغيّره، الصف بيفشل بـ`bad_field` بدل ما يتكتب بشكل تاني —
  --   وإلا الشيت بيدوّر على `S\u202e1` والكتالوج فيه `S1`، فالرفعة اللي بعدها بتعمل منتج تاني في صمت.
  --   الصف الفاشل بيبان في العدّاد بسببه؛ الصف الغايب مابيتبانش.
  if nullif(btrim(coalesce(v_row.item -> 'fields' ->> 'sku', '')), '') is not null
     and public.shop_text_clean(v_row.item -> 'fields' ->> 'sku') <> btrim(v_row.item -> 'fields' ->> 'sku') then
    update public.shop_upload_rows r set state = 'failed', why = 'bad_field', done_at = clock_timestamp()
     where r.batch_id = p_batch and r.row = p_row;
    return jsonb_build_object('ok', false, 'row', p_row, 'error', 'bad_field', 'field', 'sku');
  end if;
  -- **الصلاحية بتتقرا دلوقتي، مش من `may`:** بنحط claims اللي بدأ، و`has_perm` بترد على صلاحيته الحالية.
  --   (`shop_product_write` نفسها بتسأل تاني جوّه — الفحص هنا عشان الرد يبقى `no_permission` مفهوم للشاشة.)
  v_claims := json_build_object('sub', v_row.by_who, 'role', 'authenticated', 'aal', 'aal2')::text;
  perform set_config('request.jwt.claims', v_claims, true);
  if public.has_perm('products.add') <> 'F' then
    perform set_config('request.jwt.claims', '', true);
    update public.shop_upload_rows r set state = 'failed', why = 'no_permission', done_at = clock_timestamp()
     where r.batch_id = p_batch and r.row = p_row;
    return jsonb_build_object('ok', false, 'row', p_row, 'error', 'no_permission');
  end if;
  begin
    perform set_config('request.jwt.claims', v_claims, true);
    v_out := public.shop_product_write(public.shop_upload_doc(v_row.item), null);
  exception when others then
    update public.shop_upload_rows r set state = 'failed', why = sqlerrm, done_at = clock_timestamp()
     where r.batch_id = p_batch and r.row = p_row;
    perform set_config('request.jwt.claims', '', true);
    return jsonb_build_object('ok', false, 'row', p_row, 'error', 'write_failed', 'why', sqlerrm);
  end;
  perform set_config('request.jwt.claims', '', true);
  update public.shop_upload_rows r
     set state = case when (v_out ->> 'ok')::boolean then 'done' else 'failed' end,
         product = nullif(v_out ->> 'id', '')::bigint,
         why = coalesce(v_out ->> 'error', v_out ->> 'status'),
         done_at = clock_timestamp()
   where r.batch_id = p_batch and r.row = p_row;
  return jsonb_build_object('ok', (v_out ->> 'ok')::boolean, 'row', p_row,
    'wrote', coalesce((v_out ->> 'wrote')::boolean, false), 'product', nullif(v_out ->> 'id', '')::bigint,
    'status', v_out ->> 'status', 'error', v_out ->> 'error');
end $$;

revoke execute on function public.shop_upload_row_write(uuid, int) from public, anon, authenticated;
grant execute on function public.shop_upload_row_write(uuid, int) to service_role;

/** الدفعة كلها في نداء واحد: بتاخد لحد `p_limit` صف وتكتبهم، وبترجّع اللي فضل — عشان السيرفر يناديها تاني. */
create or replace function public.shop_upload_run(p_batch uuid, p_limit int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_take jsonb;
  v_one jsonb;
  v_res jsonb := '[]'::jsonb;
  v_left int;
begin
  v_take := public.shop_upload_take(p_batch, p_limit);
  if (v_take ->> 'ok')::boolean is not true then return v_take; end if;
  for v_one in select * from jsonb_array_elements(v_take -> 'rows') loop
    v_res := v_res || public.shop_upload_row_write(p_batch, (v_one ->> 'row')::int);
  end loop;
  select count(*) into v_left from public.shop_upload_rows r where r.batch_id = p_batch and r.state in ('wait', 'writing');
  return jsonb_build_object('ok', true, 'done', v_res, 'left', v_left);
end $$;

revoke execute on function public.shop_upload_run(uuid, int) from public, anon, authenticated;
grant execute on function public.shop_upload_run(uuid, int) to service_role;

/** صفوف `writing` اللي سابها سيرفر مات: بترجع `wait` — النداء اللي بعدها بيكمّل من مكانه، واللي خلص `done` مابيتلمسش. */
create or replace function public.shop_upload_reap(p_batch uuid, p_older_than interval default interval '10 minutes')
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  update public.shop_upload_rows r set state = 'wait', taken_at = null
   where r.batch_id = p_batch and r.state = 'writing' and coalesce(r.taken_at, r.at) < clock_timestamp() - p_older_than;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke execute on function public.shop_upload_reap(uuid, interval) from public, anon, authenticated;
grant execute on function public.shop_upload_reap(uuid, interval) to service_role;

/** عدّاد التقدم للشاشة: كام صف، وكام واحد في كل حالة. */
create or replace function public.shop_upload_progress(p_batch uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total', count(*),
    'wait', count(*) filter (where r.state = 'wait'),
    'writing', count(*) filter (where r.state = 'writing'),
    'done', count(*) filter (where r.state = 'done'),
    'failed', count(*) filter (where r.state = 'failed'),
    'at', min(r.at))
    from public.shop_upload_rows r where r.batch_id = p_batch
$$;

grant execute on function public.shop_upload_progress(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- المخزون

/**
 * تطبيق المخزون على الموقع (SF-041 §4): بياخد صفوف `product_stock_due()` ويكتب الرقم اللي المفروض الموقع يعرضه
 * على `products` (الصف الإنجليزي وترجمته) وعلى `sf_variations` لو الصف لتركيبة، وبيعلّم `product_stock.pushed`.
 * **مرة واحدة:** بعد الكتابة الصف مابيبقاش `due` (الـ`pushed` بقى هو الـ`desired`)، فالنداء اللي بعده بيرجّع صفر
 *   كتابة والرقم زي ما هو — مفيش خصم مرتين.
 * **مفتاح البيع اللي الموقع حسبه لسه ماتقريش:** `product_stock_due` بترجّع `recent`، والانتظار (30 دقيقة)
 *   في `stockPushPlan` (JS) — الدالة دي بتكتب اللي اتقرر، ومابتقررش هي.
 * `p_sku` بيحدّد صف واحد (زرار «حدّث المخزون»)، ومن غيره بيمشي على الدُفعة (المهمة المجدولة).
 * @returns {{ ok: boolean, written: int, skipped: int, rows: jsonb }}
 */
create or replace function public.shop_stock_apply(p_sku text default null, p_limit int default 30)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_row record;
  v_want jsonb;
  v_qty int;
  v_managed boolean;
  v_status text;
  v_written int := 0;
  v_skipped int := 0;
  v_rows jsonb := '[]'::jsonb;
  v_ar bigint;
begin
  if p_limit is null or p_limit < 1 or p_limit > 200 then return jsonb_build_object('ok', false, 'error', 'bad_limit'); end if;
  for v_row in
    select * from public.product_stock_due() d
     where (p_sku is null or d.sku = p_sku)
     order by d.tried_at nulls first, d.sku
     limit p_limit
  loop
    v_want := case when v_row.site_sync then v_row.desired else v_row.site_before end;
    if v_want is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    v_managed := coalesce((v_want ->> 'manage_stock')::boolean, false);
    v_qty := case when v_managed then greatest(coalesce((v_want ->> 'stock_quantity')::int, 0), 0) else null end;
    v_status := coalesce(v_want ->> 'stock_status',
      case when v_managed and coalesce(v_qty, 0) > 0 then 'instock'
           when v_managed then 'outofstock' else null end);
    if v_row.variation_id is not null then
      update public.sf_variations v
         set manage_stock = v_managed, stock_quantity = v_qty,
             stock_status = coalesce(v_status, v.stock_status), updated_at = clock_timestamp()
       where v.variation_id = v_row.variation_id;
    else
      select nullif(p.translation_ids ->> 'ar', '')::bigint into v_ar from public.products p where p.id = v_row.product_id;
      update public.products p
         set stock_quantity = v_qty,
             stock_status = coalesce(v_status, p.stock_status),
             updated_at = clock_timestamp()
       where p.id = v_row.product_id or (v_ar is not null and p.id = v_ar);
    end if;
    -- اللي اكتب بيتعلّم: الصف مابيبقاش `due` تاني (نفس الرقم)، أو بيرجع `null` لو الشغل اتفصل
    update public.product_stock s
       set pushed = case when v_row.site_sync then v_want else null end,
           pushed_at = case when v_row.site_sync then clock_timestamp() else null end,
           push_error = null, tried_at = clock_timestamp()
     where s.sku = v_row.sku;
    v_written := v_written + 1;
    v_rows := v_rows || jsonb_build_object('sku', v_row.sku, 'variation', v_row.variation_id,
      'quantity', v_qty, 'status', v_status);
  end loop;
  return jsonb_build_object('ok', true, 'written', v_written, 'skipped', v_skipped, 'rows', v_rows);
end $$;

revoke execute on function public.shop_stock_apply(text, int) from public, anon, authenticated;
grant execute on function public.shop_stock_apply(text, int) to service_role;

-- ---------------------------------------------------------------- الأطقم

/**
 * نشر طقم على الموقع (SF-041 §5): بيكتب منتج عادي بالاسمين والوصف والصور، وبعدها بيحط قطعه وخصمه في
 * `sf_products.bundle` (شكل 0464) — والسعر بيتحسب وقت النداء في `bundle-rules.js`، مش بيتخزن.
 * **بيقف ويسمّي القطع** لو قطعة اتمسحت أو بقت مسودة (`piece_missing`): طقم فيه قطعة مش على الموقع بيعرض سعر مش صح.
 * طقم موجود بيتعدّل بـ`products.edit`، والجديد بـ`products.add` (زي `product_save`).
 * @returns {{ ok: boolean, id?: bigint, error?: string, products?: jsonb }}
 */
create or replace function public.shop_bundle_publish(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id bigint := nullif(p ->> 'id', '')::bigint;
  v_bundle jsonb := p -> 'bundle';
  v_missing jsonb := '[]'::jsonb;
  v_piece jsonb;
  v_out jsonb;
  v_pid bigint;
  v_cat bigint := nullif(p ->> 'category', '')::bigint;
begin
  if v_id is null then
    if public.has_perm('products.add') <> 'F' then
      raise exception 'no permission: products.add' using errcode = '42501';
    end if;
  elsif public.has_perm('products.edit') <> 'F' then
    raise exception 'no permission: products.edit' using errcode = '42501';
  end if;
  if v_bundle is null or not public.sf_bundle_ok(v_bundle) then
    return jsonb_build_object('ok', false, 'error', 'bad_bundle');
  end if;
  if nullif(btrim(coalesce(p ->> 'name', '')), '') is null then
    return jsonb_build_object('ok', false, 'error', 'missing_name', 'field', 'name');
  end if;
  -- قسم الطقم: فرع «العروض المجمعة» (`bundles`) — البريف بيقول قسمه منه، فالسيرفر بيدوّره بنفسه
  -- لو الطلب ماجابش قسم؛ ومن غير الفرع أصلًا مفيش صفحة للطقم، فالرفض بيقول السبب.
  if v_cat is null then
    select c.id into v_cat from public.woo_categories c where c.slug = 'bundles' order by c.id limit 1;
  end if;
  if v_cat is null then return jsonb_build_object('ok', false, 'error', 'missing_category', 'field', 'category'); end if;
  -- **فحص القطع والكتابة على المرآة في `shop_product_write`:** الإعفاء بيتفتح بحجة على الدالة بعد التحقق
  --   (شكل الطقم + كل قطعة موجودة ومنشورة)، مش بخانة في المستند يبعتها اللي بيكتب. الرفض بيرجع زي ما هو.
  v_out := public.shop_product_write(jsonb_build_object(
    'id', v_id,
    'why', 'bundle_publish',
    'pictures', p -> 'pictures',
    'fields', jsonb_build_object(
      'name', p ->> 'name',
      'description', p ->> 'description',
      'status', 'publish',
      'categories', case when v_cat is null then null else jsonb_build_array(v_cat) end),
    'ar', jsonb_build_object('name', p ->> 'name_ar', 'description', p ->> 'description_ar')), null, v_bundle);
  if (v_out ->> 'ok')::boolean is not true then return v_out; end if;
  v_pid := (v_out ->> 'id')::bigint;
  return jsonb_build_object('ok', true, 'id', v_pid, 'ar_id', nullif(v_out ->> 'ar_id', '')::bigint);
end $$;

grant execute on function public.shop_bundle_publish(jsonb) to authenticated, service_role;
