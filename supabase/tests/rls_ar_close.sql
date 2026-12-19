-- Tests for 0264 (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-autoreply-close.md): closing a chat gives it back to «الرد الآلي».
--   * a member closes a chat the system had handed to the team: `handed` / `handedAt` / `menu` / `choices` leave its ar_states row
--     (not there = the engine's start); every other flag (and updated_at) stays as it was
--   * only the step INTO «اتحلت» does it: another status, an update while it is closed, opening it again — nothing; closing again — again
--   * a chat with no state, or with nothing to start over: untouched; the server closing a chat resets it as a member does
--   * a member who cannot close a chat resets nothing; ar_states stays the server's only, and nobody calls the trigger's function
-- Depends on 0001 … 0264. One transaction, rolled back; NOTICE 'rls_ar_close: ok' only if every case passed. Live-safe: made-up
-- members and conversations (nothing is sent).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000264a01', 'arc-cs.dev@ibtekr.local', '0100264a01'),
  ('00000000-0000-4000-8000-000000264a02', 'arc-view.dev@ibtekr.local', '0100264a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000264a01', 'خدمة عملاء القفل', 'arc-cs.dev@ibtekr.local', '01099264901', 'cs', 'active', '{}'),
  ('00000000-0000-4000-8000-000000264a02', 'من غير رد', 'arc-view.dev@ibtekr.local', '01099264902', 'cs', 'active', '{"cs.reply":"N"}');

-- five threads on a makers' number (the number's own threads — nobody's phone is anybody real's)
insert into public.cs_conversations (id, seg, platform, channel, external_id, status)
  select v.id::uuid, 'vendors', 'whatsapp', ch.id, v.ext, 'مستنية ردنا'
    from (values ('00000000-0000-4000-8000-000000264d01', '01099264001'), ('00000000-0000-4000-8000-000000264d02', '01099264002'),
                 ('00000000-0000-4000-8000-000000264d03', '01099264003'), ('00000000-0000-4000-8000-000000264d04', '01099264004'),
                 ('00000000-0000-4000-8000-000000264d05', '01099264005')) as v(id, ext),
         (select id from public.cs_channels where id ~ '^wa[1-9][0-9]?$' and audience = 'vendors'
           order by (status = 'connected') desc, (id = 'wa2') desc, id limit 1) ch;

-- where the engine left them: d01 handed to the team in the middle of everything, d03 with nothing to start over, d04 / d05 handed
-- (d02 has no state at all)
insert into public.ar_states (conversation_id, flags, updated_at) values
  ('00000000-0000-4000-8000-000000264d01', '{"seen":true,"menu":true,"handed":true,"handedAt":1796638891010,"choices":[{"label":"أسأل عن حاجة","to":"menu:ask"}],"upTo":{"at":"2026-12-19T10:35:26+00:00","id":"m1"},"need":"product","pending":"p1","req":"confirm","reqText":"تفاصيل","ctx":{"k":1},"night":"2026-12-18","sheet":null}', '2026-12-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000264d03', '{"seen":true,"menu":false,"handed":false,"handedAt":0,"choices":[],"upTo":{"at":"2026-12-19T10:35:26+00:00","id":"m3"}}', '2026-12-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000264d04', '{"seen":true,"handed":true,"handedAt":5}', '2026-12-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000264d05', '{"seen":true,"handed":true,"handedAt":5,"menu":true}', '2026-12-01T00:00:00Z');

create temp table arc_flags on commit drop as select conversation_id, flags, updated_at from public.ar_states where conversation_id::text like '00000000-0000-4000-8000-000000264d0%';
grant select on arc_flags to authenticated;

-- ---- the trigger's function: a definer with a fixed search_path nobody calls; the state stays the server's only
do $$
declare p record;
begin
  select prosecdef, proconfig into p from pg_proc where oid = 'public.ar_states_on_close()'::regprocedure;
  if not p.prosecdef or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%') then raise exception 'case a definer with a search_path failed'; end if;
  if has_function_privilege('anon', 'public.ar_states_on_close()', 'EXECUTE') or has_function_privilege('authenticated', 'public.ar_states_on_close()', 'EXECUTE') then
    raise exception 'case nobody calls the trigger''s function failed'; end if;
  if has_table_privilege('authenticated', 'public.ar_states', 'SELECT') or has_table_privilege('authenticated', 'public.ar_states', 'UPDATE')
     or has_table_privilege('anon', 'public.ar_states', 'SELECT') then raise exception 'case ar_states is the server''s only failed'; end if;
end $$;

-- ---- a member who cannot close a chat: nothing closes, nothing starts over
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000264a02","role":"authenticated"}', true);
do $$
begin
  begin update public.cs_conversations set status = 'اتحلت' where id = '00000000-0000-4000-8000-000000264d01';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
  if (select status from public.cs_conversations where id = '00000000-0000-4000-8000-000000264d01') = 'اتحلت' then raise exception 'case no cs.reply closes nothing failed'; end if;
  if (select s.flags from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d01') is distinct from (select f.flags from arc_flags f where f.conversation_id = '00000000-0000-4000-8000-000000264d01') then
    raise exception 'case no cs.reply resets nothing failed'; end if;
end $$;

-- ---- the member of خدمة العملاء: another status is not a closing; closing is
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000264a01","role":"authenticated"}', true);
update public.cs_conversations set status = 'مستنية العميل' where id = '00000000-0000-4000-8000-000000264d05';
update public.cs_conversations set status = 'اتحلت' where id in ('00000000-0000-4000-8000-000000264d01', '00000000-0000-4000-8000-000000264d02', '00000000-0000-4000-8000-000000264d03');
reset role;
do $$
declare f jsonb; was jsonb;
begin
  if (select count(*) from public.cs_conversations where status = 'اتحلت' and id in ('00000000-0000-4000-8000-000000264d01', '00000000-0000-4000-8000-000000264d02', '00000000-0000-4000-8000-000000264d03')) <> 3 then
    raise exception 'case the member closes three chats failed'; end if;
  -- d05: «مستنية العميل» is not a closing
  if (select s.flags from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d05') is distinct from (select x.flags from arc_flags x where x.conversation_id = '00000000-0000-4000-8000-000000264d05') then
    raise exception 'case another status resets nothing failed'; end if;
  -- d01: the four start over, the rest stays — and so does updated_at
  select s.flags into f from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d01';
  select x.flags into was from arc_flags x where x.conversation_id = '00000000-0000-4000-8000-000000264d01';
  if f ?| array['handed', 'handedAt', 'menu', 'choices'] then raise exception 'case closing starts the four over failed (%)', f; end if;
  if octet_length(f::text) >= octet_length(was::text) then raise exception 'case the row never grows failed'; end if;
  if (f - 'handed' - 'handedAt' - 'menu' - 'choices') is distinct from (was - 'handed' - 'handedAt' - 'menu' - 'choices') then raise exception 'case the other flags stay failed (%)', f; end if;
  if (select s.updated_at from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d01') <> '2026-12-01T00:00:00Z'::timestamptz then raise exception 'case updated_at stays failed'; end if;
  -- d02: no state before, none after
  if exists (select 1 from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d02') then raise exception 'case no state is made failed'; end if;
  -- d03: nothing to start over — the row as it was
  if (select s.flags from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d03') is distinct from (select x.flags from arc_flags x where x.conversation_id = '00000000-0000-4000-8000-000000264d03') then
    raise exception 'case nothing to start over failed'; end if;
end $$;

-- ---- only the step into «اتحلت»: handed again while it is closed (the engine's own write) stays through an update of the closed chat
-- and through its opening; the next closing starts it over again
update public.ar_states set flags = flags || '{"handed":true,"handedAt":7}'::jsonb where conversation_id = '00000000-0000-4000-8000-000000264d01';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000264a01","role":"authenticated"}', true);
update public.cs_conversations set outcome = 'استفسار فقط' where id = '00000000-0000-4000-8000-000000264d01';
reset role;
do $$ begin
  if (select s.flags ->> 'handed' from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d01') <> 'true' then raise exception 'case an update of a closed chat resets nothing failed'; end if;
end $$;
update public.cs_conversations set status = 'مستنية ردنا' where id = '00000000-0000-4000-8000-000000264d01'; -- a new message opens it (the server)
do $$ begin
  if (select s.flags ->> 'handed' from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d01') <> 'true' then raise exception 'case opening a chat resets nothing failed'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000264a01","role":"authenticated"}', true);
update public.cs_conversations set status = 'اتحلت' where id = '00000000-0000-4000-8000-000000264d01';
reset role;
do $$ begin
  if (select s.flags ? 'handed' or s.flags ? 'handedAt' from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d01') then raise exception 'case closing again starts over again failed'; end if;
end $$;

-- ---- the server closing a chat (no member): the same
select set_config('request.jwt.claims', '', true);
update public.cs_conversations set status = 'اتحلت' where id = '00000000-0000-4000-8000-000000264d04';
do $$ begin
  if (select s.flags from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d04') <> '{"seen":true}'::jsonb then
    raise exception 'case the server''s closing starts over failed (%)', (select s.flags from public.ar_states s where s.conversation_id = '00000000-0000-4000-8000-000000264d04'); end if;
end $$;

do $$ begin raise notice 'rls_ar_close: ok'; end $$;
rollback;
