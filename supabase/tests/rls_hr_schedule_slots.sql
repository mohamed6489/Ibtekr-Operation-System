-- Tests for 0251_hr_schedule_slots (Safwat 13 Dec): «وقت عمل مخصص» with several times, each on its own week days.
-- One transaction, rolled back; NOTICE 'rls_hr_schedule_slots: ok' only if every case passed. Live-safe: made-up members.
-- 2026-11-08 is a Sunday (isodow 7), 2026-11-11 a Wednesday (3), 2026-11-13 a Friday (5), 2026-11-09 a Monday (1).
-- * hr_day_minutes_on = the slot holding the weekday (9–5 = 480 on Sunday, 6–10 = 240 on Wednesday), else the first / only time
-- * hr_day_minutes = the week's average a day with two slots or more ((480×3 + 240×2) ÷ 5 = 384), else as before
-- * hr_member_dows still reads the union of the days the page keeps on the entry; the helpers are service_role only

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000251a1', 'ss-two.dev@ibtekr.local', '01000251a01'),
  ('00000000-0000-4000-8000-0000000251a2', 'ss-one.dev@ibtekr.local', '01000251a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000251a1', 'عضو بوقتين', 'ss-two.dev@ibtekr.local', '01000251a01', 'cs', 'active'),
  ('00000000-0000-4000-8000-0000000251a2', 'عضو بوقت واحد', 'ss-one.dev@ibtekr.local', '01000251a02', 'cs', 'active');

delete from public.settings where section = 'hr';
insert into public.settings (section, data) values ('hr', jsonb_build_object('workDays', jsonb_build_array(1, 2, 3, 4, 7), 'workFrom', '09:00', 'workTo', '17:00',
  'schedules', jsonb_build_object('role', '{}'::jsonb, 'member', jsonb_build_object(
    '00000000-0000-4000-8000-0000000251a1', jsonb_build_object('from', '09:00', 'to', '17:00', 'days', jsonb_build_array(7, 2, 4, 3, 5),
      'slots', jsonb_build_array(jsonb_build_object('from', '09:00', 'to', '17:00', 'days', jsonb_build_array(7, 2, 4)),
                                 jsonb_build_object('from', '18:00', 'to', '22:00', 'days', jsonb_build_array(3, '5')),
                                 jsonb_build_object('from', 'x', 'to', '22:00', 'days', jsonb_build_array(1)))),
    '00000000-0000-4000-8000-0000000251a2', jsonb_build_object('from', '10:00', 'to', '16:00')))));

do $$ begin
  if public.hr_day_minutes_on('00000000-0000-4000-8000-0000000251a1', '2026-11-08') <> 480 then raise exception 'case Sunday = 9–5 failed'; end if;
  if public.hr_day_minutes_on('00000000-0000-4000-8000-0000000251a1', '2026-11-11') <> 240 then raise exception 'case Wednesday = 6–10 failed'; end if;
  if public.hr_day_minutes_on('00000000-0000-4000-8000-0000000251a1', '2026-11-13') <> 240 then raise exception 'case Friday (a day written as text) = 6–10 failed'; end if;
  if public.hr_day_minutes_on('00000000-0000-4000-8000-0000000251a1', '2026-11-09') <> 480 then raise exception 'case a day in no valid slot = the first time failed'; end if;
  if public.hr_day_minutes('00000000-0000-4000-8000-0000000251a1') <> 384 then raise exception 'case the week average failed (%)', public.hr_day_minutes('00000000-0000-4000-8000-0000000251a1'); end if;
  if public.hr_day_minutes('00000000-0000-4000-8000-0000000251a2') <> 360 or public.hr_day_minutes_on('00000000-0000-4000-8000-0000000251a2', '2026-11-11') <> 360 then
    raise exception 'case one time stays as before failed'; end if;
  if public.hr_member_dows('00000000-0000-4000-8000-0000000251a1') <> array[2, 3, 4, 5, 7] then raise exception 'case the work days = every slot''s days failed'; end if;
  if has_function_privilege('authenticated', 'public.hr_day_minutes_on(uuid, date)', 'EXECUTE') or has_function_privilege('anon', 'public.hr_schedule_entry(uuid)', 'EXECUTE') then
    raise exception 'case the helpers are service_role only failed'; end if;
end $$;

do $$ begin raise notice 'rls_hr_schedule_slots: ok'; end $$;
rollback;
