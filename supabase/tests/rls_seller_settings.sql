-- Tests for «البائع الذكي» — the seller's settings from its page (0311; docs/superpowers/plans/2026-12-26-smart-seller.md task 3):
--   * an editor of «تخيّل» writes the row «seller» through seller_settings_set (the whole row), and reads it back with can_edit;
--   * a key outside the shape, a tag, a bad type or a link that is not https refuses the call (22023) — nothing written;
--   * a member who sees the products reads it with can_edit false and cannot write; one who sees neither reads null.
-- 0326 (seller-words-0326-review §3): the new keys' shapes, the two Azure checks of 0315 still working, a number that is not whole,
-- and «حد تاني عدّل» — the same row read by two editors: the second save answers IBSTL and writes nothing.
-- One transaction rolled back; prints NOTICE 'rls_seller_settings: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000003080a1', 'ss-designer.dev@ibtekr.local', '01000308a01'),
  ('00000000-0000-4000-8000-0000003080c1', 'ss-viewer.dev@ibtekr.local', '01000308c01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000003080a1', 'ديزاينر الإعدادات', 'ss-designer.dev@ibtekr.local', '01000308a01', 'designer', 'active'),
  ('00000000-0000-4000-8000-0000003080c1', 'مشاهد الإعدادات', 'ss-viewer.dev@ibtekr.local', '01000308c01', 'viewer', 'active');
delete from public.settings where section in ('imagine', 'seller');
insert into public.settings (section, data) values ('imagine', '{"editors":{"designer":["employee"]}}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003080a1","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.seller_settings();
  if r -> 'data' <> '{}'::jsonb or (r ->> 'can_edit')::boolean is not true then raise exception 'case empty read: %', r; end if;
  r := public.seller_settings_set('{"on":true,"welcome":{"ar":"أهلاً","en":"Hi"},"states":{"cart":{"on":false}},"occasions":[{"name":"العيد","from":"04-01","ar":"كل سنة وانت طيب"}],"freeShip":1500,"imagine":"https://ibtekr.club/imagine/"}');
  if (r -> 'data' ->> 'on')::boolean is not true or r -> 'data' -> 'states' -> 'cart' ->> 'on' <> 'false' then raise exception 'case write: %', r; end if;
  begin perform public.seller_settings_set('{"on":true,"secret":1}'); raise exception 'case unknown key taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"welcome":{"ar":"<b>x</b>"}}'); raise exception 'case tag taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"on":"yes"}'); raise exception 'case bad type taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"imagine":"http://x.example/"}'); raise exception 'case http taken';
  exception when sqlstate '22023' then null; end;
  if (select (data ->> 'freeShip')::int from public.settings where section = 'seller') <> 1500 then raise exception 'case refused calls wrote'; end if;
  begin update public.settings set data = '{}' where section = 'seller'; if found then raise exception 'case direct write'; end if;
  exception when insufficient_privilege then null; end;

  -- ---- 0326: the three new keys, and the checks 0315 had
  r := public.seller_settings_set('{"on":true,"greetings":[{"ar":"أهلاً","en":"Hi"},{"ar":"نورت","en":"Welcome back"}],"offers":[{"ar":"خصم","from":"2026-12-20","to":"2026-12-31"}],"sections":{"offers":{"on":true},"occasions":{"on":false}},"azure":true,"azureVoice":"ar-EG-ShakirNeural"}');
  if jsonb_array_length(r -> 'data' -> 'greetings') <> 2 then raise exception 'case greetings written: %', r; end if;
  begin perform public.seller_settings_set('{"greetings":[{"ar":"أهلاً","on":"yes"}]}'); raise exception 'case a word for a switch taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"greetings":[{"ar":"أهلاً"},{},{},{},{},{},{}]}'); raise exception 'case seven greetings taken';
  exception when sqlstate '22023' then null; end;
  -- the dates are optional on the page («من يوم (اختياري)»): an offer with none, and one with its start only, are saved — v3 refused both
  -- (review 29 Dec: '' never matched the date, and the whole row was refused with it)
  r := public.seller_settings_set('{"offers":[{"ar":"خصم","en":"","from":"","to":""},{"ar":"خصم تاني","from":"2026-12-20","to":""}]}');
  if jsonb_array_length(r -> 'data' -> 'offers') <> 2 then raise exception 'case an offer with no dates failed: %', r; end if;
  begin perform public.seller_settings_set('{"offers":[{"ar":"خصم","from":"20-12-2026"}]}'); raise exception 'case a bad date taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"sections":{"whatever":{"on":true}}}'); raise exception 'case a fifth type taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"azure":"true"}'); raise exception 'case azure as a word taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"azureVoice":"xx-XX-NopeNeural"}'); raise exception 'case a voice that is not Arabic taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_settings_set('{"states":{"cart":{"gap":1.5}}}'); raise exception 'case a half hour taken';
  exception when sqlstate '22023' then null; end;
  -- ---- «حد تاني عدّل»: two editors, one row
  declare at timestamptz;
  begin
    at := (public.seller_settings() ->> 'updated_at')::timestamptz; -- the stamp the page reads (a designer can't read settings itself)
    perform public.seller_settings_set('{"on":true,"freeShip":2000}', at);            -- the first save: its `at` is the row's
    begin
      -- the second: the `at` the other page read before the first save. One transaction here, so now() — the stamp
      -- settings_stamp writes — does not move: the older read is spelt as an earlier `at` (two requests are two stamps live)
      perform public.seller_settings_set('{"on":true,"freeShip":3000}', at - interval '1 second');
      raise exception 'case a stale save taken';
    exception when sqlstate '40001' then null;
    end;
    if (select (data ->> 'freeShip')::int from public.settings where section = 'seller') <> 2000 then raise exception 'case the stale save wrote'; end if;
    perform public.seller_settings_set('{"on":true,"freeShip":2500}', null);          -- no `at` = no check (an older page)
  end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003080c1","role":"authenticated"}';
do $$
declare r jsonb;
begin
  begin perform public.seller_settings_set('{"on":false}'); raise exception 'case viewer wrote';
  exception when insufficient_privilege then null; end;
  r := public.seller_settings();
  if public.has_perm('products.view') <> 'N' then
    if r is null or (r ->> 'can_edit')::boolean is not false or (r -> 'data' ->> 'on')::boolean is not true then raise exception 'case viewer reads: %', r; end if;
  elsif r is not null then raise exception 'case no products.view reads'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_seller_settings: ok'; end $$;
rollback;
