-- RLS / permission tests for 0229_marketing_test_mode (Safwat 6 Dec — «اختبار»: a test campaign is never scheduled or published; once
-- the server made something in it, it stays a test one; mkt_test_mode() says the admin's switch to whoever makes campaigns).
-- 0230: a campaign turns test only while the switch is on and before anything of it was scheduled.
-- 0231: the switch on the campaign (mkt_campaign_test_set): on pauses its posts; off takes what the server made in the test out of
-- its state, keeps those paths from any post, and the campaign is a real one again.
-- Depends on 0001 … 0231. One transaction rolled back; prints NOTICE 'rls_mkt_test_mode: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000226c1', 'tm-ops.dev@ibtekr.local', '01000226c01'),
  ('00000000-0000-4000-8000-0000000226c2', 'tm-acc.dev@ibtekr.local', '01000226c02');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'tm-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000226c1', 'محتوى الاختبار', 'tm-ops.dev@ibtekr.local', '01000226c01', 'ops', 'active'),
  ('00000000-0000-4000-8000-0000000226c2', 'حسابات الاختبار', 'tm-acc.dev@ibtekr.local', '01000226c02', 'accounts', 'active');

create temp table tm_ids (k text primary key, cid uuid) on commit drop;
grant all on tm_ids to authenticated, service_role;

-- the admin's switch: off by default, then on (the settings row «test»)
insert into public.settings (section, data) values ('test', '{"on": true}'::jsonb) on conflict (section) do update set data = excluded.data;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000226c1","role":"authenticated"}', true);
with c as (insert into public.mkt_campaigns (name, state) values ('كامبين اختبار', '{"test": true}'::jsonb) returning id) insert into tm_ids (k, cid) select 't', id from c;
with c as (insert into public.mkt_campaigns (name) values ('كامبين حقيقية') returning id) insert into tm_ids (k, cid) select 'r', id from c;

do $$
declare
  t uuid := (select cid from tm_ids where k = 't'); r uuid := (select cid from tm_ids where k = 'r'); d text := (public.hr_today() + 2)::text; it jsonb;
begin
  if not public.mkt_test_mode() then raise exception 'case the switch read by a campaign maker failed'; end if;
  it := jsonb_build_object('piece', 'P1', 'kind', 'بوست', 'name', 'أول', 'images', jsonb_build_array(t || '/p1.png'), 'platform', 'فيسبوك', 'day', d, 'time', '19:00', 'how', 'download');
  -- a test campaign is never scheduled (download or publish)
  begin perform public.mkt_schedule(t, jsonb_build_array(it)); raise exception 'case a test campaign scheduled failed';
  exception when sqlstate '22023' then if sqlerrm <> 'invalid: test' then raise; end if; end;
  -- a real one is
  it := jsonb_set(it, '{images}', jsonb_build_array(r || '/p1.png'));
  if public.mkt_schedule(r, jsonb_build_array(it)) <> 1 then raise exception 'case a real campaign scheduled failed'; end if;
  -- a member cannot mark a campaign used (the server's column)
  begin update public.mkt_campaigns set test_used = true where id = r; raise exception 'case a member marks used failed';
  exception when insufficient_privilege then null; end;
  -- before it was used, the member can take the test off
  update public.mkt_campaigns set state = '{}'::jsonb where id = t;
  update public.mkt_campaigns set state = '{"test": true}'::jsonb where id = t;
  -- 0230: a real campaign with a post in the plan never turns test (its posts would never publish)
  begin update public.mkt_campaigns set state = '{"test": true}'::jsonb where id = r; raise exception 'case a scheduled campaign turned test failed';
  exception when sqlstate '22023' then if sqlerrm <> 'invalid: test' then raise; end if; end;
end $$;

-- 0230: with the admin's switch off, no campaign turns test — new or old — and one already test stays test
reset role;
update public.settings set data = '{"on": false}'::jsonb where section = 'test';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000226c1","role":"authenticated"}', true);
do $$
declare c uuid;
begin
  begin insert into public.mkt_campaigns (name, state) values ('جديدة', '{"test": true}'::jsonb); raise exception 'case a new test campaign with the switch off failed';
  exception when sqlstate '22023' then null; end;
  insert into public.mkt_campaigns (name) values ('عادية') returning id into c;
  begin update public.mkt_campaigns set state = '{"test": true}'::jsonb where id = c; raise exception 'case a campaign turned test with the switch off failed';
  exception when sqlstate '22023' then null; end;
  update public.mkt_campaigns set name = 'لسه اختبار' where id = (select cid from tm_ids where k = 't'); -- already test: edits go on
end $$;
reset role;
update public.settings set data = '{"on": true}'::jsonb where section = 'test';

-- the server marks it used (ai-images / ai-content)
reset role;
update public.mkt_campaigns set test_used = true where id = (select cid from tm_ids where k = 't');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000226c1","role":"authenticated"}', true);
do $$
declare t uuid := (select cid from tm_ids where k = 't'); d text := (public.hr_today() + 2)::text;
begin
  -- used: it stays a test one — its test never taken off, even with other changes
  begin update public.mkt_campaigns set state = '{"w": {}}'::jsonb where id = t; raise exception 'case a used test campaign turned real failed';
  exception when insufficient_privilege then null; end;
  update public.mkt_campaigns set name = 'اسم تاني', state = '{"test": true, "w": {"idea": "x"}}'::jsonb where id = t; -- the rest edits
  -- and still never scheduled, even if its state said otherwise
  begin perform public.mkt_schedule(t, jsonb_build_array(jsonb_build_object('piece', 'P1', 'kind', 'بوست', 'name', 'x', 'images', jsonb_build_array(t || '/p.png'), 'platform', 'فيسبوك', 'day', d, 'time', '19:00')));
    raise exception 'case a used campaign scheduled failed';
  exception when sqlstate '22023' then null; end;
end $$;

-- a member who makes no campaigns never hears the switch
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000226c2","role":"authenticated"}', true);
do $$ begin if public.mkt_test_mode() then raise exception 'case the switch to a member without marketing failed'; end if; end $$;

-- 0231: the campaign's own switch
-- the server made two files in the test (a frame and a clip) after test_since; the member uploaded one (stays)
reset role;
-- plain local Postgres has no storage schema: a stand-in for this transaction only (on Supabase the real one)
do $$ begin if to_regclass('storage.objects') is null then
  create schema if not exists storage; create table storage.objects (bucket_id text, name text, created_at timestamptz not null default now());
end if; end $$;
update public.mkt_campaigns set test_since = now() - interval '1 hour' where id = (select cid from tm_ids where k = 't');
insert into storage.objects (bucket_id, name) select 'marketing', cid || '/gen-P1-111.png' from tm_ids where k = 't';
insert into storage.objects (bucket_id, name) select 'marketing', cid || '/vid-V1-mix-222.mp4' from tm_ids where k = 't';
insert into storage.objects (bucket_id, name) select 'marketing', cid || '/up-abc.png' from tm_ids where k = 't';
update public.mkt_campaigns set state = jsonb_build_object('test', true, 'pieces', jsonb_build_array(
    jsonb_build_object('id', 'P1', 'img', id || '/gen-P1-111.png', 'approved', true, 'caption', 'نص الاختبار'),
    jsonb_build_object('id', 'V1', 'video', id || '/vid-V1-mix-222.mp4', 'assembled', true, 'approved', true, 'use', jsonb_build_array(id || '/up-abc.png'), 'board', jsonb_build_object('ok', true))))
  where id = (select cid from tm_ids where k = 't');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000226c1","role":"authenticated"}', true);
do $$
declare t uuid := (select cid from tm_ids where k = 't'); r uuid := (select cid from tm_ids where k = 'r'); x jsonb; s jsonb; d text := (public.hr_today() + 2)::text;
begin
  -- off: the server's files out of the state, the upload and the texts stay, approvals asked again, a real campaign again
  x := public.mkt_campaign_test_set(t, false);
  if (x ->> 'wiped')::int <> 2 then raise exception 'case off wiped two files failed: %', x; end if;
  select state into s from public.mkt_campaigns where id = t;
  if s ->> 'test' <> 'false' or s #> '{pieces,0,img}' <> 'null'::jsonb or s #> '{pieces,1,video}' <> 'null'::jsonb
     or s #>> '{pieces,1,use,0}' <> t || '/up-abc.png' or s #>> '{pieces,0,caption}' <> 'نص الاختبار'
     or (s #>> '{pieces,0,approved}')::boolean or (s #>> '{pieces,1,assembled}')::boolean or (s #>> '{pieces,1,board,ok}')::boolean then
    raise exception 'case off state failed: %', s;
  end if;
  if (select test_used from public.mkt_campaigns where id = t) then raise exception 'case off not used failed'; end if;
  -- a wiped file never reaches a post — even written back into the plan
  begin perform public.mkt_schedule(t, jsonb_build_array(jsonb_build_object('piece', 'P1', 'kind', 'بوست', 'name', 'x', 'images', jsonb_build_array(t || '/gen-P1-111.png'), 'platform', 'فيسبوك', 'day', d, 'time', '19:00')));
    raise exception 'case a wiped file scheduled failed';
  exception when sqlstate '22023' then if sqlerrm <> 'invalid: test' then raise; end if; end;
  -- a real file of the same campaign is scheduled
  if public.mkt_schedule(t, jsonb_build_array(jsonb_build_object('piece', 'P1', 'kind', 'بوست', 'name', 'x', 'images', jsonb_build_array(t || '/up-abc.png'), 'platform', 'فيسبوك', 'day', d, 'time', '19:00')), true) <> 1 then
    raise exception 'case a real file after the test failed';
  end if;
  -- on over a campaign with a post in the plan: the post paused, the campaign a test one
  x := public.mkt_campaign_test_set(r, true);
  if (x ->> 'paused')::int <> 1 or (select state ->> 'test' from public.mkt_campaigns where id = r) <> 'true' then raise exception 'case on paused failed: %', x; end if;
  if exists (select 1 from public.mkt_posts where campaign_id = r and status <> 'متوقف') then raise exception 'case on paused rows failed'; end if;
  -- off again (nothing made): back to real; the paused post stays paused (resumed by hand)
  x := public.mkt_campaign_test_set(r, false);
  if (select state ->> 'test' from public.mkt_campaigns where id = r) <> 'false' then raise exception 'case off nothing made failed'; end if;
end $$;
-- the switch off: no campaign turns test by the function either; a member without marketing.create never calls it
reset role;
update public.settings set data = '{"on": false}'::jsonb where section = 'test';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000226c1","role":"authenticated"}', true);
do $$ begin perform public.mkt_campaign_test_set((select cid from tm_ids where k = 'r'), true); raise exception 'case on with the switch off failed';
  exception when sqlstate '22023' then if sqlerrm <> 'invalid: switch' then raise; end if; end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000226c2","role":"authenticated"}', true);
do $$ begin perform public.mkt_campaign_test_set((select cid from tm_ids where k = 'r'), false); raise exception 'case a non-maker failed';
  exception when insufficient_privilege then null; end $$;

reset role;
do $$ begin raise notice 'rls_mkt_test_mode: ok'; end $$;
rollback;
