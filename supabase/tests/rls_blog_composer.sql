-- Tests for the blog as a campaign's content type (0325 — docs/superpowers/plans/2026-12-27-blog.md): a row a version of an article (its
-- WordPress number, link, state and cover — never its text), written by blog-publish alone and read by whoever sees the marketing;
-- «B<n>» pieces, the two languages and https links only; a deleted campaign takes its rows with it.
-- One transaction rolled back; prints NOTICE 'rls_blog_composer: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000003250a1', 'blog-mkt.dev@ibtekr.local', '01000325a01'),
  ('00000000-0000-4000-8000-0000003250b1', 'blog-out.dev@ibtekr.local', '01000325b01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000003250a1', 'تسويق البلوج', 'blog-mkt.dev@ibtekr.local', '01000325a01', 'viewer', 'active', '{"marketing.view":"F"}'),
  ('00000000-0000-4000-8000-0000003250b1', 'برّه التسويق', 'blog-out.dev@ibtekr.local', '01000325b01', 'viewer', 'active', '{"marketing.view":"N"}');
insert into public.mkt_campaigns (id, name, created_by) values ('00000000-0000-4000-8000-0000003250c1', 'كامبين البلوج', '00000000-0000-4000-8000-0000003250a1');
insert into public.mkt_blog_posts (campaign_id, piece_id, lang, wp_id, wp_link, wp_status) values
  ('00000000-0000-4000-8000-0000003250c1', 'B1', 'ar', 71, 'https://test.invalid/ar', 'draft'), ('00000000-0000-4000-8000-0000003250c1', 'B1', 'en', 72, 'https://test.invalid/en', 'draft');

do $$
declare c uuid := '00000000-0000-4000-8000-0000003250c1';
begin
  if not (select relrowsecurity from pg_class where oid = 'public.mkt_blog_posts'::regclass) or has_table_privilege('anon', 'public.mkt_blog_posts', 'select')
    or has_table_privilege('authenticated', 'public.mkt_blog_posts', 'insert, update, delete') then raise exception 'case read only, and closed to anon failed'; end if;
  begin insert into public.mkt_blog_posts (campaign_id, piece_id, lang) values (c, 'P1', 'ar'); raise exception 'case a blog piece only failed'; exception when check_violation then null; end;
  begin insert into public.mkt_blog_posts (campaign_id, piece_id, lang) values (c, 'B2', 'fr'); raise exception 'case two languages failed'; exception when check_violation then null; end;
  begin insert into public.mkt_blog_posts (campaign_id, piece_id, lang, wp_link) values (c, 'B2', 'ar', 'javascript:alert(1)'); raise exception 'case https links failed'; exception when check_violation then null; end;
  begin insert into public.mkt_blog_posts (campaign_id, piece_id, lang) values (c, 'B1', 'ar'); raise exception 'case one row a version failed'; exception when unique_violation then null; end;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003250a1","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.mkt_blog_posts where campaign_id = '00000000-0000-4000-8000-0000003250c1') <> 2 then raise exception 'case marketing reads both versions failed'; end if;
  begin update public.mkt_blog_posts set wp_status = 'publish'; raise exception 'case a member publishes nothing here failed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003250b1","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.mkt_blog_posts) <> 0 then raise exception 'case outside the marketing reads nothing failed'; end if;
end $$;
reset role;

delete from public.mkt_campaigns where id = '00000000-0000-4000-8000-0000003250c1';
do $$ begin
  if exists (select 1 from public.mkt_blog_posts where campaign_id = '00000000-0000-4000-8000-0000003250c1') then raise exception 'case a deleted campaign takes its rows failed'; end if;
  raise notice 'rls_blog_composer: ok';
end $$;
rollback;
