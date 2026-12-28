-- Tests for the content / SEO assistant (0324, 0327 — docs/superpowers/plans/2026-12-27-content-seo.md):
--   * the keywords and the pages' tables are read by whoever may use the assistant (the admin, or its team's manager) and written by the
--     server alone; the proposals are read and decided through their two functions only;
--   * a proposal: one open on a thing (a second assistant's joins it), the same ref updates its row, an unknown assistant = none; yes / no
--     once, by someone who may; «applied» only after a yes; the applying and the counting are the server's;
--   * the weekly pass: one at a time, one in seven days;
--   * the numbers (0327): the pages' and the ranking ones are null until something counted them; a product counts once whatever its
--     copies, a short description is a description, and «no English copy» is an Arabic product with none.
-- One transaction rolled back; prints NOTICE 'rls_content_seo: ok'. Live-safe (the products' numbers are compared before and after).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000003240a1', 'seo-adm.dev@ibtekr.local', '01000324a01'),
  ('00000000-0000-4000-8000-0000003240b1', 'seo-man.dev@ibtekr.local', '01000324b01'),
  ('00000000-0000-4000-8000-0000003240c1', 'seo-viw.dev@ibtekr.local', '01000324c01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000003240a1', 'أدمن المحتوى', 'seo-adm.dev@ibtekr.local', '01000324a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-0000003240b1', 'مدير المحتوى', 'seo-man.dev@ibtekr.local', '01000324b01', 'content', 'active'),
  ('00000000-0000-4000-8000-0000003240c1', 'مشاهد المحتوى', 'seo-viw.dev@ibtekr.local', '01000324c01', 'viewer', 'active');
update public.profiles set level = 'manager' where id = '00000000-0000-4000-8000-0000003240b1';
update public.ai_agents set access = null, archived_at = null where id = 'content';
delete from public.seo_issues; delete from public.seo_pages; delete from public.seo_queries; delete from public.seo_runs; delete from public.ai_proposals;
delete from public.settings where section = 'notif';

-- ================================================================ closed to anon, and to a member's own hand
do $$
declare t text; f text;
begin
  foreach t in array array['ai_proposals', 'content_keywords', 'content_patterns', 'content_winners', 'seo_pages', 'seo_issues', 'seo_queries', 'seo_runs'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'case % has RLS failed', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'insert, update, delete') then raise exception 'case % is written by the server alone failed', t; end if;
  end loop;
  foreach f in array array['ai_proposal_add(text, text, text, text, text, text, jsonb, text, text, text, timestamptz)', 'ai_proposal_applied(uuid, boolean, text, jsonb)',
    'seo_counts()', 'seo_run_open(text, uuid)', 'seo_run_done(uuid, int, int, int, text)', 'seo_last_run()', 'ai_agent_notes_release()', 'app_secret_env()'] loop
    if has_function_privilege('authenticated', 'public.' || f, 'execute') or has_function_privilege('anon', 'public.' || f, 'execute') then raise exception 'case % is the server''s failed', f; end if;
  end loop;
  if has_function_privilege('anon', 'public.ai_proposals_list()', 'execute') or has_function_privilege('anon', 'public.ai_proposal_decide(uuid, boolean, text)', 'execute') then raise exception 'case a signed-in member alone decides failed'; end if;
  if not public.app_secret_name_ok('gsc') then raise exception 'case the Search Console key has its name failed'; end if;
  if (select count(*) from public.data_wipe_map() where tbl in ('ai_proposals', 'content_keywords', 'content_patterns', 'content_winners', 'seo_pages', 'seo_issues', 'seo_queries', 'seo_runs', 'mkt_blog_posts')) <> 9 then raise exception 'case the wipe knows the nine tables failed'; end if;
end $$;

-- ================================================================ the numbers: unknown until counted, then counted by product
create temp table seo_was on commit drop as select public.seo_counts() as j;
do $$
declare j jsonb := (select seo_was.j from seo_was); k text;
begin
  foreach k in array array['broken', 'noindex_live', 'missing_meta', 'dupe_titles', 'thin', 'orphans', 'off_base', 'rank_drop', 'clicks_drop'] loop
    if j -> k is distinct from 'null'::jsonb then raise exception 'case % with nothing counted is unknown failed: %', k, j -> k; end if;
  end loop;
  if jsonb_typeof(j -> 'no_copy') <> 'number' or jsonb_typeof(j -> 'no_translation') <> 'number' then raise exception 'case the products'' two are always known failed'; end if;
end $$;
-- 1 a pair with nothing written (one product) · 2 a pair whose Arabic copy has the short description · 3 an Arabic product alone, written ·
-- 4 one WPML gave no language, nothing written · 5 a draft · 6 a pair whose English copy is a draft, nothing written · 7 a size of 1 (no product)
insert into public.products (id, name, status, lang, translation_ids, desc_filled, short_desc_filled, type) values
  (932401, 'seo pair en', 'publish', 'en', '{"ar": 932402, "en": 932401}', false, false, 'variable'), (932402, 'seo pair ar', 'publish', 'ar', '{"ar": 932402, "en": 932401}', false, false, 'variable'),
  (932403, 'seo short en', 'publish', 'en', '{"ar": 932404, "en": 932403}', false, false, 'simple'), (932404, 'seo short ar', 'publish', 'ar', '{"ar": 932404, "en": 932403}', false, true, 'simple'),
  (932405, 'seo ar alone', 'publish', 'ar', '{"ar": 932405}', true, false, 'simple'), (932406, 'seo no language', 'publish', null, '[]', false, false, null),
  (932407, 'seo draft', 'draft', 'en', '{}', false, false, 'simple'), (932410, 'seo pair size', 'publish', null, '{}', false, false, 'variation'),
  (932408, 'seo half en', 'draft', 'en', '{"ar": 932409, "en": 932408}', false, false, 'simple'), (932409, 'seo half ar', 'publish', 'ar', '{"ar": 932409, "en": 932408}', false, false, 'simple');
do $$
declare a jsonb := (select seo_was.j from seo_was); b jsonb := public.seo_counts();
begin
  if (b ->> 'no_copy')::int - (a ->> 'no_copy')::int <> 3 then raise exception 'case three products with no description (1, 4, 6) failed: % → %', a ->> 'no_copy', b ->> 'no_copy'; end if;
  if (b ->> 'no_translation')::int - (a ->> 'no_translation')::int <> 1 then raise exception 'case one product with no English copy (3) failed: % → %', a ->> 'no_translation', b ->> 'no_translation'; end if;
end $$;

-- ================================================================ the weekly pass, and what a finished one makes known
do $$
declare r uuid; r2 uuid; p1 bigint; p2 bigint; j jsonb;
begin
  r := public.seo_run_open('weekly');
  if r is null then raise exception 'case the first weekly pass opens failed'; end if;
  begin perform public.seo_run_open('on_demand'); raise exception 'case one check at a time failed'; exception when raise_exception then if sqlerrm not like '%already running%' then raise; end if; end;
  insert into public.seo_pages (url, kind, status) values ('https://test.invalid/a', 'product', 404) returning id into p1;
  insert into public.seo_pages (url, kind, status) values ('https://test.invalid/b', 'page', 200) returning id into p2;
  insert into public.seo_issues (page_id, code, severity, run_id) values (p1, 'http_4xx', 'hot', r), (p2, 'title_missing', 'digest', r), (p2, 'desc_missing', 'digest', r);
  if public.seo_counts() -> 'broken' <> 'null'::jsonb then raise exception 'case a check still running is not a count failed'; end if;
  perform public.seo_run_done(r, 2, 3, 0, '');
  j := public.seo_counts();
  if j ->> 'broken' <> '1' or j ->> 'missing_meta' <> '1' or j ->> 'noindex_live' <> '0' or j ->> 'orphans' <> '0' then raise exception 'case the finished check is counted, a page once failed: %', j; end if;
  if j -> 'rank_drop' <> 'null'::jsonb then raise exception 'case no ranking without Search Console failed'; end if;
  update public.seo_issues set resolved_at = now() where code = 'http_4xx';
  if public.seo_counts() ->> 'broken' <> '0' then raise exception 'case a mended page leaves the count failed'; end if;
  r2 := public.seo_run_open('weekly');
  if r2 is not null then raise exception 'case one weekly pass in seven days failed'; end if;
  -- two weeks of queries: one fell from 3 to 12, one lost its clicks while it kept its impressions, one is only this week's
  insert into public.seo_queries (week_of, query, clicks, impressions, position)
    select d.w, x.q, x.c, x.i, x.p from (select date_trunc('week', (now() at time zone 'Africa/Cairo'))::date as w) d,
      (values ('مكرمية حائط', 40, 900, 12.0), ('كراسي خشب', 10, 1000, 4.0), ('جديدة', 1, 5, 30.0)) x(q, c, i, p);
  if public.seo_counts() -> 'rank_drop' <> 'null'::jsonb then raise exception 'case one week is not a comparison failed'; end if;
  insert into public.seo_queries (week_of, query, clicks, impressions, position)
    select d.w - 7, x.q, x.c, x.i, x.p from (select date_trunc('week', (now() at time zone 'Africa/Cairo'))::date as w) d,
      (values ('مكرمية حائط', 41, 900, 3.0), ('كراسي خشب', 50, 1000, 4.0)) x(q, c, i, p);
  j := public.seo_counts();
  if j ->> 'rank_drop' <> '1' or j ->> 'clicks_drop' <> '1' then raise exception 'case the two ranking numbers failed: %', j; end if;
end $$;

-- ================================================================ a proposal: written by the server, one open on a thing
create temp table seo_ids (k text primary key, id uuid) on commit drop; grant all on seo_ids to authenticated;
do $$
declare a uuid; b uuid; c uuid;
begin
  a := public.ai_proposal_add('content', 'seo_title', 'product', '932401', 'عنوان SEO للمنتج', 'فاضي', '{"title":"x"}', '', 'digest', 'content:t:1');
  b := public.ai_proposal_add('dev', 'speed', 'product', '932401', 'اقتراح تاني على نفس المنتج');
  if a is null or b is distinct from a then raise exception 'case a second assistant joins the open one failed'; end if;
  if (select change -> 'also' from public.ai_proposals where id = a) is null then raise exception 'case what it wanted is kept failed'; end if;
  c := public.ai_proposal_add('content', 'seo_title', 'product', '932401', 'عنوان أحسن', '', '{"title":"y"}', '', 'digest', 'content:t:1');
  if c is distinct from a or (select title from public.ai_proposals where id = a) <> 'عنوان أحسن' then raise exception 'case the same ref is the same row failed'; end if;
  if public.ai_proposal_add('nobody', 'seo_title', 'product', '1', 'لا أحد') is not null then raise exception 'case an unknown assistant proposes nothing failed'; end if;
  perform public.ai_proposal_applied(a, true, 'x');
  if (select status from public.ai_proposals where id = a) <> 'pending' then raise exception 'case nothing is applied before a yes failed'; end if;
  insert into seo_ids values ('a', a), ('b', public.ai_proposal_add('content', 'seo_title', 'product', '932403', 'تاني'));
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003240c1","role":"authenticated"}';
do $$
begin
  if (select count(*) from public.content_keywords) <> 0 or (select count(*) from public.seo_pages) <> 0 or (select count(*) from public.seo_issues) <> 0 or (select count(*) from public.seo_queries) <> 0 then raise exception 'case a viewer reads nothing failed'; end if;
  if exists (select 1 from public.ai_proposals_list()) then raise exception 'case a viewer sees no proposal failed'; end if;
  if public.ai_proposal_decide((select id from seo_ids where k = 'a'), true) <> 'forbidden' then raise exception 'case a viewer decides nothing failed'; end if;
  begin perform 1 from public.ai_proposals; raise exception 'case the table itself is closed failed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003240b1","role":"authenticated"}';
do $$
begin
  if (select count(*) from public.content_keywords) < 1 or (select count(*) from public.seo_pages) <> 2 then raise exception 'case the team''s manager reads failed'; end if;
  if (select count(*) from public.ai_proposals_list()) <> 2 then raise exception 'case the manager sees both proposals failed'; end if;
  if public.ai_proposal_decide((select id from seo_ids where k = 'b'), false, 'مش دلوقتي') <> 'rejected' then raise exception 'case the manager says no failed'; end if;
  if exists (select 1 from public.ai_proposals_list() where id = (select id from seo_ids where k = 'b')) then raise exception 'case a refused one leaves the list failed'; end if;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003240a1","role":"authenticated"}';
do $$
declare a uuid := (select id from seo_ids where k = 'a');
begin
  if public.ai_proposal_decide(a, true) <> 'approved' or public.ai_proposal_decide(a, false) <> 'same' then raise exception 'case the admin decides once failed'; end if;
  if public.ai_proposal_decide('00000000-0000-4000-8000-0000003249ff', true) <> 'notfound' then raise exception 'case an unknown one failed'; end if;
end $$;
reset role;
do $$
declare a uuid := (select id from seo_ids where k = 'a');
begin
  if (select decided_by from public.ai_proposals where id = a) is distinct from '00000000-0000-4000-8000-0000003240a1'::uuid then raise exception 'case who decided is kept failed'; end if;
  perform public.ai_proposal_applied(a, false, 'timeout'); perform public.ai_proposal_applied(a, true, 'late');
  if (select status || ' ' || tries from public.ai_proposals where id = a) <> 'failed 1' then raise exception 'case applied once, as it went failed'; end if;
end $$;

do $$ begin raise notice 'rls_content_seo: ok'; end $$;
rollback;
