-- Tests for 0216 (Safwat 5 Dec — docs/superpowers/plans/2026-12-05-wa-three-kinds.md decision 5): any WhatsApp number on Meta or by QR.
--   * cs_wa_number_kind is the admin's: a number that is not linked turns to «qr» (its bridge state row made) or back to «meta»;
--   * a number linked on Meta (connected / a phone id) or by QR (a phone on its bridge session) is never turned — and never removed;
--   * an unknown kind / number refused.
-- Depends on 0001 … 0216. One transaction, rolled back; NOTICE 'rls_wa_qr_any: ok' only if every case passed. Live-safe: made-up
-- members and numbers.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000216a01', 'wqa-adm.dev@ibtekr.local', '0100216a01'),
  ('00000000-0000-4000-8000-000000216a02', 'wqa-cs.dev@ibtekr.local', '0100216a02');
insert into public.profiles (id, name, email, role_id, status) values
  ('00000000-0000-4000-8000-000000216a01', 'أدمن الأرقام', 'wqa-adm.dev@ibtekr.local', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000216a02', 'خدمة عملاء الأرقام', 'wqa-cs.dev@ibtekr.local', 'cs', 'active');

do $$
begin
  insert into public.cs_channels (id, name, audience, kind, status, meta) values
    ('wa94', 'رقم عملاء تجربة', 'customers', 'meta', 'disconnected', '{}'),
    ('wa93', 'رقم فريق بالـ QR تجربة', 'team', 'qr', 'error', '{}'),           -- linked by QR, offline now
    ('wa92', 'رقم مبتكرين على Meta تجربة', 'vendors', 'meta', 'connected', '{"phone_id": "5550092"}');
  insert into public.cs_wa_state (channel, status, phone) values ('wa93', 'offline', '201099216093');
end $$;

-- ---- a member: never turns a number
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000216a02","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_wa_number_kind('wa94', 'qr'); raise exception 'case a member turns no number failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- the admin
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000216a01","role":"authenticated"}', true);
do $$
declare k text;
begin
  -- a number not linked: to QR (its bridge state row made) and back to Meta (the call first, then the row — an initplan in one
  -- expression would read the row before the call)
  k := public.cs_wa_number_kind('wa94', 'qr');
  if k <> 'qr' or (select kind from public.cs_channels where id = 'wa94') <> 'qr' then raise exception 'case turned to QR failed'; end if;
  k := public.cs_wa_number_kind('wa94', 'qr');
  if k <> 'qr' then raise exception 'case the same kind again is a no-op failed'; end if;
  k := public.cs_wa_number_kind('wa94', 'meta');
  if k <> 'meta' or (select kind from public.cs_channels where id = 'wa94') <> 'meta'
     or (select status from public.cs_channels where id = 'wa94') <> 'disconnected' then raise exception 'case back to Meta failed'; end if;
  -- linked: never turned, never removed
  begin perform public.cs_wa_number_kind('wa92', 'qr'); raise exception 'case a number linked on Meta turned failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_wa_number_kind('wa93', 'meta'); raise exception 'case a number linked by QR turned failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_wa_number_remove('wa93'); raise exception 'case a number linked by QR removed failed';
  exception when invalid_parameter_value then null; end;
  -- unknown
  begin perform public.cs_wa_number_kind('wa94', 'sms'); raise exception 'case an unknown kind refused failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_wa_number_kind('wa91', 'qr'); raise exception 'case an unknown number refused failed';
  exception when no_data_found then null; end;
end $$;
reset role;

do $$
begin
  if not exists (select 1 from public.cs_wa_state where channel = 'wa94') then raise exception 'case the bridge state row of a QR number failed'; end if;
  if (select status from public.cs_wa_state where channel = 'wa94') <> 'offline' then raise exception 'case back to Meta: the bridge state offline failed'; end if;
  if (select count(*) from public.activity_log where action = 'cs.channel.number' and entity_id = 'wa94') < 2 then raise exception 'case the log failed'; end if;
  if not exists (select 1 from public.cs_channels where id = 'wa93') then raise exception 'case the linked QR number kept failed'; end if;
end $$;

do $$ begin raise notice 'rls_wa_qr_any: ok'; end $$;
rollback;
