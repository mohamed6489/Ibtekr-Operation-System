-- 0457 · SF-017 · v1 · 3c62fdc94e49 · 30 ديسمبر 2026
-- باب الكتابة: عدّاد الحدود اللي كل فعل بيمر عليه قبل ما يلمس حاجة.
-- العقد §3.3: العدّ بالجهاز والموقع والحاجة نفسها، والنافذة بتتحسب من الساعة، والتنضيف يومين.
-- مفيش policy: `service_role` بس، و`anon` و`authenticated` مالهمش أي حق على الجدول ولا على الدوال.

create table if not exists public.shop_rate (
  what text not null check (what ~ '^[a-z][a-z0-9_]{1,29}$'),
  tag text not null check (length(tag) between 1 and 120),
  slot timestamptz not null,
  n int not null default 0 check (n >= 0),
  primary key (what, tag, slot)
);

comment on table public.shop_rate is 'عدّاد الحدود: فعل · وسم · نافذة، وعدد اللي عدّى فيها.';
comment on column public.shop_rate.slot is 'بداية النافذة، مش وقت آخر زيادة: عشان النافذة تقفل في معادها.';
comment on column public.shop_rate.tag is 'مين بيعدّ: HMAC بمفتاح store-rate وجواه يوم القاهرة، أو الجهاز، أو الحاجة نفسها.';

alter table public.shop_rate enable row level security;

create index if not exists shop_rate_slot on public.shop_rate (slot);

-- بيعدّ واحدة ويقول مسموحة ولا لأ: `true` معناها عدّى، و`false` معناها وقف عند الحد.
-- النافذة محسوبة من الساعة (`p_minutes` دقيقة)، والزيادة في سطر واحد بـ `on conflict`،
-- فالطلبات المتزامنة بتعدّ بالظبط من غير ما تقرا وتكتب بعضها.
create or replace function public.shop_rate_take(p_what text, p_tag text, p_most int, p_minutes int)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_slot timestamptz;
  v_n int;
begin
  if p_most is null or p_minutes is null or p_minutes < 1 or p_tag is null or p_tag = '' then
    return false;
  end if;
  v_slot := to_timestamp(floor(extract(epoch from clock_timestamp()) / (p_minutes * 60)) * (p_minutes * 60));
  insert into public.shop_rate as r (what, tag, slot, n)
  values (p_what, p_tag, v_slot, 1)
  on conflict (what, tag, slot) do update set n = r.n + 1
  returning r.n into v_n;
  return v_n <= p_most;
end;
$$;

comment on function public.shop_rate_take(text, text, int, int) is
  'بيعدّ واحدة في نافذة p_minutes ويقول مسموحة ولا لأ. الحد بيتطلب human الأول، فالعدّ مايقفلش لوحده.';

-- بيبص من غير ما يعدّ: كام واحدة عدّت في النافذة دي.
create or replace function public.shop_rate_look(p_what text, p_tag text, p_minutes int)
returns int
language sql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
  select coalesce(sum(r.n), 0)::int
  from public.shop_rate r
  where r.what = p_what
    and r.tag = p_tag
    and r.slot >= to_timestamp(floor(extract(epoch from clock_timestamp()) / (p_minutes * 60)) * (p_minutes * 60));
$$;

comment on function public.shop_rate_look(text, text, int) is
  'كام واحدة عدّت في النافذة الحالية، من غير زيادة.';

revoke all on table public.shop_rate from public, anon, authenticated;
grant select, insert, update, delete on table public.shop_rate to service_role;
revoke execute on function public.shop_rate_take(text, text, int, int) from public, anon, authenticated;
revoke execute on function public.shop_rate_look(text, text, int) from public, anon, authenticated;
grant execute on function public.shop_rate_take(text, text, int, int) to service_role;
grant execute on function public.shop_rate_look(text, text, int) to service_role;

-- مناطق التوصيل: بتمتلي من بوسطة مع أول تشغيلة في اليوم (SF-035)، والقراية منها هنا.
-- المفتاح (المحافظة، المنطقة)، والاسم بلغتين: الصفحة بتاخد لغتها والسطر بيفضل بمعرّفه.
create table if not exists public.shop_areas (
  state text not null check (state ~ '^[A-Z]{2}-[0-9]{2}$'),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name_ar text not null check (length(name_ar) between 1 and 120),
  name_en text not null check (length(name_en) between 1 and 120),
  primary key (state, id)
);

comment on table public.shop_areas is 'مناطق التوصيل: محافظة · معرّف المنطقة · الاسم بلغتين.';
comment on column public.shop_areas.id is 'معرّف بوسطة للمنطقة، مش رقم: بيفضل زي ما هو في العنوان.';

alter table public.shop_areas enable row level security;

-- صفحة الدفع: المحافظات بلغة الصفحة، وخانات العنوان بترتيبها، وطرق الدفع الشغّالة، والعربون، والكلام.
-- الشكل اللي الصفحة بتقراه من واحد: `states` · `fields` · `pays` · `deposit` · `words`.
-- اللي مش في المستند بييجي من العقد: خانات العنوان الستة، وطريقة الدفع الوحيدة الشغّالة دلوقتي.
create or replace function public.sf_checkout(lang text) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
declare
  v_lang text := case when $1 = 'ar' then 'ar' else 'en' end;
  v_doc jsonb;
begin
  if not public.sf_door() then
    return null;
  end if;
  select d.live into v_doc from public.shop_docs d where d.kind = 'checkout' and d.key = '';
  if v_doc is null then
    return null;
  end if;
  return jsonb_build_object(
    'states', coalesce((
      select jsonb_agg(jsonb_build_object('code', s.value->>'code', 'label', s.value->>v_lang)
        order by s.value->>'code')
      from jsonb_array_elements(coalesce(v_doc->'states', '[]'::jsonb)) s
    ), '[]'::jsonb),
    'fields', coalesce(v_doc->'fields', '[
      {"id":"name","required":true},{"id":"phone","required":true},{"id":"state","required":true},
      {"id":"area","required":false},{"id":"street","required":true},{"id":"mark","required":false}
    ]'::jsonb),
    'pays', coalesce(v_doc->'pays', '["cod"]'::jsonb),
    'deposit', coalesce(v_doc->'deposit', '{"usual":30,"custom":50}'::jsonb),
    'words', jsonb_build_object(
      'cod', coalesce(v_doc->'cod'->>v_lang, ''),
      'steps', coalesce(v_doc->'steps'->v_lang, '[]'::jsonb)
    )
  );
end;
$$;

comment on function public.sf_checkout(text) is
  'صفحة الدفع (SF-017): المحافظات بلغة الصفحة، وخانات العنوان، وطرق الدفع، والعربون، والكلام.';

-- مناطق محافظة واحدة بلغة الصفحة، بترتيب الاسم: القايمة اللي الصفحة بتنزّل منها.
create or replace function public.sf_areas(state text, lang text) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
declare
  v_lang text := case when $2 = 'ar' then 'ar' else 'en' end;
  v_out jsonb;
begin
  if not public.sf_door() then
    return null;
  end if;
  if state is null or state !~ '^[A-Z]{2}-[0-9]{2}$' then
    return '[]'::jsonb;
  end if;
  select jsonb_agg(jsonb_build_object('id', a.id, 'label', case when v_lang = 'ar' then a.name_ar else a.name_en end)
    order by case when v_lang = 'ar' then a.name_ar else a.name_en end collate "C")
    into v_out
  from public.shop_areas a
  where a.state = $1;
  return coalesce(v_out, '[]'::jsonb);
end;
$$;

comment on function public.sf_areas(text, text) is
  'مناطق محافظة واحدة بلغة الصفحة: معرّف بوسطة والاسم، ومفيش حاجة لمحافظة مالهاش مناطق.';

revoke all on table public.shop_areas from public, anon, authenticated;
grant select, insert, update, delete on table public.shop_areas to service_role;
revoke execute on function public.sf_checkout(text) from public, authenticated;
revoke execute on function public.sf_areas(text, text) from public, authenticated;
grant execute on function public.sf_checkout(text) to anon, service_role;
grant execute on function public.sf_areas(text, text) to anon, service_role;

-- كل اللي الحساب محتاجه في نداء واحد: السطور بأسعارها ومخزونها، والكوبونات اللي في السؤال، والعربون، والشرايح.
-- الرد بيمشي بنفس ترتيب السطور اللي جاله: `IBMoney.quoteOf` بيقابل السطر بمكانه، فسطر مش موجود = `found: false`.
-- الناقص هنا وبيتكمّل في SF-017 نفسه: صاحب المخزون و`left` (قاعدة §2)، والخانات، والميعاد، ومستند الشحن.
create or replace function public.shop_facts_base(p_lang text, p_lines jsonb, p_codes text[]) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
declare
  v_lang text := case when $1 = 'ar' then 'ar' else 'en' end;
  v_lines jsonb := coalesce(p_lines, '[]'::jsonb);
  v_ids bigint[];
  v_out jsonb;
begin
  select coalesce(array_agg(distinct (l.value->>'id')::bigint), '{}')
    into v_ids
  from jsonb_array_elements(v_lines) l
  where (l.value->>'id') ~ '^[0-9]{1,18}$';

  with ask as (
    select l.ord, l.value as one,
           case when (l.value->>'id') ~ '^[0-9]{1,18}$' then (l.value->>'id')::bigint end as pid,
           case when (l.value->>'variation') ~ '^[0-9]{1,18}$' then (l.value->>'variation')::bigint end as vid
    from jsonb_array_elements(v_lines) with ordinality l(value, ord)
  ), open_rows as (
    select * from public.sf_open(v_lang, v_ids)
  ), base as (
    select ask.ord, ask.pid, ask.vid, o.*
    from ask
    left join open_rows o on o.id = ask.pid
  ), twin as (
    -- the same product in the other language, so stock is one number for both
    select b.ord, b.pid,
           least(b.pid, coalesce((p.translation_ids->>'ar')::bigint, b.pid),
                 coalesce((p.translation_ids->>'en')::bigint, b.pid)) as group_id
    from base b join public.products p on p.id = b.pid
  ), group_rows as (
    -- every language row of the group, with what it manages and how much it has left
    select t.ord, t.group_id, p.id as row_id, p.manage_stock, p.stock_quantity, p.backorders
    from twin t
    join public.products p on p.id = t.group_id
      or (case when (p.translation_ids->>'ar') ~ '^[0-9]+$' then (p.translation_ids->>'ar')::bigint end) = t.group_id
      or (case when (p.translation_ids->>'en') ~ '^[0-9]+$' then (p.translation_ids->>'en')::bigint end) = t.group_id
  ), owner_of as (
    select g.ord,
           case when bool_or(g.manage_stock) then 'p:' || g.group_id::text end as owner,
           case when bool_or(g.manage_stock) then min(g.stock_quantity) end as left_qty,
           bool_or(coalesce(g.backorders, 'no') <> 'no') as back
    from group_rows g
    group by g.ord, g.group_id
  ), made as (
    select base.ord,
           jsonb_build_object(
             'found', base.id is not null,
             'name', base.name,
             'path', base.path,
             'pic', case when base.image is null then null
                         else jsonb_build_object('src', base.image, 'set', '') end,
             'price', case when base.vid is null then base.price else v.price end,
             'was', case when base.vid is null then base.was
                         else case when v.regular_price > v.price then v.regular_price end end,
             'stock', case when coalesce(case when base.vid is null then base.in_stock
                                              else v.stock_status = 'instock' end, false)
                           then 'in' else 'out' end,
             'varies', base.kind = 'variable',
             'picked', case when base.vid is null then '[]'::jsonb
                            else coalesce((select jsonb_agg(jsonb_build_object('label', k.key, 'value', k.value))
                                             from jsonb_each_text(v.options) k), '[]'::jsonb) end,
             'fields', case when base.pid is null then '[]'::jsonb
                            else public.sf_fields(base.pid, coalesce(base.cats, '{}'), v_lang) end,
             'store', case when vd.name is null then null else vd.name end,
             'days', coalesce(ld.days, vd.lead_days),
             'class', coalesce(sp.shipping_class, 'plain'),
             'owner', case when own.back then null else own.owner end,
             'left', case when own.back then null else own.left_qty end
           ) as fact
    from base
    left join public.sf_variations v on v.variation_id = base.vid and v.product_id = base.pid
    left join public.sf_products sp on sp.product_id = base.pid
    left join public.vendors vd on vd.id = base.vendor
    left join public.product_lead_days ld on ld.product_id = base.pid
    left join owner_of own on own.ord = base.ord
  )
  select jsonb_agg(made.fact order by made.ord) into v_out from made;

  return jsonb_build_object(
    'lang', v_lang,
    'lines', coalesce(v_out, '[]'::jsonb),
    'coupons', coalesce((
      select jsonb_object_agg(c.code, jsonb_build_object(
        'code', c.code, 'kind', case when c.kind = 'percent' then 'percent' else 'cart' end,
        'amount', c.amount, 'least', c.least, 'most', c.most, 'alone', c.alone,
        'starts_at', c.starts_at, 'ends_at', c.ends_at, 'is_public', c.is_public,
        'uses', c.uses, 'used', c.used, 'first_only', c.first_only,
        'products', to_jsonb(c.products), 'categories', to_jsonb(c.categories),
        'not_categories', to_jsonb(c.not_categories)))
      from public.shop_coupons c
      where c.is_on and c.code = any (coalesce(p_codes, '{}'::text[]))
    ), '{}'::jsonb),
    'deposit', coalesce((select d.live->'deposit' from public.shop_docs d
                          where d.kind = 'checkout' and d.key = ''), '{"usual":null,"custom":null}'::jsonb),
    'free', coalesce((select d.live from public.shop_docs d where d.kind = 'ship' and d.key = 'free'),
                     '{"open":false}'::jsonb),
    'tiers', coalesce((select d.live->'tiers' from public.shop_docs d where d.kind = 'imagine' and d.key = ''),
                      '[]'::jsonb),
    'shipDoc', coalesce((select d.live from public.shop_docs d where d.kind = 'ship' and d.key = ''),
                        '{}'::jsonb),
    'usedBy', null
  );
end;
$$;

comment on function public.shop_facts_base(text, jsonb, text[]) is
  'كل اللي حساب سلة محتاجه في نداء واحد: السطور بأسعارها ومخزونها، والكوبونات اللي في السؤال، والعربون، والشرايح.';

revoke execute on function public.shop_facts_base(text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.shop_facts_base(text, jsonb, text[]) to service_role;
