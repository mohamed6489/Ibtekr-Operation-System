-- 0327_seo_counts: the content / SEO assistant's numbers say what was really counted (docs/superpowers/plans/2026-12-27-content-seo.md
-- decision 3 — found on the live data on 28 Dec, before `notify` carried them to the bell and the chats).
-- * A number nobody has counted yet is unknown, never zero: the pages' seven wait for a check that finished (seo_runs.finished_at) and
--   the two ranking ones for Search Console's rows of this week and the week before. JSON null = agent-facts.js leaves the number out:
--   the chat does not say it and its rule neither writes a note nor clears one. («صفحات مكسورة: 0» with no page ever opened was untrue.)
-- * «منتج» is a product, not a language copy (Safwat 26 Dec — «منشورة» = أي نسخة منشورة): an Arabic copy counts with its English one, and
--   a size or a colour of a product (a «variation» row) is not one.
-- * «من غير وصف» = no published copy of it carries a description, long or short: the short one is what the product's page shows.
--   0324 counted the rows whose long description is empty — on the live site 5,797 rows, and the products with no description are 60.
-- * «من غير نسخة إنجليزية» = live in Arabic with no English copy at all (71 on the live site — 0324's 84 were the variation rows).
-- Same name and shape as 0324's: the tick (service_role) alone asks it. Re-runnable. Depends on 0021, 0324.

create or replace function public.seo_counts() returns jsonb
language sql stable security definer set search_path = public as $$
  with w as (select date_trunc('week', (now() at time zone 'Africa/Cairo'))::date as d),
  seen as (
    select exists (select 1 from public.seo_runs where finished_at is not null) as pages,
           (select count(distinct s.week_of) from public.seo_queries s, w where s.week_of in (w.d, w.d - 7)) = 2 as ranks),
  i as (
    select count(distinct page_id) filter (where code in ('http_4xx', 'http_5xx')) as broken,
           count(distinct page_id) filter (where code = 'noindex_live') as noindex_live,
           count(distinct page_id) filter (where code in ('title_missing', 'desc_missing')) as missing_meta,
           count(distinct page_id) filter (where code = 'title_dupe') as dupe_titles,
           count(distinct page_id) filter (where code = 'thin') as thin,
           count(distinct page_id) filter (where code = 'orphan') as orphans,
           count(distinct page_id) filter (where code = 'off_base') as off_base
      from public.seo_issues where resolved_at is null),
  c as ( -- one row a published copy, with its English copy's number (0 = none)
    select p.id, p.lang, coalesce(p.desc_filled, false) or coalesce(p.short_desc_filled, false) as told,
           case when coalesce(p.translation_ids ->> 'en', '') ~ '^[1-9][0-9]{0,17}$' then (p.translation_ids ->> 'en')::bigint else 0 end as en
      from public.products p where p.status = 'publish' and p.type is distinct from 'variation'),
  p as (select case when lang = 'ar' and en > 0 then en else id end as product, bool_or(told) as told from c group by 1),
  q as (
    select s.query,
      max(case when s.week_of = (select d from w) then s.clicks end) as c1,
      max(case when s.week_of = (select d from w) - 7 then s.clicks end) as c0,
      max(case when s.week_of = (select d from w) then s.impressions end) as i1,
      max(case when s.week_of = (select d from w) - 7 then s.impressions end) as i0,
      max(case when s.week_of = (select d from w) then s.position end) as p1,
      max(case when s.week_of = (select d from w) - 7 then s.position end) as p0
    from public.seo_queries s group by s.query)
  select jsonb_build_object(
    'broken',         case when seen.pages then i.broken end,
    'noindex_live',   case when seen.pages then i.noindex_live end,
    'missing_meta',   case when seen.pages then i.missing_meta end,
    'dupe_titles',    case when seen.pages then i.dupe_titles end,
    'thin',           case when seen.pages then i.thin end,
    'orphans',        case when seen.pages then i.orphans end,
    'off_base',       case when seen.pages then i.off_base end,
    'no_copy',        (select count(*) from p where not told),
    'no_translation', (select count(*) from c where lang = 'ar' and en = 0),
    'rank_drop',      case when seen.ranks then (select count(*) from q where q.p0 is not null and q.p1 is not null and q.p1 > q.p0 + 5) end,
    'clicks_drop',    case when seen.ranks then (select count(*) from q where q.c0 is not null and q.c1 is not null and q.i0 is not null and q.i1 is not null
                         and q.c1 < 0.8 * q.c0 and q.i1 >= 0.9 * q.i0) end)
  from seen, i;
$$;
revoke execute on function public.seo_counts() from public, anon, authenticated;
grant execute on function public.seo_counts() to service_role;
