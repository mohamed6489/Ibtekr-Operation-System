-- Tests for 0202 (Safwat 2 Dec — his second drawing: «أداء المنشورات (السوشيال ميديا)» the media buyer's «معلومات», «نشر / تعديل /
-- حذف بوست» the general manager's «تحديث», and the assistants' sub-sections on the assistants themselves):
--   * after the migration: the old «نشر بوست» (ai.buyer.post) is nowhere; the three post rules under «المدير العام» for the admin;
--     «أداء المنشورات» under the media buyer's sub-section for the admin and «ميديا باير»; the sub-sections carry the assistants' names
--     in the «الذكاء الاصطناعي» page's order, «باقي المساعدين» last;
--   * notif_ai_posts on a sub-section the admin named himself and on a missing rule: his name stays (after the assistants'), a missing
--     rule comes back once, nothing changes the second time; a member cannot run it.
-- Depends on 0001 … 0202. One transaction, rolled back; NOTICE 'rls_ai_alerts_posts: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000201a01', 'ap-adm.dev@ibtekr.local', '0100201a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000201a01', 'أدمن المنشورات', 'ap-adm.dev@ibtekr.local', '0100201a01', 'admin', 'active');

do $$
declare m_ai uuid; s_mgr uuid; s_buy uuid; subs text[]; want text[];
begin
  if exists (select 1 from public.notif_rules where element = 'ai' and type = 'buyer') then raise exception 'case no rule on the old post type failed'; end if;
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  if m_ai is null then raise exception 'case the assistants'' section failed'; end if;
  select id into s_mgr from public.notif_sections where parent_id = m_ai and name = 'المدير العام';
  select id into s_buy from public.notif_sections where parent_id = m_ai and name = 'الميديا باير الذكي';
  if s_mgr is null or s_buy is null then raise exception 'case the manager''s and the media buyer''s sub-sections failed'; end if;
  if (select array_agg(state order by sort) from public.notif_rules where section_id = s_mgr and element = 'ai' and type = 'update' and state like 'post_%')
     <> array['post_publish', 'post_edit', 'post_delete'] then raise exception 'case the three post rules failed'; end if;
  if exists (select 1 from public.notif_rules where section_id = s_mgr and state like 'post_%' and (roles <> array['admin'] or show <> 'until_read' or not active))
    then raise exception 'case the post rules for the admin failed'; end if;
  if (select array[name, roles::text, at, show] from public.notif_rules where section_id = s_buy and element = 'ai' and type = 'info' and state = 'posts')
     <> array['أداء المنشورات (السوشيال ميديا)', '{admin,media_buyer}', '10:00', 'until_read'] then raise exception 'case the posts'' digest rule failed'; end if;
  -- the sub-sections: the assistants' names, the page's order, «باقي المساعدين» last
  select array_agg(name order by sort) into subs from public.notif_sections where parent_id = m_ai;
  select array_agg(a.name order by a.sort) into want from public.ai_agents a where a.archived_at is null and exists (select 1 from public.notif_sections d where d.parent_id = m_ai and d.name = a.name);
  if subs[1:array_length(want, 1)] <> want then raise exception 'case the assistants'' order (%) failed', subs; end if;
  if 'باقي المساعدين' = any(subs) and subs[array_length(subs, 1)] <> 'باقي المساعدين' then raise exception 'case the rest last failed'; end if;
  if exists (select 1 from public.notif_sections where parent_id = m_ai and name in ('الإعلانات', 'التصميم', 'البرمجة', 'التشغيل', 'المحاسب')) then raise exception 'case no team name left failed'; end if;
  if public.notif_ai_posts() <> 0 then raise exception 'case the second run failed'; end if;
end $$;

-- a member cannot run it
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000201a01","role":"authenticated"}';
do $$ begin
  begin perform public.notif_ai_posts(); raise exception 'case a member runs it failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$
declare m_ai uuid; s_mine uuid; n int; subs text[];
begin
  select id into m_ai from public.notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي';
  insert into public.notif_sections (name, parent_id, sort) values ('قسمي', m_ai, -5) returning id into s_mine;
  delete from public.notif_rules where element = 'ai' and type = 'update' and state = 'post_edit';
  n := public.notif_ai_posts();
  if (select count(*) from public.notif_rules where element = 'ai' and type = 'update' and state = 'post_edit') <> 1 then raise exception 'case a missing rule comes back (%) failed', n; end if;
  select array_agg(name order by sort) into subs from public.notif_sections where parent_id = m_ai;
  if subs[1] <> 'المدير العام' or not ('قسمي' = any(subs)) then raise exception 'case his own sub-section after the assistants'' (%) failed', subs; end if;
  if (select array_position(subs, 'قسمي')) < (select array_position(subs, 'الميديا باير الذكي')) then raise exception 'case his own after the media buyer failed'; end if;
  -- a name the admin wrote on an assistant's sub-section stays
  update public.notif_sections set name = 'الإعلانات بتاعتي' where parent_id = m_ai and name = 'الميديا باير الذكي';
  perform public.notif_ai_posts();
  if not exists (select 1 from public.notif_sections where parent_id = m_ai and name = 'الإعلانات بتاعتي') then raise exception 'case his name stays failed'; end if;
  if public.notif_ai_posts() <> 0 then raise exception 'case nothing the second time failed'; end if;
end $$;

do $$ begin raise notice 'rls_ai_alerts_posts: ok'; end $$;
rollback;
