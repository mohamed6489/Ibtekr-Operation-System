-- Tests for 0282_hr_presence (Safwat 21 Dec — «لسه شغال؟» on the server: the session's next check in hr_attendance.presence_due,
-- answered from any device; the page's minute ran out, a late answer or the sweep end the session AT the check's time with the overtime
-- up to it; turning the check on never ends a session at a check that fell while it was off; decision 3 — the overtime counts from
-- «ابدأ وقت إضافي», a session begun past the day's hours is overtime whole, none without a press). Depends on 0001_identity … 0282.
-- Runs in one transaction and rolls back; prints NOTICE 'rls_hr_presence: ok' only if every case passed. Live-safe: its made-up
-- members and rows are rolled back (the sweep's own work on any other row too). now() is the transaction's — the same instant here.
-- The days are fixed and one a case (the day's other sessions count): D1 … D9 work days (Sunday – Thursday), R a Friday (a rest day).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000282a1', 'pr-adm.dev@ibtekr.local', '01000282a01'),
  ('00000000-0000-4000-8000-0000000282a2', 'pr-mgr.dev@ibtekr.local', '01000282a02'),
  ('00000000-0000-4000-8000-0000000282a3', 'pr-rep.dev@ibtekr.local', '01000282a03');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'pr-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status, manager_id) values
  ('00000000-0000-4000-8000-0000000282a1', 'أدمن التواجد', 'pr-adm.dev@ibtekr.local', '01000282a01', 'admin', 'active', null),
  ('00000000-0000-4000-8000-0000000282a2', 'مدير التواجد', 'pr-mgr.dev@ibtekr.local', '01000282a02', 'ops', 'active', null),
  ('00000000-0000-4000-8000-0000000282a3', 'عضو التواجد', 'pr-rep.dev@ibtekr.local', '01000282a03', 'cs', 'active', '00000000-0000-4000-8000-0000000282a2');

create temp table pr (k text primary key, v text) on commit drop;
grant all on pr to authenticated;
insert into pr values ('D1', '2026-11-02'), ('D2', '2026-11-03'), ('D3', '2026-11-04'), ('D4', '2026-11-05'), ('R', '2026-11-06'), ('D6', '2026-11-08'),
  ('D7', '2026-11-09'), ('D8', '2026-11-10'), ('D9', '2026-11-11'), ('auto', 'انتهى تلقائي — مفيش رد على «لسه شغال؟»');

-- the check on, every 2 hours (the row as the page writes it)
insert into public.settings (section, data) values ('hr', '{"presence": true, "presenceEvery": 120}'::jsonb)
on conflict (section) do update set data = public.settings.data || '{"presence": true, "presenceEvery": 120}'::jsonb;

create or replace function pg_temp.as_rep() returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000282a3","role":"authenticated"}', true);
end $$;
-- a session of the member through the clock, then (as the server) on a day, started some time ago
create or replace function pg_temp.pr_open(p_key text, p_day text, p_ago interval) returns void language plpgsql as $$
begin
  perform pg_temp.as_rep();
  insert into pr values (p_key, public.hr_clock_in() ->> 'id');
  reset role;
  update public.hr_attendance set day = (select v::date from pr where k = p_day), in_at = now() - p_ago where id = (select v::bigint from pr where k = p_key);
end $$;
create or replace function pg_temp.sid(p_key text) returns bigint language sql as $$ select v::bigint from pr where k = p_key $$;

-- ================================================================ «ابدأ وقت إضافي» brings the first check, an interval after the press

select pg_temp.pr_open('s1', 'D1', interval '9 hours');
select pg_temp.as_rep();
do $$
declare r jsonb; s jsonb;
begin
  if (public.hr_shift_now() ->> 'presence_due') is not null then raise exception 'case no check before the overtime failed'; end if;
  r := public.hr_overtime_begin();
  s := public.hr_shift_now();
  if (s ->> 'presence_due')::timestamptz <> (r ->> 'ot_from')::timestamptz + interval '120 minutes' then
    raise exception 'case the first check is 2 hours after the press failed (%)', s;
  end if;
  -- an answer long before the check (this device's clock ahead) changes nothing
  r := public.hr_presence_ok();
  if not coalesce((r ->> 'early')::boolean, false) or (r ->> 'due')::timestamptz <> (s ->> 'presence_due')::timestamptz then raise exception 'case an early answer waits failed (%)', r; end if;
  if (public.hr_shift_now() ->> 'presence_due')::timestamptz <> (s ->> 'presence_due')::timestamptz then raise exception 'case an early answer moves nothing failed'; end if;
end $$;
reset role;

-- ================================================================ «أيوه لسه شغال» on time: the next check one interval after this one

update public.hr_attendance set presence_due = now() - interval '1 minute' where id = pg_temp.sid('s1');
select pg_temp.as_rep();
do $$
declare r jsonb;
begin
  r := public.hr_presence_ok();
  if r ? 'ended' or (r ->> 'due')::timestamptz <> now() - interval '1 minute' + interval '120 minutes' then raise exception 'case an answer moves the check one interval on failed (%)', r; end if;
  if (select out_at from public.hr_attendance where id = pg_temp.sid('s1')) is not null then raise exception 'case an answer keeps the session open failed'; end if;
end $$;
reset role;

-- ================================================================ the page's minute ran out: the session ends AT the check's time

update public.hr_attendance set ot_from = now() - interval '122 minutes', presence_due = now() - interval '2 minutes' where id = pg_temp.sid('s1');
select pg_temp.as_rep();
do $$
declare r jsonb; o public.hr_overtime;
begin
  -- the page showed an older check: another device answered that one — nothing ends
  r := public.hr_presence_lapse(now() - interval '2 hours');
  if not coalesce((r ->> 'confirmed')::boolean, false) or r ? 'ended' then raise exception 'case a check answered on another device is not ended failed (%)', r; end if;
  -- the page's own check, unanswered
  r := public.hr_presence_lapse(now() - interval '2 minutes');
  if not coalesce((r ->> 'ended')::boolean, false) or (r ->> 'at')::timestamptz <> now() - interval '2 minutes' or (r ->> 'overtime')::int <> 120 then
    raise exception 'case the session ends at the check with the overtime up to it failed (%)', r;
  end if;
  if (select out_at from public.hr_attendance where id = pg_temp.sid('s1')) <> now() - interval '2 minutes' then raise exception 'case the session''s end is the check''s time failed'; end if;
  select * into o from public.hr_overtime where id = (r ->> 'overtime_id')::bigint;
  if o.note <> (select v from pr where k = 'auto') or o.end_at <> now() - interval '2 minutes' or o.status <> 'مستني' or o.ticket_id is null then
    raise exception 'case the overtime goes to the manager with the automatic note failed (%, %, %)', o.note, o.end_at, o.status;
  end if;
  -- the member's session is over: another answer says so
  r := public.hr_presence_ok();
  if not coalesce((r ->> 'ended')::boolean, false) then raise exception 'case an answer after the end says ended failed (%)', r; end if;
end $$;
reset role;

-- ================================================================ an answer more than 5 minutes late ends the session at the check

select pg_temp.pr_open('s2', 'D2', interval '11 hours');
update public.hr_attendance set ot_from = now() - interval '130 minutes', presence_due = now() - interval '10 minutes' where id = pg_temp.sid('s2');
select pg_temp.as_rep();
do $$
declare r jsonb;
begin
  r := public.hr_presence_ok();
  if not coalesce((r ->> 'ended')::boolean, false) or (r ->> 'at')::timestamptz <> now() - interval '10 minutes' or (r ->> 'overtime')::int <> 120 then
    raise exception 'case a late answer ends the session at the check failed (%)', r;
  end if;
end $$;
reset role;

-- ================================================================ the sweep (the server alone): the system closed — ended at the check

select pg_temp.as_rep();
do $$ begin
  begin perform public.hr_presence_sweep(); raise exception 'case the sweep is the server''s failed'; exception when insufficient_privilege then null; end;
  begin perform public.hr_session_end(0, now(), null); raise exception 'case hr_session_end is the server''s failed'; exception when insufficient_privilege then null; end;
  begin perform public.hr_presence_every(); raise exception 'case hr_presence_every is the server''s failed'; exception when insufficient_privilege then null; end;
  begin perform public.hr_rest_day_of(auth.uid(), current_date); raise exception 'case hr_rest_day_of is the server''s failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.pr_open('s3', 'D3', interval '12 hours');
update public.hr_attendance set ot_from = now() - interval '126 minutes', presence_due = now() - interval '6 minutes' where id = pg_temp.sid('s3');
do $$
declare n int; o public.hr_overtime;
begin
  n := public.hr_presence_sweep();
  if n < 1 or (select out_at from public.hr_attendance where id = pg_temp.sid('s3')) <> now() - interval '6 minutes' then raise exception 'case the sweep ends the session at the check failed (%)', n; end if;
  select * into o from public.hr_overtime where member_id = '00000000-0000-4000-8000-0000000282a3' and end_at = now() - interval '6 minutes';
  if not found or o.minutes <> 120 or o.note <> (select v from pr where k = 'auto') or o.kind <> 'hours' then raise exception 'case the sweep writes the overtime up to the check failed'; end if;
end $$;
-- inside the 5 minutes the sweep leaves it (the page may still be answering)
select pg_temp.pr_open('s4', 'D4', interval '12 hours');
update public.hr_attendance set ot_from = now() - interval '123 minutes', presence_due = now() - interval '3 minutes' where id = pg_temp.sid('s4');
do $$ begin
  perform public.hr_presence_sweep();
  if (select out_at from public.hr_attendance where id = pg_temp.sid('s4')) is not null then raise exception 'case the sweep waits 5 minutes failed'; end if;
end $$;
select pg_temp.as_rep();
do $$ begin
  if (public.hr_presence_ok() ->> 'due')::timestamptz <> now() - interval '3 minutes' + interval '120 minutes' then raise exception 'case an answer inside the 5 minutes counts failed'; end if;
  perform public.hr_clock_out();
end $$;
reset role;

-- ================================================================ decision 2: a rest day — the sweep's end writes the ×2 row up to the check

select pg_temp.pr_open('s5', 'R', interval '10 hours');
update public.hr_attendance set ot_from = now() - interval '126 minutes', presence_due = now() - interval '6 minutes' where id = pg_temp.sid('s5');
do $$
declare o public.hr_overtime;
begin
  perform public.hr_presence_sweep();
  select * into o from public.hr_overtime where member_id = '00000000-0000-4000-8000-0000000282a3' and kind = 'rest_day' and day = '2026-11-06';
  if not found or o.end_at <> now() - interval '6 minutes' or o.minutes <> 594 then raise exception 'case a rest day ends at the check with its ×2 row failed (%, %)', o.end_at, o.minutes; end if;
end $$;

-- ================================================================ the check off: nothing is asked or ended; turned on: a check from now

update public.settings set data = data || '{"presence": false}'::jsonb where section = 'hr';
select pg_temp.pr_open('s6', 'D6', interval '12 hours');
update public.hr_attendance set ot_from = now() - interval '3 hours', presence_due = now() - interval '1 hour' where id = pg_temp.sid('s6');
do $$ begin
  perform public.hr_presence_sweep();
  if (select out_at from public.hr_attendance where id = pg_temp.sid('s6')) is not null then raise exception 'case the check off ends nothing failed'; end if;
end $$;
select pg_temp.as_rep();
do $$
declare r jsonb;
begin
  r := public.hr_presence_ok();
  if r ? 'ended' or (r -> 'due') <> 'null'::jsonb then raise exception 'case the check off asks nothing failed (%)', r; end if;
  r := public.hr_presence_lapse(now() - interval '1 hour');
  if r ? 'ended' then raise exception 'case the check off never lapses failed (%)', r; end if;
end $$;
reset role;
update public.settings set data = data || '{"presence": true}'::jsonb where section = 'hr';
do $$ begin
  if (select presence_due from public.hr_attendance where id = pg_temp.sid('s6')) <> now() + interval '120 minutes' then raise exception 'case turning the check on starts it from now failed'; end if;
  perform public.hr_presence_sweep();
  if (select out_at from public.hr_attendance where id = pg_temp.sid('s6')) is not null then raise exception 'case a check that fell while off never ends the session failed'; end if;
end $$;
select pg_temp.as_rep();
do $$ begin perform public.hr_clock_out(); end $$;
reset role;

-- ================================================================ decision 3: the overtime counts from the press

-- pressed an hour after the day's 8 hours (a 10-hour session): one hour, not two
select pg_temp.pr_open('s7', 'D7', interval '10 hours');
update public.hr_attendance set ot_from = now() - interval '1 hour' where id = pg_temp.sid('s7');
select pg_temp.as_rep();
do $$
declare r jsonb;
begin
  r := public.hr_clock_out('جرد آخر الشهر');
  if (r ->> 'overtime')::int <> 60 then raise exception 'case a late press counts from the press failed (%)', r; end if;
end $$;
reset role;
-- past the day's hours with no press: no overtime even with a note
select pg_temp.pr_open('s8', 'D8', interval '9 hours');
select pg_temp.as_rep();
do $$
declare r jsonb;
begin
  r := public.hr_clock_out('ملاحظة');
  if r ->> 'overtime_id' is not null or (r ->> 'overtime')::int <> 0 then raise exception 'case no press, no overtime failed (%)', r; end if;
end $$;
reset role;
-- a session begun with the day already past its hours: overtime whole, and its first check an interval from its start
insert into public.hr_attendance (member_id, day, in_at, out_at, source)
values ('00000000-0000-4000-8000-0000000282a3', public.hr_today(), now() - interval '10 hours', now() - interval '2 hours', 'clock');
select pg_temp.as_rep();
do $$
declare s jsonb;
begin
  s := public.hr_clock_in();
  insert into pr values ('s9', s ->> 'id');
  if (s ->> 'presence_due')::timestamptz <> now() + interval '120 minutes' then raise exception 'case a session past the day''s hours brings its check failed (%)', s; end if;
end $$;
reset role;
update public.hr_attendance set day = (select v::date from pr where k = 'D9') where member_id = '00000000-0000-4000-8000-0000000282a3' and day = public.hr_today();
update public.hr_attendance set in_at = now() - interval '30 minutes' where id = pg_temp.sid('s9');
select pg_temp.as_rep();
do $$
declare r jsonb;
begin
  r := public.hr_clock_out('تقفيل شحنة');
  if (r ->> 'overtime')::int <> 30 then raise exception 'case a session past the day''s hours is overtime whole failed (%)', r; end if;
end $$;
reset role;

-- ================================================================ the doors

do $$ begin
  if has_function_privilege('anon', 'public.hr_presence_ok()', 'execute') or has_function_privilege('anon', 'public.hr_presence_lapse(timestamptz)', 'execute') then
    raise exception 'case anon calls no presence RPC failed';
  end if;
  if not has_function_privilege('authenticated', 'public.hr_presence_ok()', 'execute') or not has_function_privilege('authenticated', 'public.hr_presence_lapse(timestamptz)', 'execute') then
    raise exception 'case the members answer the check failed';
  end if;
  if not has_column_privilege('authenticated', 'public.hr_attendance', 'presence_due', 'select') then raise exception 'case the members read their check''s time failed'; end if;
end $$;

do $$ begin raise notice 'rls_hr_presence: ok'; end $$;
rollback;
