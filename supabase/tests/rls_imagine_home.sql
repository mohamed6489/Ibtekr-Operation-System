-- Tests for «تخيّل» — the home page the team arranges and the page's address on the store (0306; docs/superpowers/plans/2026-12-23-imagine.md
-- decisions 24, 27, 28):
--   * settings «home»: the order, the hidden sections, the words in two languages, the pictures and the buttons — its shape checked;
--   * settings «site»: the admin's only, links of ibtekr.club only, never on without the Arabic link;
--   * settings «seeded»: the ready designs' keys the team took once — an editor's, never on the public page;
--   * the public config carries home and site, and the stamp the Edge Function's memory hangs on;
--   * settings «buttons» (decision 34): the look of the two buttons and who carries them — an editor's, its shape checked;
--   * settings «shop_ai» · «shop_each» · «room_week» (decision 33): the admin's only, a tool of the three (Cloudflare since 0432), never on
--     the public page — and room_open only while there is a tool, a weekly number and some of this week's left;
--   * the free tool's day (0432, decision 37): its share used up closes the pictures for the rest of that UTC day and says so (room_why) —
--     yesterday's mark, another tool's, or a week whose number is reached say nothing of it;
--   * the bucket takes 20 MB and the editors upload under looks/ and home/ only;
--   * the popups' counters (decision 31): studio · try (with a product on sale, or alone) · made · cart_room · cart_piece.
-- One transaction rolled back; prints NOTICE 'rls_imagine_home: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000003030a1', 'im3-designer.dev@ibtekr.local', '01000303a01'),
  ('00000000-0000-4000-8000-0000003030b1', 'im3-admin.dev@ibtekr.local', '01000303b01'),
  ('00000000-0000-4000-8000-0000003030c1', 'im3-viewer.dev@ibtekr.local', '01000303c01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000003030a1', 'ديزاينر الواجهة', 'im3-designer.dev@ibtekr.local', '01000303a01', 'designer', 'active'),
  ('00000000-0000-4000-8000-0000003030b1', 'أدمن الواجهة', 'im3-admin.dev@ibtekr.local', '01000303b01', 'admin', 'active'),
  ('00000000-0000-4000-8000-0000003030c1', 'مشاهد الواجهة', 'im3-viewer.dev@ibtekr.local', '01000303c01', 'viewer', 'active');
delete from public.settings where section = 'imagine';

-- the shapes themselves
do $$
declare ok jsonb := '{"order":["hero","banner:b1","rooms","designs","tiers","how"],"off":["how"],
  "hero":{"eyebrow":{"ar":"جديد","en":"New"},"title":{"ar":"تخيّل"},"title2":{"ar":"فرّش أوضتك"},"lead":{"en":"Pick a room"},"img":"home/abc-l.webp","card":false,
          "cta1":{"on":true,"text":{"ar":"ابدأ"},"to":"studio:room"},"cta2":{"on":false}},
  "tiers":{"title":{"ar":"خصم"}},
  "how":{"steps":[{"title":{"ar":"أ"}},{"text":{"en":"b"}},{}]},
  "rooms":{"title":{"ar":"الغرف"},"sub":{"ar":"اختار"},"items":[{"v":"living","on":true,"name":{"ar":"صالة"},"img":"look:00000000-0000-4000-8000-000000000001"},{"v":"kids","on":false}]},
  "designs":{"title":{"ar":"تصميمات"},"first":["00000000-0000-4000-8000-000000000001"]},
  "banners":[{"id":"b1","title":{"ar":"غرف نوم"},"text":{"ar":"خصم"},"cta":{"ar":"شوف"},"to":"https://ibtekr.club/ar/shop/","img":"home/x.jpg","tone":"gold"}]}'::jsonb;
  bad jsonb;
begin
  if not public.imagine_home_ok(ok) then raise exception 'case a good home refused'; end if;
  if not public.imagine_home_ok('{}'::jsonb) then raise exception 'case an empty home refused'; end if;
  foreach bad in array array[
    '[]'::jsonb, '{"x":1}'::jsonb,
    jsonb_set(ok, '{order}', '["hero","hero"]'), jsonb_set(ok, '{order}', '["hero","banner:zz"]'), jsonb_set(ok, '{off}', '["footer"]'),
    jsonb_set(ok, '{hero,title,ar}', '"<b>x</b>"'), jsonb_set(ok, '{hero,lead,ar}', to_jsonb(repeat('ا', 401))), jsonb_set(ok, '{hero,title}', '{"fr":"x"}'),
    jsonb_set(ok, '{hero,img}', '"https://evil.example/x.png"'), jsonb_set(ok, '{hero,img}', '"home/../x.webp"'), jsonb_set(ok, '{hero,cta1,to}', '"javascript:alert(1)"'),
    jsonb_set(ok, '{hero,cta1,to}', '"https://evil.example/"'), jsonb_set(ok, '{hero,cta1,to}', '"https://ibtekr.club.evil.example/"'), jsonb_set(ok, '{hero,card}', '"yes"'),
    jsonb_set(ok, '{how,steps}', '[{}]'), jsonb_set(ok, '{rooms,items}', '[{"v":"living"},{"v":"living"}]'), jsonb_set(ok, '{rooms,items,0,v}', '"LIVING ROOM"'),
    jsonb_set(ok, '{designs,first}', '["1"]'), jsonb_set(ok, '{banners,0,title}', '{"ar":" "}'), jsonb_set(ok, '{banners,0,tone}', '"red"'),
    jsonb_set(ok, '{banners,0,to}', '"https://ibtekr.club/a\" onclick=\"x"'), jsonb_set(ok, '{banners,0,extra}', '1')] loop
    if public.imagine_home_ok(bad) then raise exception 'case a bad home taken: %', bad; end if;
  end loop;
  if not public.imagine_site_ok('{"on":true,"ar":"https://ibtekr.club/ar/imagine/","en":"https://ibtekr.club/imagine/"}'::jsonb)
     or not public.imagine_site_ok('{"on":false,"ar":"","en":""}'::jsonb) then raise exception 'case a good site refused'; end if;
  foreach bad in array array['{"on":true,"ar":""}'::jsonb, '{"on":true,"ar":"https://evil.example/imagine/"}'::jsonb, '{"on":true,"ar":"http://ibtekr.club/ar/imagine/"}'::jsonb,
    '{"on":true,"ar":"https://ibtekr.club/ar/imagine/?x=1"}'::jsonb, '{"on":true,"ar":"https://ibtekr.club@evil.example/x"}'::jsonb, '{"ar":"https://ibtekr.club/ar/imagine/"}'::jsonb, '"x"'::jsonb] loop
    if public.imagine_site_ok(bad) then raise exception 'case a bad site taken: %', bad; end if;
  end loop;
end $$;

-- the buttons' shape
do $$
declare ok jsonb := '{"on":true,"place":"before","layout":"row","shape":"round","size":"l","all":"none","note":{"ar":"من غير ما تنزل من بيتك","en":""},
  "room":{"text":{"ar":"ابني أوضتك","en":"Build your room"},"look":"line","icon":false},"piece":{"text":{"ar":"جرّبها"},"look":"gold","icon":true},
  "cats":{"4482":"both","9":"none"},"products":{"179126":"piece"}}'::jsonb; bad jsonb;
begin
  if not public.imagine_buttons_ok(ok) or not public.imagine_buttons_ok('{}'::jsonb) then raise exception 'case good buttons refused'; end if;
  foreach bad in array array[
    '[]'::jsonb, '{"x":1}'::jsonb, jsonb_set(ok, '{on}', '"yes"'), jsonb_set(ok, '{place}', '"top"'), jsonb_set(ok, '{place}', '1'), jsonb_set(ok, '{layout}', '"grid"'), jsonb_set(ok, '{shape}', '"star"'),
    jsonb_set(ok, '{size}', '"xl"'), jsonb_set(ok, '{all}', '"every"'), jsonb_set(ok, '{note,ar}', to_jsonb(repeat('ا', 101))), jsonb_set(ok, '{room,text,ar}', to_jsonb(repeat('ا', 41))),
    jsonb_set(ok, '{room,text,ar}', '"<img src=x>"'), jsonb_set(ok, '{piece,look}', '"#ff0000"'), jsonb_set(ok, '{piece,icon}', '"sofa"'), jsonb_set(ok, '{piece,href}', '"x"'),
    jsonb_set(ok, '{cats}', '["4482"]'), jsonb_set(ok, '{cats}', '{"sofas":"both"}'), jsonb_set(ok, '{cats}', '{"0":"both"}'), jsonb_set(ok, '{cats}', '{"9":"yes"}'), jsonb_set(ok, '{products}', '{"9":true}'),
    jsonb_set(ok, '{products}', (select jsonb_object_agg(i::text, 'none') from generate_series(1, 1001) i))] loop
    if public.imagine_buttons_ok(bad) then raise exception 'case bad buttons taken: %', left(bad::text, 300); end if;
  end loop;
end $$;

-- an editor writes the home, never the page's address
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003030a1","role":"authenticated"}';
do $$
declare s jsonb;
begin
  s := public.imagine_settings_set('{"home":{"off":["how"],"hero":{"title2":{"ar":"أوضتك على مقاسها"}}}}'::jsonb);
  if s -> 'home' -> 'off' <> '["how"]'::jsonb then raise exception 'case the home saved failed: %', s -> 'home'; end if;
  begin perform public.imagine_settings_set('{"home":{"off":["nothing"]}}'::jsonb); raise exception 'case a bad home failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"site":{"on":true,"ar":"https://ibtekr.club/ar/imagine/","en":""}}'::jsonb); raise exception 'case an editor moving the page failed';
  exception when insufficient_privilege then null; end;
  begin perform public.imagine_settings_set('{"site":null}'::jsonb); raise exception 'case an editor dropping the address failed';
  exception when insufficient_privilege then null; end;
  -- the ready designs taken once: their keys, nothing else
  s := public.imagine_settings_set('{"seeded":["r-living-boho","r-kids"]}'::jsonb);
  if s -> 'seeded' <> '["r-living-boho","r-kids"]'::jsonb then raise exception 'case seeded failed: %', s -> 'seeded'; end if;
  begin perform public.imagine_settings_set('{"seeded":"r-kids"}'::jsonb); raise exception 'case a bad seeded (text) failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"seeded":["<b>"]}'::jsonb); raise exception 'case a bad seeded (key) failed'; exception when invalid_parameter_value then null; end;
  -- the buttons are an editor's; what visitors' own pictures may cost is not — nor dropping it back to the default
  s := public.imagine_settings_set('{"buttons":{"on":true,"all":"both","products":{"9293001":"none"}}}'::jsonb);
  if s -> 'buttons' -> 'products' ->> '9293001' <> 'none' then raise exception 'case the buttons saved failed: %', s -> 'buttons'; end if;
  begin perform public.imagine_settings_set('{"buttons":{"on":true,"all":"every"}}'::jsonb); raise exception 'case bad buttons failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"shop_ai":{"tool":"gemini","model":"gemini-2.5-flash-image"}}'::jsonb); raise exception 'case an editor choosing the shoppers'' tool failed'; exception when insufficient_privilege then null; end;
  begin perform public.imagine_settings_set('{"shop_each":20}'::jsonb); raise exception 'case an editor raising the pictures of one visitor failed'; exception when insufficient_privilege then null; end;
  begin perform public.imagine_settings_set('{"room_week":100}'::jsonb); raise exception 'case an editor opening the pictures failed'; exception when insufficient_privilege then null; end;
  begin perform public.imagine_settings_set('{"room_week":null}'::jsonb); raise exception 'case an editor dropping the weekly number failed'; exception when insufficient_privilege then null; end;
end $$;

-- a member who is not an editor writes nothing
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003030c1","role":"authenticated"}';
do $$ begin
  begin perform public.imagine_settings_set('{"home":{}}'::jsonb); raise exception 'case a viewer failed'; exception when insufficient_privilege then null; end;
end $$;

-- the admin turns the page's address on; the public config carries both and a stamp that moves with a save
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003030b1","role":"authenticated"}';
do $$ begin
  perform public.imagine_settings_set('{"on":true,"site":{"on":true,"ar":"https://ibtekr.club/ar/imagine/","en":"https://ibtekr.club/imagine/"}}'::jsonb);
  begin perform public.imagine_public(); raise exception 'case imagine_public is the server''s failed'; exception when insufficient_privilege then null; end;
  -- the shoppers' tool: one of the three that answer inside the call, a model's name and nothing else
  perform public.imagine_settings_set('{"room_week":2}'::jsonb);
  begin perform public.imagine_settings_set('{"shop_ai":{"tool":"higgsfield","model":"marketing-studio/image/sunburst"}}'::jsonb); raise exception 'case a tool that keeps the photo failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"shop_ai":{"tool":"gemini"}}'::jsonb); raise exception 'case a tool without a model failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"shop_ai":{"tool":"gemini","model":"a b"}}'::jsonb); raise exception 'case a bad model''s name failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"shop_ai":{"tool":"gemini","model":"m","key":"x"}}'::jsonb); raise exception 'case a key in the settings failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"shop_each":0}'::jsonb); raise exception 'case no picture for a visitor failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"shop_each":21}'::jsonb); raise exception 'case 21 pictures for a visitor failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"shop_each":2.5}'::jsonb); raise exception 'case half a picture failed'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
-- a weekly number without a tool opens nothing; with one it is open until this week's number is reached
delete from public.imagine_room_week;
do $$ begin
  if (public.imagine_public() ->> 'room_open')::boolean then raise exception 'case open without a tool failed'; end if;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003030b1","role":"authenticated"}';
do $$ begin perform public.imagine_settings_set('{"shop_ai":{"tool":"cloudflare","model":"flux-2-klein-4b"}}'::jsonb); end $$;
reset role;
-- the free tool: open like the others, and shut with its reason once its share of today is used up (the server's mark — ai-images)
delete from public.sync_state where key = 'cloudflare_state';
do $$
declare r jsonb;
begin
  r := public.imagine_public(); if not (r ->> 'room_open')::boolean or r ? 'room_why' or r ->> 'photo_shape' <> '4:3' then raise exception 'case open with the free tool failed: %', r; end if;
  insert into public.sync_state (key, value, updated_at) values ('cloudflare_state', '{"low":true}', now());
  r := public.imagine_public(); if (r ->> 'room_open')::boolean or r ->> 'room_why' is distinct from 'today' then raise exception 'case its day used up failed: %', r; end if;
  -- the day is UTC's: a mark a moment before today began there is over, one from its first moment is not
  update public.sync_state set updated_at = date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '1 second' where key = 'cloudflare_state';
  r := public.imagine_public(); if not (r ->> 'room_open')::boolean or r ? 'room_why' then raise exception 'case yesterday''s mark failed: %', r; end if;
  update public.sync_state set updated_at = date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' where key = 'cloudflare_state';
  if (public.imagine_public() ->> 'room_open')::boolean then raise exception 'case the day''s first moment failed'; end if;
  -- taken off by a picture it made
  update public.sync_state set value = '{"low":false}', updated_at = now() where key = 'cloudflare_state';
  if not (public.imagine_public() ->> 'room_open')::boolean then raise exception 'case the mark taken off failed'; end if;
  -- the week's number reached too: it is the week's, not the day's — tomorrow opens nothing
  update public.sync_state set value = '{"low":true}', updated_at = now() where key = 'cloudflare_state';
  perform public.imagine_room_take(); perform public.imagine_room_take();
  r := public.imagine_public(); if (r ->> 'room_open')::boolean or r ? 'room_why' then raise exception 'case the week before the day failed: %', r; end if;
  delete from public.imagine_room_week;
end $$;
-- another tool is not held by that mark
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003030b1","role":"authenticated"}';
do $$ begin perform public.imagine_settings_set('{"shop_ai":{"tool":"gemini","model":"gemini-2.5-flash-image"},"shop_each":3}'::jsonb); end $$;
reset role;
do $$ begin
  if not (public.imagine_public() ->> 'room_open')::boolean then raise exception 'case open with a tool failed'; end if;
  perform public.imagine_room_take(); if not (public.imagine_public() ->> 'room_open')::boolean then raise exception 'case one of two taken failed'; end if;
  perform public.imagine_room_take(); if (public.imagine_public() ->> 'room_open')::boolean then raise exception 'case the week''s number reached failed'; end if;
  perform public.imagine_room_take(true); if not (public.imagine_public() ->> 'room_open')::boolean then raise exception 'case a picture given back failed'; end if;
end $$;
-- the panel sees how many of this week's are taken; a member who is not an editor sees nothing
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003030a1","role":"authenticated"}';
do $$ begin if (public.imagine_settings() ->> 'room_used')::int is distinct from 1 then raise exception 'case this week''s pictures in the panel failed: %', public.imagine_settings() -> 'room_used'; end if; end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003030c1","role":"authenticated"}';
do $$ begin if public.imagine_settings() is not null then raise exception 'case a viewer reading the settings failed'; end if; end $$;
reset role;
do $$
declare r jsonb; a bigint; b bigint;
begin
  r := public.imagine_public();
  if r -> 'home' -> 'off' <> '["how"]'::jsonb or r -> 'site' ->> 'ar' <> 'https://ibtekr.club/ar/imagine/' or r ? 'editors' or r ? 'ai' or r ? 'room_week' or r ? 'seeded' or r ? 'shop_ai' or r ? 'shop_each' then
    raise exception 'case the public config failed: %', r; end if;
  if r -> 'buttons' ->> 'all' <> 'both' then raise exception 'case the buttons for the function failed: %', r -> 'buttons'; end if;
  if r ->> 'photo_shape' <> '4:3' then raise exception 'case the photo''s shape failed: %', r ->> 'photo_shape'; end if;
  a := (r ->> 'stamp')::bigint;
  if a <= 0 or (r ->> 'looks_n') is null then raise exception 'case the stamp failed: %', r; end if;
  insert into public.imagine_looks (title, room, items, updated_at) values ('ختم', 'living', '[]'::jsonb, now() + interval '5 seconds');
  b := (public.imagine_public() ->> 'stamp')::bigint;
  if b <= a then raise exception 'case the stamp moves with a save failed'; end if;
end $$;

-- the popups' counters (decision 31): counted alone; «try» names nothing, or a product on sale — the server only
insert into public.products (id, name, price, status) values (9293001, 'Sofa', 12000, 'publish'), (9293002, 'Lamp', 900, 'draft');
do $$
declare k text;
begin
  foreach k in array array['studio', 'try', 'made', 'cart_room', 'cart_piece'] loop
    if not public.imagine_count(k) then raise exception 'case the counter % failed', k; end if;
    if k <> 'try' and public.imagine_count(k, '9293001') then raise exception 'case the counter % with a name failed', k; end if;
  end loop;
  if not public.imagine_count('try', '9293001') then raise exception 'case a try on a product''s page failed'; end if;
  if public.imagine_count('try', '9293002') or public.imagine_count('try', 'sofa') or public.imagine_count('tried') then raise exception 'case a bad try failed'; end if;
  if (select n from public.imagine_stats where kind = 'try' and key = '9293001' and day = (now() at time zone 'Africa/Cairo')::date) <> 1 then raise exception 'case the try''s row failed'; end if;
  if has_function_privilege('authenticated', 'public.imagine_count(text, text)', 'execute') or has_function_privilege('anon', 'public.imagine_count(text, text)', 'execute') then raise exception 'case the counters are the server''s failed'; end if;
end $$;

-- the bucket: 20 MB, looks/ and home/ (only where storage exists)
do $$
begin
  if to_regclass('storage.buckets') is not null then
    if (select file_size_limit from storage.buckets where id = 'imagine') is distinct from 20971520 then raise exception 'case the bucket''s size failed'; end if;
  end if;
  if to_regclass('storage.objects') is not null
     and (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname in ('imagine_files_insert', 'imagine_files_update') and with_check like '%home%') <> 2 then
    raise exception 'case home/ in the policies failed'; end if;
  raise notice 'rls_imagine_home: ok';
end $$;

rollback;
