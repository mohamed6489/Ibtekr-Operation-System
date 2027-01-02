-- Tests for «البائع الذكي»'s voice files (0316; docs/superpowers/plans/2026-12-26-smart-seller.md «التاسك 5»):
--   * the private bucket «seller-voice» exists and is not public;
--   * no member's session reads seller_voice (there is no policy at all — the store's script reads a signed link from `imagine`);
--   * seller_voice_stats() answers an editor of «تخيّل» with the counts, and a caller who is nobody gets null;
--   * ai_voice_take refuses a character count or a voice of the wrong shape (22023), and the month's counter starts at zero;
--   * the reservation itself, as the server makes it: a run of action and source 'voice' (0430 — until it ai_runs refused the source, so no
--     voice could be made at all), the month's counter up by its characters, «cap» when the month is full and «busy» over the caller's throttle;
--   * the voice's window is its own (0431): a member whose voices filled it still writes, makes images and videos, and theirs never hold a voice back.
-- One transaction rolled back; prints NOTICE 'rls_seller_voice: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000003160a1', 'sv-designer.dev@ibtekr.local', '01000316a01'),
  ('00000000-0000-4000-8000-0000003160c1', 'sv-viewer.dev@ibtekr.local', '01000316c01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000003160a1', 'ديزاينر الأصوات', 'sv-designer.dev@ibtekr.local', '01000316a01', 'designer', 'active'),
  ('00000000-0000-4000-8000-0000003160c1', 'مشاهد الأصوات', 'sv-viewer.dev@ibtekr.local', '01000316c01', 'viewer', 'active');
delete from public.settings where section = 'imagine';
delete from public.seller_voice; delete from public.ai_runs where tool = 'seller_voice'; -- counted from zero (rolled back)
insert into public.settings (section, data) values ('imagine', '{"editors":{"designer":["employee"]}}');
-- the viewer sees no products at all (the counts are for «تخيّل» editors and whoever sees the products)
update public.profiles set custom_perms = '{"products.view":"N"}' where id = '00000000-0000-4000-8000-0000003160c1';

do $$
declare n int;
begin
  if to_regclass('storage.buckets') is not null then -- the local cluster has no storage schema; the live one does
    execute $q$select count(*) from storage.buckets where id = 'seller-voice' and public = false$q$ into n;
    if n <> 1 then raise exception 'case bucket'; end if;
  end if;
  if public.ai_voice_chars_used() <> 0 then raise exception 'case month starts at zero: %', public.ai_voice_chars_used(); end if;
  begin perform public.ai_voice_take('{"voice":"ar-EG-SalmaNeural"}', 0, 1000, null, null); raise exception 'case zero chars taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.ai_voice_take('{"voice":"ar-EG-SalmaNeural"}', 601, 1000, null, null); raise exception 'case over the line length taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.ai_voice_take('{"voice":"Salma"}', 20, 1000, null, null); raise exception 'case bad voice taken';
  exception when sqlstate '22023' then null; end;
end $$;

-- a member's own session: the table is not theirs, and no policy stands in the way of that
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003160c1","role":"authenticated"}';
do $$
declare n int;
begin
  begin select count(*) into n from public.seller_voice; raise exception 'case member read the table';
  exception when insufficient_privilege then null; end; -- no grant at all to a member (0316)
  begin insert into public.seller_voice (product_id, lang, text_hash, voice, path, chars)
    values (1, 'ar', '0123456789abcdef', 'ar-EG-SalmaNeural', 'ar/1-0123456789abcdef.mp3', 10);
    raise exception 'case member wrote a row';
  exception when insufficient_privilege then null; end;
  begin perform public.ai_voice_take('{"voice":"ar-EG-SalmaNeural"}', 20, 1000, null, null); raise exception 'case member reserved a run';
  exception when insufficient_privilege then null; end;
end $$;

-- the editor of «تخيّل» reads the counts; a member who is nobody gets null
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003160a1","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.seller_voice_stats(200000);
  if r is null or (r ->> 'done')::int <> 0 or (r ->> 'cap')::int <> 200000 then raise exception 'case editor stats: %', r; end if;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003160c1","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.seller_voice_stats(200000);
  if r is not null then raise exception 'case viewer got stats: %', r; end if;
end $$;

-- the server's own reservation, before Azure is called
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare
  r jsonb; v public.ai_runs; n int;
  me constant text := '{"created_by":"00000000-0000-4000-8000-0000003160a1","voice":"ar-EG-SalmaNeural"}';
begin
  r := public.ai_voice_take(me::jsonb, 40, 100, 3, 10);
  if r ->> 'result' <> 'ok' then raise exception 'case reservation: %', r; end if;
  select * into v from public.ai_runs where id = (r ->> 'id')::bigint;
  if v.action <> 'voice' or v.source is distinct from 'voice' or v.tool is distinct from 'seller_voice' or v.status <> 'pending' or v.credits <> 40
     or v.model is distinct from 'ar-eg-salmaneural' then raise exception 'case run row: %', to_jsonb(v); end if;
  if public.ai_voice_chars_used() <> 40 then raise exception 'case month counts the reservation: %', public.ai_voice_chars_used(); end if;
  -- what the function writes at the end of a line: made, or refused by Azure with its characters given back
  update public.ai_runs set status = 'ok' where id = v.id;
  r := public.ai_voice_take(me::jsonb, 60, 100, 3, 10);
  if r ->> 'result' <> 'ok' or public.ai_voice_chars_used() <> 100 then raise exception 'case to the cap: % %', r, public.ai_voice_chars_used(); end if;
  update public.ai_runs set status = 'error', error = 'unauthorized', credits = 0 where id = (r ->> 'id')::bigint;
  if public.ai_voice_chars_used() <> 40 then raise exception 'case a refused line gives its characters back: %', public.ai_voice_chars_used(); end if;
  r := public.ai_voice_take(me::jsonb, 61, 100, 3, 10); -- one character over the month
  if r ->> 'result' <> 'cap' or (r ->> 'used')::int <> 40 then raise exception 'case cap: %', r; end if;
  select count(*) into n from public.ai_runs where tool = 'seller_voice' and status = 'cap' and credits = 0;
  if n <> 1 or public.ai_voice_chars_used() <> 40 then raise exception 'case cap row: % %', n, public.ai_voice_chars_used(); end if;
  r := public.ai_voice_take(me::jsonb, 1, 100, 3, 10); -- the caller's fourth in the window
  if r ->> 'result' <> 'busy' then raise exception 'case busy: %', r; end if;
end $$;

-- 0431: the member has three rows of the voice's in the window by now (two taken, one «cap»; «busy» leaves none)
do $$
declare
  r jsonb; me constant text := '{"created_by":"00000000-0000-4000-8000-0000003160a1"';
begin
  r := public.ai_run_start((me || ',"action":"write","source":"data"}')::jsonb, null, 0, 1, 10);
  if r ->> 'result' <> 'ok' then raise exception 'case the voices do not hold the content tools: %', r; end if;
  r := public.ai_run_start((me || ',"action":"write","source":"data"}')::jsonb, null, 0, 1, 10);
  if r ->> 'result' <> 'busy' then raise exception 'case the content tools keep their own throttle: %', r; end if;
  r := public.ai_image_run_start((me || ',"source":"studio","model":"m"}')::jsonb, null, 0, 0, 2, 10); -- the one written above, and this
  if r ->> 'result' <> 'ok' then raise exception 'case the voices do not hold the images: %', r; end if;
  r := public.ai_image_run_start((me || ',"source":"studio","model":"m"}')::jsonb, null, 0, 0, 2, 10);
  if r ->> 'result' <> 'busy' then raise exception 'case the images keep their throttle: %', r; end if;
  r := public.ai_video_credits_start((me || '}')::jsonb, 'kling', null, 0, 3, 10);
  if r ->> 'result' <> 'ok' then raise exception 'case the voices do not hold the videos: %', r; end if;
  r := public.ai_video_credits_start((me || '}')::jsonb, 'kling', null, 0, 3, 10);
  if r ->> 'result' <> 'busy' then raise exception 'case the videos keep their throttle: %', r; end if;
  -- three rows of the other tools now, three of the voice's: a throttle of four lets one more voice through, and only one
  r := public.ai_voice_take((me || ',"voice":"ar-EG-SalmaNeural"}')::jsonb, 1, 100, 4, 10);
  if r ->> 'result' <> 'ok' then raise exception 'case the other tools do not hold the voice: %', r; end if;
  r := public.ai_voice_take((me || ',"voice":"ar-EG-SalmaNeural"}')::jsonb, 1, 100, 4, 10);
  if r ->> 'result' <> 'busy' then raise exception 'case the voice keeps its throttle: %', r; end if;
end $$;

rollback;
do $$ begin raise notice 'rls_seller_voice: ok'; end $$;
