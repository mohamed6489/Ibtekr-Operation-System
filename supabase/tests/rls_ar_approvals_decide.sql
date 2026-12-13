-- Tests for 0248 (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 5 — decision 41): ar_approval_decide.
--   * whoever the approval reaches (its roles × level — ar_approvals_list's rule) decides it, the admin any; another role can't (42501)
--   * a pending one only — the first who decides closes it (22023 decided); never one's own request (22023 own); a note with <> refused
--   * approved = a request for the item's team (internal, its role's name) the approval points at; rejected = nothing but the decision
--   * activity_log cs.ar.decide with the decision only; members can't call it without being active; anon can't at all
-- Depends on 0001 … 0248. One transaction, rolled back; NOTICE 'rls_ar_approvals_decide: ok' only if every case passed. Live-safe: made-up rows.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000248a01', 'ard-accm.dev@ibtekr.local', '0100248a01'),
  ('00000000-0000-4000-8000-000000248a02', 'ard-ops.dev@ibtekr.local', '0100248a02'),
  ('00000000-0000-4000-8000-000000248a03', 'ard-acce.dev@ibtekr.local', '0100248a03');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000248a01', 'مدير حسابات الرد', 'ard-accm.dev@ibtekr.local', '0100248a01', 'accounts', 'active'),
  ('00000000-0000-4000-8000-000000248a02', 'تشغيل الرد', 'ard-ops.dev@ibtekr.local', '0100248a02', 'ops', 'active'),
  ('00000000-0000-4000-8000-000000248a03', 'موظف حسابات الرد', 'ard-acce.dev@ibtekr.local', '0100248a03', 'accounts', 'active');
update public.profiles set level = 'manager' where id = '00000000-0000-4000-8000-000000248a01';

insert into public.ar_items (id, aud, kind, name, spec) values
  ('00000000-0000-4000-8000-000000248e01', 'makers', 'req', 'طلب سحب تجربة', jsonb_build_object('el', 'withdraw', 'd', 'add', 'team', 'accounts', 'text', 'قولّي المبلغ'));
insert into public.ar_approvals (id, item_id, aud, title, answers, roles, level, timeout_at) values
  ('00000000-0000-4000-8000-000000248f01', '00000000-0000-4000-8000-000000248e01', 'makers', 'طلب سحب تجربة', '{"details":"5000"}', '{accounts}', 'manager', now() + interval '15 minutes'),
  ('00000000-0000-4000-8000-000000248f02', '00000000-0000-4000-8000-000000248e01', 'makers', 'طلب سحب تجربة', '{"details":"100"}', '{accounts}', 'manager', now() + interval '15 minutes'),
  ('00000000-0000-4000-8000-000000248f03', '00000000-0000-4000-8000-000000248e01', 'team', 'طلب لنفسه', '{"details":"x"}', '{accounts}', 'all', now() + interval '15 minutes');
update public.ar_approvals set member_id = '00000000-0000-4000-8000-000000248a01' where id = '00000000-0000-4000-8000-000000248f03';

do $$
begin
  if has_function_privilege('anon', 'public.ar_approval_decide(uuid, boolean, text)', 'execute') then raise exception 'case anon cannot call it failed'; end if;
  if not has_function_privilege('authenticated', 'public.ar_approval_decide(uuid, boolean, text)', 'execute') then raise exception 'case members call it failed'; end if;
end $$;

-- ops (another role) and the accounts' employee (the level is manager) can't
do $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000248a02', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  begin perform public.ar_approval_decide('00000000-0000-4000-8000-000000248f01', true, null); raise exception 'case another role refused failed';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000248a03', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  begin perform public.ar_approval_decide('00000000-0000-4000-8000-000000248f01', true, null); raise exception 'case an employee for a manager-level refused failed';
  exception when insufficient_privilege then null; end;
end $$;

-- the accounts' manager: a note with <> refused; approved = a request for «الحسابات»; again = decided; rejected the other; his own = own
do $$
declare r jsonb; t record; n int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000248a01', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  begin perform public.ar_approval_decide('00000000-0000-4000-8000-000000248f01', true, '<b>x</b>'); raise exception 'case a note with <> refused failed';
  exception when invalid_parameter_value then null; end;
  r := public.ar_approval_decide('00000000-0000-4000-8000-000000248f01', true, null);
  if r ->> 'status' <> 'approved' or (r ->> 'ticket') is null then raise exception 'case approved with a request failed (%)', r; end if;
  select * into t from public.tickets where id = (r ->> 'ticket')::bigint;
  if t.type <> 'internal' or t.assignee_role <> (select name from public.roles where id = 'accounts') or t.description !~ '5000' then raise exception 'case the request for the team failed'; end if;
  if (select ticket_id from public.ar_approvals where id = '00000000-0000-4000-8000-000000248f01') <> (r ->> 'ticket')::bigint then raise exception 'case the approval points at it failed'; end if;
  begin perform public.ar_approval_decide('00000000-0000-4000-8000-000000248f01', false, null); raise exception 'case decided once failed';
  exception when invalid_parameter_value then null; end;
  r := public.ar_approval_decide('00000000-0000-4000-8000-000000248f02', false, 'مش متاح');
  if r ->> 'status' <> 'rejected' or (r ->> 'ticket') is not null then raise exception 'case rejected writes nothing failed (%)', r; end if;
  begin perform public.ar_approval_decide('00000000-0000-4000-8000-000000248f03', true, null); raise exception 'case his own request refused failed';
  exception when invalid_parameter_value then null; end;
  select count(*) into n from public.activity_log where action = 'cs.ar.decide' and entity_id in ('00000000-0000-4000-8000-000000248f01', '00000000-0000-4000-8000-000000248f02');
  if n <> 2 then raise exception 'case activity_log failed (%)', n; end if;
  perform set_config('request.jwt.claims', '', true);
end $$;

do $$ begin raise notice 'rls_ar_approvals_decide: ok'; end $$;
rollback;
