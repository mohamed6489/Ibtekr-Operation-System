-- 0324_content_seo: مساعد المحتوى والـSEO — واحد بيكتب وبعدين يفحص اللي كتبه (Safwat 26–27 Dec)، والتنبيهات اللي بتستنى موافقته.
-- Package: assistants-10 (Instinct). Base: main 180e2ca. The number is assigned centrally (Instinct, 27 Dec): 0317 birthday,
-- 0318 the learning loop, 0319 the planner, 0320 the weekly report, 0321 Cloudflare images, 0322 legal, 0323 the operational
-- assistant, and this one 0324 — no other package takes it.
--
--   * ai_agent_notes gains level + show_at — a note is hot (the bell now), digest (the bell at its hour), or fyi (never a row).
--   * seo_runs — the two runs and nothing on a clock: a full check when he asks for it, a light pass at most once in seven days.
--   * ai_proposals — what an assistant proposes and he decides: one row per change, a lease per thing (one open proposal per
--     entity, so two assistants cannot both hold an approval), the apply step re-reads the target before it writes.
--   * content_keywords — the one base the post, the article and the product's copy all read (_shared/content-base.js).
--   * seo_pages / seo_issues / seo_queries — what the crawl saw, what is wrong with it, and what Google showed.
--   * seo_counts() — the eleven numbers, one call, counted in the tick that already runs (no new loop).
--   * the assistant's own row: 0129's 'content' renamed «مساعد المحتوى والـSEO», reading the site as well as the requests.
-- Re-runnable. Nothing is dropped; nothing is moved.
--
-- Not run here: this file needs `npm run db:test` on a database (or the mock) before it goes near the live project.

-- ---------------------------------------------------------------- 1. a note can wait for the digest
-- level: 'hot' = in the bell now, 'digest' = visible when the digest releases it, 'fyi' = never a row of its own.
-- show_at is what the bell's read filters on (app/js/adapter/alerts.js: `.lte('show_at', now)`); '9999-01-01' = held.
alter table public.ai_agent_notes add column if not exists level text not null default 'digest'
  check (level in ('hot', 'digest', 'fyi'));
alter table public.ai_agent_notes add column if not exists show_at timestamptz not null default now();
create index if not exists ai_agent_notes_show_idx on public.ai_agent_notes (show_at desc);

-- the digest releases the held notes: one update, the tick's (service_role)
create or replace function public.ai_agent_notes_release() returns integer
language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  update public.ai_agent_notes set show_at = now() where show_at >= '9999-01-01'::timestamptz and created_at > now() - interval '7 days';
  get diagnostics n = row_count; return n;
end $$;
revoke execute on function public.ai_agent_notes_release() from public, anon, authenticated;
grant execute on function public.ai_agent_notes_release() to service_role;

-- ---------------------------------------------------------------- 2. the proposal (what he approves)
create table if not exists public.ai_proposals (
  id uuid primary key default gen_random_uuid(),
  agent text not null references public.ai_agents(id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{2,40}$'),
  entity_type text not null check (entity_type in ('product', 'post', 'page', 'category', 'campaign', 'order', 'maker', 'keyword', 'other')),
  entity_id text not null check (char_length(entity_id) between 1 and 300),   -- a page's address, not only an id
  lease_key text not null,
  title text not null check (char_length(btrim(title)) between 2 and 120 and title !~ '[<>]'),
  why text not null default '' check (char_length(why) <= 400 and why !~ '[<>]'),
  change jsonb not null default '{}'::jsonb check (jsonb_typeof(change) = 'object' and octet_length(change::text) <= 8000),
  impact text not null default '' check (char_length(impact) <= 200),
  level text not null default 'digest' check (level in ('hot', 'digest')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired', 'done', 'failed', 'cancelled')),
  ref text,
  decided_by uuid references public.profiles on delete set null,
  decided_at timestamptz,
  note text check (note is null or char_length(note) <= 300),
  applied_at timestamptz,
  result jsonb check (result is null or (jsonb_typeof(result) = 'object' and octet_length(result::text) <= 4000)),
  tries int not null default 0 check (tries between 0 and 10),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ai_proposals_ref_key on public.ai_proposals (agent, ref) where ref is not null;
create unique index if not exists ai_proposals_lease_open on public.ai_proposals (lease_key) where status in ('pending', 'approved');
create index if not exists ai_proposals_open_idx on public.ai_proposals (status, level, created_at desc) where status in ('pending', 'approved');
alter table public.ai_proposals enable row level security;
revoke all on public.ai_proposals from anon, authenticated;
grant all on public.ai_proposals to service_role;   -- members read and decide only through the two functions below

-- the write (the engine, service_role): the same ref refreshes, a second assistant's proposal on the same thing is attached
create or replace function public.ai_proposal_add(
  p_agent text, p_kind text, p_entity_type text, p_entity_id text, p_title text,
  p_why text default '', p_change jsonb default '{}'::jsonb, p_impact text default '',
  p_level text default 'digest', p_ref text default null, p_expires_at timestamptz default null)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_id uuid; v_lease text; v_open uuid; v_other text;
begin
  if not exists (select 1 from public.ai_agents where id = p_agent and archived_at is null) then return null; end if;
  if coalesce((select data -> 'agents' -> p_agent ->> 'on' from public.settings where section = 'notif'), 'true') = 'false' then return null; end if;
  v_lease := p_entity_type || ':' || p_entity_id;
  select id, agent into v_open, v_other from public.ai_proposals
    where lease_key = v_lease and status in ('pending', 'approved') and agent <> p_agent limit 1;
  if v_open is not null then
    update public.ai_proposals
      set change = jsonb_set(change, '{also}', coalesce(change -> 'also', '[]'::jsonb) || to_jsonb(v_other || ': ' || left(btrim(p_title), 120))), updated_at = now()
      where id = v_open;
    return v_open;
  end if;
  if p_ref is not null then select id into v_id from public.ai_proposals where agent = p_agent and ref = p_ref; end if;
  if v_id is null then
    insert into public.ai_proposals (agent, kind, entity_type, entity_id, lease_key, title, why, change, impact, level, ref, expires_at)
      values (p_agent, p_kind, p_entity_type, p_entity_id, v_lease, left(btrim(p_title), 120), left(coalesce(p_why, ''), 400), coalesce(p_change, '{}'::jsonb),
              left(coalesce(p_impact, ''), 200), case when p_level = 'hot' then 'hot' else 'digest' end, p_ref, p_expires_at)
      returning id into v_id;
  else
    update public.ai_proposals
      set title = left(btrim(p_title), 120), why = left(coalesce(p_why, ''), 400), change = coalesce(p_change, '{}'::jsonb),
          impact = left(coalesce(p_impact, ''), 200), level = case when p_level = 'hot' then 'hot' else 'digest' end, updated_at = now()
      where id = v_id and status = 'pending';
  end if;
  return v_id;
end $$;
revoke execute on function public.ai_proposal_add(text, text, text, text, text, text, jsonb, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.ai_proposal_add(text, text, text, text, text, text, jsonb, text, text, text, timestamptz) to service_role;

-- the read (the member, their own client — the assistant's access decides, 0185)
create or replace function public.ai_proposals_list()
returns table (id uuid, agent text, kind text, entity_type text, entity_id text, title text, why text, change jsonb, impact text,
               level text, status text, created_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.agent, p.kind, p.entity_type, p.entity_id, p.title, p.why, p.change, p.impact, p.level, p.status, p.created_at, p.expires_at
  from public.ai_proposals p
  where p.status in ('pending', 'approved', 'done', 'failed')
    and public.ai_agent_can(p.agent)
    and p.created_at > now() - interval '30 days'
  order by case p.level when 'hot' then 0 else 1 end, p.created_at desc
  limit 200;
$$;
revoke execute on function public.ai_proposals_list() from public, anon;
grant execute on function public.ai_proposals_list() to authenticated;

-- the decision (the member) — idempotent: only a pending row moves, and the second press answers 'same'
create or replace function public.ai_proposal_decide(p_id uuid, p_yes boolean, p_note text default null)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_agent text; v_status text;
begin
  select agent, status into v_agent, v_status from public.ai_proposals where id = p_id for update;
  if v_agent is null then return 'notfound'; end if;
  if not public.ai_agent_can(v_agent) then return 'forbidden'; end if;
  if v_status <> 'pending' then return 'same'; end if;
  update public.ai_proposals
    set status = case when p_yes then 'approved' else 'rejected' end,
        decided_by = auth.uid(), decided_at = now(), note = left(coalesce(p_note, ''), 300), updated_at = now()
    where id = p_id;
  return case when p_yes then 'approved' else 'rejected' end;
end $$;
revoke execute on function public.ai_proposal_decide(uuid, boolean, text) from public, anon;
grant execute on function public.ai_proposal_decide(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- 3. the base — one set of keywords for all three writing paths
create table if not exists public.content_keywords (
  id bigint generated always as identity primary key,
  keyword text not null check (char_length(btrim(keyword)) between 2 and 80 and keyword !~ '[<>]'),
  kind text not null check (kind in ('market', 'material', 'product', 'audience', 'handmade')),
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  weight int not null default 1 check (weight between 0 and 5),
  source text not null default 'derived' check (source in ('his', 'derived', 'trend')),
  active boolean not null default true,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists content_keywords_kw on public.content_keywords (lower(btrim(keyword)), lang);
create index if not exists content_keywords_pick on public.content_keywords (kind, lang, weight desc) where active;
alter table public.content_keywords enable row level security;
revoke all on public.content_keywords from anon, authenticated;
grant all on public.content_keywords to service_role;
drop policy if exists content_keywords_select on public.content_keywords;
create policy content_keywords_select on public.content_keywords for select to authenticated using (public.ai_agent_can('content'));
grant select on public.content_keywords to authenticated;

-- the goals: three to six short lines, no table of their own (the assistant's settings write this row)
insert into public.settings (section, data) values ('content', '{"goals": []}'::jsonb) on conflict (section) do nothing;

-- ---------------------------------------------------------------- 4. what the crawl saw, and what Google showed
create table if not exists public.seo_pages (
  id bigint generated always as identity primary key,
  url text not null unique check (char_length(url) <= 500),
  kind text not null default 'page' check (kind in ('product', 'category', 'post', 'page', 'home')),
  ref_id text,
  status int,
  title text, description text, h1 text, canonical text, robots text,
  schema_types text[] not null default '{}',
  links_in int, words int, alts_ok int, alts_total int,
  hash text,
  checked_at timestamptz not null default now()
);
create index if not exists seo_pages_kind_idx on public.seo_pages (kind, checked_at desc);
alter table public.seo_pages enable row level security;
revoke all on public.seo_pages from anon, authenticated;
grant all on public.seo_pages to service_role;
drop policy if exists seo_pages_select on public.seo_pages;
create policy seo_pages_select on public.seo_pages for select to authenticated using (public.ai_agent_can('content'));
grant select on public.seo_pages to authenticated;

create table if not exists public.seo_issues (
  id bigint generated always as identity primary key,
  page_id bigint not null references public.seo_pages(id) on delete cascade,
  code text not null check (code in ('http_4xx', 'http_5xx', 'noindex_live', 'canonical_off', 'title_missing', 'title_dupe',
    'desc_missing', 'desc_dupe', 'h1_missing', 'schema_missing', 'alt_missing', 'thin', 'orphan', 'redirect_chain', 'off_base')),
  severity text not null default 'digest' check (severity in ('hot', 'digest', 'fyi')),
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 4000),
  found_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index if not exists seo_issues_live on public.seo_issues (page_id, code) where resolved_at is null;
create index if not exists seo_issues_sev_idx on public.seo_issues (severity, found_at desc) where resolved_at is null;
alter table public.seo_issues enable row level security;
revoke all on public.seo_issues from anon, authenticated;
grant all on public.seo_issues to service_role;
drop policy if exists seo_issues_select on public.seo_issues;
create policy seo_issues_select on public.seo_issues for select to authenticated using (public.ai_agent_can('content'));
grant select on public.seo_issues to authenticated;

-- one row per query per week, written by the weekly read of Search Console (_shared/gsc.js queryOf) — empty until it is linked
create table if not exists public.seo_queries (
  id bigint generated always as identity primary key,
  week_of date not null,
  query text not null check (char_length(btrim(query)) between 1 and 200),
  clicks int not null default 0 check (clicks >= 0),
  impressions int not null default 0 check (impressions >= 0),
  position numeric(6,2),
  checked_at timestamptz not null default now()
);
create unique index if not exists seo_queries_week on public.seo_queries (week_of, lower(btrim(query)));
alter table public.seo_queries enable row level security;
revoke all on public.seo_queries from anon, authenticated;
grant all on public.seo_queries to service_role;
drop policy if exists seo_queries_select on public.seo_queries;
create policy seo_queries_select on public.seo_queries for select to authenticated using (public.ai_agent_can('content'));
grant select on public.seo_queries to authenticated;

-- ---------------------------------------------------------------- 5. the eleven numbers, one call (the tick's only new read)
create or replace function public.seo_counts() returns jsonb
language sql stable security definer set search_path = public as $$
  with w as (select date_trunc('week', (now() at time zone 'Africa/Cairo'))::date as d),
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
    'broken',       (select count(distinct page_id) from public.seo_issues where resolved_at is null and code in ('http_4xx', 'http_5xx')),
    'noindex_live', (select count(distinct page_id) from public.seo_issues where resolved_at is null and code = 'noindex_live'),
    'missing_meta', (select count(distinct page_id) from public.seo_issues where resolved_at is null and code in ('title_missing', 'desc_missing')),
    'dupe_titles',  (select count(distinct page_id) from public.seo_issues where resolved_at is null and code = 'title_dupe'),
    'thin',         (select count(distinct page_id) from public.seo_issues where resolved_at is null and code = 'thin'),
    'orphans',      (select count(distinct page_id) from public.seo_issues where resolved_at is null and code = 'orphan'),
    'off_base',     (select count(distinct page_id) from public.seo_issues where resolved_at is null and code = 'off_base'),
    'no_copy',      (select count(*) from public.products where status = 'publish' and coalesce(desc_filled, false) = false),
    'no_translation', (select count(*) from public.products where status = 'publish'
                       and coalesce(translation_ids, '[]'::jsonb) in ('[]'::jsonb, '{}'::jsonb)),
    'rank_drop',    (select count(*) from q where q.p0 is not null and q.p1 is not null and q.p1 > q.p0 + 5),
    'clicks_drop',  (select count(*) from q where q.c0 is not null and q.c1 is not null and q.i0 is not null and q.i1 is not null
                       and q.c1 < 0.8 * q.c0 and q.i1 >= 0.9 * q.i0)
  );
$$;
revoke execute on function public.seo_counts() from public, anon, authenticated; -- security review 28 Dec: only the tick (service_role) counts
grant execute on function public.seo_counts() to service_role;

-- ---------------------------------------------------------------- 6. the assistant itself — one row, not a second assistant
-- 0129 already inserted it: id 'content', «المحتوى الذكي», perm products.view, sees {tickets}, role «المحتوى». The merge renames it
-- and widens what it may READ by one data kind ('sales' = the site). Its permission is NOT widened: products.view is the narrowest
-- right that lets it write a product, and his security condition asks for the narrowest.
update public.ai_agents set
  name = 'مساعد المحتوى والـSEO',
  icon = 'search',
  sees = (select array(select distinct unnest(sees || '{sales}'::text[]))),
  about = 'بيكتب البوست والمقال وبيانات المنتج من نفس الأساس — الكلمات والأهداف والتريندات — وبعدين يفحص اللي كتبه على الموقع',
  intro = 'أنا مساعد المحتوى والـSEO. بكتب البوست والمقال وبيانات المنتج من نفس الأساس (كلماتك وأهدافك والتريندات)، وبعدها بفحص اللي كتبته: العنوان والوصف والفهرسة — وأي تغيير بيمشي بموافقتك.',
  sort = 25
where id = 'content';

-- ---------------------------------------------------------------- 7. the runs — two, and nothing on a clock
-- Safwat 27 Dec: «مش فاهم ليه حاجة بتشتغل كل يوم» — so no scan runs daily. A full check starts when he asks for it and stops when
-- it is done; the light pass runs at most once every seven days and reads a handful of pages. Both are rows here, so what each run
-- cost is a fact and not a guess.
create table if not exists public.seo_runs (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('on_demand', 'weekly')),
  asked_by uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  pages int not null default 0 check (pages >= 0),
  issues int not null default 0 check (issues >= 0),
  proposals int not null default 0 check (proposals >= 0),
  cost text not null default '' check (char_length(cost) <= 200)
);
create index if not exists seo_runs_recent on public.seo_runs (mode, started_at desc);
alter table public.seo_runs enable row level security;
revoke all on public.seo_runs from anon, authenticated;
grant all on public.seo_runs to service_role;

-- an issue belongs to the run that found it (a scan that finds the same thing again renews it, it does not double it)
alter table public.seo_issues add column if not exists run_id uuid references public.seo_runs(id) on delete set null;

-- the one gate both paths go through: no two runs at once, and the light pass at most once in seven days. A full check is only ever
-- started by him, so it is never started by this function on its own.
create or replace function public.seo_run_open(p_mode text, p_by uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_mode text := case when p_mode = 'weekly' then 'weekly' else 'on_demand' end;
begin
  if exists (select 1 from seo_runs where finished_at is null and started_at > now() - interval '1 hour') then
    raise exception 'a scan is already running';
  end if;
  if v_mode = 'weekly' and exists (select 1 from seo_runs where mode = 'weekly' and started_at > now() - interval '7 days') then
    return null;   -- this week's light pass already happened: nothing starts, nothing is spent
  end if;
  insert into seo_runs (mode, asked_by) values (v_mode, p_by) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.seo_run_open(text, uuid) from public, anon, authenticated;
grant execute on function public.seo_run_open(text, uuid) to service_role;

create or replace function public.seo_run_done(p_id uuid, p_pages int, p_issues int, p_proposals int, p_cost text default '')
returns void language sql security definer set search_path = public as $$
  update public.seo_runs set finished_at = now(), pages = greatest(coalesce(p_pages, 0), 0), issues = greatest(coalesce(p_issues, 0), 0),
    proposals = greatest(coalesce(p_proposals, 0), 0), cost = left(coalesce(p_cost, ''), 200) where id = p_id;
$$;
revoke all on function public.seo_run_done(uuid, int, int, int, text) from public, anon, authenticated;
grant execute on function public.seo_run_done(uuid, int, int, int, text) to service_role;

-- what the approval row and the assistant's page read: the last run, and the one waiting
create or replace function public.seo_last_run()
returns table (mode text, started_at timestamptz, finished_at timestamptz, pages int, issues int, proposals int, cost text)
language sql stable security definer set search_path = public as $$
  select r.mode, r.started_at, r.finished_at, r.pages, r.issues, r.proposals, r.cost
  from seo_runs r order by r.started_at desc limit 1;
$$;
revoke all on function public.seo_last_run() from public, anon, authenticated;
grant execute on function public.seo_last_run() to service_role;

-- what came back from the site, written by the tick after it sent an approved change (0324 §7): done, or failed with the site's
-- own answer. Only an approved row moves, so a decision he has not made can never be overwritten by a send.
create or replace function public.ai_proposal_applied(p_id uuid, p_ok boolean, p_note text default '', p_result jsonb default null)
returns void language sql security definer set search_path = public as $$
  update ai_proposals set status = case when coalesce(p_ok, false) then 'done' else 'failed' end,
    applied_at = now(), tries = least(tries + 1, 10), note = left(coalesce(p_note, ''), 300),
    result = case when p_result is null or jsonb_typeof(p_result) <> 'object' then result else p_result end,
    updated_at = now()
  where id = p_id and status = 'approved';
$$;
revoke all on function public.ai_proposal_applied(uuid, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.ai_proposal_applied(uuid, boolean, text, jsonb) to service_role;

-- ---------------------------------------------------------------- 8. what the writing is built on (Safwat 27 Dec, by voice)
-- «مش من دماغه — من اللي بيشتغل»: the patterns in the competitors' copy, and our own pieces that performed. The patterns table keeps
-- SHAPES, never sentences: the move, the second move, the length band, the call, and how often each appeared. A competitor's line is
-- never stored and never reproduced, and the same table holds ours with source = 'ours'.
create table if not exists public.content_patterns (
  id bigint generated always as identity primary key,
  source text not null default 'competitor' check (source in ('competitor', 'ours')),
  key text not null check (char_length(key) between 3 and 80),
  move text not null check (move in ('question', 'number', 'promise', 'problem', 'proof', 'offer', 'story', 'list')),
  second text not null default 'plain' check (second in ('plain', 'reason', 'call', 'sequence')),
  band text not null default 's' check (band in ('xs', 's', 'm', 'l', 'xl')),
  cta text not null default 'none' check (cta in ('ask', 'none')),
  seen int not null default 1 check (seen > 0),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (source, key)
);
alter table public.content_patterns enable row level security;
revoke all on public.content_patterns from anon, authenticated;
grant all on public.content_patterns to service_role;

-- one row per piece of ours that performed, with what it did. A piece that stops performing keeps its row: the record is what it was.
create table if not exists public.content_winners (
  id bigint generated always as identity primary key,
  ref text not null check (char_length(ref) between 1 and 300),
  kind text not null default 'post' check (kind in ('post', 'product', 'campaign')),
  shape text not null default '' check (char_length(shape) <= 80),
  score int not null default 0 check (score >= 0),
  why text not null default '' check (char_length(why) <= 200),
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object' and octet_length(stats::text) <= 2000),
  kept_at timestamptz not null default now(),
  unique (ref, kind)
);
alter table public.content_winners enable row level security;
revoke all on public.content_winners from anon, authenticated;
grant all on public.content_winners to service_role;

-- the voice, stated once: the same row the assistant's page edits, so every piece follows the same words
insert into public.settings (section, data) values ('content', '{"voice":{"who":"","we":"","never":"","line":""}}'::jsonb)
  on conflict (section) do update set data = coalesce(public.settings.data, '{}'::jsonb) || jsonb_build_object('voice', coalesce(public.settings.data -> 'voice', '{}'::jsonb));

-- ---------------------------------------------------------------- 9. Search Console's key, the wipe map, the base, the team
-- the review (Safwat 27 Dec): a card whose name is not in app_secret_name_ok is refused before it reaches the Vault, and every
-- write path reads its env from app_secret_env — so 'gsc' joins both, and the key itself stays a Vault secret (never a settings row).
create or replace function public.app_secret_name_ok(p_name text) returns boolean
language sql immutable set search_path = public as $$
  select p_name in ('woo', 'anthropic', 'openai', 'gemini', 'elevenlabs', 'higgsfield', 'magnific_api', 'resend',
                    'airtable', 'sheets', 'paymob', 'bosta', 'n8n', 'github', 'figma', 'shopify', 'youtube', 'serpapi', 'fal', 'runway', 'kling',
                    'azure', 'cloudflare', 'gsc')
      or p_name ~ '^(mcp|custom)_[a-z0-9][a-z0-9_]{0,39}$'
$$;
revoke execute on function public.app_secret_name_ok(text) from public, anon;

create or replace function public.app_secret_env() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_out jsonb := '{}'::jsonb;
  r record;
  v jsonb;
  v_unset text[] := '{}';
  m record;
begin
  if coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' is distinct from 'service_role' then
    raise exception 'service_role only' using errcode = '42501';
  end if;
  if to_regclass('vault.decrypted_secrets') is not null then
    for r in select s.name, s.decrypted_secret from vault.decrypted_secrets s where s.name like 'app\_%' loop
      begin v := r.decrypted_secret::jsonb; exception when others then v := null; end;
      if v is null or jsonb_typeof(v) <> 'object' then continue; end if;
      case r.name
        when 'app_woo' then
          v_out := v_out || jsonb_strip_nulls(jsonb_build_object('WOO_URL', v ->> 'url', 'WOO_CK', v ->> 'ck', 'WOO_CS', v ->> 'cs',
                     'WOO_WP_USER', v ->> 'wp_user', 'WOO_WP_APP_PASSWORD', v ->> 'wp_app_password',
                     'WOO_PUSH_ENABLED', case when v ? 'push' then case when (v ->> 'push') in ('1', 'true') then '1' else '0' end end));
        when 'app_anthropic' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('ANTHROPIC_API_KEY', v ->> 'key'));
        when 'app_openai' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('OPENAI_API_KEY', v ->> 'key'));
        when 'app_gemini' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('GEMINI_API_KEY', v ->> 'key'));
        when 'app_elevenlabs' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('ELEVENLABS_API_KEY', v ->> 'key'));
        when 'app_higgsfield' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('HIGGSFIELD_API_KEY', v ->> 'key', 'HIGGSFIELD_API_SECRET', v ->> 'secret'));
        when 'app_magnific_api' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('MAGNIFIC_API_KEY', v ->> 'key'));
        when 'app_resend' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('RESEND_API_KEY', v ->> 'key', 'RESEND_FROM', v ->> 'from'));
        when 'app_youtube' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('YOUTUBE_API_KEY', v ->> 'key'));
        when 'app_serpapi' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('SERPAPI_API_KEY', v ->> 'key'));
        when 'app_fal' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('FAL_KEY', v ->> 'key'));
        when 'app_runway' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('RUNWAYML_API_SECRET', v ->> 'key'));
        when 'app_kling' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('KLING_API_KEY', v ->> 'key'));
        when 'app_azure' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('AZURE_SPEECH_KEY', v ->> 'key', 'AZURE_SPEECH_REGION', v ->> 'region'));
        -- images-01: the account id is part of the call's path, the token is its bearer — both or nothing
        when 'app_cloudflare' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('CLOUDFLARE_ACCOUNT_ID', v ->> 'account_id',
                                                                                            'CLOUDFLARE_API_TOKEN', v ->> 'token'));
        -- the card is a service account's key and the property it may read (read-only scope, _shared/gsc.js)
        when 'app_gsc' then v_out := v_out || jsonb_strip_nulls(jsonb_build_object('GSC_SA_JSON', v ->> 'sa_json', 'GSC_SITE', v ->> 'site'));
        else null;
      end case;
    end loop;
  end if;
  -- a paused (or unlinked — 0139) platform has no key at all: the Vault one is dropped and the Supabase secret of the same name is unset
  for m in select * from (values
      ('woo', array['WOO_URL', 'WOO_CK', 'WOO_CS', 'WOO_WP_USER', 'WOO_WP_APP_PASSWORD']),
      ('anthropic', array['ANTHROPIC_API_KEY']), ('openai', array['OPENAI_API_KEY']), ('gemini', array['GEMINI_API_KEY']),
      ('elevenlabs', array['ELEVENLABS_API_KEY']), ('higgsfield', array['HIGGSFIELD_API_KEY', 'HIGGSFIELD_API_SECRET']),
      ('magnific', array['MAGNIFIC_API_KEY']), ('resend', array['RESEND_API_KEY']),
      ('youtube', array['YOUTUBE_API_KEY']), ('serpapi', array['SERPAPI_API_KEY']), ('fal', array['FAL_KEY']), ('runway', array['RUNWAYML_API_SECRET']),
      ('kling', array['KLING_API_KEY']), ('azure', array['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION']),
      ('cloudflare', array['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']), ('gsc', array['GSC_SA_JSON', 'GSC_SITE'])) as x(k, envs) loop
    if public.integration_paused(m.k) then
      v_out := v_out - m.envs; v_unset := v_unset || m.envs;
      if m.k = 'woo' then v_out := v_out || '{"WOO_PUSH_ENABLED":"0"}'::jsonb; end if;
    end if;
  end loop;
  if cardinality(v_unset) > 0 then v_out := v_out || jsonb_build_object('__unset', to_jsonb(v_unset)); end if;
  return v_out;
end
$$;
revoke execute on function public.app_secret_env() from public, anon, authenticated;
grant execute on function public.app_secret_env() to service_role;

-- the new tables are in the wipe map, or «مسح البيانات» leaves them behind
-- 0294's way of extending the map: the definition is patched, never rewritten, so the sections the later migrations added stay.
do $wipe$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%content_keywords%' then return; end if;
  d := replace(d, ') v(section, tbl)',
    $$, ('logs', 'ai_proposals'), ('marketing', 'content_keywords'), ('marketing', 'content_patterns'), ('marketing', 'content_winners'),
       ('marketing', 'seo_pages'), ('marketing', 'seo_issues'), ('marketing', 'seo_queries'), ('marketing', 'seo_runs')$$ || ') v(section, tbl)');
  if d not like '%content_keywords%' then raise exception '0324: data_wipe_map has no values list to extend'; end if;
  execute d;
end $wipe$;


-- ---------------------------------------------------------------- 10. the fifteen keywords he approved (27 Dec, by voice) — the default,
-- and the table is the settings: a row he adds, edits or stops (active = false) is what every piece reads next
insert into public.content_keywords (keyword, kind, lang, weight, source, active) values
  ('هاند ميد مصر', 'market', 'ar', 3, 'his', true),
  ('منتجات هاند ميد', 'product', 'ar', 3, 'his', true),
  ('ديكورات منزلية', 'market', 'ar', 3, 'his', true),
  ('ديكور بيت', 'market', 'ar', 2, 'his', true),
  ('أثاث خشب مصري', 'product', 'ar', 2, 'his', true),
  ('كراسي خشب', 'product', 'ar', 2, 'his', true),
  ('مكرمية حائط', 'product', 'ar', 2, 'his', true),
  ('سجاد يدوي', 'product', 'ar', 2, 'his', true),
  ('أدوات مطبخ خشب', 'product', 'ar', 2, 'his', true),
  ('إضاءة ديكور', 'product', 'ar', 2, 'his', true),
  ('شنط هاند ميد', 'product', 'ar', 2, 'his', true),
  ('هدايا هاند ميد', 'product', 'ar', 2, 'his', true),
  ('handmade egypt', 'market', 'en', 3, 'his', true),
  ('home decor egypt', 'market', 'en', 2, 'his', true),
  ('macrame wall hanging egypt', 'product', 'en', 2, 'his', true)
on conflict do nothing;

-- the team it belongs to: «التسويق» — its access default (0185: ai_agent_access_of(null, role)) is that team at «مدير»
update public.ai_agents set role = 'marketing' where id = 'content' and exists (select 1 from public.roles r where r.id = 'marketing');
