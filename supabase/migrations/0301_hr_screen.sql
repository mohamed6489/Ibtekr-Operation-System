-- 0301 — the HR data in one request (usage plan step 4, decision 26 — docs/superpowers/plans/2026-12-14-usage-architecture.md).
--
-- IBHR.load() (app/js/adapter/hr.js) read the HR page — and the clock in the header, «ملفي» and the bell — in 28 requests: hr_team,
-- hr_members twice, hr_pay, hr_attendance, hr_overtime, hr_requests_v, the holidays / leave types / bonus rules / overtime periods /
-- KPIs / scores / extras / meetings / adjustments / payroll / documents, hr_settings, the internal notes, the tasks (open and done)
-- with their people, the paid rows, the overtime fixes, the evaluations, the note log and the newest payroll edit. Since decision 17
-- (19 Dec) it reads only for a cause — a «changed» signal, the line back, a new Cairo day, a copy 15 minutes old — but each read is
-- still 28 requests (≈ 1.5K a working day on 24 Dec).
--
-- hr_screen answers all of it in one json with the same columns and filters the adapter sends (the client gives the bounds it
-- computes from its Cairo «today», so the windows are the very same). Security invoker: every table's RLS and column grants apply as
-- the member (hr_members.notes stays closed; the salaries only for sensitive.salaries or my own row) and the security-definer RPCs it
-- calls decide for the member exactly as when the page called them. Nothing here grants anything new.
-- A part the page read «softly» (an empty list on an error — hr_pay, the extras, the adjustments, the payroll, the documents, the paid
-- rows, the overtime fixes, the carried leave, the note log, the newest edit, and the RPCs) is empty here on an error too; a part the
-- page needed (the rest) fails the call, and the page falls back to its separate reads — as it fails today.
-- Depends on 0046 (the HR tables and RPCs), 0048 (hr_tasks, hr_task_people), 0083 (hr_evaluations_list, hr_payroll_paid,
-- hr_ot_adjust, hr_members.leave_carry*), 0089 (hr_notes_log) and 0196 (hr_payroll_edits).

create or replace function public.hr_screen(p_since date, p_req_since timestamptz, p_score_since date, p_adj_since date, p_ev_from date, p_ev_to date, p_task_since timestamptz)
returns json
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  v_team json := '[]'; v_members json; v_pay json := '[]'; v_att json; v_ot json; v_req json; v_hol json; v_lt json; v_br json; v_otp json;
  v_kpis json; v_scores json; v_extras json := '[]'; v_meet json; v_adj json := '[]'; v_payroll json := '[]'; v_docs json := '[]';
  v_settings json := '{}'; v_notes json := '[]'; v_open json; v_done json; v_people json := '[]'; v_paid json := '[]'; v_otadj json := '[]';
  v_evals json := '[]'; v_carry json := '[]'; v_notelog json := '[]'; v_edit bigint := 0;
begin
  -- the parts the page needs (an error here fails the call — the page then reads them one by one, as before)
  select coalesce(json_agg(x), '[]') into v_members from (select m.member_id, m.shift_start, m.shift_end, m.hire_date, m.leave_days from public.hr_members m) x;
  select coalesce(json_agg(x order by x.day desc), '[]') into v_att from (
    select a.id, a.member_id, a.day, a.in_at, a.out_at, a.remote, a.source, a.note, a.by_id, a.ot_from, a.ot_ticket, a.presence_due
      from public.hr_attendance a where a.day >= p_since order by a.day desc limit 5000) x;
  select coalesce(json_agg(x order by x.created_at desc), '[]') into v_ot from (
    select o.id, o.member_id, o.day, o.start_at, o.end_at, o.minutes, o.kind, o.note, o.status, o.paid_minutes, o.pay_month, o.decided_by, o.decided_at,
           o.reason, o.created_at, o.ticket_id
      from public.hr_overtime o where o.day >= p_since order by o.created_at desc limit 3000) x;
  select coalesce(json_agg(x order by x.created_at desc), '[]') into v_req from (
    select r.id, r.member_id, r.type, r.from_day, r.to_day, r.at_time, r.hours, r.amount, r.months, r.note, r.status, r.decided_by, r.decided_at, r.reason,
           r.created_by, r.created_at, r.doc_path, r.ticket_id
      from public.hr_requests_v r where r.created_at >= p_req_since order by r.created_at desc limit 3000) x;
  select coalesce(json_agg(x), '[]') into v_hol from (select h.id, h.name, h.day, h.days, h.kind, h.status from public.hr_holidays h) x;
  select coalesce(json_agg(x), '[]') into v_lt from (select l.name, l.days, l.paid, l.doc, l.carry, l.approval, l.deducts, l.unpaid, l.sort from public.hr_leave_types l) x;
  select coalesce(json_agg(x order by x.id), '[]') into v_br from (select b.id, b.name, b.cond, b.amount, b.active from public.hr_bonus_rules b) x;
  select coalesce(json_agg(x order by x.created_at desc), '[]') into v_otp from (select p.id, p.range_text, p.scope, p.counts, p.created_by, p.created_at from public.hr_ot_periods p) x;
  select coalesce(json_agg(x), '[]') into v_kpis from (select k.id, k.member_id, k.name, k.src, k.weight, k.target, k.inverse, k.sort, k.active from public.hr_kpis k) x;
  select coalesce(json_agg(x), '[]') into v_scores from (select s.member_id, s.month, s.score, s.actuals, s.note, s.rated_by, s.rated_at from public.hr_scores s where s.month >= p_score_since) x;
  select coalesce(json_agg(x order by x.created_at desc), '[]') into v_meet from (
    select g.id, g.member_id, g.reason, g.status, g.day, g.time_text, g.place, g.outcome, g.plan, g.goals, g.support, g.review_on, g.progress, g.notes, g.ref, g.created_at
      from public.hr_meetings g order by g.created_at desc limit 500) x;
  select coalesce(json_agg(x order by x.id), '[]') into v_open from (
    select t.id, t.member_id, t.title, t.status, t.day, t.reason, t.reviewer_id, t.until, t.review_note, t.done_at, t.created_by, t.created_at
      from public.hr_tasks t where t.status <> 'خلصت' order by t.id limit 3000) x;
  select coalesce(json_agg(x order by x.done_at desc), '[]') into v_done from (
    select t.id, t.member_id, t.title, t.status, t.day, t.reason, t.reviewer_id, t.until, t.review_note, t.done_at, t.created_by, t.created_at
      from public.hr_tasks t where t.status = 'خلصت' and t.done_at >= p_task_since order by t.done_at desc limit 2000) x;

  -- the parts the page read softly: empty on an error, the rest still comes
  begin select coalesce(json_agg(x), '[]') into v_team from public.hr_team() x; exception when others then v_team := '[]'; end;
  begin select coalesce(json_agg(x), '[]') into v_pay from (select p.member_id, p.salary, p.holdback, p.allowances from public.hr_pay p) x; exception when others then v_pay := '[]'; end;
  -- the newest first, as the page asked — the order's column is not one the page reads, so it is dropped from each row
  begin select coalesce(jsonb_agg(to_jsonb(x) - 'created_at' order by x.created_at desc), '[]')::json into v_extras from (
          select e.id, e.member_id, e.quarter, e.rule, e.amount, e.status, e.created_at from public.hr_extras e order by e.created_at desc limit 500) x;
  exception when others then v_extras := '[]'; end;
  begin select coalesce(json_agg(x), '[]') into v_adj from (
          select a.id, a.member_id, a.month, a.amount, a.label, a.note, a.kind, a.voided_at from public.hr_adjustments a where a.month >= p_adj_since) x;
  exception when others then v_adj := '[]'; end;
  begin select coalesce(json_agg(x order by x.month desc), '[]') into v_payroll from (
          select p.month, p.status, p.total, p.paid_account from public.hr_payroll p order by p.month desc limit 36) x;
  exception when others then v_payroll := '[]'; end;
  begin select coalesce(json_agg(x), '[]') into v_docs from (
          select d.id, d.member_id, d.kind, d.path, d.name, d.start_on, d.end_on, d.created_at from public.hr_documents d where d.voided_at is null) x;
  exception when others then v_docs := '[]'; end;
  begin v_settings := coalesce(public.hr_settings()::json, '{}'); exception when others then v_settings := '{}'; end;
  -- the internal notes: hr.edit F only (security review 5 Nov) — the RPC decides again, never my own
  if coalesce(public.has_perm('hr.edit'), 'N') = 'F' then
    begin select coalesce(json_agg(x), '[]') into v_notes from public.hr_member_notes() x; exception when others then v_notes := '[]'; end;
  end if;
  begin select coalesce(json_agg(x), '[]') into v_people from public.hr_task_people() x; exception when others then v_people := '[]'; end;
  begin select coalesce(json_agg(x), '[]') into v_paid from (
          select p.month, p.member_id, p.amount, p.account, p.early_reason, p.paid_at from public.hr_payroll_paid p where p.month >= p_adj_since) x;
  exception when others then v_paid := '[]'; end;
  begin select coalesce(json_agg(x order by x.at desc), '[]') into v_otadj from (
          select o.id, o.member_id, o.month, o.minutes, o.reason, o.by_id, o.at from public.hr_ot_adjust o where o.month >= p_adj_since) x;
  exception when others then v_otadj := '[]'; end;
  begin select coalesce(json_agg(x), '[]') into v_evals from public.hr_evaluations_list(p_ev_from, p_ev_to) x; exception when others then v_evals := '[]'; end;
  begin select coalesce(json_agg(x), '[]') into v_carry from (
          select m.member_id, m.leave_carry, m.leave_carry_year, m.leave_used_open, m.leave_used_open_year from public.hr_members m) x;
  exception when others then v_carry := '[]'; end;
  begin select coalesce(json_agg(x order by x.at desc), '[]') into v_notelog from (
          select n.id, n.member_id, n.kind, n.period, n.body, n.due_at, n.ticket_id, n.by_id, n.at from public.hr_notes_log n order by n.at desc limit 1000) x;
  exception when others then v_notelog := '[]'; end;
  begin select coalesce((select e.id from public.hr_payroll_edits e order by e.id desc limit 1), 0) into v_edit; exception when others then v_edit := 0; end;

  return json_build_object('team', v_team, 'members', v_members, 'pay', v_pay, 'att', v_att, 'ot', v_ot, 'req', v_req, 'hol', v_hol, 'lt', v_lt,
    'br', v_br, 'otp', v_otp, 'kpis', v_kpis, 'scores', v_scores, 'extras', v_extras, 'meet', v_meet, 'adj', v_adj, 'payroll', v_payroll,
    'docs', v_docs, 'settings', v_settings, 'notes', v_notes, 'tasks_open', v_open, 'tasks_done', v_done, 'people', v_people, 'paid', v_paid,
    'ot_adjust', v_otadj, 'evals', v_evals, 'carry', v_carry, 'note_log', v_notelog, 'pay_edit', v_edit);
end;
$$;

comment on function public.hr_screen(date, timestamptz, date, date, date, date, timestamptz) is
  'The HR data in one request (0301 — usage plan decision 26): every part IBHR.load() read, with the same columns and the bounds the page computes. Security invoker: the member''s own RLS, column grants and RPC checks; the soft parts are empty on an error.';

revoke execute on function public.hr_screen(date, timestamptz, date, date, date, date, timestamptz) from public, anon;
grant execute on function public.hr_screen(date, timestamptz, date, date, date, date, timestamptz) to authenticated, service_role;
