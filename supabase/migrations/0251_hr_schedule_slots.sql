-- 0251 — «وقت عمل مخصص» بأكتر من وقت (صفوت 13 ديسمبر — docs/superpowers/plans/2026-12-13-money-totals.md القرار 4):
-- «اضيف وقت و احدد ايام الاسبوع و اضيف وقت تاني و احدد فيه ايام تانيه — من ٩ ل ٥ حد وتلات وخميس، ومن ٦ ل ١٠ الأربع والجمعة».
-- settings «hr».schedules.<role|member>.<key> = { from, to, days, slots?: [{ from, to, days }] } — the page keeps from / to = the first
-- slot and days = every slot's days (so hr_schedule / hr_member_dows of 0092 / 0101 read it as before); a day sits in one slot only.
-- * hr_schedule_entry(member): the member's own entry, else his main role's (the one hr_schedule reads).
-- * hr_day_minutes_on(member, day): the minutes of the slot holding that weekday, else hr_day_minutes_base (the first / only time).
-- * hr_day_minutes(member): with two slots or more = the work week's average a day (the payroll's hour rate), else as before.
-- * hr_clock_out (0087's body): the overtime starts past the session day's own slot.

create or replace function public.hr_schedule_entry(p_member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select coalesce((select data from public.settings where section = 'hr'), '{}'::jsonb) -> 'schedules' as sc),
  c as (select s.sc -> 'member' -> (p_member::text) as m, s.sc -> 'role' -> (select p.role_id from public.profiles p where p.id = p_member) as g from s)
  select case when public.hr_span(c.m ->> 'from', c.m ->> 'to') is not null then c.m
              when public.hr_span(c.g ->> 'from', c.g ->> 'to') is not null then c.g end from c
$$;

-- the valid slots of an entry: (mins, dows[]) — a slot with no day or a bad time is dropped
create or replace function public.hr_schedule_slots(p_entry jsonb) returns table (mins int, dows int[])
language sql immutable set search_path = public as $$
  select public.hr_span(s ->> 'from', s ->> 'to'),
    (select array_agg(distinct d::int order by d::int) from jsonb_array_elements_text(case when jsonb_typeof(s -> 'days') = 'array' then s -> 'days' else '[]'::jsonb end) d where d ~ '^[1-7]$')
  from jsonb_array_elements(case when jsonb_typeof(p_entry -> 'slots') = 'array' then p_entry -> 'slots' else '[]'::jsonb end) s
  where public.hr_span(s ->> 'from', s ->> 'to') is not null
    and exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(s -> 'days') = 'array' then s -> 'days' else '[]'::jsonb end) d where d ~ '^[1-7]$')
$$;

-- 0087's hr_day_minutes: the first / only time (480 when nothing is set)
create or replace function public.hr_day_minutes_base(p_member uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(public.hr_span(s ->> 'from', s ->> 'to'), 480) from (select public.hr_schedule(p_member) as s) x
$$;

create or replace function public.hr_day_minutes_on(p_member uuid, p_day date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select x.mins from public.hr_schedule_slots(public.hr_schedule_entry(p_member)) x
                   where extract(isodow from p_day)::int = any(x.dows) limit 1), public.hr_day_minutes_base(p_member))
$$;

create or replace function public.hr_day_minutes(p_member uuid) returns int
language sql stable security definer set search_path = public as $$
  with sl as (select x.mins, coalesce(array_length(x.dows, 1), 0) as n from public.hr_schedule_slots(public.hr_schedule_entry(p_member)) x)
  select case when (select count(*) from sl) >= 2 and (select sum(n) from sl) > 0
    then round((select sum(mins * n) from sl)::numeric / (select sum(n) from sl))::int
    else public.hr_day_minutes_base(p_member) end
$$;

revoke execute on function public.hr_schedule_entry(uuid), public.hr_schedule_slots(jsonb), public.hr_day_minutes_base(uuid), public.hr_day_minutes_on(uuid, date) from public, anon, authenticated;
grant execute on function public.hr_schedule_entry(uuid), public.hr_schedule_slots(jsonb), public.hr_day_minutes_base(uuid), public.hr_day_minutes_on(uuid, date) to service_role;

-- the end of my session (0087's body): the overtime past the session day's own slot
create or replace function public.hr_clock_out(p_ot_note text default null, p_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.hr_attendance; v_out timestamptz; v_worked int; v_shift int; v_before int; v_total int; v_part int; v_since int; v_ot bigint;
  v_t bigint; v_rest boolean; v_note text := nullif(btrim(coalesce(p_ot_note, '')), '');
begin
  if not public.hr_active() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_row from public.hr_attendance where member_id = auth.uid() and out_at is null and in_at > now() - interval '20 hours'
    order by in_at desc limit 1 for update;
  if not found then raise exception 'invalid: no open shift' using errcode = '22023'; end if;
  v_shift := public.hr_day_minutes_on(auth.uid(), v_row.day); -- 0251: the session day's own slot
  v_out := least(now(), coalesce(p_at, now()));
  if v_out < v_row.in_at then raise exception 'invalid: at' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'invalid: note' using errcode = '22023'; end if;
  update public.hr_attendance set out_at = v_out, updated_at = now() where id = v_row.id;
  v_worked := floor(extract(epoch from (v_out - v_row.in_at)) / 60);
  v_before := public.hr_day_done(auth.uid(), v_row.day, v_row.id);
  v_total := v_before + v_worked;
  v_rest := public.hr_rest_day(v_row.day);
  if v_rest then
    v_ot := public.hr_rest_day_add(auth.uid(), v_row.day, v_row.in_at, v_out, coalesce(v_note, 'شغل يوم راحة / عطلة'));
    if v_ot is not null then
      select ticket_id into v_t from public.hr_overtime where id = v_ot;
      if v_t is null then
        v_t := coalesce(v_row.ot_ticket, public.hr_ot_ticket(auth.uid(), v_row.day, true));
        update public.hr_overtime set ticket_id = v_t where id = v_ot;
      elsif v_row.ot_ticket is not null and v_row.ot_ticket <> v_t then
        perform public.hr_ot_ticket_close(v_row.ot_ticket, 'مكرر', 'الطلب في التذكرة TKT-' || lpad(v_t::text, 4, '0'));
      end if;
      perform public.hr_ot_event(v_t, 'جلسة يوم راحة/عطلة: ' || v_worked || ' دقيقة');
    end if;
    return jsonb_build_object('worked', v_worked, 'day_total', v_total, 'overtime_id', v_ot, 'overtime', 0, 'rest_day', true, 'ticket', v_t);
  end if;
  v_since := case when v_row.ot_from is null then 0 else greatest(floor(extract(epoch from (v_out - greatest(v_row.ot_from, v_row.in_at))) / 60)::int, 0) end;
  v_part := least(v_worked, greatest(greatest(v_total - v_shift, 0), v_since));
  if v_note is not null and v_part > 0 then
    v_t := coalesce(v_row.ot_ticket, public.hr_ot_ticket(auth.uid(), v_row.day, false));
    insert into public.hr_overtime (member_id, day, start_at, end_at, minutes, note, ticket_id)
    values (auth.uid(), v_row.day, v_out - make_interval(mins => v_part), v_out, v_part, v_note, v_t)
    returning id into v_ot;
    perform public.hr_ot_event(v_t, 'الوقت الإضافي: ' || v_part || ' دقيقة — مستني موافقة المدير المباشر (التفاصيل في كارت الطلب هنا)');
  elsif v_row.ot_ticket is not null then
    perform public.hr_ot_event(v_row.ot_ticket, 'الدوام خلص من غير وقت إضافي يتسجل');
    perform public.hr_ot_ticket_close(v_row.ot_ticket, 'مش مشكلة', 'مافيش وقت إضافي اتسجل');
  end if;
  return jsonb_build_object('worked', v_worked, 'day_total', v_total, 'overtime_id', v_ot, 'overtime', case when v_ot is null then 0 else v_part end, 'ticket', v_t);
end $$;
