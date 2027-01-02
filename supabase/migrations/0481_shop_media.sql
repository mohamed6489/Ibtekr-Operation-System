-- 0481 · SF-026 · v1 · 1 يناير 2027
-- الصور: جدول `shop_media` ودواله — صف لكل صورة عندنا، بالمسار والاسم البديل باللغتين، ومن غير صف مفيش صورة.
-- **الرقم 0481 مش `0464` اللي في بريف SF-026:** `0464`–`0403` خدتهم SF-037، و`0478`–`0480` خدتهم SF-038، فاللي بعده فاضي.
--   (والقاعدة: رقم الـmigration مابيتعادش ومابيتعدّلش، فاللي بياخد رقم بياخده لآخره.)
-- **اقرا:** العقد §10 (الأنواع والصلاحيات) و§5 · القاعدة G4 (استثناء `PUT /media-up/…`) وG14 · بريف SF-026 §3 و§4.

-- ---------------------------------------------------------------- الصور

create table if not exists public.shop_media (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('picture', 'social')),
  -- المفتاح في الـ bucket: من غير `/` الأولى، وبيبدأ بـ`/media/` في العنوان
  path text not null unique check (path ~ '^/media/(\d{4}/\d{2}/[a-z0-9-]{1,80}-[0-9a-f]{8}(-(320|640|960|1280|1920|full))?\.(webp|jpg|png)|social/[0-9a-f-]{36}\.(webp|jpg|png))$'),
  -- العنوان الكامل اللي الموقع بيستعمله: أعمدة العناوين هنا بتقبل https بس، والإيميل والسيستم بيفتحوا الصورة
  url text not null check (url ~ '^https://' and url like '%' || path),
  -- اسم الطقم اللي الصورة جزء منه (البريف بيسميه `set`، والاسم محجوز في SQL)
  set_name text,
  alt_ar text,
  alt_en text,
  bytes bigint not null check (bytes > 0 and bytes <= 15728640),
  -- عرض الصورة وارتفاعها: الغرفة اللي الصفحة بتحجزها قبل ما الصورة تنزل. من غيرهم الصفحة بتقفز لما الصورة توصل.
  w int check (w is null or (w > 0 and w <= 40000)),
  h int check (h is null or (h > 0 and h <= 40000)),
  post_id text,
  by text,
  at timestamptz not null default now()
);

comment on table public.shop_media is
  'الصور (SF-026): صف لكل صورة عندنا. المسار هو المفتاح — نفس الصورة مرتين = صف واحد.';
comment on column public.shop_media.path is
  'مسار الصورة من غير الدومين: /media/<سنة>/<شهر>/<slug>-<8 من البصمة>[-مقاس].<ext> أو /media/social/<uuid>.<ext>.';
comment on column public.shop_media.url is
  'العنوان الكامل (SITE + path) — اللي بيتكتب في الصفحة والإيميل.';
comment on column public.shop_media.set_name is
  'اسم الطقم اللي الصورة جزء منه (`set` في البريف). فاضي = صورة لوحدها.';
comment on column public.shop_media.w is
  'عرض الصورة بالبكسل (SF-026 §3): بتحجز الغرفة في الصفحة، فالصفحة مابتقفزش لما الصورة تنزل.';
comment on column public.shop_media.post_id is
  'لصور إنستجرام بس: رقم البوست اللي الصورة جاية منه (SF-026 §3).';

alter table public.shop_media enable row level security;
revoke all on public.shop_media from public, anon, authenticated;
grant all on public.shop_media to service_role;

create index if not exists shop_media_kind_idx on public.shop_media (kind, at desc);
create index if not exists shop_media_set_idx on public.shop_media (set_name) where set_name is not null;

-- ---------------------------------------------------------------- الكتابة: صف واحد لكل مسار

-- صورة اتولدت: بيتنادى بعد ما الملف بيتحط في الـ bucket. نفس المسار مرتين = نفس الصف، ومفيش كتابة فوق صورة موجودة.
create or replace function public.shop_media_taken(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_path text := nullif(p ->> 'path', '');
  v_url text := nullif(p ->> 'url', '');
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'picture');
  v_row public.shop_media;
begin
  if public.has_perm('store.edit') = 'N' and public.has_perm('products.edit') = 'N' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  if v_path is null or v_url is null then
    raise exception 'path and url are required' using errcode = '22023';
  end if;
  insert into public.shop_media (kind, path, url, set_name, alt_ar, alt_en, bytes, w, h, post_id, by)
  values (v_kind, v_path, v_url, nullif(p ->> 'set_name', ''), nullif(p ->> 'alt_ar', ''), nullif(p ->> 'alt_en', ''),
          coalesce((p ->> 'bytes')::bigint, 0), nullif(p ->> 'w', '')::int, nullif(p ->> 'h', '')::int,
          nullif(p ->> 'post_id', ''), coalesce(auth.uid()::text, 'system'))
  on conflict (path) do nothing;
  select * into v_row from public.shop_media where path = v_path;
  return jsonb_build_object('id', v_row.id, 'path', v_row.path, 'url', v_row.url, 'kind', v_row.kind,
    'alt_ar', v_row.alt_ar, 'alt_en', v_row.alt_en, 'bytes', v_row.bytes, 'w', v_row.w, 'h', v_row.h);
end $$;

-- الصلاحية: اللي بيبدأ رفعة لازم يعدّل المتجر (أو المنتجات). الدالة بترفع الخطأ، والفعل بيترجمه لرد.
create or replace function public.shop_media_may()
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if public.has_perm('store.edit') = 'N' and public.has_perm('products.edit') = 'N' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------- القراية: المكتبة وآخر صور إنستجرام

-- المكتبة: بحث في الاسم البديل باللغتين، والطقم، والنوع.
create or replace function public.shop_media_rows(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := nullif(p ->> 'q', '');
  v_kind text := nullif(p ->> 'kind', '');
  v_set text := nullif(p ->> 'set_name', '');
  v_most int := least(greatest(coalesce((p ->> 'limit')::int, 60), 1), 200);
  v_rows jsonb;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'path', m.path, 'url', m.url,
           'set_name', m.set_name, 'alt_ar', m.alt_ar, 'alt_en', m.alt_en, 'bytes', m.bytes, 'w', m.w, 'h', m.h, 'at', m.at)
         order by m.at desc), '[]'::jsonb)
    into v_rows
    from (select * from public.shop_media
           where (v_kind is null or kind = v_kind)
             and (v_set is null or set_name = v_set)
             and (v_q is null or alt_ar ilike '%' || v_q || '%' or alt_en ilike '%' || v_q || '%' or path ilike '%' || v_q || '%')
           order by at desc limit v_most) m;
  return v_rows;
end $$;

-- بلوك «الصور» في الصفحة: آخر صور إنستجرام اللي اتنقلت (`kind = 'social'`).
create or replace function public.shop_media_social(p_most int default 8)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('url', one.url, 'alt_ar', one.alt_ar, 'alt_en', one.alt_en, 'post_id', one.post_id)
           order by one.at desc), '[]'::jsonb)
    from (select * from public.shop_media where kind = 'social' order by at desc limit least(greatest(coalesce(p_most, 8), 1), 8)) one
$$;

-- مصدر صور إنستجرام: آخر 8 بوستات حقيقية (من المنصة، مش ستوري، مش ممسوحة) اللي ليها صورة مصغّرة.
create or replace function public.shop_media_social_src(p_most int default 8)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('post_id', one.id::text, 'thumb_path', one.thumb_path) order by one.day desc, one.id desc), '[]'::jsonb)
    from (select id, day, thumb_path from public.mkt_posts
           where src = 'platform' and platform = 'انستجرام' and kind <> 'ستوري'
             and status <> 'اتحذف' and thumb_path is not null
           order by day desc, id desc limit least(greatest(coalesce(p_most, 8), 1), 8)) one
$$;

-- قراية الصفحة: أرقام الصور اللي صفحة المنتج بتستعملها — العرض والارتفاع (الغرفة) والاسم البديل.
-- من غيرها الصفحة بتحجز غرفة مربعة أو مابتستعملش المقاسات الجديدة خالص. قراية `sf_*` زي التانية: security definer
-- وstable وset search_path، والمسارات بتيجي من الصفحة نفسها.
create or replace function public.sf_media(p_paths text[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(m.path, jsonb_build_object('w', m.w, 'h', m.h, 'alt_ar', m.alt_ar, 'alt_en', m.alt_en,
           'set_name', m.set_name, 'bytes', m.bytes)), '{}'::jsonb)
    from public.shop_media m
   where m.kind = 'picture' and m.path = any(coalesce(p_paths, '{}'::text[]))
$$;

revoke all on function public.sf_media(text[]) from public, anon;
grant execute on function public.sf_media(text[]) to service_role;

revoke all on function public.shop_media_may() from public, anon;
revoke all on function public.shop_media_social_src(int) from public, anon;
revoke all on function public.shop_media_taken(jsonb) from public, anon;
revoke all on function public.shop_media_rows(jsonb) from public, anon;
revoke all on function public.shop_media_social(int) from public, anon;
grant execute on function public.shop_media_may() to authenticated, service_role;
grant execute on function public.shop_media_social_src(int) to authenticated, service_role;
grant execute on function public.shop_media_taken(jsonb) to authenticated, service_role;
grant execute on function public.shop_media_rows(jsonb) to authenticated, service_role;
grant execute on function public.shop_media_social(int) to authenticated, service_role;
