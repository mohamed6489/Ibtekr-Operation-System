-- 0455 · SF-013 · v1 · 3c62fdc94e49 · 30 ديسمبر 2026
-- كلام الصفحات: كل صفحة من الموقع القديم بقى لها بلوكاتها وصورتها وتاريخها وقسمها، والمدونة بتقرأ بأقسامها
-- (sf_posts)، وصفحة المقال بترجّع تاريخها وقسمها واللي قبلها واللي بعدها والمقالات القريبة منها (sf_page.post).
-- البلوكات نفسها بتتكتب من tests/fixtures/pages-2026-12.json — الشكل هنا، والصفوف هناك.

alter table public.sf_pages add column if not exists published date;
alter table public.sf_pages add column if not exists modified date;
alter table public.sf_pages add column if not exists topic jsonb;

comment on column public.sf_pages.published is 'يوم نشر المقال زي ما الموقع القديم قاله.';
comment on column public.sf_pages.modified is 'يوم آخر تعديل، ولو الصفحة ما قالتش يبقى يوم النشر.';
comment on column public.sf_pages.topic is 'قسم المقال: {label, to} — التسمية وعنوان القسم في نفس اللغة.';

create index if not exists sf_pages_post_idx on public.sf_pages (lang, published desc) where kind = 'post';
create index if not exists sf_pages_topic_idx on public.sf_pages ((topic->>'to'), lang) where kind = 'post';

-- المدونة: المقالات بلغة الصفحة، الأحدث الأول، عشرة في الصفحة، ولو اتحدد قسم يبقى مقاله.
create or replace function public.sf_posts(ask jsonb) returns jsonb
language sql stable security definer set search_path = public set jit = off as $$
  with a as (
    select case when ask->>'lang' = 'ar' then 'ar' else 'en' end as lang,
           nullif(ask->>'topic', '') as topic,
           greatest(1, coalesce((ask->>'page')::int, 1)) as page_no
  ), mine as (
    select p.*
      from public.sf_pages p
      cross join a
     where p.kind = 'post' and p.open and p.lang = a.lang
       and (a.topic is null or p.topic->>'to' = a.topic)
  ), page_of as (
    select m.*, a.page_no, count(*) over () as total
      from mine m cross join a
     order by m.published desc nulls last, m.path desc
     limit 10 offset (select (a.page_no - 1) * 10 from a)
  ), head as (
    select h.name, h.path, h.other, h.title, h.description
      from public.sf_pages h cross join a
     where h.path = case when a.lang = 'ar' then '/ar/blog/' else '/blog/' end
  )
  select jsonb_build_object(
           'total', coalesce((select max(total) from page_of), 0),
           'page', (select a.page_no from a),
           'pages', greatest(1, ceil(coalesce((select max(total) from page_of), 0) / 10.0)::int),
           'head', coalesce((select jsonb_build_object('name', head.name, 'path', head.path, 'other', head.other,
                                                       'title', head.title, 'description', head.description)
                               from head), '{}'::jsonb),
           'items', coalesce((select jsonb_agg(jsonb_build_object('id', p.ref, 'path', p.path, 'name', p.name,
                                                                 'pic', p.image, 'date', p.published,
                                                                 'topic', p.topic)
                                              order by p.published desc nulls last, p.path desc)
                                from page_of p), '[]'::jsonb))
$$;
revoke execute on function public.sf_posts(jsonb) from public, anon, authenticated;
grant execute on function public.sf_posts(jsonb) to anon, service_role;

-- المقال نفسه: تاريخه وآخر تعديله وقسمه واللي قبله واللي بعده، ومقالين قريبين منه في نفس القسم.
create or replace function public.sf_post_of(path text) returns jsonb
language sql stable security definer set search_path = public set jit = off as $$
  with me as (
    select p.* from public.sf_pages p where p.path = $1 and p.kind = 'post' and p.open
  ), same as (
    select p.* from public.sf_pages p, me
     where p.kind = 'post' and p.open and p.lang = me.lang and p.path <> me.path
  )
  select jsonb_build_object(
           'date', me.published,
           'modified', coalesce(me.modified, me.published),
           'topic', me.topic,
           'newer', (select jsonb_build_object('label', n.name, 'to', n.path) from same n
                      where me.published is not null and n.published > me.published
                      order by n.published asc, n.path limit 1),
           'older', (select jsonb_build_object('label', o.name, 'to', o.path) from same o
                      where me.published is not null and o.published < me.published
                      order by o.published desc, o.path limit 1),
           'related', coalesce((select jsonb_agg(jsonb_build_object('id', r.ref, 'path', r.path, 'name', r.name,
                                                                    'pic', r.image, 'date', r.published, 'topic', r.topic)
                                                 order by r.published desc nulls last, r.path)
                                  from (select s.* from same s
                                         where s.topic->>'to' is not distinct from me.topic->>'to'
                                         order by s.published desc nulls last, s.path limit 2) r), '[]'::jsonb))
    from me
$$;
revoke execute on function public.sf_post_of(text) from public, anon, authenticated;
grant execute on function public.sf_post_of(text) to anon, service_role;
