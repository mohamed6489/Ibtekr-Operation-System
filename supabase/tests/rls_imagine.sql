-- Tests for «تخيّل مع ابتكر» — phase 1 (0291; docs/superpowers/plans/2026-12-23-imagine.md):
--   * who edits: the admin, the default editors («designer» at manager + employee), the admin's own list; never a suspended member;
--   * the looks: the editors read, nobody writes directly; imagine_look_save checks the lists, the pieces (1–5 — 1–10 from 0294, the site's products, a
--     dot in 0–100), a published look is complete, another editor's save in between = stale; delete hands back the picture's path;
--   * the settings: an editor writes on / the lists (shape checked) but never the editors; the admin writes the editors;
--   * the public config (the server only): off = { on: false }, on = the lists without the editors / ai;
--   * the request limit and the counters: the server only, anonymous.
-- One transaction rolled back; prints NOTICE 'rls_imagine: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000002910a1', 'im-admin.dev@ibtekr.local', '01000291a01'),
  ('00000000-0000-4000-8000-0000002910a2', 'im-designer.dev@ibtekr.local', '01000291a02'),
  ('00000000-0000-4000-8000-0000002910a3', 'im-ops.dev@ibtekr.local', '01000291a03'),
  ('00000000-0000-4000-8000-0000002910a4', 'im-off.dev@ibtekr.local', '01000291a04');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000002910a1', 'أدمن تخيّل', 'im-admin.dev@ibtekr.local', '01000291a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-0000002910a2', 'ديزاينر تخيّل', 'im-designer.dev@ibtekr.local', '01000291a02', 'designer', 'active'),
  ('00000000-0000-4000-8000-0000002910a3', 'عمليات تخيّل', 'im-ops.dev@ibtekr.local', '01000291a03', 'ops', 'active'),
  ('00000000-0000-4000-8000-0000002910a4', 'ديزاينر موقوف', 'im-off.dev@ibtekr.local', '01000291a04', 'designer', 'suspended');
insert into public.products (id, name, price, status) values
  (9290001, 'Bamboo Sofa', 12000, 'publish'), (9290002, 'Rattan Table', 3500, 'publish'), (9290003, 'Halfa Rug', 2200, 'publish');
delete from public.settings where section = 'imagine';

create temp table im_ids (k text primary key, id uuid, at timestamptz) on commit drop;
grant all on im_ids to authenticated;

set local role authenticated;

-- ---- who edits
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a3","role":"authenticated"}';
do $$
begin
  if public.imagine_can_edit() then raise exception 'case ops is not an editor by default failed'; end if;
  if public.imagine_settings() is not null then raise exception 'case a non-editor reads no settings failed'; end if;
  begin perform public.imagine_look_save('{"title":"x"}'::jsonb); raise exception 'case a non-editor cannot save failed';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a4","role":"authenticated"}';
do $$ begin if public.imagine_can_edit() then raise exception 'case a suspended designer cannot edit failed'; end if; end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a2","role":"authenticated"}';
do $$
declare r jsonb; n int;
begin
  if not public.imagine_can_edit() then raise exception 'case the designer edits by default failed'; end if;
  if (public.imagine_settings() ->> 'on')::boolean then raise exception 'case the page is off by default failed'; end if;
  if jsonb_array_length(public.imagine_settings() -> 'rooms') <> 6 then raise exception 'case the default rooms failed'; end if;

  -- a draft needs a title only
  r := public.imagine_look_save('{"title":"صالة بوهو","room":"living","styles":["boho"],"colors":["warm"],"items":[{"id":9290001,"x":40,"y":60}]}'::jsonb);
  insert into im_ids values ('a', (r ->> 'id')::uuid, (r ->> 'updated_at')::timestamptz);
  if r ->> 'status' <> 'draft' or jsonb_array_length(r -> 'items') <> 1 then raise exception 'case a draft saves failed: %', r; end if;

  -- the checks
  begin perform public.imagine_look_save('{"title":"x","status":"pub","room":"living","items":[{"id":9290001}]}'::jsonb);
    raise exception 'case a published look needs a picture failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","room":"garage"}'::jsonb);
    raise exception 'case an unknown room failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","styles":["punk"]}'::jsonb);
    raise exception 'case an unknown style failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","items":[{"id":1},{"id":2},{"id":3},{"id":4},{"id":5},{"id":6},{"id":7},{"id":8},{"id":9},{"id":10},{"id":11}]}'::jsonb);
    raise exception 'case eleven pieces failed (0294: 10 at most)'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","items":[{"id":12345}]}'::jsonb);
    raise exception 'case a product not on the site failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","items":[{"id":9290001},{"id":9290001}]}'::jsonb);
    raise exception 'case the same piece twice failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","items":[{"id":9290001,"x":140,"y":10}]}'::jsonb);
    raise exception 'case a dot off the picture failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","image_path":"../secret.jpg"}'::jsonb);
    raise exception 'case a path out of looks/ failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"<b>x</b>"}'::jsonb);
    raise exception 'case markup in the title failed'; exception when check_violation then null; end;

  -- publish it whole, then a stale save
  r := public.imagine_look_save(jsonb_build_object('id', (select id from im_ids where k = 'a'), 'title', 'صالة بوهو دافية', 'status', 'pub', 'room', 'living',
         'image_path', 'looks/living-boho.jpg', 'items', '[{"id":9290001,"x":40,"y":60},{"id":9290002,"x":55,"y":75},{"id":9290003}]'::jsonb),
         (select at from im_ids where k = 'a'));
  if r ->> 'status' <> 'pub' or jsonb_array_length(r -> 'items') <> 3 then raise exception 'case publish failed: %', r; end if;
  begin perform public.imagine_look_save(jsonb_build_object('id', (select id from im_ids where k = 'a'), 'title', 'قديم'), (select at from im_ids where k = 'a'));
    raise exception 'case a stale save failed'; exception when serialization_failure then null; end;

  -- the table is read, never written directly
  select count(*) into n from public.imagine_looks; if n <> 1 then raise exception 'case the editor reads the looks failed'; end if;
  begin insert into public.imagine_looks (title) values ('x'); raise exception 'case no direct insert failed';
  exception when insufficient_privilege then null; end;
  begin update public.imagine_looks set title = 'y'; raise exception 'case no direct update failed';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a3","role":"authenticated"}';
do $$ declare n int; begin select count(*) into n from public.imagine_looks; if n <> 0 then raise exception 'case ops reads no looks failed'; end if; end $$;

-- ---- the settings
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a2","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.imagine_settings_set('{"on":true,"budgets":[{"v":"a","ar":"لحد ٣٠ ألف","min":0,"max":30000},{"v":"b","ar":"فوق","min":30000,"max":null}]}'::jsonb);
  if not (r ->> 'on')::boolean or jsonb_array_length(r -> 'budgets') <> 2 then raise exception 'case an editor writes on / budgets failed: %', r; end if;
  begin perform public.imagine_settings_set('{"editors":{"ops":["employee"]}}'::jsonb); raise exception 'case an editor cannot write the editors failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"budgets":[{"v":"a","ar":"x","min":0,"max":null},{"v":"b","ar":"y","min":10,"max":20}]}'::jsonb);
    raise exception 'case «فيما فوق» in the middle failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"rooms":[{"v":"Living Room","ar":"x"}]}'::jsonb);
    raise exception 'case a bad key failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"colors":[{"v":"c","ar":"x","sw":["red"]}]}'::jsonb);
    raise exception 'case a bad swatch failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_editors_set('{"ops":["employee"]}'::jsonb); raise exception 'case the editors are the admin''s failed';
  exception when insufficient_privilege then null; end;
  r := public.imagine_settings_set('{"budgets":null}'::jsonb);
  if jsonb_array_length(r -> 'budgets') <> 3 then raise exception 'case null = back to the default failed'; end if;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a1","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.imagine_editors_set('{"ops":["employee","employee"]}'::jsonb);
  if r <> '{"ops":["employee"]}'::jsonb then raise exception 'case the admin sets the editors failed: %', r; end if;
  begin perform public.imagine_editors_set('{"admin":["manager"]}'::jsonb); raise exception 'case the admin role is not listed failed';
  exception when invalid_parameter_value then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a3","role":"authenticated"}';
do $$ begin if not public.imagine_can_edit() then raise exception 'case ops edits after the admin''s list failed'; end if; end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a2","role":"authenticated"}';
do $$ begin if public.imagine_can_edit() then raise exception 'case the designer is out after the admin''s list failed'; end if; end $$;

-- ---- the server's functions are not the members'
do $$
begin
  begin perform public.imagine_public(); raise exception 'case imagine_public is the server''s failed'; exception when insufficient_privilege then null; end;
  begin perform public.imagine_rate_take(repeat('a', 64)); raise exception 'case imagine_rate_take is the server''s failed'; exception when insufficient_privilege then null; end;
  begin perform public.imagine_count('open'); raise exception 'case imagine_count is the server''s failed'; exception when insufficient_privilege then null; end;
end $$;

-- ---- delete hands back the picture (ops is an editor now)
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002910a3","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.imagine_look_delete((select id from im_ids where k = 'a'));
  if r ->> 'image_path' <> 'looks/living-boho.jpg' then raise exception 'case delete hands back the path failed: %', r; end if;
end $$;

reset role;
set local role service_role;
do $$
declare r jsonb;
begin
  r := public.imagine_public();
  if not (r ->> 'on')::boolean or r ? 'editors' or r ? 'ai' or jsonb_array_length(r -> 'rooms') <> 6 then raise exception 'case the public config failed: %', r; end if;
  if not public.imagine_rate_take(repeat('b', 64), 2) or not public.imagine_rate_take(repeat('b', 64), 2) then raise exception 'case under the limit failed'; end if;
  if public.imagine_rate_take(repeat('b', 64), 2) then raise exception 'case over the limit failed'; end if;
  if public.imagine_rate_take('not-a-hash') then raise exception 'case a bad tag failed'; end if;
  if not public.imagine_count('room', 'living') or not public.imagine_count('room', 'living') then raise exception 'case a count failed'; end if;
  if public.imagine_count('phone', '0100') or public.imagine_count('product', 'Robert; drop') then raise exception 'case a bad count failed'; end if;
  if (select n from public.imagine_stats where kind = 'room' and key = 'living') <> 2 then raise exception 'case the counter adds up failed'; end if;
  if public.imagine_count('room', 'garage') then raise exception 'case a room not in the list counts failed'; end if;
  if public.imagine_count('product', '9290001') then raise exception 'case a product in no published look counts failed'; end if;
  if public.imagine_count('look', '00000000000040008000000000000000') then raise exception 'case an unknown look counts failed'; end if;
  if public.imagine_rate_take(repeat('c', 64), 300, 1) then raise exception 'case the global backstop failed'; end if;
  if exists (select 1 from public.imagine_rate where tag = repeat('d', 64)) or public.imagine_rate_take(repeat('d', 64), 300, 1) or exists (select 1 from public.imagine_rate where tag = repeat('d', 64)) then
    raise exception 'case no new caller row past the cap failed'; end if;
  if public.imagine_rate_take(repeat('0', 64)) then raise exception 'case the backstop tag is not a caller failed'; end if;
end $$;
reset role;
update public.settings set data = data - 'on' where section = 'imagine';
set local role service_role;
do $$ begin if public.imagine_public() <> '{"on":false}'::jsonb then raise exception 'case off = on false only failed'; end if; end $$;
reset role;

do $$ begin
  if not exists (select 1 from public.data_wipe_map() m where m.tbl = 'imagine_looks') then raise exception 'case imagine_looks in the wipe map failed'; end if;
  if not ('imagine' = any(public.wipe_file_buckets())) then raise exception 'case the bucket is wiped failed'; end if;
end $$;

do $$ begin raise notice 'rls_imagine: ok'; end $$;
rollback;
