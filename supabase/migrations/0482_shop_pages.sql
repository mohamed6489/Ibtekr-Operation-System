-- 0482 · SF-023 · v1 · 1 يناير 2027
-- الصفحات والمقالات: النوع `page` في النشر، ورقم الصفحة الثابت، والحجز والتحويل، وكتابة `sf_pages` من مستند واحد.
-- **الرقم 0482 مش `0396` اللي في بريف SF-023:** `0464`–`0403` خدهم SF-037 (و`0396` معاهم)، و`0478`–`0480` خدهم SF-038،
--   و`0481` خدتها SF-026. (والقاعدة: رقم مابيتعادش ومابيتعدّلش.)
-- **اقرا:** العقد §4 (`rich`) و§5 · بريف SF-023 §2 و§3 · `spec-SF-013-v1.md` §5 (البلوكات) · 0470 (النشر والتحقق).

-- ---------------------------------------------------------------- النوع `page`

insert into public.shop_kinds (kind, read_key, write_key) values
  ('page', 'store.view', 'store.edit')
on conflict (kind) do update set read_key = excluded.read_key, write_key = excluded.write_key;

-- رقم الصفحة الثابت: مفتاح المستند، ومابيتغيّرش لو العنوان اتغيّر
create sequence if not exists public.shop_page_no_seq start 1000;
create or replace function public.shop_page_no()
returns bigint language sql volatile set search_path = public as $$
  select nextval('public.shop_page_no_seq')
$$;

comment on function public.shop_page_no() is
  'رقم الصفحة الثابت (SF-023) — من 1000، ومابيتغيّرش لو العنوان اتغيّر.';
revoke execute on function public.shop_page_no() from public, anon;
grant execute on function public.shop_page_no() to authenticated, service_role;

-- البلوكات بتتخزن مع الصفحة: الرسم وقت القراية، مش HTML متخزن
alter table public.sf_pages add column if not exists blocks jsonb;
comment on column public.sf_pages.blocks is
  'بلوكات الصفحة (SF-023): قايمة أشكال من doc-shapes.js — بتترسم وقت القراية، ومفيش HTML متخزن.';

-- ---------------------------------------------------------------- العنوان: محجوز ولا موجود

/** الأجزاء الأولى المحجوزة: صفحات المتجر نفسها، ومفيش صفحة تاخد مكانها. */
create or replace function public.shop_reserved_paths()
returns text[] language sql immutable set search_path = public as $$
  select array['cart','checkout','product','shop','my-account','account','ar','en','_sf','api','media','blog','search','wishlist','track','thanks','login','wp-content','wp-admin']
$$;

/**
 * لماذا العنوان مرفوض، أو null لو حر: `reserved` (جزء أول محجوز) · `taken` (صفحة موجودة في sf_pages أو في sf_links)
 * · `redirect` (عنوان بيتحوّل، فمابيتكتبش فوقه). `p_skip_no` هو رقم الصفحة اللي بتتعدّل، فمابتتحسبش على نفسها.
 */
create or replace function public.shop_path_taken(p_path text, p_skip_no bigint default null)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_path text := lower(btrim(coalesce(p_path, '')));
  v_first text;
begin
  if v_path = '' then return 'reserved'; end if;
  if v_path !~ '^/[a-z0-9/_-]*$' then return 'reserved'; end if;
  v_first := split_part(ltrim(v_path, '/'), '/', 1);
  if v_first = '' then return null; end if;                                   -- الهوم
  if v_first = any (public.shop_reserved_paths()) then return 'reserved'; end if;
  if exists (select 1 from public.sf_pages p where p.path = v_path and (p_skip_no is null or p.ref is distinct from p_skip_no)) then
    return 'taken';
  end if;
  if exists (select 1 from public.sf_redirects r where r.path_from = v_path) then return 'redirect'; end if;
  return null;
end $$;

-- ---------------------------------------------------------------- الكتابة: مستند واحد ← سطرين في sf_pages

/**
 * الصفحة المنشورة من مستندها: سطر لكل لغة، و`other` بيربطهم. اللي بيتكتب: العنوان والاسم والوصف والصورة والبلوكات.
 * العنوان اللي اتغيّر بيتحوّل 301 لوحده (`sf_redirects`)، والقديم بيتشال من `sf_pages` في نفس الكتابة.
 * `p_why` بتتكتب في سطر النشاط بالاسم بس.
 */
create or replace function public.shop_put_page(p jsonb, p_by text default 'system')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_no bigint := nullif(p ->> 'no', '')::bigint;
  v_path text := lower(btrim(coalesce(p #>> '{both,path}', '')));
  v_old text;
  v_why text;
  v_en jsonb := coalesce(p -> 'en', '{}'::jsonb);
  v_ar jsonb := coalesce(p -> 'ar', '{}'::jsonb);
  v_image jsonb := p #> '{both,image}';
  v_ar_path text;
  v_other text;
begin
  if v_no is null then raise exception 'no: the page number is the document key' using errcode = '22023'; end if;
  if v_path = '' then raise exception 'path is required' using errcode = '22023'; end if;
  if jsonb_typeof(v_en -> 'blocks') <> 'array' and jsonb_typeof(v_ar -> 'blocks') <> 'array' then
    raise exception 'a page with no blocks in either language is not a page' using errcode = '22023';
  end if;

  -- العنوان القديم لرقم الصفحة ده: بيتحوّل 301 لو اتغيّر
  select path into v_old from public.sf_pages where ref = v_no and lang = 'en';
  if v_old is not null and v_old <> v_path then
    insert into public.sf_redirects (path_from, path_to) values (v_old, v_path)
    on conflict (path_from) do update set path_to = excluded.path_to;
    delete from public.sf_pages where path = v_old or path = '/ar' || v_old;
  end if;

  v_ar_path := case when v_path = '/' then '/ar' else '/ar' || v_path end;
  v_other := v_ar_path;

  insert into public.sf_pages (path, kind, lang, ref, name, title, description, heading, image, other, blocks, open, updated_at)
  values (v_path, 'page', 'en', v_no, v_en ->> 'name', v_en ->> 'title', v_en ->> 'seo_description',
          v_en ->> 'title', v_image ->> 'src', v_other, v_en -> 'blocks', true, now())
  on conflict (path) do update set kind = 'page', lang = 'en', ref = v_no, name = excluded.name, title = excluded.title,
    description = excluded.description, heading = excluded.heading, image = excluded.image, other = excluded.other,
    blocks = excluded.blocks, open = true, updated_at = now();

  insert into public.sf_pages (path, kind, lang, ref, name, title, description, heading, image, other, blocks, open, updated_at)
  values (v_ar_path, 'page', 'ar', v_no, v_ar ->> 'name', v_ar ->> 'title', v_ar ->> 'seo_description',
          v_ar ->> 'title', v_image ->> 'src', v_path, v_ar -> 'blocks', true, now())
  on conflict (path) do update set kind = 'page', lang = 'ar', ref = v_no, name = excluded.name, title = excluded.title,
    description = excluded.description, heading = excluded.heading, image = excluded.image, other = excluded.other,
    blocks = excluded.blocks, open = true, updated_at = now();

  return jsonb_build_object('no', v_no, 'path', v_path, 'ar_path', v_ar_path);
end $$;

/** باب العضو: اللي معاه `store.edit = F` بس — نفس مفتاح النوع `page` في `shop_kinds`. */
create or replace function public.shop_page_put(p jsonb, p_by text default 'system', p_publish boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.has_perm('store.edit') <> 'F' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  return public.shop_page_write(p, p_by, p_publish);
end $$;


-- ---------------------------------------------------------------- القايمة

/**
 * قايمة الصفحات والمقالات للوحة: رقم الصفحة وعناوينها باللغتين وحالتها ولينكها.
 * الحالة: `published` (سطرين في sf_pages) · `draft` (فيه مستند ولسه ماتنشرش) · `missing` (فيه مستند، وناقص لغة).
 * اللي في `sf_pages` ومالوش مستند (الصفحات المنقولة قبل الحزمة دي) بيبان كمان بـ`published` بلا مستند.
 */
create or replace function public.shop_pages_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'no', x.no, 'path', x.path, 'ar_path', x.ar_path, 'title_en', x.title_en, 'title_ar', x.title_ar,
      'state', x.state, 'kind', x.kind, 'updated_at', x.updated_at) order by x.path), '[]'::jsonb)
    into out
    from (
      select coalesce(p.ref, nullif(d.key, '')::bigint) as no,
             coalesce(p.path, d.draft #>> '{both,path}') as path,
             coalesce(p_ar.path, case when (d.draft #>> '{both,path}') = '/' then '/ar'
                                      else '/ar' || (d.draft #>> '{both,path}') end) as ar_path,
             coalesce(p.title, d.draft #>> '{en,title}') as title_en,
             coalesce(p_ar.title, d.draft #>> '{ar,title}') as title_ar,
             case when p.path is not null and p_ar.path is not null then 'published'
                  -- a row with no twin is not a draft: it is published in one language and its other side is missing
                  -- (the seven of 0453 that have no Arabic row) — «مسودة» would say nobody wrote it
                  when p.path is not null and p_ar.path is null then 'missing'
                  when d.draft is not null and coalesce(d.draft #>> '{en,title}', d.draft #>> '{ar,title}') is null then 'missing'
                  else 'draft' end as state,
             coalesce(d.kind, 'page') as kind,
             greatest(coalesce(p.updated_at, d.draft_at, d.live_at, now()), coalesce(d.live_at, d.draft_at, now())) as updated_at
        from public.shop_docs d
        full join public.sf_pages p on p.ref = nullif(d.key, '')::bigint and p.lang = 'en' and p.kind = 'page'
        left join public.sf_pages p_ar on p_ar.lang = 'ar' and p_ar.kind = p.kind
                                       and (p_ar.path = p.other or (p_ar.ref = p.ref and p.other is null))
       where (d.kind = 'page' or p.path is not null)
    ) x;
  return out;
end $$;

revoke all on function public.shop_pages_list() from public, anon;
grant execute on function public.shop_pages_list() to authenticated, service_role;

revoke all on function public.shop_put_page(jsonb, text) from public, anon, authenticated;
revoke all on function public.shop_page_put(jsonb, text, boolean) from public, anon, authenticated;
revoke all on function public.shop_path_taken(text, bigint) from public, anon;
grant execute on function public.shop_put_page(jsonb, text) to service_role;
grant execute on function public.shop_page_put(jsonb, text, boolean) to service_role;
grant execute on function public.shop_path_taken(text, bigint) to authenticated, service_role;


-- ---------------------------------------------------------------- الترحيل: الهوم والـ108

/**
 * مستند منشور لكل صفحة ومقال موجودين — الهوم والـ108 اللي جايين من الموقع القديم — من السطرين المربوطين بـ`other`.
 * الرقم هو رقم السطر الإنجليزي، والبلوكات هي اللي في السطر نفسه (سطر قديم مالوش بلوكات بيفضل بلا بلوكات: مابنخترعش
 * كلام للصفحة). الدالة بتتندى مرة في الترحيل، وبتتندى تاني بأمان: اللي ليه مستند مابتلمسوش.
 */
create or replace function public.shop_pages_backfill()
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; v_doc jsonb;
begin
  for r in
    select p.path, p.ref, p.kind, p.title, p.name, p.description, p.heading, p.image, p.blocks,
           a.title as title_ar, a.name as name_ar, a.description as description_ar, a.heading as heading_ar,
           a.blocks as blocks_ar, a.path as path_ar
      from public.sf_pages p
      join public.sf_pages a on a.path = p.other and a.lang = 'ar' and a.kind = p.kind
     where p.lang = 'en' and p.ref is not null and p.kind in ('page', 'post', 'home')
       and not exists (select 1 from public.shop_docs d where d.kind = 'page' and d.key = p.ref::text)
  loop
    v_doc := jsonb_build_object(
      'no', r.ref,
      'kind', r.kind,
      'both', jsonb_build_object('path', r.path, 'image', r.image),
      'en', jsonb_build_object('title', r.title, 'name', coalesce(r.name, r.heading), 'seo_description', r.description,
                               'blocks', coalesce(r.blocks, '[]'::jsonb)),
      'ar', jsonb_build_object('title', r.title_ar, 'name', coalesce(r.name_ar, r.heading_ar), 'seo_description', r.description_ar,
                               'blocks', coalesce(r.blocks_ar, '[]'::jsonb)));
    insert into public.shop_docs (kind, key, live, live_at, live_by, version)
    values ('page', r.ref::text, v_doc, now(), 'backfill', 1);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.shop_pages_backfill() from public, anon, authenticated;
select public.shop_pages_backfill();


/**
 * الوصلة اللي `shop_publish` بيدوّر عليها: `shop_put_<النوع>(key, doc)`. الرقم هو **مفتاح المستند** مش خانة جواه
 * (`shop_doc_ok` بيرفض أي خانة برّه both/en/ar)، فالدالة دي هي اللي بتضيفه وبتنادي الكاتب. من غيرها «انشر» في اللوحة
 * كان هيسجّل المستند منشور و`sf_pages` مابتتكتبش — الصفحة تفضل زي ما هي واللوحة تقول اتنشرت.
 */
create or replace function public.shop_put_page(p_key text, p_doc jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_key, '') !~ '^[0-9]+$' then
    raise exception 'a page is published by its number, not by %', p_key using errcode = '22023';
  end if;
  return public.shop_put_page(p_doc || jsonb_build_object('no', p_key::bigint), coalesce(auth.uid()::text, 'system'));
end $$;

grant execute on function public.shop_put_page(text, jsonb) to authenticated, service_role;


-- ---------------------------------------------------------------- أكواد الكوبونات اللي بتتعرض (23.7)

/**
 * الأكواد اللي ليها حق تتعرض: **`is_public` بس**، وشغالة (`is_on`)، وفي وقتها. ده المكان الوحيد اللي الكود بيتقرا منه
 * للعرض — الصفحة والمعاينة بيقروا من هنا، فكود بقى خاص بيختفي من الاتنين مع بعض. والمستند نفسه مابيخزّنش أكواد خالص
 * (شكل البلوك فيه العنوان والعدد والكلام بس)، فمفيش نسخة قديمة من كود خاص تفضل على الصفحة.
 */
create or replace function public.shop_public_codes(p_most int default 12)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'say', c.note) order by c.code), '[]'::jsonb) into out
    from (select code, note from public.shop_coupons
           where is_public and is_on
             and (starts_at is null or starts_at <= now())
             and (ends_at is null or ends_at > now())
           order by code
           limit greatest(1, least(coalesce(p_most, 12), 40))) c;
  return out;
end $$;

grant execute on function public.shop_public_codes(int) to authenticated, anon, service_role;
