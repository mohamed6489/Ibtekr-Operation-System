-- RLS / rule tests for 0191_rival_ads (docs/superpowers/plans/2026-12-01-rival-ads.md — «آخر إعلانات المنافسين»): the competitors' ads
-- are the server's rows — read with marketing.view, never written by a member; an ad is its number in Meta's Ad Library, its link is
-- the library's own and its picture Meta's CDN only; an ad goes with its competitor; the table is the marketing section's in the wipe,
-- and the 48-hour clean-up takes the ads the library has not shown for 60 days. Depends on 0001 … 0191.
-- One transaction rolled back; prints NOTICE 'rls_rival_ads: ok' only if every case passed. Live-safe.

begin;

insert into public.roles (id, name, description, is_system, permissions, sort) values
  ('ra_view', 'تسويق عرض بس (اختبار إعلانات المنافسين)', 'test', false, '{"marketing.view": "F", "marketing.create": "N"}'::jsonb, 98),
  ('ra_none', 'من غير تسويق (اختبار إعلانات المنافسين)', 'test', false, '{"marketing.view": "N"}'::jsonb, 99);
insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000191a1', 'ra-view.dev@ibtekr.local', '01000191a01'),
  ('00000000-0000-4000-8000-0000000191a2', 'ra-none.dev@ibtekr.local', '01000191a02'),
  ('00000000-0000-4000-8000-0000000191a3', 'ra-adm.dev@ibtekr.local', '01000191a03');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'ra-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000191a1', 'عرض التسويق', 'ra-view.dev@ibtekr.local', '01000191a01', 'ra_view', 'active'),
  ('00000000-0000-4000-8000-0000000191a2', 'من غير تسويق', 'ra-none.dev@ibtekr.local', '01000191a02', 'ra_none', 'active'),
  ('00000000-0000-4000-8000-0000000191a3', 'أدمن الإعلانات', 'ra-adm.dev@ibtekr.local', '01000191a03', 'admin', 'active');

-- the server's rows: two competitors, an ad seen now and one the library has not shown for 61 days
insert into public.mkt_competitors (id, name, page_id, created_by) values
  (-19101, 'منافس الاختبار', '104212345678901', '00000000-0000-4000-8000-0000000191a3'), (-19102, 'منافس تاني', null, '00000000-0000-4000-8000-0000000191a3');
insert into public.mkt_rival_ads (ad_id, competitor_id, page_id, page_name, started_on, platforms, format, video, title, body, cta, link, url, thumb) values
  ('1910100001', -19101, '104212345678901', 'منافس الاختبار', current_date, array['facebook', 'instagram'], 'image', false, 'عرض', 'خصم 20%', 'Shop now',
   'https://example.com/offer', 'https://www.facebook.com/ads/library/?id=1910100001', 'https://scontent.xx.fbcdn.net/v/t39.35426-6/a.jpg?x=1');
insert into public.mkt_rival_ads (ad_id, competitor_id, page_name, url, seen_at) values
  ('1910100002', -19101, 'منافس الاختبار', 'https://www.facebook.com/ads/library/?id=1910100002', now() - interval '61 days'),
  ('1910100003', -19102, 'منافس تاني', 'https://www.facebook.com/ads/library/?id=1910100003', now() - interval '59 days');

do $$ begin
  -- an ad is its number in the library; the same number twice is one ad
  begin insert into public.mkt_rival_ads (ad_id, page_name, url) values ('abc', 'x', 'https://www.facebook.com/ads/library/?id=12345'); raise exception 'case the ad''s number is digits failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url) values ('1910100001', 'x', 'https://www.facebook.com/ads/library/?id=1910100001'); raise exception 'case an ad is kept once failed'; exception when unique_violation then null; end;
  -- its link is the library's own (never a provider's or anyone's), its picture Meta's CDN only, the landing link https
  begin insert into public.mkt_rival_ads (ad_id, page_name, url) values ('1910100009', 'x', 'https://evil.example/ads/library/?id=1910100009'); raise exception 'case the library link only failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url) values ('1910100009', 'x', 'https://www.facebook.com/ads/library/?id=1910100009&next=https://evil.example'); raise exception 'case nothing after the ad''s number failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url, thumb) values ('1910100009', 'x', 'https://www.facebook.com/ads/library/?id=1910100009', 'https://evil.example/p.jpg'); raise exception 'case the picture is Meta''s CDN only failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url, thumb) values ('1910100009', 'x', 'https://www.facebook.com/ads/library/?id=1910100009', 'https://fbcdn.net.evil.example/p.jpg'); raise exception 'case a look-alike host is refused failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url, link) values ('1910100009', 'x', 'https://www.facebook.com/ads/library/?id=1910100009', 'javascript:alert(1)'); raise exception 'case the landing link is https failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url, platforms) values ('1910100009', 'x', 'https://www.facebook.com/ads/library/?id=1910100009', array['snapchat']); raise exception 'case a made-up platform is refused failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url) values ('1910100009', 'اسم <b>', 'https://www.facebook.com/ads/library/?id=1910100009'); raise exception 'case a page name without tags failed'; exception when check_violation then null; end;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url, body) values ('1910100009', 'x', 'https://www.facebook.com/ads/library/?id=1910100009', '<script>'); raise exception 'case a text without tags failed'; exception when check_violation then null; end;
  -- the wipe's map: the marketing section's
  if not exists (select 1 from public.data_wipe_map() where section = 'marketing' and tbl = 'mkt_rival_ads') then raise exception 'case the table is in the marketing wipe failed'; end if;
  if (select count(*) from public.data_wipe_map()) <> (select count(distinct tbl) from public.data_wipe_map()) then raise exception 'case no table twice in the wipe''s map failed'; end if;
  if not exists (select 1 from public.data_wipe_map() where section = 'inventory' and tbl = 'inv_lots')
     or not exists (select 1 from public.data_wipe_map() where section = 'logs' and tbl = 'ai_agent_state') then raise exception 'case the map keeps its older tables failed'; end if;
end $$;

set local role authenticated;

-- ================================================================ marketing.view: reads, writes nothing
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000191a1","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.mkt_rival_ads where competitor_id in (-19101, -19102)) <> 3 then raise exception 'case marketing.view reads the ads failed'; end if;
  begin insert into public.mkt_rival_ads (ad_id, page_name, url) values ('1910100010', 'من عضو', 'https://www.facebook.com/ads/library/?id=1910100010'); raise exception 'case a member writes no ad failed'; exception when insufficient_privilege then null; end;
  begin update public.mkt_rival_ads set title = 'غيّرته' where true; raise exception 'case a member edits no ad failed'; exception when insufficient_privilege then null; end;
  begin delete from public.mkt_rival_ads where true; raise exception 'case a member deletes no ad failed'; exception when insufficient_privilege then null; end;
  begin perform public.data_cleanup('{}', '{}', '{}'); raise exception 'case a member cleans nothing failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ the admin: reads, and writes nothing either (the server's rows)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000191a3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.mkt_rival_ads where competitor_id in (-19101, -19102)) <> 3 then raise exception 'case the admin reads the ads failed'; end if;
  begin update public.mkt_rival_ads set title = 'غيّرته' where true; raise exception 'case the admin edits no ad failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ no marketing.view: nothing
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000191a2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.mkt_rival_ads) <> 0 then raise exception 'case without marketing.view nothing is read failed'; end if;
end $$;

-- ================================================================ nobody signed in: the table is not theirs
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  begin perform 1 from public.mkt_rival_ads limit 1; raise exception 'case anon reads nothing failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ the server: the clean-up and the competitor's own delete
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare r jsonb;
begin
  r := public.data_cleanup('{}', '{}', '{}');
  if not (r ? 'rival_ads') or (r ->> 'rival_ads')::int < 1 then raise exception 'case the clean-up counts the old ads failed: %', r; end if;
  if not (r ? 'sync_log' and r ? 'alerts' and r ? 'agent_notes' and r ? 'chats' and r ? 'studio_batches' and r ? 'video_jobs') then raise exception 'case the clean-up keeps its older rules failed: %', r; end if;
  if exists (select 1 from public.mkt_rival_ads where ad_id = '1910100002') then raise exception 'case an ad not shown for 60 days goes failed'; end if;
  if (select count(*) from public.mkt_rival_ads where ad_id in ('1910100001', '1910100003')) <> 2 then raise exception 'case an ad seen lately stays failed'; end if;
  -- seen again = its row updated in place (the upsert the server makes), never a second row
  insert into public.mkt_rival_ads (ad_id, competitor_id, page_name, url, seen_at) values ('1910100003', -19102, 'منافس تاني', 'https://www.facebook.com/ads/library/?id=1910100003', now())
    on conflict (ad_id) do update set seen_at = excluded.seen_at, page_name = excluded.page_name;
  if (select count(*) from public.mkt_rival_ads where ad_id = '1910100003') <> 1 or (select seen_at from public.mkt_rival_ads where ad_id = '1910100003') < now() - interval '1 minute' then
    raise exception 'case an ad seen again is one row with the new time failed'; end if;
  -- an ad goes with its competitor
  delete from public.mkt_competitors where id = -19101;
  if exists (select 1 from public.mkt_rival_ads where competitor_id = -19101) or exists (select 1 from public.mkt_rival_ads where ad_id = '1910100001') then raise exception 'case a competitor''s ads go with him failed'; end if;
  if not exists (select 1 from public.mkt_rival_ads where ad_id = '1910100003') then raise exception 'case the other competitor''s ad stays failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_rival_ads: ok'; end $$;
rollback;
