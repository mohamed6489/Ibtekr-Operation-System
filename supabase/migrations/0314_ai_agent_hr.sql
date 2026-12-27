-- 0314 — the six HR numbers an assistant is asked for (the live test of the 70 questions, 26 Dec, cause 3; Instinct's package 7):
-- «مين في الدوام النهارده؟» · «كشف المرتبات الشهر ده» · «مين انصرافه ناقص؟» · «ساعات الإضافي كام؟» · «مين أعلى تقييم؟» · «رصيد إجازاتي كام؟».
-- Counted ON DEMAND with the member's own rights — the 15-minute tick counts nothing new and the loop stays as it is.
--   Who may see what — the HR page's own doors: every count and every name is over the members this caller may see (hr_can_see — himself,
--   the members he manages, everyone with hr.view F), never a company total for a member who reads only his own rows; the payroll needs
--   sensitive.salaries (hr_salaries()); a member's leave balance needs hr_can_see on him (one's own always).
--   Attendance rows are sessions since 0068 (several a day), so people are counted once each.
--   The rating is the evaluations' total (0083 / 0155 — hr_evaluations_list, the page's «التقييمات»), not the old KPI hr_scores.
--   Nothing of a bank account, a phone number or an address is read here.
create or replace function public.ai_agent_hr(p_metric text, p_member uuid default null, p_month date default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := public.hr_today();
  v_month date := date_trunc('month', coalesce(p_month, public.hr_today()))::date;
  v_who uuid := coalesce(p_member, auth.uid());
  r jsonb;
begin
  if not public.hr_active() then raise exception 'hr is not open to this account' using errcode = '42501'; end if;
  case p_metric
    when 'on_duty' then
      -- who came today, and who is still in (a session with no clock-out)
      with s as (select a.member_id, bool_or(a.out_at is null) as open_now, min(a.in_at) as first_in
                   from public.hr_attendance a where a.day = v_today and public.hr_can_see(a.member_id) group by a.member_id)
      select jsonb_build_object('count', count(*), 'in', count(*) filter (where s.open_now),
        'names', coalesce(jsonb_agg(p.name order by s.first_in), '[]'::jsonb))
        into r from s join public.profiles p on p.id = s.member_id;
    when 'missing_out' then
      -- the members with a session still open from an earlier day this month (the page's «انصراف ناقص»; today's open one is «في الدوام»)
      with s as (select a.member_id, min(a.day) as since from public.hr_attendance a
                  where a.out_at is null and a.day < v_today and a.day >= v_month and public.hr_can_see(a.member_id) group by a.member_id)
      select jsonb_build_object('count', count(*), 'names', coalesce(jsonb_agg(p.name order by s.since), '[]'::jsonb))
        into r from s join public.profiles p on p.id = s.member_id;
    when 'payroll' then
      if not public.hr_salaries() then raise exception 'sensitive.salaries is needed' using errcode = '42501'; end if;
      select jsonb_build_object('status', y.status, 'total', coalesce(y.total, (select sum(l.paid) from public.hr_payroll_lines l where l.month = y.month), 0),
        'lines', (select count(*) from public.hr_payroll_lines l where l.month = y.month))
        into r from public.hr_payroll y where y.month = v_month;
      r := coalesce(r, jsonb_build_object('status', null, 'total', 0, 'lines', 0)); -- a month not opened yet
    when 'ot_hours' then
      -- the month's overtime of the members this caller may see: what was approved and paid, and what still waits on a decision
      select jsonb_build_object('approved_minutes', coalesce(sum(o.paid_minutes) filter (where o.status = 'اتضاف'), 0),
        'waiting', count(*) filter (where o.status = 'مستني'))
        into r from public.hr_overtime o
       where o.day >= v_month and o.day < (v_month + interval '1 month')::date and public.hr_can_see(o.member_id);
    when 'top_score' then
      -- the month's highest evaluation total (the page's own list, already scoped to the members this caller may see)
      with e as (select x.member_id, x.total from public.hr_evaluations_list(v_month, v_month) x where x.total is not null)
      select jsonb_build_object('name', p.name, 'score', e.total, 'rated', (select count(*) from e))
        into r from e join public.profiles p on p.id = e.member_id order by e.total desc, p.name limit 1;
    when 'leave_left' then
      if v_who is null or not public.hr_can_see(v_who) then raise exception 'hr.view is needed for another member' using errcode = '42501'; end if;
      select jsonb_build_object('days', public.hr_leave_left(v_who, extract(year from v_today)::int), 'year', extract(year from v_today)::int) into r;
    else raise exception 'unknown metric %', p_metric using errcode = '22023';
  end case;
  return coalesce(r, '{}'::jsonb);
end $$;
revoke execute on function public.ai_agent_hr(text, uuid, date) from public, anon;
grant execute on function public.ai_agent_hr(text, uuid, date) to authenticated, service_role;
