-- 0196 — Safwat 1 Dec [comment 1] (docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 6): «تعديل الأرقام» in the salaries table.
--
-- A member's row of a month has six numbers the admin may set by hand: «المرتب» (what is paid of the salary — the salary less the
-- bonus held back), «البونص», «الأوفر تايم», «الإضافات», «الخصومات» and «السلف». A number set by hand is the cell's value for that
-- month (hr_payroll_edits — the latest row of a field wins; a «reset» row gives the cell back to the computation), and the net is
-- the cells' own arithmetic:
--     net = المرتب + الأوفر تايم + الإضافات − الخصومات − السلف (+ البونص in the quarter's last month only)
-- «عام للموظف» (general) writes the member's own file too (hr_pay) — for the numbers that have a field there: the salary and the
-- fixed allowances (the month then follows the file); the others are the month's alone.
-- The bonus: a month that is not a payout month shows that month's own bonus (its evaluation's % of the holdback, or the number
-- set by hand) — it is not in the net; the quarter's last month (March · June · September · December — the rule the code already
-- had: month % 3 = 0) pays the three months' sum, or the number set by hand for that row.
-- A salary already transferred (hr_payroll_paid, or a paid sheet) is never edited: the RPC refuses it and so does the table's own
-- trigger. Every edit is logged with the old and the new value and who made it (activity_log «hr.payroll.edit», entity «hr_pay» —
-- read by sensitive.salaries only: the rows carry amounts). Only sensitive.salaries (hr_salaries) may edit. Re-runnable.

-- ---------------------------------------------------------------- the edits
create table if not exists public.hr_payroll_edits (
  id bigserial primary key,
  month date not null,
  member_id uuid not null references public.profiles(id) on delete cascade,
  field text not null,
  value numeric(12,2) not null default 0,
  old_value numeric(12,2),
  scope text not null default 'month',
  created_by uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  constraint hr_payroll_edits_field_check check (field in ('salary', 'bonus', 'overtime', 'extras', 'deductions', 'advance')),
  constraint hr_payroll_edits_scope_check check (scope in ('month', 'general', 'reset')),
  constraint hr_payroll_edits_value_check check (value >= 0 and value <= 10000000),
  constraint hr_payroll_edits_month_check check (month = date_trunc('month', month)::date)
);
create index if not exists hr_payroll_edits_cell_idx on public.hr_payroll_edits (month, member_id, field, id desc);

alter table public.hr_payroll_edits enable row level security;
drop policy if exists hr_payroll_edits_select on public.hr_payroll_edits;
create policy hr_payroll_edits_select on public.hr_payroll_edits for select to authenticated using ((select public.hr_salaries()));
revoke all on public.hr_payroll_edits from anon, authenticated;
grant select on public.hr_payroll_edits to authenticated;
grant all on public.hr_payroll_edits to service_role;
grant usage, select on sequence public.hr_payroll_edits_id_seq to service_role;

-- a salary already transferred is never edited — whoever writes (the rule lives here too, not in the page alone); an approved sheet
-- holds its lines' snapshot, so nothing goes on it either (as hr_adjustments_guard — 0110)
create or replace function public.hr_payroll_edits_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- an edit is a new row and is never rewritten; the one change that passes is its author leaving the team (team_wipe empties the
  -- column — the number set by hand stays, and who set it is in the activity log)
  if tg_op <> 'INSERT' then
    if new.created_by is not null or (to_jsonb(new) - 'created_by') is distinct from (to_jsonb(old) - 'created_by') then raise exception 'not allowed' using errcode = '42501'; end if;
    return new;
  end if;
  new.month := date_trunc('month', new.month)::date;
  if exists (select 1 from public.hr_payroll_paid x where x.month = new.month and x.member_id = new.member_id)
     or exists (select 1 from public.hr_payroll p where p.month = new.month and p.status = 'مدفوع') then
    raise exception 'member paid' using errcode = '22023';
  end if;
  if exists (select 1 from public.hr_payroll p where p.month = new.month and p.status = 'معتمد') then
    raise exception 'sheet locked' using errcode = '22023';
  end if;
  new.created_by := auth.uid(); new.created_at := now();
  return new;
end $$;
revoke execute on function public.hr_payroll_edits_guard() from public, anon, authenticated;
drop trigger if exists hr_payroll_edits_guard on public.hr_payroll_edits;
create trigger hr_payroll_edits_guard before insert or update on public.hr_payroll_edits for each row execute function public.hr_payroll_edits_guard();
do $$
begin
  if to_regprocedure('public.hr_notify()') is not null then
    drop trigger if exists hr_payroll_edits_notify on public.hr_payroll_edits;
    create trigger hr_payroll_edits_notify after insert or update or delete on public.hr_payroll_edits for each statement execute function public.hr_notify();
  end if;
end $$;

-- the number set by hand for a cell (null = the computation's): the latest row of the field, when it is a month's own
create or replace function public.hr_payroll_edit_of(p_member uuid, p_month date, p_field text) returns numeric
language sql stable security definer set search_path = public as $$
  select case when e.scope = 'month' then e.value end
    from public.hr_payroll_edits e
   where e.member_id = p_member and e.month = date_trunc('month', p_month)::date and e.field = p_field
   order by e.id desc limit 1
$$;
revoke execute on function public.hr_payroll_edit_of(uuid, date, text) from public, anon, authenticated;
grant execute on function public.hr_payroll_edit_of(uuid, date, text) to service_role;

-- a month's own bonus for a member: the number set by hand, else its evaluation's % of the holdback (0155's rule), else 0
create or replace function public.hr_month_bonus(p_member uuid, p_month date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(public.hr_payroll_edit_of(p_member, p_month, 'bonus'), (
    select round(pay.holdback * coalesce(public.hr_eval_pct(
             public.hr_eval_score(public.hr_eval_scores_of(e.scores, e.performance, e.communication), public.hr_att_score(p_member, e.month), coalesce(e.rules, public.hr_eval_rules_of(p_member))),
             coalesce(e.rules, public.hr_eval_rules_of(p_member))), 0) / 100, 2)
      from public.hr_evaluations e join public.hr_pay pay on pay.member_id = e.member_id
     where e.member_id = p_member and e.month = date_trunc('month', p_month)::date), 0)
$$;
revoke execute on function public.hr_month_bonus(uuid, date) from public, anon, authenticated;
grant execute on function public.hr_month_bonus(uuid, date) to service_role;

-- what the salaries table shows beside the month's lines, one row per member on it:
--   bonus     — the month's own bonus (a month that is not a payout month shows it in «البونص»: it is paid with the quarter's last
--               month, never in this month's net)
--   bonus_by  — 'hand' (set by hand) | 'eval' (the month's evaluation) | 'none' (not evaluated yet)
--   edited    — the cells set by hand for this month (salary · bonus · overtime · extras · deductions · advance)
create or replace function public.hr_payroll_marks(p_month date) returns table (member_id uuid, bonus numeric, bonus_by text, edited text[])
language plpgsql stable security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date;
begin
  if not (public.hr_salaries() or auth.uid() is null) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select p.id, public.hr_month_bonus(p.id, m0),
    case when public.hr_payroll_edit_of(p.id, m0, 'bonus') is not null then 'hand'
         when exists (select 1 from public.hr_evaluations e where e.member_id = p.id and e.month = m0) then 'eval' else 'none' end,
    array(select f.k from unnest(array['salary', 'bonus', 'overtime', 'extras', 'deductions', 'advance']) f(k)
          where public.hr_payroll_edit_of(p.id, m0, f.k) is not null)
  from public.profiles p join public.hr_pay pay on pay.member_id = p.id where p.status = 'active' and pay.salary > 0;
end $$;
revoke execute on function public.hr_payroll_marks(date) from public, anon;
grant execute on function public.hr_payroll_marks(date) to authenticated, service_role;
drop function if exists public.hr_payroll_bonus(date);

-- ---------------------------------------------------------------- the month's lines, with the numbers set by hand
-- 0155's computation, then each cell that was set by hand takes its number, and the net is the cells' own sum
create or replace function public.hr_payroll_calc(p_month date)
returns table (member_id uuid, name text, salary numeric, holdback numeric, paid numeric, ot_minutes int, ot_pay numeric, rest_days int,
  rest_pay numeric, unpaid_days numeric, unpaid_cut numeric, allowances numeric, deductions numeric, advance numeric, quarter_bonus numeric,
  net numeric, missing_scores int, leave_days_paid numeric, leave_pay numeric)
language plpgsql stable security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month')::date;
  q0 date := date_trunc('quarter', p_month)::date; q_end boolean := extract(month from p_month)::int % 3 = 0;
  q_ref text := to_char(date_trunc('quarter', p_month), 'YYYY') || '-Q' || extract(quarter from p_month)::int;
  v_dec boolean := extract(month from p_month)::int = 12 and public.hr_setting('leaveYearEnd', 'pay') = 'pay';
  v_year int := extract(year from p_month)::int;
  v_div numeric := public.hr_day_divisor(); -- 0087: the day rate = the salary ÷ it (24 by default)
begin
  -- the cron / service_role carry no member (anon has no execute)
  if not (public.hr_salaries() or auth.uid() is null) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  with mem as (
    select p.id, p.name, pay.salary s, pay.holdback hb, pay.allowances al
    from public.profiles p join public.hr_pay pay on pay.member_id = p.id
    where p.status = 'active' and pay.salary > 0
  ), ot as (
    select o.member_id mid, sum(o.paid_minutes)::int mins from public.hr_overtime o
    where o.kind = 'hours' and o.status = 'اتضاف' and o.pay_month = m0 group by o.member_id
  ), ota as (
    select a.member_id mid, sum(a.minutes)::int mins from public.hr_ot_adjust a where a.month = m0 group by a.member_id
  ), rest as (
    select o.member_id mid, count(*)::int n from public.hr_overtime o
    where o.kind = 'rest_day' and o.status = 'اتضاف' and o.pay_month = m0 group by o.member_id
  ), unpaid as (
    select r.member_id mid, count(*)::numeric n
    from public.hr_requests r join public.hr_leave_types t on t.name = r.type and t.unpaid
    cross join lateral generate_series(greatest(r.from_day, m0), least(r.to_day, m1 - 1), interval '1 day') g(d)
    where r.status = 'موافق' and public.hr_member_workday(r.member_id, g.d::date) and g.d::date not in (select public.hr_holiday_days())
    group by r.member_id
  ), adj as (
    select j.member_id mid, sum(greatest(j.amount, 0)) plus, sum(greatest(-j.amount, 0)) minus
    from public.hr_adjustments j where j.month = m0 and j.voided_at is null group by j.member_id
  ), adv as (
    -- decision 4: an advance with its month (pay_from) comes off it whole; the old ones by installments from the month after the decision
    select r.member_id mid, sum(case when r.pay_from is not null then case when r.pay_from = m0 then r.amount else 0 end
      when m0 >= (date_trunc('month', r.decided_at at time zone 'Africa/Cairo') + interval '1 month')::date
       and m0 < (date_trunc('month', r.decided_at at time zone 'Africa/Cairo') + make_interval(months => 1 + r.months))::date then round(r.amount / r.months, 2) else 0 end) per
    from public.hr_requests r
    where r.type = 'سُلفة' and r.status = 'موافق' and r.decided_at is not null
    group by r.member_id
  ), ev as (
    -- 0155: the quarter's months, each evaluation's weighted result × the point = the % of that month's holdback (its own rules, or
    -- the member's current ones for an evaluation made before 0155); 0196: a month's bonus set by hand takes that month's place
    -- (the payout month's own number is the whole payout — below)
    select m.id mid, count(e.member_id)::int + count(*) filter (where e.member_id is null and ob.v is not null)::int n,
      sum(case when ob.v is not null then ob.v when e.member_id is null then 0 else round(m.hb * coalesce(public.hr_eval_pct(
        public.hr_eval_score(public.hr_eval_scores_of(e.scores, e.performance, e.communication), public.hr_att_score(m.id, g.mm::date), coalesce(e.rules, cr.r)),
        coalesce(e.rules, cr.r)), 0) / 100, 2) end) earned
    from mem m cross join lateral (select public.hr_eval_rules_of(m.id) r) cr
    cross join lateral generate_series(q0, (q0 + interval '2 months')::date, interval '1 month') g(mm)
    left join public.hr_evaluations e on e.member_id = m.id and e.month = g.mm::date
    left join lateral (select case when g.mm::date < (q0 + interval '2 months')::date then public.hr_payroll_edit_of(m.id, g.mm::date, 'bonus') end v) ob on true
    group by m.id
  ), ex as (
    select e.member_id mid, sum(e.amount) amt from public.hr_extras e where e.quarter = q_ref and e.status = 'معتمدة' group by e.member_id
  ), ov as (
    -- 0196: the cells set by hand for this month
    select m.id mid, public.hr_payroll_edit_of(m.id, m0, 'salary') sal, public.hr_payroll_edit_of(m.id, m0, 'bonus') bon, public.hr_payroll_edit_of(m.id, m0, 'overtime') ovt,
      public.hr_payroll_edit_of(m.id, m0, 'extras') ext, public.hr_payroll_edit_of(m.id, m0, 'deductions') ded, public.hr_payroll_edit_of(m.id, m0, 'advance') adv
    from mem m
  ), base as (
    select m.id, m.name, m.s, m.hb, round(m.s - m.hb, 2) as paid0,
      greatest(0, coalesce(ot.mins, 0) + coalesce(ota.mins, 0)) as otm,
      round(m.s / v_div / (public.hr_day_minutes(m.id) / 60.0) * greatest(0, coalesce(ot.mins, 0) + coalesce(ota.mins, 0)) / 60, 2) as otp,
      coalesce(rest.n, 0) as rd, round(m.s / v_div * 2 * coalesce(rest.n, 0), 2) as rp,
      coalesce(unpaid.n, 0) as ud, round(m.s / v_div * coalesce(unpaid.n, 0), 2) as uc,
      round(m.al + coalesce(adj.plus, 0), 2) as al2, round(coalesce(adj.minus, 0), 2) as ded, round(coalesce(adv.per, 0), 2) as adv2,
      case when q_end then round(coalesce(ev.earned, 0) + coalesce(ex.amt, 0), 2) else 0 end as qb,
      case when q_end then 3 - coalesce(ev.n, 0) else 0 end as miss,
      case when v_dec then public.hr_leave_left(m.id, v_year) else 0 end as ld
    from mem m
    left join ot on ot.mid = m.id left join ota on ota.mid = m.id left join rest on rest.mid = m.id left join unpaid on unpaid.mid = m.id
    left join adj on adj.mid = m.id left join adv on adv.mid = m.id left join ev on ev.mid = m.id left join ex on ex.mid = m.id
  ), cell as (
    -- each cell: the number set by hand, else the computation's. «الأوفر تايم» = ot_pay + rest_pay, «الإضافات» = allowances +
    -- leave_pay, «الخصومات» = deductions + unpaid_cut — a hand-set total keeps the computed part it covers and puts the rest on
    -- the first column (the payslip's lines still add up to the cell)
    select b.*, round(b.s / v_div * b.ld, 2) as lp0, o.sal, o.bon, o.ovt, o.ext, o.ded as oded, o.adv as oadv
    from base b join ov o on o.mid = b.id
  ), fin as (
    select c.id, c.name, c.hb, c.otm, c.rd, c.ud, c.miss, c.ld,
      coalesce(c.sal, c.paid0) as paid,
      case when c.sal is not null then c.sal + c.hb else c.s end as s2,
      case when c.ovt is not null then c.ovt else c.otp end as otp, case when c.ovt is not null then 0::numeric else c.rp end as rp,
      case when c.ext is not null then least(c.lp0, c.ext) else c.lp0 end as lp,
      case when c.ext is not null then greatest(0, c.ext - least(c.lp0, c.ext)) else c.al2 end as al,
      case when c.oded is not null then least(c.uc, c.oded) else c.uc end as uc,
      case when c.oded is not null then greatest(0, c.oded - least(c.uc, c.oded)) else c.ded end as ded,
      coalesce(c.oadv, c.adv2) as adv,
      case when q_end then coalesce(c.bon, c.qb) else 0::numeric end as qb
    from cell c
  )
  select f.id, f.name, f.s2, f.hb, f.paid, f.otm, f.otp, f.rd, f.rp, f.ud, f.uc, f.al, f.ded, f.adv, f.qb,
    round(f.paid + f.otp + f.rp + f.al - f.ded - f.adv - f.uc + f.qb + f.lp, 2), f.miss, f.ld, f.lp
  from fin f order by f.name;
end $$;
revoke execute on function public.hr_payroll_calc(date) from public, anon;
grant execute on function public.hr_payroll_calc(date) to authenticated, service_role;

-- ---------------------------------------------------------------- «تعديل الأرقام»
-- p_values = { salary?, bonus?, overtime?, extras?, deductions?, advance? } — a number, or null to give the cell back to the
-- computation. p_scope: 'month' (this month alone) | 'general' (the member's file too — for the numbers that have a field there:
-- the salary and the fixed allowances; the others stay the month's alone). Returns the cells that changed:
-- [{ field, old, new, scope }]. Refused once the member's salary of the month went out ('member paid') or its sheet is approved.
create or replace function public.hr_payroll_edit(p_month date, p_member uuid, p_values jsonb, p_scope text default 'month') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  m0 date := date_trunc('month', p_month)::date;
  c record; c1 record; v_pay public.hr_pay%rowtype; k text; v jsonb; v_new numeric; v_old numeric; v_cur numeric; v_part numeric; v_fixed numeric; v_one text;
  v_out jsonb := '[]'::jsonb; v_txt text := ''; v_olds jsonb := '{}'::jsonb; v_news jsonb := '{}'::jsonb; v_scope text := coalesce(p_scope, 'month');
  v_names jsonb := '{"salary":"المرتب","bonus":"البونص","overtime":"الأوفر تايم","extras":"الإضافات","deductions":"الخصومات","advance":"السلف"}'::jsonb;
  q_end boolean;
begin
  if not public.hr_salaries() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_month is null or p_member is null or p_values is null or jsonb_typeof(p_values) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  if v_scope not in ('month', 'general') then raise exception 'invalid: scope' using errcode = '22023'; end if;
  q_end := extract(month from m0)::int % 3 = 0;
  -- a salary already transferred: no edit at all
  if exists (select 1 from public.hr_payroll_paid x where x.month = m0 and x.member_id = p_member)
     or exists (select 1 from public.hr_payroll p where p.month = m0 and p.status = 'مدفوع') then
    raise exception 'member paid' using errcode = '22023';
  end if;
  if exists (select 1 from public.hr_payroll p where p.month = m0 and p.status = 'معتمد') then raise exception 'sheet locked' using errcode = '22023'; end if;
  select * into v_pay from public.hr_pay where member_id = p_member for update;
  select * into c from public.hr_payroll_calc(m0) x where x.member_id = p_member;
  if not found or v_pay.member_id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  for k, v in select e.key, e.value from jsonb_each(p_values) e order by e.key loop
    if not (v_names ? k) then raise exception 'invalid: field %', k using errcode = '22023'; end if;
    v_cur := case k when 'salary' then c.paid when 'bonus' then case when q_end then c.quarter_bonus else public.hr_month_bonus(p_member, m0) end
      when 'overtime' then c.ot_pay + c.rest_pay when 'extras' then c.allowances + c.leave_pay when 'deductions' then c.deductions + c.unpaid_cut else c.advance end;
    if jsonb_typeof(v) = 'null' then
      -- the cell back to the computation: only a cell that is set by hand now
      continue when public.hr_payroll_edit_of(p_member, m0, k) is null;
      insert into public.hr_payroll_edits (month, member_id, field, value, old_value, scope) values (m0, p_member, k, 0, v_cur, 'reset');
      v_out := v_out || jsonb_build_object('field', k, 'old', v_cur, 'new', null, 'scope', 'reset');
      v_txt := v_txt || ' · ' || (v_names ->> k) || ': ' || trim(to_char(v_cur, 'FM999999990.00')) || ' ← المحسوب';
      v_olds := v_olds || jsonb_build_object(k, v_cur); v_news := v_news || jsonb_build_object(k, null);
      continue;
    end if;
    if jsonb_typeof(v) <> 'number' then raise exception 'invalid: %', k using errcode = '22023'; end if;
    v_new := round((v #>> '{}')::numeric, 2);
    if v_new < 0 or v_new > 10000000 then raise exception 'invalid: %', k using errcode = '22023'; end if;
    continue when v_new = v_cur; -- nothing changed in this cell
    v_old := v_cur;
    -- «عام»: only the numbers that have a field in the member's file; the others are the month's
    v_one := case when v_scope = 'general' and k in ('salary', 'extras') then 'general' else 'month' end;
    if v_one = 'general' and k = 'salary' then
      -- the cell is what is paid of the salary: the file's salary = it + the bonus held back
      if v_new + v_pay.holdback > 10000000 then raise exception 'invalid: salary' using errcode = '22023'; end if;
      insert into public.hr_payroll_edits (month, member_id, field, value, old_value, scope) values (m0, p_member, k, v_new, v_old, 'general');
      update public.hr_pay set salary = v_new + v_pay.holdback, updated_by = auth.uid(), updated_at = now() where member_id = p_member;
      v_pay.salary := v_new + v_pay.holdback;
    elsif v_one = 'general' then
      -- the cell = the fixed allowances + the month's own additions (a bonus line, the leave balance in December): the file takes
      -- what is left of the number after them. The general row is the field's latest, so the month is back on its computation —
      -- read again, it says what the month's own additions are
      insert into public.hr_payroll_edits (month, member_id, field, value, old_value, scope) values (m0, p_member, k, v_new, v_old, 'general');
      select * into c1 from public.hr_payroll_calc(m0) x where x.member_id = p_member;
      v_part := greatest(0, (c1.allowances + c1.leave_pay) - v_pay.allowances);
      v_fixed := greatest(0, v_new - v_part);
      update public.hr_pay set allowances = v_fixed, updated_by = auth.uid(), updated_at = now() where member_id = p_member;
      v_pay.allowances := v_fixed;
      -- the month's own additions are more than the number asked for: this month's cell is set to it as well
      if v_fixed + v_part <> v_new then
        insert into public.hr_payroll_edits (month, member_id, field, value, old_value, scope) values (m0, p_member, k, v_new, v_old, 'month');
      end if;
    else
      insert into public.hr_payroll_edits (month, member_id, field, value, old_value, scope) values (m0, p_member, k, v_new, v_old, 'month');
    end if;
    v_out := v_out || jsonb_build_object('field', k, 'old', v_old, 'new', v_new, 'scope', v_one);
    v_txt := v_txt || ' · ' || (v_names ->> k) || case when v_one = 'general' then ' (عام)' else '' end || ': '
      || trim(to_char(v_old, 'FM999999990.00')) || ' ← ' || trim(to_char(v_new, 'FM999999990.00'));
    v_olds := v_olds || jsonb_build_object(k, v_old); v_news := v_news || jsonb_build_object(k, v_new);
  end loop;
  if jsonb_array_length(v_out) > 0 then
    -- who · when (the log's own columns) · the month · each number's old and new value (old_value keeps the numbers as data)
    insert into public.activity_log (actor, action, entity, entity_id, old_value, new_value)
      values (auth.uid(), 'hr.payroll.edit', 'hr_pay', p_member::text, jsonb_build_object('month', to_char(m0, 'YYYY-MM'), 'old', v_olds, 'new', v_news),
        to_jsonb(to_char(m0, 'YYYY-MM') || v_txt));
  end if;
  return v_out;
end $$;
revoke execute on function public.hr_payroll_edit(date, uuid, jsonb, text) from public, anon;
grant execute on function public.hr_payroll_edit(date, uuid, jsonb, text) to authenticated, service_role;

-- the log's rows of these edits carry amounts (Safwat: «كل تعديل يتسجل بالقيمة القديمة والجديدة واسم اللي عدّل»): their actor's and
-- sensitive.salaries' only — the other HR rows as 0046 left them
alter policy activity_log_select on public.activity_log
  using ((actor = (select auth.uid())
          and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'))
         or ((select public.has_perm('settings.view')) <> 'N'
             and (entity is distinct from 'hr' or (select public.has_perm('hr.view')) = 'F')
             and (entity is distinct from 'hr_pay' or (select public.has_perm('sensitive.salaries')) = 'F')));
-- … and only hr_payroll_edit writes them (security definer — the owner's insert is not under RLS): a member's own row with that
-- action is refused, as 0014 / 0178 did for vendor.sync / vendor.label — the log of the salaries' edits cannot be forged
alter policy activity_log_insert on public.activity_log
  with check (exists (select 1 from public.profiles p
                      where p.id = (select auth.uid()) and p.status = 'active')
              and action not like 'vendor.sync%'
              and action not like 'vendor.label%'
              and action not like 'hr.payroll.edit%');

-- «امسح كل حاجة» / the HR section's wipe takes the edits with the payroll (0117's map — the list of 0192 and this table)
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'), ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'), ('accounts', 'acc_bad_debts'),
    ('inventory', 'inv_lots'), ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'), ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'),
    ('cs', 'cs_customers'), ('cs', 'cs_contacts'), ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'), ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'), ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'),
    ('tickets', 'tickets'), ('tickets', 'ticket_events'),
    ('marketing', 'mkt_campaigns'), ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'), ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'), ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'), ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'),
    ('hr', 'hr_attendance'), ('hr', 'hr_overtime'), ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'), ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'), ('hr', 'hr_ot_adjust'), ('hr', 'hr_payroll_edits'), ('hr', 'hr_tasks'),
    ('logs', 'activity_log'), ('logs', 'alerts'), ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'), ('logs', 'login_failures'),
    ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state')
  ) v(section, tbl)
$$;
