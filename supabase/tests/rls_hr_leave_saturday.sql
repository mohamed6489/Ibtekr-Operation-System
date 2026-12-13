-- Tests for 0252_hr_leave_saturday (Safwat 13 Dec): «السبت محسوب من الإجازة».
-- One transaction, rolled back; NOTICE 'rls_hr_leave_saturday: ok' only if every case passed. Live-safe: a made-up member and rows.
-- 2026-11-05 is a Thursday (isodow 4), 2026-11-06 a Friday (5), 2026-11-07 a Saturday (6), 2026-11-08 a Sunday (7).
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000252a1', 'lsat.dev@ibtekr.local', '01000252a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000252a1', 'إجازة السبت', 'lsat.dev@ibtekr.local', '01000252a01', 'ops', 'active')
  on conflict (id) do update set role_id = excluded.role_id, status = 'active';
delete from public.settings where section = 'hr';
insert into public.settings (section, data) values ('hr', jsonb_build_object('workDays', jsonb_build_array(1, 2, 3, 4, 7)));
insert into public.hr_leave_types (name, days, paid, deducts, approval) values ('إجازة سنوية 0252', 21, 'نعم', true, 'المدير المباشر') on conflict (name) do nothing;
insert into public.hr_requests (member_id, type, from_day, to_day, status, created_by) values
  ('00000000-0000-4000-8000-0000000252a1', 'إجازة سنوية 0252', '2026-11-05', '2026-11-08', 'موافق', '00000000-0000-4000-8000-0000000252a1');
do $$ begin
  -- off (no key): Thursday + Sunday
  if public.hr_leave_sat() then raise exception 'case default off failed'; end if;
  if public.hr_leave_used('00000000-0000-4000-8000-0000000252a1', 2026) <> 2 then raise exception 'case off counts Thu + Sun failed (%)', public.hr_leave_used('00000000-0000-4000-8000-0000000252a1', 2026); end if;
  -- on: the Saturday too (Friday still no)
  update public.settings set data = data || '{"leaveSat": true}'::jsonb where section = 'hr';
  if not public.hr_leave_sat() then raise exception 'case on failed'; end if;
  if public.hr_leave_used('00000000-0000-4000-8000-0000000252a1', 2026) <> 3 then raise exception 'case on counts the Saturday failed (%)', public.hr_leave_used('00000000-0000-4000-8000-0000000252a1', 2026); end if;
  -- a holiday on that Saturday never counts
  insert into public.hr_holidays (name, day) values ('عطلة 0252', '2026-11-07');
  if public.hr_leave_used('00000000-0000-4000-8000-0000000252a1', 2026) <> 2 then raise exception 'case holiday Saturday failed (%)', public.hr_leave_used('00000000-0000-4000-8000-0000000252a1', 2026); end if;
  -- service_role only
  if has_function_privilege('authenticated', 'public.hr_leave_sat()', 'execute') then raise exception 'case hr_leave_sat closed failed'; end if;
end $$;
do $$ begin raise notice 'rls_hr_leave_saturday: ok'; end $$;
rollback;
