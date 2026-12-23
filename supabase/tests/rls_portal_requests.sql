-- RLS / permission tests for 0287_portal_requests (the maker portal v2, phase 1: the maker's requests and who decides them).
-- Depends on 0001 … 0287. One transaction rolled back; prints NOTICE 'rls_portal_requests: ok' only if every case passed.
-- Live-safe (own rows only).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000287a1', 'pr-adm.dev@ibtekr.local', '01000287a01'),
  ('00000000-0000-4000-8000-0000000287a2', 'pr-vfm.dev@ibtekr.local', '01000287a02'),
  ('00000000-0000-4000-8000-0000000287a3', 'pr-vfe.dev@ibtekr.local', '01000287a03'),
  ('00000000-0000-4000-8000-0000000287a4', 'pr-cs.dev@ibtekr.local', '01000287a04');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'pr-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000287a1', 'أدمن الطلبات', 'pr-adm.dev@ibtekr.local', '01000287a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-0000000287a2', 'مدير المتابعة', 'pr-vfm.dev@ibtekr.local', '01000287a02', 'vendors_followup', 'active'),
  ('00000000-0000-4000-8000-0000000287a3', 'موظف المتابعة', 'pr-vfe.dev@ibtekr.local', '01000287a03', 'vendors_followup', 'active'),
  ('00000000-0000-4000-8000-0000000287a4', 'خدمة العملاء', 'pr-cs.dev@ibtekr.local', '01000287a04', 'cs', 'active');
update public.profiles set level = 'manager' where id = '00000000-0000-4000-8000-0000000287a2';
update public.profiles set level = 'employee' where id in ('00000000-0000-4000-8000-0000000287a3', '00000000-0000-4000-8000-0000000287a4');
insert into public.vendors (id, name, category, status, lead_days, joined_at) values
  ('00000000-0000-4000-8000-0000000287d1', 'ورشة الطلبات', 'هدايا', 'active', 7, '2026-11-01');
-- the server's rows (service_role in the Edge Function)
insert into public.portal_requests (vendor_id, kind, details, summary) values
  ('00000000-0000-4000-8000-0000000287d1', 'price', '{"items":[{"id":1,"from":1000,"to":1100}]}', 'كومودينو — من 1,000 لـ 1,100 ج.م'),
  ('00000000-0000-4000-8000-0000000287d1', 'other', '{"text":"عايز أغيّر صور منتج"}', 'تغيير صور منتج'),
  ('00000000-0000-4000-8000-0000000287d1', 'stock', '{"items":[{"id":1,"from":null,"to":5}]}', 'كومودينو — من تحت الطلب لـ 5 قطع');
delete from public.settings where section = 'portal';

-- ================================================================ the schema
do $$ begin
  if not (select relrowsecurity from pg_class where oid = 'public.portal_requests'::regclass) then raise exception 'case RLS on portal_requests failed'; end if;
  if exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name = 'portal_requests'
              and grantee in ('anon') ) then raise exception 'case anon has a grant failed'; end if;
  if exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name = 'portal_requests'
              and grantee = 'authenticated' and privilege_type <> 'SELECT') then raise exception 'case a member may write failed'; end if;
  begin insert into public.portal_requests (vendor_id, kind, summary) values ('00000000-0000-4000-8000-0000000287d1', 'hack', 'x');
        raise exception 'case a bad kind failed'; exception when check_violation then null; end;
  begin insert into public.portal_requests (vendor_id, kind, summary) values ('00000000-0000-4000-8000-0000000287d1', 'other', '<b>x</b>');
        raise exception 'case markup in the summary failed'; exception when check_violation then null; end;
  if public.portal_approvers() <> '{"vendors_followup": ["manager"]}'::jsonb then raise exception 'case the default approvers failed'; end if;
end $$;

-- ================================================================ the makers' manager decides (the default)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a2","role":"authenticated"}', true);
do $$ declare r jsonb; n int; begin
  select count(*) into n from public.portal_requests where vendor_id = '00000000-0000-4000-8000-0000000287d1';
  if n <> 3 then raise exception 'case the manager reads the requests failed (%)', n; end if;
  if not public.portal_req_can_decide() then raise exception 'case the manager decides failed'; end if;
  if (public.portal_settings() ->> 'can_decide')::boolean is not true then raise exception 'case portal_settings can_decide failed'; end if;
  r := public.portal_request_decide((select min(id) from public.portal_requests where vendor_id = '00000000-0000-4000-8000-0000000287d1'), 'done', 'اتعدّل السعر');
  if r ->> 'status' <> 'done' then raise exception 'case done failed'; end if;
  begin perform public.portal_request_decide((select min(id) from public.portal_requests where vendor_id = '00000000-0000-4000-8000-0000000287d1'), 'rejected', 'تاني');
        raise exception 'case a decided request decided again failed'; exception when invalid_parameter_value then null; end;
  begin perform public.portal_request_decide((select max(id) from public.portal_requests where vendor_id = '00000000-0000-4000-8000-0000000287d1'), 'rejected', null);
        raise exception 'case a refusal without a reply failed'; exception when invalid_parameter_value then null; end;
  begin perform public.portal_request_decide((select max(id) from public.portal_requests where vendor_id = '00000000-0000-4000-8000-0000000287d1'), 'maybe', 'x');
        raise exception 'case a bad decision failed'; exception when invalid_parameter_value then null; end;
  begin insert into public.portal_requests (vendor_id, kind, summary) values ('00000000-0000-4000-8000-0000000287d1', 'other', 'x');
        raise exception 'case a member inserts failed'; exception when insufficient_privilege then null; end;
  begin perform public.portal_approvers_set('{}'::jsonb); raise exception 'case a manager sets the approvers failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ the makers' employee and another role: no decision
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a3","role":"authenticated"}', true);
do $$ begin
  if public.portal_req_can_decide() then raise exception 'case the employee decides failed'; end if;
  begin perform public.portal_request_decide((select max(id) from public.portal_requests where vendor_id = '00000000-0000-4000-8000-0000000287d1'), 'done', null);
        raise exception 'case the employee decides through the RPC failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ the admin changes the approvers; the employee then decides
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a1","role":"authenticated"}', true);
do $$ declare a jsonb; begin
  begin perform public.portal_approvers_set('{"admin":["manager"]}'::jsonb); raise exception 'case the admin role as approver failed'; exception when invalid_parameter_value then null; end;
  begin perform public.portal_approvers_set('{"vendors_followup":["boss"]}'::jsonb); raise exception 'case a bad level failed'; exception when invalid_parameter_value then null; end;
  a := public.portal_approvers_set('{"vendors_followup":["employee","manager","manager"]}'::jsonb);
  if a <> '{"vendors_followup": ["manager", "employee"]}'::jsonb then raise exception 'case the approvers set failed (%)', a; end if;
  if (public.portal_settings() ->> 'approvers_custom')::boolean is not true then raise exception 'case approvers_custom failed'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a3","role":"authenticated"}', true);
do $$ declare r jsonb; begin
  r := public.portal_request_decide((select max(id) from public.portal_requests where vendor_id = '00000000-0000-4000-8000-0000000287d1'), 'rejected', 'المخزون محتاج صورة');
  if r ->> 'status' <> 'rejected' or r ->> 'reply' <> 'المخزون محتاج صورة' then raise exception 'case the employee rejects failed'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a4","role":"authenticated"}', true);
do $$ begin
  if public.portal_req_can_decide() then raise exception 'case another role decides failed'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a1","role":"authenticated"}', true);
do $$ begin
  if public.portal_approvers_set(null) <> '{"vendors_followup": ["manager"]}'::jsonb then raise exception 'case back to the default failed'; end if;
end $$;

-- ================================================================ security review: has_perm in the decision (2FA + overrides), the bank kind behind vendor_bank
reset role;
insert into public.portal_requests (vendor_id, kind, details, summary) values
  ('00000000-0000-4000-8000-0000000287d1', 'bank', '{"note":"البنك اتغيّر"}', 'تعديل بيانات الحساب البنكي');
do $$ begin
  begin insert into public.portal_requests (vendor_id, kind, details, summary) values ('00000000-0000-4000-8000-0000000287d1', 'bank', '{"iban":"EG12"}', 'x');
        raise exception 'case a bank request with an account field failed'; exception when check_violation then null; end;
  begin insert into public.portal_requests (vendor_id, kind, details, summary) values ('00000000-0000-4000-8000-0000000287d1', 'bank', '{"note":"الحساب 123456789012"}', 'x');
        raise exception 'case a bank note with an account number failed'; exception when check_violation then null; end;
  begin insert into public.portal_requests (vendor_id, kind, details, summary) values ('00000000-0000-4000-8000-0000000287d1', 'bank', '{"note":"الحساب ١٢٣٤ ٥٦٧٨-٩٠١٢"}', 'x');
        raise exception 'case a bank note with spaced Arabic digits failed'; exception when check_violation then null; end;
  begin insert into public.portal_requests (vendor_id, kind, details, summary) values ('00000000-0000-4000-8000-0000000287d1', 'bank', '{"note":"1234|5678|９０"}', 'x');
        raise exception 'case a bank note with pipes and full-width digits failed'; exception when check_violation then null; end;
  begin insert into public.portal_requests (vendor_id, kind, details, summary) values ('00000000-0000-4000-8000-0000000287d1', 'bank', '{"note":"1234ـ5678"}', 'x');
        raise exception 'case a bank note with tatweel between digits failed'; exception when check_violation then null; end;
  insert into public.portal_requests (vendor_id, kind, details, summary) values ('00000000-0000-4000-8000-0000000287d1', 'withdraw', '{"amount":600}', 'سحب 600');
  begin insert into public.portal_requests (vendor_id, kind, details, summary) values ('00000000-0000-4000-8000-0000000287d1', 'withdraw', '{"amount":700}', 'سحب 700');
        raise exception 'case two pending withdrawals failed'; exception when unique_violation then null; end;
  delete from public.portal_requests where kind = 'withdraw' and vendor_id = '00000000-0000-4000-8000-0000000287d1';
end $$;
update public.profiles set custom_perms = '{"vendors.view":"N"}' where id = '00000000-0000-4000-8000-0000000287a2';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a2","role":"authenticated"}', true);
do $$ begin
  if public.portal_req_can_decide() then raise exception 'case a manager with vendors.view N decides failed'; end if;
end $$;
reset role;
update public.profiles set custom_perms = '{}' where id = '00000000-0000-4000-8000-0000000287a2';
select set_config('t.bank', (select max(id)::text from public.portal_requests where kind = 'bank'), true);
set local role authenticated;
do $$ declare n int; begin
  select count(*) into n from public.portal_requests where kind = 'bank';
  if n <> 0 then raise exception 'case the manager without vendor_bank reads a bank request failed'; end if;
  begin perform public.portal_request_decide(current_setting('t.bank')::bigint, 'done', null);
        raise exception 'case the manager without vendor_bank decides a bank request failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.settings set data = data || '{"force2fa":true}'::jsonb where section = 'security';
insert into public.settings (section, data) select 'security', '{"force2fa":true}'::jsonb where not exists (select 1 from public.settings where section = 'security');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a2","role":"authenticated","aal":"aal1"}', true);
do $$ begin
  if public.portal_req_can_decide() then raise exception 'case an aal1 session decides under forced 2FA failed'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000287a1","role":"authenticated","aal":"aal2"}', true);
do $$ declare n int; r jsonb; begin
  select count(*) into n from public.portal_requests where kind = 'bank';
  if n <> 1 then raise exception 'case the admin reads the bank request failed'; end if;
  r := public.portal_request_decide(current_setting('t.bank')::bigint, 'done', null);
  if r ->> 'status' <> 'done' then raise exception 'case the admin decides the bank request failed'; end if;
end $$;
reset role;
update public.settings set data = data - 'force2fa' where section = 'security';

-- ================================================================ anon: nothing
reset role;
set local role anon;
do $$ begin
  begin perform 1 from public.portal_requests limit 1; raise exception 'case anon reads failed'; exception when insufficient_privilege then null; end;
  begin perform public.portal_req_can_decide(); raise exception 'case anon calls failed'; exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_portal_requests: ok'; end $$;
rollback;
