-- SF-026 · الصور على مستوى الـ SQL: صف واحد لكل مسار، والعنوان https، والشكل المسموح، والصلاحية، والمكتبة، وآخر صور إنستجرام.
-- البريف: brief-SF-026-v1.md §3 و§4 · 26.6

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000424a1', 'media-admin.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-0000000424b2', 'media-member.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000424a1', 'أدمن الصور', 'media-admin.dev@ibtekr.local', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000424b2', 'عضو من غير صلاحية', 'media-member.dev@ibtekr.local', 'viewer', 'active', '{}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

do $$
declare
  v_one jsonb;
  v_two jsonb;
  v_rows jsonb;
  v_social jsonb;
  v_path text := '/media/2027/01/bamboo-set-0123abcd-640.webp';
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000424a1');

  -- 26.6: نفس المسار مرتين = صف واحد، ونفس الصف بيرجع
  v_one := public.shop_media_taken(jsonb_build_object('path', v_path, 'url', 'https://ibtekr.club' || v_path,
    'kind', 'picture', 'alt_ar', 'طقم البامبو', 'alt_en', 'Bamboo set', 'bytes', 2048));
  v_two := public.shop_media_taken(jsonb_build_object('path', v_path, 'url', 'https://ibtekr.club' || v_path,
    'kind', 'picture', 'alt_ar', 'اسم تاني', 'alt_en', 'other', 'bytes', 4096));
  if v_one ->> 'id' is distinct from v_two ->> 'id' then
    raise exception '26.6: the same path made two rows';
  end if;
  if jsonb_array_length(public.shop_media_rows(jsonb_build_object('q', 'bamboo-set'))) <> 1 then
    raise exception '26.6: more than one row for one path';
  end if;
  if (v_two ->> 'bytes')::bigint <> 2048 or v_two ->> 'alt_ar' <> 'طقم البامبو' then
    raise exception '26.6: the second call wrote over the first picture';
  end if;
  raise notice '26.6 ok — one path is one picture, and a second call never writes over it';

  -- الشكل: العنوان لازم https، والمسار لازم يبدأ بـ/media/ بالشكل المسموح، والحجم لازم يكون موجب
  begin
    perform public.shop_media_taken(jsonb_build_object('path', '/media/2027/01/plain-0123abcd.webp',
      'url', 'http://ibtekr.club/media/2027/01/plain-0123abcd.webp', 'bytes', 10));
    raise exception 'the url check let http through';
  exception when check_violation then raise notice 'https ok — an http address is refused';
  end;
  begin
    perform public.shop_media_taken(jsonb_build_object('path', '/wp-content/uploads/wc-logs/x.log',
      'url', 'https://ibtekr.club/wp-content/uploads/wc-logs/x.log', 'bytes', 10));
    raise exception 'the path check let a log through';
  exception when check_violation then raise notice 'shape ok — a path that is not a picture is refused';
  end;
  begin
    perform public.shop_media_taken(jsonb_build_object('path', '/media/2027/01/zero-0123abcd.webp',
      'url', 'https://ibtekr.club/media/2027/01/zero-0123abcd.webp', 'bytes', 0));
    raise exception 'the size check let an empty file through';
  exception when check_violation then raise notice 'size ok — an empty picture is refused';
  end;

  -- المكتبة: البحث بالاسم البديل، وبالطقم، وبالنوع
  v_rows := public.shop_media_rows(jsonb_build_object('q', 'بامبو'));
  if jsonb_array_length(v_rows) <> 1 then raise exception 'the library search missed the picture: %', v_rows; end if;
  v_rows := public.shop_media_rows(jsonb_build_object('q', 'nothing-like-this'));
  if jsonb_array_length(v_rows) <> 0 then raise exception 'the library search found something it should not'; end if;
  raise notice 'library ok — the search finds by either language and by nothing else';
  reset role;
end $$;

-- آخر صور إنستجرام: تمانية بالكتير، الأحدث الأول
insert into public.shop_media (kind, path, url, alt_ar, post_id, bytes, at)
select 'social', '/media/social/6f1c2a3e-1111-4222-8333-44445555660' || i || '.webp',
       'https://ibtekr.club/media/social/6f1c2a3e-1111-4222-8333-44445555660' || i || '.webp',
       'صورة ' || i, 'post-' || i, 1024, now() - (i || ' hours')::interval
  from generate_series(1, 9) i;

do $$
declare v_social jsonb;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000424a1');
  v_social := public.shop_media_social(8);
  if jsonb_array_length(v_social) <> 8 then
    raise exception 'the social block took % pictures, not 8', jsonb_array_length(v_social);
  end if;
  if jsonb_array_length(public.shop_media_social(50)) <> 8 then
    raise exception 'a caller asking for fifty got % pictures, not the last eight', jsonb_array_length(public.shop_media_social(50));
  end if;
  if v_social -> 0 ->> 'post_id' <> 'post-1' then
    raise exception 'the social block is not newest first: %', v_social -> 0 ->> 'post_id';
  end if;
  raise notice '26.7 ok — the social block is the last eight, newest first';
  reset role;
end $$;

-- الصلاحية: عضو من غير store.edit مابيكتبش صورة
do $$
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000424b2');
  begin
    perform public.shop_media_taken(jsonb_build_object('path', '/media/2027/01/nope-0123abcd.webp',
      'url', 'https://ibtekr.club/media/2027/01/nope-0123abcd.webp', 'bytes', 100));
    raise exception 'a member without store.edit wrote a picture';
  exception when insufficient_privilege then
    raise notice '26.3 ok — a member without store.edit is refused';
  end;
  reset role;
end $$;

-- مصدر صور إنستجرام: 8 بوستات حقيقية بس — من المنصة، مش ستوري، مش ممسوحة، وليها مصغّرة (26.7 §3)
insert into public.mkt_posts (kind, name, platform, day, time, how, status, src, thumb_path)
select case when i % 4 = 0 then 'ستوري' else 'بوست' end, 'بوست ' || i, 'انستجرام', current_date - i, '10:00', 'download',
       case when i % 5 = 0 then 'اتحذف' else 'اتنشر' end,
       case when i % 3 = 0 then 'system' else 'platform' end,
       case when i % 6 = 0 then null else 'platform/ig/' || i || '.jpg' end
  from generate_series(1, 12) i;

do $$
declare v_rows jsonb;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000424a1');
  v_rows := public.shop_media_social_src(8);
  -- من 12 بوست: 4 بس حقيقيين (1 · 2 · 7 · 11)، والباقي ستوري أو ممسوح أو من النظام أو من غير مصغّرة
  if jsonb_array_length(v_rows) <> 4 then
    raise exception 'the social source took % posts, not the 4 real ones: %', jsonb_array_length(v_rows), v_rows;
  end if;
  if (v_rows -> 0 ->> 'thumb_path') <> 'platform/ig/1.jpg' then
    raise exception 'the social source is not newest first: %', v_rows -> 0;
  end if;
  if exists (select 1 from jsonb_array_elements(v_rows) e where (e ->> 'thumb_path') is null) then
    raise exception 'the social source kept a post with no thumbnail';
  end if;
  raise notice '26.7 src ok — only the real Instagram posts, newest first, and none without a thumbnail';
  reset role;
end $$;

-- قراية الصفحة: أرقام الصورة اللي صفحة المنتج بتحتاجها، بالمسار
do $$
declare v_map jsonb;
begin
  insert into public.shop_media (kind, path, url, bytes, w, h)
  values ('picture', '/media/2027/01/bamboo-set-0123abcd-640.webp', 'https://ibtekr.club/media/2027/01/bamboo-set-0123abcd-640.webp', 2048, 640, 427)
  on conflict (path) do nothing;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000424a1');
  v_map := public.sf_media(array['/media/2027/01/bamboo-set-0123abcd-640.webp', '/media/2027/01/not-there-0123abcd.webp']);
  if (v_map -> '/media/2027/01/bamboo-set-0123abcd-640.webp' ->> 'w')::int <> 640 then
    raise exception 'sf_media did not answer the picture''s width: %', v_map;
  end if;
  if (v_map -> '/media/2027/01/bamboo-set-0123abcd-640.webp' ->> 'h')::int <> 427 then
    raise exception 'sf_media did not answer the picture''s height: %', v_map;
  end if;
  if v_map ? '/media/2027/01/not-there-0123abcd.webp' then
    raise exception 'sf_media invented a row for a path it does not have';
  end if;
  raise notice '26.2 ok — sf_media answers the room by path, and invents nothing';
  reset role;
end $$;

rollback;
