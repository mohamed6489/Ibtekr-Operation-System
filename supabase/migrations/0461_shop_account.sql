-- 0461 · SF-036 · v1 · 3c62fdc94e49 · 31 ديسمبر 2026
-- حسابي: أوردرات الزبون، وعناوينه المحفوظة، والتتبع من غير دخول. كل دالة بتاخد hash الجلسة مش التليفون،
-- وشرط «بتاعه» جوه الـ SQL: جلسة رقم تاني = null، واللي برة بيرد 404.
-- **اقرا:** العقد §3.2 و§3.3 و§4 (order) · بريف SF-036 §2 و§4.

-- ---------------------------------------------------------------- العناوين

create table if not exists public.shop_addresses (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  name text not null default '',
  to_phone text,
  state text,
  area text,
  street text not null default '',
  mark text,
  is_first boolean not null default false,
  made_at timestamptz not null default now(),
  used_at timestamptz
);

comment on table public.shop_addresses is
  'عناوين الزبون المحفوظة (SF-036): 10 لكل رقم، وواحد أساسي، واللي ماتستعملش 180 يوم بيتشال.';
comment on column public.shop_addresses.phone is
  'التليفون بعد norm_phone: هو الهوية كلها، ومفيش صف عميل جديد بيتعمل من الدخول.';
comment on column public.shop_addresses.is_first is
  'العنوان الأساسي: واحد بس لكل رقم، وبيتبدل لما الزبون يحفظ غيره كأساسي.';

alter table public.shop_addresses enable row level security;
revoke all on public.shop_addresses from anon, authenticated;
grant all on public.shop_addresses to service_role;

-- واحد أساسي بس لكل رقم
create unique index if not exists shop_addresses_one_first
  on public.shop_addresses (phone) where is_first;
create index if not exists shop_addresses_phone_idx on public.shop_addresses (phone, made_at desc);

-- ---------------------------------------------------------------- الأوردرات

-- أوردراته: نفس التليفون بعد norm_phone، مش متشال، من القديم (ووكومرس) والجديد — 10 في الصفحة
create or replace function public.shop_my_orders(p_session text, p_page int default 1) returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with me as (
    select public.shop_session_phone(p_session) as phone
  ), mine as (
    select o.id, o.number, o.placed_at, o.woo_status, o.total
      from public.orders o, me
     where me.phone is not null
       and public.norm_phone(o.customer_phone) = me.phone
       and o.deleted_at is null
     order by o.placed_at desc nulls last, o.id desc
    offset (greatest(1, coalesce(p_page, 1)) - 1) * 10 limit 10
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'number', m.number,
    'at', m.placed_at,
    'status', m.woo_status,
    'total', m.total,
    'pics', coalesce((
      select jsonb_agg(jsonb_build_object('pic', i.store->'pic', 'path', i.store->>'path'))
        from (select store from public.order_items where order_id = m.id and not removed
               and store->'pic' is not null order by id limit 3) i), '[]'::jsonb)
  ) order by m.placed_at desc nulls last, m.id desc), '[]'::jsonb)
    from mine m
$$;

comment on function public.shop_my_orders(text, int) is
  'أوردرات صاحب الجلسة، 10 في الصفحة: الرقم واليوم والحالة والإجمالي و3 صور. جلسة غلط = مصفوفة فاضية.';

-- أوردر واحد بعينه، وبس لو بتاعه. عمره أكتر من 90 يوم = الاسم والعنوان والتليفون وإجابات التخصيص والصور مغطّيين
create or replace function public.shop_my_order(p_session text, p_number text) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text := public.shop_session_phone(p_session);
  v_number text := regexp_replace(coalesce(p_number, ''), '^\s*IB-?', '', 'i');
  v_id bigint;
  v_old boolean;
  v_view jsonb;
begin
  if coalesce(v_phone, '') = '' or v_number !~ '^\d{1,12}$' then
    return null;
  end if;
  select o.id, coalesce(o.placed_at < now() - interval '90 days', false) into v_id, v_old
    from public.orders o
   where o.number = v_number and o.deleted_at is null
     and public.norm_phone(o.customer_phone) = v_phone;
  if v_id is null then
    return null;
  end if;
  v_view := public.shop_order_view(v_id);
  if v_view is null then
    return null;
  end if;
  -- الشريحة ممكن تكون اتباعت لحد تاني: الأوردر القديم بيفضل يبان، وبس من غير اللي بيعرّف صاحبه
  if v_old then
    v_view := v_view
      || jsonb_build_object('first', null)
      || jsonb_build_object('to', (v_view->'to') - 'name' - 'street' || jsonb_build_object('name', '', 'street', ''));
    v_view := jsonb_set(v_view, '{lines}', coalesce((
      select jsonb_agg(l - 'answers' - 'pic' - 'picked')
        from jsonb_array_elements(v_view->'lines') l), '[]'::jsonb));
  end if;
  return v_view;
end;
$$;

comment on function public.shop_my_order(text, text) is
  'أوردر صاحب الجلسة بشكله الكامل (shop_order_view)، أو null لو مش بتاعه. فوق 90 يوم: الاسم والعنوان والتليفون والإجابات والصور مغطّيين.';

-- ---------------------------------------------------------------- العناوين: حفظ ومسح وقايمة

create or replace function public.shop_addresses_of(p_session text) returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with me as (select public.shop_session_phone(p_session) as phone)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'name', a.name, 'to_phone', a.to_phone, 'state', a.state, 'area', a.area,
    'street', a.street, 'mark', a.mark, 'first', a.is_first) order by a.is_first desc, a.made_at desc), '[]'::jsonb)
    from public.shop_addresses a, me
   where me.phone is not null and a.phone = me.phone
$$;

comment on function public.shop_addresses_of(text) is
  'عناوين صاحب الجلسة: الأساسي الأول، وبعده الأحدث. جلسة غلط = مصفوفة فاضية.';

-- حفظ عنوان: جديد أو تعديل، وقايمة العناوين كلها بترجع
create or replace function public.shop_address_save(p_session text, p jsonb) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text := public.shop_session_phone(p_session);
  v_count int;
  v_first boolean := coalesce((p->>'first')::boolean, false);
  v_id uuid;
begin
  if coalesce(v_phone, '') = '' then
    return null;
  end if;
  if coalesce(trim(p->>'street'), '') = '' then
    raise exception 'shop: an address needs a street' using errcode = '22023';
  end if;
  select count(*) into v_count from public.shop_addresses where phone = v_phone;
  -- أول عنوان بيبقى الأساسي من غير ما حد يقول
  if v_count = 0 then
    v_first := true;
  end if;
  -- 10 لكل رقم: الـ 11 مرفوض
  if v_count >= 10 and coalesce(p->>'id', '') = '' then
    raise exception 'shop: ten addresses are the most' using errcode = '22023';
  end if;
  if v_first then
    update public.shop_addresses set is_first = false where phone = v_phone and is_first;
  end if;
  v_id := nullif(p->>'id', '')::uuid;
  if v_id is null then
    insert into public.shop_addresses (phone, name, to_phone, state, area, street, mark, is_first)
    values (v_phone, coalesce(trim(p->>'name'), ''), nullif(trim(p->>'to_phone'), ''),
            nullif(trim(p->>'state'), ''), nullif(trim(p->>'area'), ''), trim(p->>'street'),
            nullif(trim(p->>'mark'), ''), v_first)
    returning id into v_id;
  else
    -- تعديل عنوان بشرط إنه بتاعه، وإلا مفيش صف
    update public.shop_addresses a
       set name = coalesce(trim(p->>'name'), a.name), to_phone = nullif(trim(p->>'to_phone'), ''),
           state = nullif(trim(p->>'state'), ''), area = nullif(trim(p->>'area'), ''),
           street = trim(p->>'street'), mark = nullif(trim(p->>'mark'), ''), is_first = v_first,
           used_at = now()
     where a.id = v_id and a.phone = v_phone;
    if not found then
      return null;
    end if;
  end if;
  return public.shop_addresses_of(p_session);
end;
$$;

comment on function public.shop_address_save(text, jsonb) is
  'حفظ عنوان (جديد أو تعديل): أول عنوان أساسي، و10 لكل رقم، والتعديل بس على عنوان صاحب الجلسة. بيرجع القايمة كلها.';

-- مسح عنوان، وقايمة العناوين كلها بترجع
create or replace function public.shop_address_drop(p_session text, p_id uuid) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text := public.shop_session_phone(p_session);
  v_was_first boolean;
begin
  if coalesce(v_phone, '') = '' then
    return null;
  end if;
  delete from public.shop_addresses a where a.id = p_id and a.phone = v_phone
    returning a.is_first into v_was_first;
  if not found then
    return null;
  end if;
  -- الأساسي اتمسح: الأحدث بياخد مكانه، فمفيش رقم من غير أساسي
  if v_was_first then
    update public.shop_addresses a set is_first = true
     where a.id = (select id from public.shop_addresses where phone = v_phone order by made_at desc limit 1);
  end if;
  return public.shop_addresses_of(p_session);
end;
$$;

comment on function public.shop_address_drop(text, uuid) is
  'مسح عنوان صاحب الجلسة. الأساسي اتمسح = الأحدث بيبقى أساسي. عنوان حد تاني = null.';

-- ---------------------------------------------------------------- التتبع من غير دخول

create or replace function public.shop_track(p_number text, p_phone text) returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with asked as (
    select regexp_replace(coalesce(p_number, ''), '^\s*IB-?', '', 'i') as number,
           public.norm_phone(p_phone) as phone
  )
  -- أوردر ووكومرس مالوش صف في shop_orders: حالته من الأوردر نفسه، وميعاده ولينك شحنته null (البريف §2)
  select jsonb_build_object(
    'status', coalesce(o.woo_status, o.status),
    'eta', s.sums->'eta',
    'ship', jsonb_build_object('url', s.sums->'ship'->>'url')
  )
    from public.orders o
    left join public.shop_orders s on s.order_id = o.id
    cross join asked
   where asked.number ~ '^\d{1,12}$' and coalesce(asked.phone, '') <> ''
     and o.number = asked.number
     and public.norm_phone(o.customer_phone) = asked.phone
     and o.deleted_at is null
$$;

comment on function public.shop_track(text, text) is
  'التتبع برقم الأوردر والتليفون مع بعض: الحالة وميعاد التسليم ولينك الشحنة وبس — مفيش اسم ولا عنوان ولا منتجات ولا سعر.';

-- ---------------------------------------------------------------- الصلاحيات

revoke execute on function public.shop_my_orders(text, int) from public, anon, authenticated;
revoke execute on function public.shop_my_order(text, text) from public, anon, authenticated;
revoke execute on function public.shop_addresses_of(text) from public, anon, authenticated;
revoke execute on function public.shop_address_save(text, jsonb) from public, anon, authenticated;
revoke execute on function public.shop_address_drop(text, uuid) from public, anon, authenticated;
revoke execute on function public.shop_track(text, text) from public, anon, authenticated;

grant execute on function public.shop_my_orders(text, int) to service_role;
grant execute on function public.shop_my_order(text, text) to service_role;
grant execute on function public.shop_addresses_of(text) to service_role;
grant execute on function public.shop_address_save(text, jsonb) to service_role;
grant execute on function public.shop_address_drop(text, uuid) to service_role;
grant execute on function public.shop_track(text, text) to service_role;

-- ---------------------------------------------------------------- اللي بيتشال واللي بيتمسح

-- «مسح البيانات» بيمسح العناوين مع العميل (طريقة 0325 و0380: التعريف بيتpatch، ما بيتكتبش من الأول)
do $wipe$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%shop_addresses%' then return; end if;
  d := replace(d, ') v(section, tbl)', $$, ('cs', 'shop_addresses')$$ || ') v(section, tbl)');
  if d not like '%shop_addresses%' then raise exception '0461: data_wipe_map has no values list to extend'; end if;
  execute d;
end $wipe$;

-- العنوان اللي ماتستعملش 180 يوم بيتشال: هو نسخة من عنوان الأوردر، والأوردر نفسه بيفضل
do $clean$
declare d text;
begin
  select pg_get_functiondef('public.data_cleanup(uuid[], bigint[], uuid[])'::regprocedure) into d;
  if d is null or d like '%shop_addresses%' then return; end if;
  d := replace(d, '  return n;',
    $$  delete from public.shop_addresses where coalesce(used_at, made_at) < now() - interval '180 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('shop_addresses', c);
  return n;$$);
  if d not like '%shop_addresses%' then raise exception '0461: data_cleanup has no return to extend'; end if;
  execute d;
end $clean$;
