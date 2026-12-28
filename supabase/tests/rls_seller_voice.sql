-- Tests for «البائع الذكي»'s voice files (0316; docs/superpowers/plans/2026-12-26-smart-seller.md «التاسك 5»):
--   * the private bucket «seller-voice» exists and is not public;
--   * no member's session reads seller_voice (there is no policy at all — the store's script reads a signed link from `imagine`);
--   * seller_voice_stats() answers an editor of «تخيّل» with the counts, and a caller who is nobody gets null;
--   * ai_voice_take refuses a character count or a voice of the wrong shape (22023), and the month's counter starts at zero.
-- One transaction rolled back; prints NOTICE 'rls_seller_voice: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000003160a1', 'sv-designer.dev@ibtekr.local', '01000316a01'),
  ('00000000-0000-4000-8000-0000003160c1', 'sv-viewer.dev@ibtekr.local', '01000316c01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000003160a1', 'ديزاينر الأصوات', 'sv-designer.dev@ibtekr.local', '01000316a01', 'designer', 'active'),
  ('00000000-0000-4000-8000-0000003160c1', 'مشاهد الأصوات', 'sv-viewer.dev@ibtekr.local', '01000316c01', 'viewer', 'active');
delete from public.settings where section = 'imagine';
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

rollback;
do $$ begin raise notice 'rls_seller_voice: ok'; end $$;
