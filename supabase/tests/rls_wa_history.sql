-- Tests for 0219 (Safwat 5 Dec — docs/superpowers/plans/2026-12-05-wa-any-number.md decision 5): the ask for a number's old
-- conversations lives on its bridge row.
--   * cs_wa_state.history is an object or null; the table stays the server's only — a member (the admin too) reads and writes none.
-- Depends on 0001 … 0219. One transaction, rolled back; NOTICE 'rls_wa_history: ok' only if every case passed. Live-safe: a made-up
-- number and member.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000219a01', 'wah-adm.dev@ibtekr.local', '0100219a01');
insert into public.profiles (id, name, email, role_id, status) values ('00000000-0000-4000-8000-000000219a01', 'أدمن المحادثات القديمة', 'wah-adm.dev@ibtekr.local', 'admin', 'active');
insert into public.cs_channels (id, name, audience, kind) values ('wa84', 'رقم بالـ QR تجربة', 'vendors', 'qr');
insert into public.cs_wa_state (channel, status, history) values ('wa84', 'connected', '{"days": 30, "state": "asked", "count": 0, "chats": 0}');

do $$
begin
  begin update public.cs_wa_state set history = '[1]' where channel = 'wa84'; raise exception 'case the ask is an object failed';
  exception when check_violation then null; end;
  update public.cs_wa_state set history = null where channel = 'wa84';
  update public.cs_wa_state set history = '{"days": 7, "state": "done", "count": 12, "chats": 3}' where channel = 'wa84';
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000219a01","role":"authenticated"}', true);
do $$
begin
  begin perform 1 from public.cs_wa_state; raise exception 'case a member reads no bridge row failed';
  exception when insufficient_privilege then null; end;
  begin update public.cs_wa_state set history = null where channel = 'wa84'; raise exception 'case a member writes no ask failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_wa_history: ok'; end $$;
rollback;
