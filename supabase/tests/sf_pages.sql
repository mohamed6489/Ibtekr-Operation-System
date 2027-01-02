-- sf_pages: صفحات الموقع القديم بقى لها بلوكاتها وتاريخها وقسمها، والمدونة بتقرأ بيهم (SF-013).
-- بيمشي بعد كل الميجريشنز: node tool-SF-pg-here-v1.mjs . supabase/tests/sf_pages.sql
\set ON_ERROR_STOP 1

-- المقالات اللي الميجريشنز كتبتها كلها من غير تاريخ ولا قسم: الشغل هنا بيحطّهم من الفيكستشر، وبيقيس عليهم.
update public.sf_pages set published = date '2026-04-01' + (ref % 40)::int, topic = '{"label":"Decoration","to":"/category/decoration/"}'::jsonb,
                           blocks = '[{"kind":"prose","html":"<p>words</p>","pictures":[]}]'::jsonb,
                           picture = '{"src":"https://ibtekr.club/wp-content/uploads/2026/04/one.webp","set":"75x60"}'::jsonb
 where kind = 'post' and lang = 'en';
update public.sf_pages set modified = published + 3 where kind = 'post' and lang = 'en';
update public.sf_pages set published = date '2026-04-02', topic = '{"label":"Inspiration","to":"/category/inspiration/"}'::jsonb
 where path = '/best-social-media-strategies-for-handmade-sellers/';

do $$
declare n int; j jsonb; first_item jsonb; last_item jsonb;
begin
  -- D1: كل مقال بيرجّع بلوكات وصورة وتاريخ وتعديل وقسم من sf_page
  select count(*) into n from public.sf_pages p
   where p.kind = 'post' and p.open and p.lang = 'en'
     and (public.sf_page(p.path)->'blocks' = '[]'::jsonb
          or public.sf_page(p.path)->'picture'->>'src' is null
          or public.sf_page(p.path)->'post'->>'date' is null
          or public.sf_page(p.path)->'post'->>'modified' is null
          or public.sf_page(p.path)->'post'->'topic' is null);
  if n > 0 then raise exception 'sf_pages: % posts come back without blocks, picture, date, modified or topic', n; end if;

  -- صفحة مش مقال: مفتاح post فاضي
  if jsonb_typeof(public.sf_page('/about-us/')->'post') = 'object' then raise exception 'sf_pages: a page that is not a post carries a post'; end if;

  -- المدونة: الأحدث الأول، عشرة في الصفحة
  j := public.sf_posts(jsonb_build_object('lang', 'en', 'page', 1));
  if (j->>'total')::int < 12 then raise exception 'sf_pages: the blog counts only % posts', j->>'total'; end if;
  if jsonb_array_length(j->'items') <> 10 then raise exception 'sf_pages: the first page holds % posts', jsonb_array_length(j->'items'); end if;
  first_item := j->'items'->0;
  last_item := j->'items'->9;
  if (first_item->>'date')::date < (last_item->>'date')::date then raise exception 'sf_pages: the blog is not newest first'; end if;
  if (j->>'pages')::int < 2 then raise exception 'sf_pages: % posts over one page', j->>'total'; end if;

  -- القسم: بس مقاله
  j := public.sf_posts(jsonb_build_object('lang', 'en', 'topic', '/category/inspiration/', 'page', 1));
  if (j->>'total')::int <> 1 then raise exception 'sf_pages: the inspiration topic holds % posts', j->>'total'; end if;

  -- D3: الأحدث مفيش أحدث منه، وكل مقال بيرجّع مقالين من قسمه ومش هو
  j := public.sf_post_of(first_item->>'path');
  if jsonb_typeof(j->'newer') = 'object' then raise exception 'sf_pages: the newest post has something newer'; end if;
  if jsonb_array_length(j->'related') > 2 then raise exception 'sf_pages: a post carries % related', jsonb_array_length(j->'related'); end if;
  if exists (select 1 from jsonb_array_elements(j->'related') r where r->>'path' = first_item->>'path') then
    raise exception 'sf_pages: a post is related to itself';
  end if;
  if exists (select 1 from jsonb_array_elements(j->'related') r where r->>'topic' is distinct from j->>'topic') then
    raise exception 'sf_pages: a related post is of another topic';
  end if;

  -- صفحة بعد آخر مقال: مفيش عناصر
  j := public.sf_posts(jsonb_build_object('lang', 'en', 'page', 99));
  if jsonb_array_length(j->'items') <> 0 then raise exception 'sf_pages: a page past the end holds % posts', jsonb_array_length(j->'items'); end if;

  -- العربية: مقالاتها بس
  j := public.sf_posts(jsonb_build_object('lang', 'ar', 'page', 1));
  if exists (select 1 from jsonb_array_elements(j->'items') i where (i->>'path') not like '/ar/%') then
    raise exception 'sf_pages: an Arabic blog page holds a post of another language';
  end if;

  raise notice 'sf_pages: ok';
end $$;
