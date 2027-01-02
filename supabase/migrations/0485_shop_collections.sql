-- 0485_shop_collections: المجموعات (SF-039 §2). البريف بيسمّي `0397_shop_collections.sql`، و`0465` مأخوذ من
-- `0465_shop_bundle_flag.sql` — فالرقم هنا هو اللي بعده، والملف مابيتكتبش تاني بعد ما ينزل.
--
-- الحزمة دي بتفتح بالجدول وبقاعدة القاعدة (39.2): المجموعة إما **بالقاعدة** (شروط بتتجمّع «كلهم» أو «أي واحد») أو
-- **بالإيد** (`ids`). القاعدة **مش نص SQL**: بتتخزن كـjsonb، وبتتحقق هنا شرط شرط من قايمة مقفولة — فمفيش نص بيتنفّذ،
-- ومفيش شرط بيعدّي من غير ما نعرفه.

create table if not exists public.shop_collections (
  id bigint generated always as identity primary key,
  slug_en text not null,
  slug_ar text not null,
  name_en text not null,
  name_ar text not null,
  words jsonb not null default '{}'::jsonb,
  picture jsonb,
  kind text not null default 'rule',
  rule jsonb,
  ids bigint[] not null default '{}',
  sort int not null default 0,
  is_on boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shop_collections_kind check (kind in ('rule', 'hand')),
  constraint shop_collections_slug_en check (slug_en ~ '^[a-z0-9][a-z0-9-]*$'),
  constraint shop_collections_slug_ar check (slug_ar ~ '^[a-z0-9][a-z0-9-]*$'),
  constraint shop_collections_rule_or_ids check ((kind = 'rule' and rule is not null) or (kind = 'hand' and cardinality(ids) > 0))
);
comment on table public.shop_collections is 'المجموعات (SF-039): قاعدة مقفولة أو أرقام بالإيد، والعنوان /collection/<slug>/.';

create unique index if not exists shop_collections_slug_en_key on public.shop_collections (lower(slug_en));
create unique index if not exists shop_collections_slug_ar_key on public.shop_collections (lower(slug_ar));
alter table public.shop_collections enable row level security;

/**
 * الشروط اللي القاعدة بتعرفها (39.2): كل واحد بيقول قيمته إيه، ومفيش شرط برّه القايمة دي بيعدّي.
 * `field` من القايمة، و`value` بيتحقق على نوع الشرط — والشرط اللي قيمته مش من نوعه بيترفض.
 */
create or replace function public.shop_collection_rule_ok(p_rule jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_match text := coalesce(p_rule ->> 'match', 'all');
  v_list jsonb := p_rule -> 'when';
  one jsonb;
  f text;
  v text;
  i int;
begin
  if p_rule is null or jsonb_typeof(p_rule) <> 'object' then
    return jsonb_build_object('path', '', 'why', 'not-an-object');
  end if;
  for f in select jsonb_object_keys(p_rule) loop
    if f not in ('match', 'when') then return jsonb_build_object('path', f, 'why', 'unknown'); end if;
  end loop;
  if v_match not in ('all', 'any') then return jsonb_build_object('path', 'match', 'why', 'not-a-choice'); end if;
  if jsonb_typeof(v_list) <> 'array' then return jsonb_build_object('path', 'when', 'why', 'not-a-list'); end if;
  if jsonb_array_length(v_list) = 0 then return jsonb_build_object('path', 'when', 'why', 'too-few'); end if;
  if jsonb_array_length(v_list) > 8 then return jsonb_build_object('path', 'when', 'why', 'too-many'); end if;
  for i in 0 .. jsonb_array_length(v_list) - 1 loop
    one := v_list -> i;
    if jsonb_typeof(one) <> 'object' then return jsonb_build_object('path', 'when[' || i || ']', 'why', 'not-an-object'); end if;
    for f in select jsonb_object_keys(one) loop
      if f not in ('field', 'value', 'from', 'to', 'days') then
        return jsonb_build_object('path', 'when[' || i || '].' || f, 'why', 'unknown');
      end if;
    end loop;
    f := one ->> 'field';
    if f is null or f not in ('category', 'brand', 'style', 'color', 'material', 'price', 'sale', 'new', 'name') then
      return jsonb_build_object('path', 'when[' || i || '].field', 'why', 'unknown-field');
    end if;
    if f in ('sale', 'new') then
      if jsonb_typeof(one -> 'value') <> 'boolean' then
        return jsonb_build_object('path', 'when[' || i || '].value', 'why', 'not-a-bool');
      end if;
      if f = 'new' and one ? 'days' and (jsonb_typeof(one -> 'days') <> 'number' or (one ->> 'days')::numeric < 1 or (one ->> 'days')::numeric > 365) then
        return jsonb_build_object('path', 'when[' || i || '].days', 'why', 'not-a-number');
      end if;
    elsif f = 'price' then
      if one ? 'from' and jsonb_typeof(one -> 'from') <> 'number' then return jsonb_build_object('path', 'when[' || i || '].from', 'why', 'not-a-number'); end if;
      if one ? 'to' and jsonb_typeof(one -> 'to') <> 'number' then return jsonb_build_object('path', 'when[' || i || '].to', 'why', 'not-a-number'); end if;
      if (one ? 'from' and (one ->> 'from')::numeric < 0) or (one ? 'to' and (one ->> 'to')::numeric < 0) then
        return jsonb_build_object('path', 'when[' || i || '].from', 'why', 'too-small');
      end if;
      if one ? 'from' and one ? 'to' and (one ->> 'from')::numeric > (one ->> 'to')::numeric then
        return jsonb_build_object('path', 'when[' || i || '].to', 'why', 'too-small');
      end if;
    else
      if jsonb_typeof(one -> 'value') <> 'string' then
        return jsonb_build_object('path', 'when[' || i || '].value', 'why', 'not-text');
      end if;
      v := btrim(one ->> 'value');
      if v = '' then return jsonb_build_object('path', 'when[' || i || '].value', 'why', 'required'); end if;
      if char_length(v) > 80 then return jsonb_build_object('path', 'when[' || i || '].value', 'why', 'too-long'); end if;
      -- Postgres's regex has no `\b` for a word boundary (it is `\y`), and `=` is as much a piece of a condition as `<`
      if v ~ '[<>=]' or v ~ ';' or v ~ '--' or v ~ '\y(select|union|drop|insert|update|delete|or|and)\y' then
        return jsonb_build_object('path', 'when[' || i || '].value', 'why', 'not-a-value');
      end if;
    end if;
  end loop;
  return null;
end $$;

revoke all on function public.shop_collection_rule_ok(jsonb) from public, anon;
grant execute on function public.shop_collection_rule_ok(jsonb) to authenticated, service_role;

/**
 * كتابة مجموعة من مستندها (39.1): نفس شكل المستندات (`both/en/ar`)، والتحقق من الشكل بـ`shop_doc_ok` وبعده قاعدة
 * المجموعة نفسها. القاعدة بتتبني من `match` و`when` بتاعين المستند، وبتتحقق بـ`shop_collection_rule_ok` **قبل** أي كتابة.
 * التحديث بالـslug الإنجليزي: تغيير العنوان بيعمل صف جديد عندنا، فاللي عايز يغيّره يغيّره في مكانه بمفتاحه.
 */
create or replace function public.shop_put_collection(p jsonb, p_by text default 'system')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_both jsonb := coalesce(p -> 'both', '{}'::jsonb);
  v_en jsonb := coalesce(p -> 'en', '{}'::jsonb);
  v_ar jsonb := coalesce(p -> 'ar', '{}'::jsonb);
  v_kind text := coalesce(v_en ->> 'kind', 'rule');
  v_rule jsonb;
  v_ids bigint[];
  v_bad jsonb;
  v_id bigint;
begin
  if public.has_perm('store.edit') <> 'F' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  v_bad := public.shop_doc_ok('collection', p);
  if v_bad is not null then return jsonb_build_object('bad', v_bad); end if;
  if v_kind = 'rule' then
    v_rule := jsonb_build_object('match', coalesce(v_en ->> 'match', 'all'), 'when', coalesce(v_en -> 'when', '[]'::jsonb));
    v_bad := public.shop_collection_rule_ok(v_rule);
    if v_bad is not null then return jsonb_build_object('bad', v_bad); end if;
  else
    v_rule := null;
    select coalesce(array_agg(x::bigint), '{}') into v_ids
      from jsonb_array_elements_text(coalesce(v_en -> 'ids', '[]'::jsonb)) as t(x);
    if cardinality(v_ids) = 0 then
      return jsonb_build_object('bad', jsonb_build_object('path', 'en.ids', 'why', 'required'));
    end if;
  end if;

  insert into public.shop_collections (slug_en, slug_ar, name_en, name_ar, words, picture, kind, rule, ids, sort, is_on, created_by, updated_at)
  values (lower(btrim(v_both ->> 'slug_en')), lower(btrim(v_both ->> 'slug_ar')),
          v_en ->> 'name', coalesce(v_ar ->> 'name', v_en ->> 'name'),
          jsonb_build_object('en', coalesce(v_en -> 'words', 'null'::jsonb), 'ar', coalesce(v_ar -> 'words', 'null'::jsonb)),
          case when v_both ? 'picture' then jsonb_build_object('src', v_both ->> 'picture') end,
          v_kind, v_rule, coalesce(v_ids, '{}'), coalesce((v_both ->> 'sort')::int, 0), true, p_by, now())
  on conflict (id) do update set
    slug_en = excluded.slug_en, slug_ar = excluded.slug_ar, name_en = excluded.name_en, name_ar = excluded.name_ar,
    words = excluded.words, picture = excluded.picture, kind = excluded.kind, rule = excluded.rule, ids = excluded.ids,
    sort = excluded.sort, updated_at = now()
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'slug_en', lower(btrim(v_both ->> 'slug_en')), 'kind', v_kind);
end $$;

revoke all on function public.shop_put_collection(jsonb, text) from public, anon;
grant execute on function public.shop_put_collection(jsonb, text) to authenticated, service_role;

/**
 * منتجات مجموعة (39.3): بترجع الأرقام اللي القاعدة بتختارهم **دلوقتي** — مفيش جدول بيتحدّث، فالمنتج بيدخل ويخرج لوحده لما
 * سعره أو ستايبه يتغيّر. ونفس قاعدة الظهور بتاعة `sf_list`: المنتج المنشور الظاهر بس، فالمخفي والمسودة عمرهم ما يبانوا.
 * الشرط بيتحوّل لـSQL من قطع جاهزة: اسم الخانة من `case` (مش من النص)، وكل قيمة بتتحط بـ`quote_literal`.
 */
create or replace function public.shop_collection_ids(p_rule jsonb, p_ids bigint[] default '{}', p_kind text default 'rule')
returns bigint[] language plpgsql stable security definer set search_path = public as $$
declare
  v_checks text[] := '{}';
  one jsonb;
  f text;
  v text;
  n numeric;
  v_where text := '';
  out bigint[];
begin
  if p_kind = 'hand' then
    select coalesce(array_agg(p.id order by p.id), '{}') into out
      from public.products p join public.sf_products sp on sp.product_id = p.id
     where p.id = any (coalesce(p_ids, '{}')) and public.shop_product_shown(p, sp);
    return out;
  end if;
  if p_rule is null then return '{}'; end if;
  for one in select * from jsonb_array_elements(coalesce(p_rule -> 'when', '[]'::jsonb)) loop
    f := one ->> 'field';
    v := one ->> 'value';
    if f = 'category' then
      v_checks := v_checks || format('exists (select 1 from public.sf_terms t where t.term_id = any (sp.chosen_categories) and lower(t.slug) = lower(%L))', v);
    elsif f = 'brand' then
      v_checks := v_checks || format('v.name ilike %L', '%' || v || '%');
    elsif f in ('style', 'color', 'material') then
      v_checks := v_checks || format($q$exists (select 1 from jsonb_array_elements(sp.attributes) a
        where lower(a ->> 'slug') = %L and exists (select 1 from jsonb_array_elements_text(coalesce(a -> 'values', '[]'::jsonb)) x
          where lower(x) = lower(%L)))$q$, f, v);
    elsif f = 'price' then
      if one ? 'from' then v_checks := v_checks || format('p.price >= %s', (one ->> 'from')::numeric); end if;
      if one ? 'to' then v_checks := v_checks || format('p.price <= %s', (one ->> 'to')::numeric); end if;
    elsif f = 'sale' then
      v_checks := v_checks || format('(%s exists (select 1 from public.sf_variations sv where sv.product_id = p.id and sv.regular_price > sv.price))',
        case when (one ->> 'value')::boolean then '' else 'not' end);
    elsif f = 'new' then
      n := coalesce((one ->> 'days')::numeric, 30);
      v_checks := v_checks || format('p.updated_at > now() - (%s || '' days'')::interval', n);
    elsif f = 'name' then
      v_checks := v_checks || format('p.name ilike %L', '%' || v || '%');
    end if;
  end loop;
  if cardinality(v_checks) = 0 then return '{}'; end if;
  v_where := array_to_string(v_checks, case when coalesce(p_rule ->> 'match', 'all') = 'any' then ' or ' else ' and ' end);
  execute format($q$select coalesce(array_agg(p.id order by p.id), '{}')
    from public.products p join public.sf_products sp on sp.product_id = p.id
    left join public.vendors v on v.id = p.vendor_id
   where public.shop_product_shown(p, sp) and (%s)$q$, v_where) into out;
  return out;
end $$;

/** الظهور: المنشور، واللي مش مخفي ولا مستخبي من البحث — نفس حكم `sf_list`، في مكان واحد بيتنادى من كل حاجة. */
create or replace function public.shop_product_shown(p public.products, sp public.sf_products)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(p.status = 'publish', false)
     and coalesce(sp.catalog_visibility, 'visible') not in ('hidden', 'search')
$$;

revoke all on function public.shop_collection_ids(jsonb, bigint[], text) from public, anon;
grant execute on function public.shop_collection_ids(jsonb, bigint[], text) to authenticated, service_role;

-- 39.4: قاعدة المجموعة بتعدّي على المنتجات المنشورة بس، وبتقارن السعر — فالفهرس على الاتنين مع بعض، والمنشور بس.
create index if not exists products_publish_price_idx on public.products (price) where status = 'publish';

/**
 * قايمة المجموعات للوحة (39.1): عنوانها في اللغتين، نوعها، وعدد منتجاتها **لحظي** — العدد بيتحسب من نفس دالة المجموعة،
 * فلو منتج خرج من القاعدة العدد بيتغيّر معاه في الشاشة. `store.view` بس، زي باقي شاشات المتجر.
 */
create or replace function public.shop_collections_rows()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'slug_en', c.slug_en, 'slug_ar', c.slug_ar, 'name_en', c.name_en, 'name_ar', c.name_ar,
      'kind', c.kind, 'sort', c.sort, 'is_on', c.is_on,
      'count', cardinality(public.shop_collection_ids(c.rule, c.ids, c.kind)),
      'updated_at', c.updated_at) order by c.sort, c.id), '[]'::jsonb) into out
    from public.shop_collections c;
  return out;
end $$;

revoke all on function public.shop_collections_rows() from public, anon;
grant execute on function public.shop_collections_rows() to authenticated, service_role;

/**
 * صفحة المجموعة (39.1): عنوانها في اللغة المطلوبة، توأمها، كلامها، وكروت منتجاتها — الكروت من نفس القارئ اللي
 * الصفحة والمتجر بيقروا بيه (`sf_cards`)، والأرقام من `shop_collection_ids`، فالمنتج المخفي أو المسودة مايوصلش هنا كمان.
 * مجموعة مقفولة (`is_on = false`) بترجع `null`: الصفحة مش موجودة، والراوتر بيرجّع 404 من غير ما يعرف حاجة عن الجداول.
 */
create or replace function public.sf_collection(p_slug text, p_lang text default 'en')
returns jsonb language plpgsql stable security definer set search_path = public set jit = off as $$
declare
  v_lang text := case when p_lang = 'ar' then 'ar' else 'en' end;
  c public.shop_collections;
  v_ids bigint[];
begin
  if not public.sf_door() then return null; end if;
  select * into c from public.shop_collections x
   where x.is_on and (lower(x.slug_en) = lower(coalesce(p_slug, '')) or lower(x.slug_ar) = lower(coalesce(p_slug, '')))
   limit 1;
  if c.id is null then return null; end if;
  v_ids := public.shop_collection_ids(c.rule, c.ids, c.kind);
  return jsonb_build_object(
    'id', c.id, 'kind', 'collection',
    'name', case when v_lang = 'ar' then c.name_ar else c.name_en end,
    'heading', case when v_lang = 'ar' then c.name_ar else c.name_en end,   -- the h1 the shell writes
    'path', (case when v_lang = 'ar' then '/ar' else '' end) || '/collection/' || (case when v_lang = 'ar' then c.slug_ar else c.slug_en end) || '/',
    'other', (case when v_lang = 'ar' then '' else '/ar' end) || '/collection/' || (case when v_lang = 'ar' then c.slug_en else c.slug_ar end) || '/',
    'title', (case when v_lang = 'ar' then c.name_ar else c.name_en end) || ' | Ibtekr',
    'description', coalesce(c.words #>> array[v_lang], ''),
    'words', coalesce(c.words -> v_lang, 'null'::jsonb),
    'picture', c.picture,
    'count', cardinality(v_ids),
    'index', cardinality(v_ids) > 0,   -- مجموعة فاضية = noindex، ومش في القوايم
    'items', public.sf_cards(v_ids, v_lang));
end $$;

revoke all on function public.sf_collection(text, text) from public, anon;
grant execute on function public.sf_collection(text, text) to anon, service_role;

/** فتح وقفل مجموعة (39.1): المقفولة بتخرج من `sf_links` ومن صفحتها، والمجموعة نفسها بتفضل. */
create or replace function public.shop_collection_on(p_id bigint, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_on boolean;
begin
  if public.has_perm('store.edit') <> 'F' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  update public.shop_collections set is_on = coalesce(p_on, false), updated_at = now() where id = p_id returning is_on into v_on;
  if v_on is null then return jsonb_build_object('missing', true); end if;
  return jsonb_build_object('id', p_id, 'is_on', v_on);
end $$;

revoke all on function public.shop_collection_on(bigint, boolean) from public, anon;
grant execute on function public.shop_collection_on(bigint, boolean) to authenticated, service_role;
