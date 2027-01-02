-- 0462 · SF-020 · v1 · 3c62fdc94e49 · 31 ديسمبر 2026
-- صور الزبون: صف لكل رفعة، والمسار والحد على السيرفر، والتخزين الخاص بحدوده هو، والتنضيفة اللي بتشيل المتروك.
-- **اقرا:** العقد §3.2 (`photo_start` · `photo_done` · `photo_drop`) و§4 (قيمة الإجابة) · القاعدة G14 · بريف SF-020 §3.

-- ---------------------------------------------------------------- الرفعات

create table if not exists public.shop_uploads (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  path text not null,
  product_id bigint,
  field text,
  mime text,
  bytes bigint,
  w int,
  h int,
  state text not null default 'waiting' check (state in ('waiting', 'ready', 'gone')),
  order_id bigint references public.orders (id) on delete set null,
  made_at timestamptz not null default now(),
  done_at timestamptz,
  gone_at timestamptz
);

comment on table public.shop_uploads is
  'صور الزبون (SF-020): صف لكل رفعة. التوكن نفسه مابيتخزنش، الـ hash بتاعه هو المفتاح. مفيش صف = مفيش صورة.';
comment on column public.shop_uploads.path is
  'المسار من السيرفر: new/<uuid>.<ext>. الاسم عشوائي، ومفيش لينك عام.';
comment on column public.shop_uploads.state is
  'waiting = اتطلب لينك ولسه، ready = الملف اتقرا واتأكد، gone = اترفض أو اتمسح.';
comment on column public.shop_uploads.order_id is
  'الأوردر اللي الصورة اتكتبت عليه. صورة على أوردر مابتتاخدش تاني.';

-- صاحب الرفعة: نفس بصمة الجهاز اللي place بتستعملها، فالصورة مابتتحجزش في أوردر حد تاني ولو التوكن اتسرّب
alter table public.shop_uploads add column if not exists tag text;
comment on column public.shop_uploads.tag is
  'بصمة الجهاز اللي رفعت (SF-020): الحجز في shop_place بيشترطها، فالتوكن لوحده مايكفيش.';

alter table public.shop_uploads enable row level security;
revoke all on public.shop_uploads from public, anon, authenticated;
grant all on public.shop_uploads to service_role;

create index if not exists shop_uploads_open_idx on public.shop_uploads (made_at) where order_id is null;
create index if not exists shop_uploads_order_idx on public.shop_uploads (order_id) where order_id is not null;

-- ---------------------------------------------------------------- الـ bucket: الحدود عليه هو، مش على اللينك

do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $s$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
               values ('shop-uploads', 'shop-uploads', false, 15728640,
                       '{image/jpeg,image/png,image/webp}')
               on conflict (id) do update set public = false, file_size_limit = 15728640,
                 allowed_mime_types = '{image/jpeg,image/png,image/webp}'$s$;
  end if;
end $storage$;

-- ---------------------------------------------------------------- الرفع: طلب، ثم تأكيد بعد ما السيرفر يقرا الملف

-- طلب رفعة: صف waiting بالمسار اللي السيرفر اختاره، والتوكن اللي اتولد في الدالة
create or replace function public.shop_upload_new(p jsonb) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_id uuid;
  v_path text;
begin
  v_path := 'new/' || replace(coalesce(p->>'id', gen_random_uuid()::text), '-', '') || '.' || coalesce(p->>'ext', 'jpg');
  insert into public.shop_uploads (token_hash, path, product_id, field, mime, bytes, tag)
  values (p->>'token_hash', v_path, (p->>'product')::bigint, p->>'field', p->>'mime', (p->>'bytes')::bigint,
          nullif(p->>'tag', ''))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'path', v_path);
end;
$$;

comment on function public.shop_upload_new(jsonb) is
  'صف رفعة جديد: المسار من السيرفر (new/<عشوائي>.<امتداد>)، والتوكن محفوظ كـ hash. بيرجع id وpath.';
revoke execute on function public.shop_upload_new(jsonb) from public, anon, authenticated;
grant execute on function public.shop_upload_new(jsonb) to service_role;

-- الملف اتقرا: النوع والأبعاد والحجم اللي السيرفر شافهم، والصف بيبقى ready أو gone
create or replace function public.shop_photo_taken(p jsonb) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_row public.shop_uploads;
  v_ok boolean;
begin
  select * into v_row from public.shop_uploads where token_hash = p->>'token_hash' for update;
  if v_row.id is null or v_row.state <> 'waiting' then
    return null;
  end if;
  -- الملف لازم يكون بنفس اللي اتقال: النوع والحجم. والأبعاد أقل من 40 مليون بكسل
  v_ok := coalesce(v_row.mime, '') = coalesce(p->>'mime', '')
    and coalesce(v_row.bytes, -1) = coalesce((p->>'bytes')::bigint, -2)
    and coalesce((p->>'w')::int, 0) > 0 and coalesce((p->>'h')::int, 0) > 0
    and (p->>'w')::int * (p->>'h')::int <= 40000000;
  if not v_ok then
    update public.shop_uploads set state = 'gone', gone_at = now() where id = v_row.id;
    return null;
  end if;
  update public.shop_uploads set state = 'ready', done_at = now(),
    w = (p->>'w')::int, h = (p->>'h')::int, mime = p->>'mime', bytes = (p->>'bytes')::bigint
   where id = v_row.id;
  return jsonb_build_object('id', v_row.id, 'w', (p->>'w')::int, 'h', (p->>'h')::int);
end;
$$;

comment on function public.shop_photo_taken(jsonb) is
  'تأكيد رفعة بعد ما السيرفر قرا الملف: النوع والحجم والأبعاد لازم يطابقوا، وإلا الصف gone والملف بيتمسح.';
revoke execute on function public.shop_photo_taken(jsonb) from public, anon, authenticated;
grant execute on function public.shop_photo_taken(jsonb) to service_role;

-- مسح رفعة من الزبون: بس اللي لسه ماليهاش أوردر
create or replace function public.shop_upload_drop(p_token_hash text) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_id uuid;
begin
  update public.shop_uploads set state = 'gone', gone_at = now()
   where token_hash = p_token_hash and order_id is null and state <> 'gone'
  returning id into v_id;
  return v_id is not null;
end;
$$;

comment on function public.shop_upload_drop(text) is
  'مسح صورة لسه ماليهاش أوردر. صورة على أوردر = false (واللي برة بيرد 404).';
revoke execute on function public.shop_upload_drop(text) from public, anon, authenticated;
grant execute on function public.shop_upload_drop(text) to service_role;

-- ---------------------------------------------------------------- التنضيفة: من التخزين نفسه، مش من الجدول

-- المسارات اللي بتتمسح: ملف تحت new/ عدّى 3 ساعات ومالوش صف ready، أو عدّى 48 ساعة ومالوش أوردر، وملف بلا صف خالص.
-- التخزين مش موجود في كل مكان (PGlite في الاختبارات): لو مفيش storage.objects، الجزء ده بيتخطى بدل ما الدالة تفشل.
create or replace function public.shop_upload_plan(p_limit int default 200) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_most int := greatest(1, least(coalesce(p_limit, 200), 1000));
  v_paths jsonb;
  v_ids jsonb;
  v_loose jsonb := '[]'::jsonb;
begin
  with gone as (
    select u.id, u.path from public.shop_uploads u
     where u.order_id is null and u.state in ('waiting', 'gone')
       and u.made_at < now() - interval '3 hours'
     order by u.made_at limit v_most
  ), old as (
    select u.id, u.path from public.shop_uploads u
     where u.order_id is null and u.made_at < now() - interval '48 hours'
     order by u.made_at limit v_most
  ), all_of as (
    select path, id from gone union select path, id from old
  )
  select coalesce(jsonb_agg(path), '[]'::jsonb), coalesce(jsonb_agg(id) filter (where id is not null), '[]'::jsonb)
    into v_paths, v_ids from all_of;
  if to_regclass('storage.objects') is not null then
    execute $q$select coalesce(jsonb_agg(o.name), '[]'::jsonb) from (
               select o.name from storage.objects o
                where o.bucket_id = 'shop-uploads' and o.name like 'new/%'
                  and not exists (select 1 from public.shop_uploads u where u.path = o.name)
                limit $1) o$q$
      into v_loose using v_most;
  end if;
  return jsonb_build_object('paths', v_paths || v_loose, 'ids', v_ids);
end;
$$;

comment on function public.shop_upload_plan(int) is
  'الخطة: مسارات بتتمسح من التخزين (متروكة 3 ساعات أو 48 ساعة، وملفات بلا صف) والصفوف اللي بتتقفل.';
revoke execute on function public.shop_upload_plan(int) from public, anon, authenticated;
grant execute on function public.shop_upload_plan(int) to service_role;

-- التأكيد بعد المسح: الصفوف اللي اتمسح ملفها بتتقفل
create or replace function public.shop_upload_done(p_ids uuid[]) returns int
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_n int;
begin
  update public.shop_uploads set state = 'gone', gone_at = now()
   where id = any (coalesce(p_ids, '{}')) and state <> 'gone' and order_id is null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

comment on function public.shop_upload_done(uuid[]) is
  'بعد مسح الملفات: الصفوف المتروكة بتتقفل، واللي على أوردر مابتتمسحش.';
revoke execute on function public.shop_upload_done(uuid[]) from public, anon, authenticated;
grant execute on function public.shop_upload_done(uuid[]) to service_role;

-- الصور الجاهزة لمنتج وسطر: بتستخدمها shop_facts وplace
create or replace function public.shop_uploads_ready(p_hashes text[]) returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select coalesce(jsonb_agg(jsonb_build_object('token_hash', u.token_hash, 'state', u.state,
           'order_id', u.order_id, 'w', u.w, 'h', u.h)), '[]'::jsonb)
    from public.shop_uploads u
   where u.token_hash = any (coalesce(p_hashes, '{}'))
$$;

comment on function public.shop_uploads_ready(text[]) is
  'حالة صور ب الـ hash: ready ولا لأ، وعلى أوردر ولا لسه — للقراءة بس، ومفيش توكن بيخرج منها.';
revoke execute on function public.shop_uploads_ready(text[]) from public, anon, authenticated;
grant execute on function public.shop_uploads_ready(text[]) to service_role;

-- ---------------------------------------------------------------- اللي بيتشال واللي بيتمسح

do $wipe$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%shop_uploads%' then return; end if;
  d := replace(d, ') v(section, tbl)', $$, ('cs', 'shop_uploads')$$ || ') v(section, tbl)');
  if d not like '%shop_uploads%' then raise exception '0462: data_wipe_map has no values list to extend'; end if;
  execute d;
end $wipe$;

-- صور الأوردر بتتمسح بعد 180 يوم من ما الأوردر يكمل، والمتروك بعد 48 ساعة (التنضيفة بتشيل الملفات)
do $clean$
declare d text;
begin
  select pg_get_functiondef('public.data_cleanup(uuid[], bigint[], uuid[])'::regprocedure) into d;
  if d is null or d like '%shop_uploads%' then return; end if;
  d := replace(d, '  return n;',
    $$  delete from public.shop_uploads u using public.orders o
       where u.order_id = o.id and o.placed_at < now() - interval '180 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('shop_uploads', c);
  return n;$$);
  if d not like '%shop_uploads%' then raise exception '0462: data_cleanup has no return to extend'; end if;
  execute d;
end $clean$;

-- ---------------------------------------------------------------- shop_facts: الأساس من 0457، وفوقيه الصور والطقم

-- What a cart needs beside 0457's own facts: how many photos a line asks for and how many of them are ready and on no
-- order yet (brief SF-020 §2.5: a line whose photos are short is refused, and the page asks for them again), and the kit
-- a line is (SF-037 §3), or null.
create or replace function public.shop_facts(p_lang text, p_lines jsonb, p_codes text[]) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
declare
  v jsonb;
begin
  v := public.shop_facts_base(p_lang, p_lines, p_codes);
  return v || jsonb_build_object('lines', coalesce((
    select jsonb_agg(
      (case when coalesce(jsonb_array_length(i.value->'photos'), 0) = 0 then l.value
      else l.value || jsonb_build_object('photos', jsonb_build_object(
        'asked', jsonb_array_length(i.value->'photos'),
        'ready', coalesce((
          select count(*) from public.shop_uploads u
           where u.token_hash = any (select jsonb_array_elements_text(i.value->'photos'))
             and u.state = 'ready' and u.order_id is null), 0)))
      end) || jsonb_build_object('bundle', public.shop_kit_of((l.value->>'id')::bigint))
      order by l.ord)
      from jsonb_array_elements(coalesce(v->'lines', '[]'::jsonb)) with ordinality l(value, ord)
      join jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality i(value, ord2)
        on i.ord2 = l.ord), '[]'::jsonb));
end;
$$;

comment on function public.shop_facts(text, jsonb, text[]) is
  'زي 0457، وزيادة: كل سطر بيقول كام صورة طالب وكام واحدة منهم جاهزة ومالهاش أوردر (SF-020)، والطقم اللي فيه (SF-037).';

revoke execute on function public.shop_facts(text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.shop_facts(text, jsonb, text[]) to service_role;

-- ---------------------------------------------------------------- هل المنتج فيه الخانة دي؟

-- المنتج فيه خانة صور بالـ id ده؟ (brief §3.2: photo_start بترفض منتج مالوش الخانة)
create or replace function public.shop_photo_field_ok(p_product bigint, p_field text) returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with one as (
    select o.cats from public.sf_open('ar', array[p_product]) o where o.id = p_product
  )
  select exists (
    select 1 from one, jsonb_array_elements(public.sf_fields(p_product, coalesce(one.cats, '{}'), 'ar')) f
     where f->>'id' = coalesce(p_field, '') and f->>'kind' = 'photos')
$$;

comment on function public.shop_photo_field_ok(bigint, text) is
  'المنتج فيه خانة صور بالاسم ده؟ photo_start بترفض غيره، فاللي برة مايقدرش يستعملنا مخزن.';
revoke execute on function public.shop_photo_field_ok(bigint, text) from public, anon, authenticated;
grant execute on function public.shop_photo_field_ok(bigint, text) to service_role;

-- صف الرفعة بالتوكن: photo_done بيسأل عنه قبل ما يقرا الملف
create or replace function public.shop_upload_row(p_token_hash text) returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select jsonb_build_object('id', u.id, 'path', u.path, 'mime', u.mime, 'bytes', u.bytes, 'state', u.state)
    from public.shop_uploads u
   where u.token_hash = p_token_hash and u.state = 'waiting'
$$;

comment on function public.shop_upload_row(text) is
  'صف رفعة لسه مستنية: المسار والنوع والحجم اللي اتقالوا. مفيش صف = مفيش رفعة (أو خلصت).';
revoke execute on function public.shop_upload_row(text) from public, anon, authenticated;
grant execute on function public.shop_upload_row(text) to service_role;

-- ---------------------------------------------------------------- اللي بيشوف الصور

-- صور أوردر للفريق: نفس شرط الأوردر نفسه (orders.view)، ولو مفيش الشرط مفيش صف — نفس رد الأوردر الغلط.
create or replace function public.shop_photos_of(p_order bigint)
returns table (id uuid, line bigint, name text, path text)
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' then
    return;
  end if;
  return query
    select u.id, oi.id, coalesce(nullif(u.field, ''), 'photo'), u.path
      from public.order_items oi
      join lateral (
        select jsonb_array_elements_text(
          case when jsonb_typeof(e.obj -> 'value') = 'array' then e.obj -> 'value'
               else jsonb_build_array(e.obj -> 'value') end) as one
          from jsonb_array_elements(coalesce(oi.answers, '[]'::jsonb)) as e(obj)
      ) x on true
      join public.shop_uploads u on u.id::text = x.one
     where oi.order_id = p_order and coalesce(oi.removed, false) = false and u.state = 'ready'
     order by oi.id, u.done_at, u.id;
end;
$$;

comment on function public.shop_photos_of(bigint) is
  'صور أوردر للفريق (SF-020): orders.view هي الشرط، ومفيش صف لو الشرط مش موجود — زي الأوردر اللي مش موجود.';

revoke execute on function public.shop_photos_of(bigint) from public, anon;
grant execute on function public.shop_photos_of(bigint) to authenticated, service_role;

-- صور خط المبتكر: الخط بتاعه بس، ومابيشوفش خط حد تاني ولو كان في نفس الأوردر.
create or replace function public.shop_photos_vendor(p_order bigint, p_vendor uuid)
returns table (id uuid, line bigint, name text, path text)
language sql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
  select u.id, oi.id, coalesce(nullif(u.field, ''), 'photo'), u.path
    from public.order_items oi
    join lateral (
      select jsonb_array_elements_text(
        case when jsonb_typeof(e.obj -> 'value') = 'array' then e.obj -> 'value'
             else jsonb_build_array(e.obj -> 'value') end) as one
        from jsonb_array_elements(coalesce(oi.answers, '[]'::jsonb)) as e(obj)
    ) x on true
    join public.shop_uploads u on u.id::text = x.one
   where oi.order_id = p_order and oi.vendor_id = p_vendor and coalesce(oi.removed, false) = false
     and u.state = 'ready'
   order by oi.id, u.done_at, u.id;
$$;

comment on function public.shop_photos_vendor(bigint, uuid) is
  'صور خط المبتكر (SF-020): p_vendor من توكن البوابة، ومابيرجعش غير سطوره هو.';

revoke execute on function public.shop_photos_vendor(bigint, uuid) from public, anon, authenticated;
grant execute on function public.shop_photos_vendor(bigint, uuid) to service_role;

-- صور سطور المبتكر: بنفس الخطوط اللي جابها (ids)، وp_vendor من توكن البوابة — خط حد تاني مابيرجعش
create or replace function public.shop_photos_lines(p_lines bigint[], p_vendor uuid)
returns table (id uuid, line bigint, name text, path text)
language sql
security definer
set search_path = public, pg_temp
set jit = off
stable
as $$
  select u.id, oi.id, coalesce(nullif(u.field, ''), 'photo'), u.path
    from public.order_items oi
    join lateral (
      select jsonb_array_elements_text(
        case when jsonb_typeof(e.obj -> 'value') = 'array' then e.obj -> 'value'
             else jsonb_build_array(e.obj -> 'value') end) as one
        from jsonb_array_elements(coalesce(oi.answers, '[]'::jsonb)) as e(obj)
    ) x on true
    join public.shop_uploads u on u.id::text = x.one
   where oi.id = any (p_lines) and oi.vendor_id = p_vendor and coalesce(oi.removed, false) = false
     and u.state = 'ready'
   order by oi.id, u.done_at, u.id;
$$;

comment on function public.shop_photos_lines(bigint[], uuid) is
  'صور سطور المبتكر (SF-020) لبوابة المبتكر: نفس السطور اللي طلبها، وخطّه هو بس.';

revoke execute on function public.shop_photos_lines(bigint[], uuid) from public, anon, authenticated;
grant execute on function public.shop_photos_lines(bigint[], uuid) to service_role;


-- كل إجابة صور بتتخزن بالـ uuid بس (البريف §3.6): التوكن مابيدخلش order_items.answers أبدًا، فاللي الزبون بيقراه
-- في الشكر وحسابي والإيميل مافيهوش مفتاح حد.
create or replace function public.shop_answers_ids(p_answers jsonb, p_map jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $fn$
  select coalesce(jsonb_agg(
    case when jsonb_typeof(a.value -> 'value') = 'array' then
      a.value || jsonb_build_object('value', coalesce((
        select jsonb_agg(coalesce(p_map ->> x, x)) from jsonb_array_elements_text(a.value -> 'value') x), '[]'::jsonb))
    else a.value end order by a.ord), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb)) with ordinality as a(value, ord);
$fn$;

comment on function public.shop_answers_ids(jsonb, jsonb) is
  'إجابات السطر زي ما هي، وأي مصفوفة فيها توكن صور بتبقى uuid الصورة (SF-020).';

revoke execute on function public.shop_answers_ids(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.shop_answers_ids(jsonb, jsonb) to service_role;
