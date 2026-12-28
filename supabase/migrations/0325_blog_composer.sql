-- 0325 — the blog content type in the marketing composer (Safwat 26 Dec, «عايز أضيف بلوج وأنا بكرييت»; 27 Dec: the article is written in
-- Arabic and English as one WPML pair, and the blog's categories are added / renamed / deleted from the same screen).
-- docs/superpowers/plans/2026-12-27-blog.md.
--
-- The article itself is a piece in the campaign's own state (mkt_campaigns.state.pieces — the composer's snapshot, unchanged), so the
-- campaign's status, scheduling and publishing log keep working exactly as they do for a post or a carousel. This table keeps only what
-- came back from the site: one row per version (ar, en) of a published article.
--   * wp_id / wp_link / wp_status — the article on WordPress. The pair is linked there (one translation group), so the two rows of a
--     piece point at the two posts of the same article; pressing «انشر النسختين» again updates them, it does not make new ones.
--   * cover_path / cover_media — the cover in the «marketing» bucket (the composer uploads it, as it uploads any piece's image) and the
--     same picture's id in the site's media library, so a second press does not upload it twice.
--   * seo_score / seo_at — the review's score at the moment of publishing (the blocks themselves are not stored: the server re-runs
--     IBBlog.pairCheck before every publish, _shared/blog.js, and refuses a blocked version).
--   * error — the site's own refusal for that version, in Arabic, so a half-published article says which half failed and why.
-- No new bucket, no new secret: the site's URL and the WordPress user / application password are the ones the settings card already
-- keeps (WOO_URL · WOO_WP_USER · WOO_WP_APP_PASSWORD, 0315), and WOO_PUSH_ENABLED gates every write, the same gate woo-sync uses.
-- Re-runnable.

create table if not exists public.mkt_blog_posts (
  campaign_id uuid not null references public.mkt_campaigns (id) on delete cascade,
  piece_id text not null check (piece_id ~ '^B[0-9]{1,2}$'),
  lang text not null check (lang in ('ar', 'en')),
  wp_id bigint check (wp_id is null or wp_id > 0),
  wp_link text check (wp_link is null or wp_link ~ '^https://'),
  wp_status text check (wp_status is null or wp_status in ('draft', 'future', 'publish', 'pending')),
  cover_path text,
  cover_media bigint check (cover_media is null or cover_media > 0),
  seo_score int check (seo_score is null or seo_score between 0 and 100),
  seo_at timestamptz,
  error text,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (campaign_id, piece_id, lang)
);

create index if not exists mkt_blog_posts_campaign_idx on public.mkt_blog_posts (campaign_id, piece_id);
create index if not exists mkt_blog_posts_wp_idx on public.mkt_blog_posts (wp_id);

comment on table public.mkt_blog_posts is
  'مقال بلوج: سطر لكل نسخة (ar/en) من مقال في كامبين — رقمه ورابطه وحالته على ووردبريس، وصورة غلافه. النص نفسه في mkt_campaigns.state.';

alter table public.mkt_blog_posts enable row level security;
revoke all on public.mkt_blog_posts from anon, authenticated;
grant select on public.mkt_blog_posts to authenticated;
grant all on public.mkt_blog_posts to service_role;

-- a member reads where his campaign's article went; the writing is the server's (blog-publish, service_role), so there is no
-- insert/update policy on purpose — a member's session cannot claim a post was published.
drop policy if exists mkt_blog_posts_select on public.mkt_blog_posts;
create policy mkt_blog_posts_select on public.mkt_blog_posts for select to authenticated
  using ((select public.has_perm('marketing.view')) <> 'N');

-- the cover's own folder: blog/<campaign>/<piece>/<lang>-cover.jpg in the bucket the composer already writes to. Nothing to change in
-- the bucket's policies — a member who may create content already uploads there (marketing.create, the same path the pieces use).

-- 0325 review #8: «مسح البيانات» clears the blog's rows too — the definition is patched (0294's way), never rewritten
do $wipe$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%mkt_blog_posts%' then return; end if;
  d := replace(d, ') v(section, tbl)', $$, ('marketing', 'mkt_blog_posts')$$ || ') v(section, tbl)');
  if d not like '%mkt_blog_posts%' then raise exception '0325: data_wipe_map has no values list to extend'; end if;
  execute d;
end $wipe$;
