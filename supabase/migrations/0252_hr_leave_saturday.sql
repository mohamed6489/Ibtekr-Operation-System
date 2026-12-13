-- 0252: «السبت محسوب من الإجازة» (Safwat 13 Dec — «خلي المستخدم يقدر يختار السبت محسوب من الاجازة او غير محسوب»).
-- * settings «hr».leaveSat (boolean, false by default): true = every Saturday inside an approved leave that deducts comes off the
--   balance, even when it is no work day; false = as before (0101): a Saturday counts only when it is a work day of the member
--   («وقت عمل مخصص»). Every other day counts as before: a work day of the member and not a holiday. The page counts the same way.
-- * hr_leave_used (0101's body) reads it; hr_leave_left and the December leave pay go through hr_leave_used, so they follow.

create or replace function public.hr_leave_sat() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (s.data->>'leaveSat')::boolean from public.settings s where s.section = 'hr' and jsonb_typeof(s.data->'leaveSat') = 'boolean'), false)
$$;
revoke execute on function public.hr_leave_sat() from public, anon, authenticated;
grant execute on function public.hr_leave_sat() to service_role;

create or replace function public.hr_leave_used(p_member uuid, p_year int) returns numeric
language sql stable security definer set search_path = public as $$
  select count(*)::numeric from public.hr_requests r
  join public.hr_leave_types t on t.name = r.type and t.deducts
  cross join lateral generate_series(greatest(r.from_day, make_date(p_year, 1, 1)), least(r.to_day, make_date(p_year, 12, 31)), interval '1 day') g(d)
  where r.member_id = p_member and r.status = 'موافق'
    and ((extract(isodow from g.d) = 6 and public.hr_leave_sat()) or public.hr_member_workday(p_member, g.d::date))
    and g.d::date not in (select public.hr_holiday_days())
$$;
revoke execute on function public.hr_leave_used(uuid, int) from public, anon, authenticated;
grant execute on function public.hr_leave_used(uuid, int) to service_role;
