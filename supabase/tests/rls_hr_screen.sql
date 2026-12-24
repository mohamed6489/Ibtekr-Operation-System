-- Tests for 0301 (usage plan decision 26): hr_screen answers IBHR.load() in one request — every part the page read one by one, with
-- the same columns and the bounds the page sends, read as the member (security invoker): the attendance, overtime, requests and
-- scores inside their windows, the done tasks only since the task bound, each table's own rows only (hr.view N = mine · P = mine and
-- the members I manage · F = all), the salaries for sensitive.salaries or my own row only, the internal notes for hr.edit F only and
-- never my own, the extras without the column they are ordered by, the newest payroll edit for sensitive.salaries only. Every part
-- equals the page's own read of it for the same member. anon cannot call it.
-- Depends on 0001 … 0301. One transaction, rolled back; NOTICE 'rls_hr_screen: ok' only if every case passed. Live-safe: made-up
-- members and rows (dated 2098–2099 where a window applies); the lists the page reads whole are compared with the page's own read, so
-- the live rows in them change nothing.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000301a01', 'hrs-adm.dev@ibtekr.local', '0100301a01'),
  ('00000000-0000-4000-8000-000000301a02', 'hrs-mgr.dev@ibtekr.local', '0100301a02'),
  ('00000000-0000-4000-8000-000000301a03', 'hrs-rep.dev@ibtekr.local', '0100301a03'),
  ('00000000-0000-4000-8000-000000301a04', 'hrs-oth.dev@ibtekr.local', '0100301a04');
insert into public.profiles (id, name, email, phone, role_id, status, manager_id, custom_perms) values
  ('00000000-0000-4000-8000-000000301a01', 'أدمن الشاشة', 'hrs-adm.dev@ibtekr.local', '0100301a01', 'admin', 'active', null, '{}'),
  ('00000000-0000-4000-8000-000000301a02', 'مدير الشاشة', 'hrs-mgr.dev@ibtekr.local', '0100301a02', 'ops', 'active', null,
   '{"hr.view":"P","hr.edit":"N","sensitive.salaries":"N"}'),
  ('00000000-0000-4000-8000-000000301a03', 'عضو الشاشة', 'hrs-rep.dev@ibtekr.local', '0100301a03', 'cs', 'active', '00000000-0000-4000-8000-000000301a02',
   '{"hr.view":"N","hr.edit":"N","sensitive.salaries":"N"}'),
  ('00000000-0000-4000-8000-000000301a04', 'عضو تاني للشاشة', 'hrs-oth.dev@ibtekr.local', '0100301a04', 'cs', 'active', null,
   '{"hr.view":"N","hr.edit":"N","sensitive.salaries":"N"}');

insert into public.hr_members (member_id, leave_days, hire_date, notes, leave_carry, leave_carry_year) values
  ('00000000-0000-4000-8000-000000301a03', 21, '2098-01-01', 'ملاحظة داخلية عن العضو', 2, 2099),
  ('00000000-0000-4000-8000-000000301a04', 21, '2098-01-01', 'ملاحظة عن التاني', 0, 2099)
on conflict (member_id) do update set notes = excluded.notes, leave_carry = excluded.leave_carry, leave_carry_year = excluded.leave_carry_year;
insert into public.hr_pay (member_id, salary, holdback, allowances) values
  ('00000000-0000-4000-8000-000000301a03', 9000, 1000, 0),
  ('00000000-0000-4000-8000-000000301a04', 8000, 500, 0)
on conflict (member_id) do update set salary = excluded.salary;
-- 3011: the member's, inside the window · 3012: his, before it · 3013: the other's, inside · 3014: the manager's own
insert into public.hr_attendance (id, member_id, day, in_at, out_at, source) overriding system value values
  (93011, '00000000-0000-4000-8000-000000301a03', '2099-03-10', '2099-03-10T07:00:00Z', '2099-03-10T15:00:00Z', 'clock'),
  (93012, '00000000-0000-4000-8000-000000301a03', '2098-01-10', '2098-01-10T07:00:00Z', '2098-01-10T15:00:00Z', 'clock'),
  (93013, '00000000-0000-4000-8000-000000301a04', '2099-03-11', '2099-03-11T07:00:00Z', null, 'clock'),
  (93014, '00000000-0000-4000-8000-000000301a02', '2099-03-12', '2099-03-12T07:00:00Z', null, 'clock');
-- tasks: an open one, a done one since the bound, a done one before it
insert into public.hr_tasks (id, member_id, title, status, day, done_at, created_by, created_at) overriding system value values
  (93021, '00000000-0000-4000-8000-000000301a03', 'مهمة مفتوحة للشاشة', 'جاري', '2099-03-10', null, '00000000-0000-4000-8000-000000301a02', '2099-03-01T08:00:00Z'),
  (93022, '00000000-0000-4000-8000-000000301a03', 'مهمة خلصت قريب', 'خلصت', '2099-03-09', '2099-03-09T12:00:00Z', '00000000-0000-4000-8000-000000301a02', '2099-03-01T08:00:00Z'),
  (93023, '00000000-0000-4000-8000-000000301a03', 'مهمة خلصت من زمان', 'خلصت', '2098-06-01', '2098-06-01T12:00:00Z', '00000000-0000-4000-8000-000000301a02', '2098-05-01T08:00:00Z');
insert into public.hr_extras (id, member_id, quarter, rule, amount, status, created_at) overriding system value values
  (93031, '00000000-0000-4000-8000-000000301a03', '2099-Q1', 'قاعدة الشاشة', 500, 'مقترحة', '2099-03-01T08:00:00Z');
insert into public.hr_notes_log (id, member_id, kind, period, body, by_id, at) overriding system value values
  (93041, '00000000-0000-4000-8000-000000301a03', 'thanks', '2099-03', 'شكرًا', '00000000-0000-4000-8000-000000301a02', '2099-03-05T08:00:00Z');
insert into public.hr_payroll_edits (id, month, member_id, field, value, scope, created_by) overriding system value values
  (93051, '2099-03-01', '00000000-0000-4000-8000-000000301a03', 'salary', 9500, 'month', '00000000-0000-4000-8000-000000301a01');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;
-- the screen with the bounds the page sends (its windows in 2099 here)
create or replace function pg_temp.screen() returns jsonb language sql as $$
  select public.hr_screen('2099-01-01', '2099-01-01', '2097-01-01', '2098-02-01', '2098-01-01', '2099-03-15', '2099-01-01')::jsonb
$$;
-- the same list, in any order
create or replace function pg_temp.same(a jsonb, b jsonb) returns boolean language sql as $$
  select coalesce((select jsonb_agg(e order by e::text) from jsonb_array_elements(a) e), '[]') = coalesce((select jsonb_agg(e order by e::text) from jsonb_array_elements(b) e), '[]')
$$;
create or replace function pg_temp.ids(a jsonb, k text) returns text language sql as $$
  select coalesce(string_agg(e->>k, ',' order by e->>k), '') from jsonb_array_elements(a) e
$$;
-- the page's own reads of the parts that carry the cases, for the member set by as_member
create or replace function pg_temp.page() returns jsonb language sql as $$
  select jsonb_build_object(
    'members', (select coalesce(jsonb_agg(x), '[]') from (select m.member_id, m.shift_start, m.shift_end, m.hire_date, m.leave_days from public.hr_members m) x),
    'pay', (select coalesce(jsonb_agg(x), '[]') from (select p.member_id, p.salary, p.holdback, p.allowances from public.hr_pay p) x),
    'att', (select coalesce(jsonb_agg(x), '[]') from (select a.id, a.member_id, a.day, a.in_at, a.out_at, a.remote, a.source, a.note, a.by_id, a.ot_from, a.ot_ticket, a.presence_due
                                                       from public.hr_attendance a where a.day >= '2099-01-01' order by a.day desc limit 5000) x),
    'team', (select coalesce(jsonb_agg(x), '[]') from public.hr_team() x),
    'carry', (select coalesce(jsonb_agg(x), '[]') from (select m.member_id, m.leave_carry, m.leave_carry_year, m.leave_used_open, m.leave_used_open_year from public.hr_members m) x),
    'note_log', (select coalesce(jsonb_agg(x), '[]') from (select n.id, n.member_id, n.kind, n.period, n.body, n.due_at, n.ticket_id, n.by_id, n.at from public.hr_notes_log n order by n.at desc limit 1000) x),
    'tasks_open', (select coalesce(jsonb_agg(x), '[]') from (select t.id, t.member_id, t.title, t.status, t.day, t.reason, t.reviewer_id, t.until, t.review_note, t.done_at, t.created_by, t.created_at
                                                            from public.hr_tasks t where t.status <> 'خلصت' order by t.id limit 3000) x))
$$;
create temp table hrs (k text primary key, v jsonb) on commit drop;
grant all on hrs to authenticated;

-- ================================================================ the function itself
do $$ begin
  if (select prosecdef from pg_proc where oid = 'public.hr_screen(date, timestamptz, date, date, date, date, timestamptz)'::regprocedure) then
    raise exception 'case security invoker failed';
  end if;
  if not exists (select 1 from pg_proc where oid = 'public.hr_screen(date, timestamptz, date, date, date, date, timestamptz)'::regprocedure
                  and proconfig::text like '%search_path=public%') then raise exception 'case search_path failed'; end if;
  if has_function_privilege('anon', 'public.hr_screen(date, timestamptz, date, date, date, date, timestamptz)', 'execute')
     or not has_function_privilege('authenticated', 'public.hr_screen(date, timestamptz, date, date, date, date, timestamptz)', 'execute') then
    raise exception 'case grants failed';
  end if;
end $$;

-- ================================================================ the admin: everything, the notes, the salaries, the newest edit
do $$ begin perform pg_temp.as_member('00000000-0000-4000-8000-000000301a01'); insert into hrs values ('adm', pg_temp.screen()), ('adm_page', pg_temp.page()); end $$;
reset role;
do $$ declare s jsonb := (select v from hrs where k = 'adm'); p jsonb := (select v from hrs where k = 'adm_page'); k text;
begin
  foreach k in array array['members', 'pay', 'att', 'team', 'carry', 'note_log', 'tasks_open'] loop
    if not pg_temp.same(s->k, p->k) then raise exception 'case admin part % = the page''s read failed', k; end if;
  end loop;
  if pg_temp.ids(jsonb_path_query_array(s->'att', '$[*] ? (@.id >= 93011 && @.id <= 93014)'), 'id') <> '93011,93013,93014' then
    raise exception 'case admin attendance window failed: %', pg_temp.ids(jsonb_path_query_array(s->'att', '$[*] ? (@.id >= 93011 && @.id <= 93014)'), 'id');
  end if;
  if pg_temp.ids(jsonb_path_query_array(s->'notes', '$[*] ? (@.member_id like_regex "301a0")'), 'member_id')
     <> '00000000-0000-4000-8000-000000301a03,00000000-0000-4000-8000-000000301a04' then raise exception 'case admin notes failed'; end if;
  if (select count(*) from jsonb_array_elements(s->'pay') e where e->>'member_id' like '%301a0%') <> 2 then raise exception 'case admin salaries failed'; end if;
  if (s->>'pay_edit')::bigint < 93051 then raise exception 'case admin newest edit failed: %', s->>'pay_edit'; end if;
  if pg_temp.ids(jsonb_path_query_array(s->'tasks_open', '$[*] ? (@.id >= 93021 && @.id <= 93023)'), 'id') <> '93021'
     or pg_temp.ids(jsonb_path_query_array(s->'tasks_done', '$[*] ? (@.id >= 93021 && @.id <= 93023)'), 'id') <> '93022' then
    raise exception 'case admin tasks (open · done since the bound) failed';
  end if;
  if not exists (select 1 from jsonb_array_elements(s->'extras') e where (e->>'id')::bigint = 93031)
     or exists (select 1 from jsonb_array_elements(s->'extras') e where e ? 'created_at') then raise exception 'case admin extras (no created_at) failed'; end if;
  if jsonb_typeof(s->'settings') <> 'object' or jsonb_typeof(s->'evals') <> 'array' or jsonb_typeof(s->'people') <> 'array' then raise exception 'case admin shapes failed'; end if;
end $$;

-- ================================================================ the manager (hr.view P): his own and the member he manages, no notes, no salaries
do $$ begin perform pg_temp.as_member('00000000-0000-4000-8000-000000301a02'); insert into hrs values ('mgr', pg_temp.screen()), ('mgr_page', pg_temp.page()); end $$;
reset role;
do $$ declare s jsonb := (select v from hrs where k = 'mgr'); p jsonb := (select v from hrs where k = 'mgr_page'); k text;
begin
  foreach k in array array['members', 'pay', 'att', 'team', 'carry', 'note_log', 'tasks_open'] loop
    if not pg_temp.same(s->k, p->k) then raise exception 'case manager part % = the page''s read failed', k; end if;
  end loop;
  if pg_temp.ids(jsonb_path_query_array(s->'att', '$[*] ? (@.id >= 93011 && @.id <= 93014)'), 'id') <> '93011,93014' then
    raise exception 'case manager attendance (mine and the member I manage) failed: %', pg_temp.ids(jsonb_path_query_array(s->'att', '$[*] ? (@.id >= 93011 && @.id <= 93014)'), 'id');
  end if;
  if jsonb_array_length(s->'notes') <> 0 then raise exception 'case manager notes (hr.edit N) failed'; end if;
  if exists (select 1 from jsonb_array_elements(s->'pay') e where e->>'member_id' like '%301a0%') then raise exception 'case manager salaries failed'; end if;
  if (s->>'pay_edit')::bigint <> 0 then raise exception 'case manager newest edit (sensitive.salaries N) failed'; end if;
end $$;

-- ================================================================ the member (hr.view N): his own only — his salary, not the other's
do $$ begin perform pg_temp.as_member('00000000-0000-4000-8000-000000301a03'); insert into hrs values ('rep', pg_temp.screen()), ('rep_page', pg_temp.page()); end $$;
reset role;
do $$ declare s jsonb := (select v from hrs where k = 'rep'); p jsonb := (select v from hrs where k = 'rep_page'); k text;
begin
  foreach k in array array['members', 'pay', 'att', 'team', 'carry', 'note_log', 'tasks_open'] loop
    if not pg_temp.same(s->k, p->k) then raise exception 'case member part % = the page''s read failed', k; end if;
  end loop;
  if pg_temp.ids(jsonb_path_query_array(s->'att', '$[*] ? (@.id >= 93011 && @.id <= 93014)'), 'id') <> '93011' then raise exception 'case member attendance (mine) failed'; end if;
  if pg_temp.ids(jsonb_path_query_array(s->'pay', '$[*] ? (@.member_id like_regex "301a0")'), 'member_id') <> '00000000-0000-4000-8000-000000301a03' then
    raise exception 'case member salary (my own only) failed';
  end if;
  if jsonb_array_length(s->'notes') <> 0 then raise exception 'case member notes failed'; end if;
  if exists (select 1 from jsonb_array_elements(s->'members') e where e ? 'notes') then raise exception 'case the notes column stays closed failed'; end if;
end $$;

do $$ begin raise notice 'rls_hr_screen: ok'; end $$;
rollback;
