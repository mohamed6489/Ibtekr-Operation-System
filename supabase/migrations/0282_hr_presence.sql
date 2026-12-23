-- 0282_hr_presence.sql — Safwat 21 Dec («في الوقت الاضافي بطل يبعتلي البوب اللي بتايمر كل ساعتين … عايزه يشتغل كويس عشان يحفظ وقت و
-- فلوس الشركة لانه كده هيبقي بيحسب وقت اضافي كتير و ممكن يكون المستخدم قفل»; docs/superpowers/plans/2026-12-21-ot-presence.md).
-- «لسه شغال؟» lived in the open page only: a member who closed the system (or whose laptop slept) was never asked, and the overtime ran
-- on until he came back — then the question counted all of it. Now the server keeps each check's time and ends the session by itself.
-- Re-runnable.
-- * hr_attendance.presence_due: the time of the session's next «لسه شغال؟» — set when its overtime starts (hr_overtime_begin, or
--   hr_clock_in for a session begun with the day already past its hours) while the check is on («الإعدادات › الموارد البشرية ›
--   الأوفر تايم»: settings «hr».presence / presenceEvery); turning the check on starts it for the sessions already in overtime.
-- * hr_presence_ok(): the member's «أيوه لسه شغال» (or «لا — أنهي الدوام», then the end form) — the next check is one interval on.
--   Up to 5 minutes past the check it is taken (the page's minute, a clock a little off, the network); later, the session ends at the
--   check's time.
-- * hr_presence_lapse(p_due): the page's minute ran out unanswered — the session ends at the check's time (decision 1), unless another
--   device of the member answered it (the due moved past p_due) or the server's time has not reached it yet.
-- * hr_presence_sweep(): every 5 minutes (pg_cron) — any open session whose check is 5 minutes past without an answer ends at the
--   check's time: the system closed, the laptop asleep, no network. The overtime up to then goes to the direct manager as always.
-- * hr_session_end(id, at, note): hr_clock_out's body (0251) for any open session, with the member from the row (his own days and
--   slot — hr_rest_day_of). hr_clock_out is that for the caller's open session.
-- * decision 3 («من لحظة ما داس»): the overtime counts from the member's «ابدأ وقت إضافي» (ot_from) — the time past the day's hours
--   before that press is not overtime; a session begun with the day already past its hours is overtime whole (as before).
-- * decision 2: a rest day / holiday keeps its rule (no check from the session's start; once in overtime the check runs as any day,
--   and an end by the check writes the ×2 row up to the check's time).

alter table public.hr_attendance add column if not exists presence_due timestamptz;
grant select (presence_due) on public.hr_attendance to authenticated;
create index if not exists hr_attendance_presence_due_idx on public.hr_attendance (presence_due) where out_at is null and presence_due is not null;

-- the check's interval in minutes while «تأكيد التواجد في الأوفر تايم» is on, else null — the page's DEFAULTS (on, every 120) when the
-- row says nothing; a value off the page's choices falls back to 120
create or replace function public.hr_presence_every() returns int
language sql stable security definer set search_path = public as $$
  select case when coalesce(s.data -> 'presence', 'true'::jsonb) = 'true'::jsonb then
    case when jsonb_typeof(s.data -> 'presenceEvery') = 'number' and (s.data ->> 'presenceEvery')::numeric between 15 and 1440
      then (s.data ->> 'presenceEvery')::numeric::int else 120 end end
  from (select (select data from public.settings where section = 'hr') as data) s
$$;

-- a rest day of a given member (hr_rest_day is the signed-in member's — the sweep has none)
create or replace function public.hr_rest_day_of(p_member uuid, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select not public.hr_member_workday(p_member, p_day)
    or exists (select 1 from public.hr_holidays h where h.status = 'مؤكد' and p_day between h.day and h.day + (h.days - 1))
$$;

-- the end of an open session (0251's hr_clock_out body, the member from the row): at p_at (never in the future), the overtime with the
-- note — from the press (decision 3) — written for the direct manager with its ticket; a rest day grows its ×2 row
create or replace function public.hr_session_end(p_id bigint, p_at timestamptz, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.hr_attendance; v_m uuid; v_out timestamptz; v_worked int; v_shift int; v_before int; v_total int; v_part int; v_ot bigint;
  v_t bigint; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_row from public.hr_attendance where id = p_id and out_at is null for update;
  if not found then raise exception 'invalid: no open shift' using errcode = '22023'; end if;
  v_m := v_row.member_id;
  v_shift := public.hr_day_minutes_on(v_m, v_row.day); -- 0251: the session day's own slot
  v_out := least(now(), coalesce(p_at, now()));
  if v_out < v_row.in_at then raise exception 'invalid: at' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'invalid: note' using errcode = '22023'; end if;
  update public.hr_attendance set out_at = v_out, updated_at = now() where id = v_row.id;
  v_worked := floor(extract(epoch from (v_out - v_row.in_at)) / 60);
  v_before := public.hr_day_done(v_m, v_row.day, v_row.id);
  v_total := v_before + v_worked;
  if public.hr_rest_day_of(v_m, v_row.day) then
    v_ot := public.hr_rest_day_add(v_m, v_row.day, v_row.in_at, v_out, coalesce(v_note, 'شغل يوم راحة / عطلة'));
    if v_ot is not null then
      select ticket_id into v_t from public.hr_overtime where id = v_ot;
      if v_t is null then
        v_t := coalesce(v_row.ot_ticket, public.hr_ot_ticket(v_m, v_row.day, true));
        update public.hr_overtime set ticket_id = v_t where id = v_ot;
      elsif v_row.ot_ticket is not null and v_row.ot_ticket <> v_t then
        perform public.hr_ot_ticket_close(v_row.ot_ticket, 'مكرر', 'الطلب في التذكرة TKT-' || lpad(v_t::text, 4, '0'));
      end if;
      perform public.hr_ot_event(v_t, 'جلسة يوم راحة/عطلة: ' || v_worked || ' دقيقة');
    end if;
    return jsonb_build_object('worked', v_worked, 'day_total', v_total, 'overtime_id', v_ot, 'overtime', 0, 'rest_day', true, 'ticket', v_t);
  end if;
  -- decision 3: a session begun with the day already past its hours is overtime whole; else only from the press (ot_from); no press, none
  v_part := case when v_before >= v_shift then v_worked
                 when v_row.ot_from is not null then least(v_worked, greatest(floor(extract(epoch from (v_out - greatest(v_row.ot_from, v_row.in_at))) / 60)::int, 0))
                 else 0 end;
  if v_note is not null and v_part > 0 then
    v_t := coalesce(v_row.ot_ticket, public.hr_ot_ticket(v_m, v_row.day, false));
    insert into public.hr_overtime (member_id, day, start_at, end_at, minutes, note, ticket_id)
    values (v_m, v_row.day, v_out - make_interval(mins => v_part), v_out, v_part, v_note, v_t)
    returning id into v_ot;
    perform public.hr_ot_event(v_t, 'الوقت الإضافي: ' || v_part || ' دقيقة — مستني موافقة المدير المباشر (التفاصيل في كارت الطلب هنا)');
  elsif v_row.ot_ticket is not null then
    perform public.hr_ot_event(v_row.ot_ticket, 'الدوام خلص من غير وقت إضافي يتسجل');
    perform public.hr_ot_ticket_close(v_row.ot_ticket, 'مش مشكلة', 'مافيش وقت إضافي اتسجل');
  end if;
  return jsonb_build_object('worked', v_worked, 'day_total', v_total, 'overtime_id', v_ot, 'overtime', case when v_ot is null then 0 else v_part end, 'ticket', v_t);
end $$;

-- the end of my session: now (or p_at — the moment the day reached its hours from the 8-hour question); the rules are hr_session_end's
create or replace function public.hr_clock_out(p_ot_note text default null, p_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.hr_active() then raise exception 'not allowed' using errcode = '42501'; end if;
  select id into v_id from public.hr_attendance where member_id = auth.uid() and out_at is null and in_at > now() - interval '20 hours'
    order by in_at desc limit 1 for update;
  if not found then raise exception 'invalid: no open shift' using errcode = '22023'; end if;
  return public.hr_session_end(v_id, p_at, p_ot_note);
end $$;

-- 0068's start, and a session begun with the day already past its hours is in overtime from its start — its first check one interval on
create or replace function public.hr_clock_in() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_remote boolean; v_every int := public.hr_presence_every(); v_past boolean;
begin
  if not public.hr_active() then raise exception 'not allowed' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('hr_clock:' || auth.uid()::text));   -- two tabs pressing at once = one session
  if exists (select 1 from public.hr_attendance where member_id = auth.uid() and out_at is null and in_at > now() - interval '20 hours') then
    return public.hr_shift_now();                                            -- already in (another tab / device)
  end if;
  v_remote := exists (select 1 from public.hr_requests r where r.member_id = auth.uid() and r.type = 'شغل عن بُعد' and r.status = 'موافق'
    and public.hr_today() between r.from_day and r.to_day);
  v_past := public.hr_day_done(auth.uid(), public.hr_today(), null) >= public.hr_day_minutes_on(auth.uid(), public.hr_today());
  insert into public.hr_attendance (member_id, day, in_at, remote, source, presence_due)
  values (auth.uid(), public.hr_today(), now(), v_remote, 'clock', case when v_past and v_every is not null then now() + make_interval(mins => v_every) end);
  return public.hr_shift_now();
end $$;

-- 0069's start of overtime (now, before the day's hours too — the request ticket once), and its first check one interval after it
create or replace function public.hr_overtime_begin() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.hr_attendance; v_t bigint; v_from timestamptz; v_every int := public.hr_presence_every();
begin
  if not public.hr_active() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_row from public.hr_attendance where member_id = auth.uid() and out_at is null and in_at > now() - interval '20 hours'
    order by in_at desc limit 1 for update;
  if not found then raise exception 'invalid: shift' using errcode = '22023'; end if;
  v_t := coalesce(v_row.ot_ticket, public.hr_ot_ticket(auth.uid(), v_row.day, public.hr_rest_day(v_row.day)));
  v_from := coalesce(v_row.ot_from, now());
  update public.hr_attendance set ot_ticket = v_t, ot_from = v_from,
    presence_due = coalesce(presence_due, case when v_every is not null then v_from + make_interval(mins => v_every) end), updated_at = now()
  where id = v_row.id;
  return jsonb_build_object('ticket', v_t, 'ot_from', v_from);
end $$;

-- 0069's open session + the time of its next check
create or replace function public.hr_shift_now() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.hr_active() then null else (
    select jsonb_build_object('id', a.id, 'day', a.day, 'in_at', a.in_at, 'out_at', a.out_at, 'remote', a.remote,
      'done', public.hr_day_done(a.member_id, a.day, a.id),
      'sessions', (select count(*)::int from public.hr_attendance x where x.member_id = a.member_id and x.day = a.day),
      'ot_from', a.ot_from, 'ot_ticket', a.ot_ticket, 'presence_due', a.presence_due)
    from public.hr_attendance a
    where a.member_id = auth.uid() and (a.out_at is null and a.in_at > now() - interval '20 hours' or a.day = public.hr_today())
    order by (a.out_at is null) desc, a.in_at desc limit 1) end
$$;

-- «أيوه لسه شغال» (and «لا — أنهي الدوام» before its form): the check answered — the next one an interval after it; more than 5 minutes
-- late = the session ends at the check's time; more than 10 minutes early (this device's clock ahead) = nothing yet, with the server's time
create or replace function public.hr_presence_ok() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.hr_attendance; v_every int := public.hr_presence_every(); v_next timestamptz;
begin
  if not public.hr_active() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_row from public.hr_attendance where member_id = auth.uid() and out_at is null and in_at > now() - interval '20 hours'
    order by in_at desc limit 1 for update;
  if not found then return jsonb_build_object('ended', true); end if;            -- ended already (the sweep, another device, the page)
  if v_every is null or v_row.presence_due is null then return jsonb_build_object('due', null); end if;
  if now() > v_row.presence_due + interval '5 minutes' then
    return public.hr_session_end(v_row.id, v_row.presence_due, 'انتهى تلقائي — مفيش رد على «لسه شغال؟»') || jsonb_build_object('ended', true, 'at', v_row.presence_due);
  end if;
  if now() < v_row.presence_due - interval '10 minutes' then return jsonb_build_object('due', v_row.presence_due, 'early', true, 'now', now()); end if;
  v_next := v_row.presence_due + make_interval(mins => v_every);
  update public.hr_attendance set presence_due = v_next, updated_at = now() where id = v_row.id;
  return jsonb_build_object('due', v_next);
end $$;

-- the page's minute ran out unanswered: the session ends at the check's time — unless the check was answered on another device (it
-- moved past p_due) or the server's time has not reached it yet (this device's clock ahead: the sweep decides then)
create or replace function public.hr_presence_lapse(p_due timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_row public.hr_attendance; v_every int := public.hr_presence_every();
begin
  if not public.hr_active() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_row from public.hr_attendance where member_id = auth.uid() and out_at is null and in_at > now() - interval '20 hours'
    order by in_at desc limit 1 for update;
  if not found then return jsonb_build_object('ended', true); end if;
  if v_every is null or v_row.presence_due is null then return jsonb_build_object('due', null); end if;
  if p_due is not null and v_row.presence_due > p_due then return jsonb_build_object('due', v_row.presence_due, 'confirmed', true); end if;
  if now() < v_row.presence_due then return jsonb_build_object('due', v_row.presence_due, 'early', true, 'now', now()); end if;
  return public.hr_session_end(v_row.id, v_row.presence_due, 'انتهى تلقائي — مفيش رد على «لسه شغال؟»') || jsonb_build_object('ended', true, 'at', v_row.presence_due);
end $$;

-- the server alone (pg_cron, every 5 minutes): every open session whose check is 5 minutes past without an answer ends at the check's
-- time — the page closed or asleep never answers; one session that fails never stops the others
create or replace function public.hr_presence_sweep() returns int
language plpgsql security definer set search_path = public as $$
declare v_row record; v_n int := 0;
begin
  if public.hr_presence_every() is null then return 0; end if;
  for v_row in
    select a.id, a.presence_due from public.hr_attendance a
    where a.out_at is null and a.presence_due is not null and a.presence_due < now() - interval '5 minutes' and a.in_at > now() - interval '2 days'
    order by a.presence_due
    for update skip locked
  loop
    begin
      perform public.hr_session_end(v_row.id, v_row.presence_due, 'انتهى تلقائي — مفيش رد على «لسه شغال؟»');
      v_n := v_n + 1;
    exception when others then
      raise warning 'hr_presence_sweep: session % not ended (%)', v_row.id, sqlstate;
    end;
  end loop;
  return v_n;
end $$;

-- «تأكيد التواجد في الأوفر تايم» turned on (or the row made with it on): the sessions in overtime right now get their first check an
-- interval from now — never a check that fell while it was off
create or replace function public.hr_presence_rebase() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_every int;
begin
  if new.section is distinct from 'hr' then return null; end if;
  if tg_op = 'UPDATE' and coalesce(old.data -> 'presence', 'true'::jsonb) = 'true'::jsonb then return null; end if; -- it was on already
  v_every := public.hr_presence_every();
  if v_every is null then return null; end if;
  update public.hr_attendance a set presence_due = now() + make_interval(mins => v_every), updated_at = now()
  where a.out_at is null and a.in_at > now() - interval '20 hours'
    and (a.ot_from is not null or public.hr_day_done(a.member_id, a.day, a.id) >= public.hr_day_minutes_on(a.member_id, a.day));
  return null;
end $$;
drop trigger if exists settings_hr_presence on public.settings;
create trigger settings_hr_presence after insert or update of data on public.settings
  for each row execute function public.hr_presence_rebase();

revoke execute on function public.hr_presence_every(), public.hr_rest_day_of(uuid, date), public.hr_session_end(bigint, timestamptz, text),
  public.hr_presence_sweep(), public.hr_presence_rebase() from public, anon, authenticated;
grant execute on function public.hr_presence_every(), public.hr_rest_day_of(uuid, date), public.hr_session_end(bigint, timestamptz, text),
  public.hr_presence_sweep() to service_role;
revoke execute on function public.hr_presence_ok(), public.hr_presence_lapse(timestamptz) from public, anon;
grant execute on function public.hr_presence_ok(), public.hr_presence_lapse(timestamptz) to authenticated, service_role;

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice '0282_hr_presence: pg_cron not installed — the sweep skipped';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'hr-presence-sweep') then perform cron.unschedule('hr-presence-sweep'); end if;
  perform cron.schedule('hr-presence-sweep', '4-59/5 * * * *', $cron$ select public.hr_presence_sweep() $cron$);
end $$;
