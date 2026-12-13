-- Tests for 0250_acc_recovered (docs/superpowers/plans/2026-12-12-recoverable.md decision 6 — Safwat 13 Dec: «مصاريف مستردة»).
-- Depends on 0001 … 0250. One transaction, rolled back; NOTICE 'rls_acc_recovered: ok' only if every case passed.
-- Live-safe: made-up rows; every check is scoped to them.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000250a1', 'rec-one.dev@ibtekr.local', '01000002501');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000250a1', 'عضو الحسابات', 'rec-one.dev@ibtekr.local', '01000002501', 'accounts', 'active',
   '{"accounts.view":"F","accounts.add":"F","accounts.approve":"F"}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

-- the old sheet rows the migration marks (made-up copies: 19 Nov, «عربون …» / «مواصلات …») and two it must leave
insert into public.acc_expenses (on_date, direction, category, amount, details, note, created_at, dup_ok) values
  ('2026-10-01', 'withdraw', 'المصروفات', 2501, 'عربون — مبتكر 0250', 'rec-test', timestamptz '2026-11-19 10:00:00+02', true),
  ('2026-10-02', 'withdraw', 'المصروفات', 2502, 'مواصلات أوبر — مبتكر 0250', 'rec-test', timestamptz '2026-11-19 10:00:00+02', true),
  ('2026-10-03', 'withdraw', 'المصروفات', 2503, 'ورق طباعة 0250', 'rec-test', timestamptz '2026-11-19 10:00:00+02', true),
  ('2026-12-01', 'withdraw', 'المصروفات', 2504, 'عربون — مبتكر 0250 جديد', 'rec-test', timestamptz '2026-12-01 10:00:00+02', true);
update public.acc_expenses
   set recovered_at = now()
 where recovered_at is null and voided_at is null and direction = 'withdraw' and category = 'المصروفات'
   and created_at < timestamptz '2026-11-20 00:00:00+02'
   and (btrim(details) like 'عربون%' or btrim(details) like 'مواصلات%') and note = 'rec-test';

do $$
begin
  if (select count(*) from public.acc_expenses where note = 'rec-test' and recovered_at is not null) <> 2 then raise exception 'the sheet''s deposit and transport rows were not both marked'; end if;
  if exists (select 1 from public.acc_expenses where note = 'rec-test' and amount in (2503, 2504) and recovered_at is not null) then raise exception 'a normal expense or a later deposit was marked'; end if;
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000250a1');

do $$
declare n int;
begin
  -- the member reads the column
  perform recovered_at from public.acc_expenses where note = 'rec-test';
  -- a member never sets it on a new row …
  begin
    insert into public.acc_expenses (on_date, direction, category, amount, details, recovered_at, dup_ok) values ('2026-12-10', 'withdraw', 'المصروفات', 2505, 'rec 0250', now(), true);
    raise exception 'a member inserted a recovered expense';
  exception when insufficient_privilege then null; end;
  -- … nor on an old one
  begin
    update public.acc_expenses set recovered_at = now() where note = 'rec-test' and amount = 2503;
    raise exception 'a member marked an expense recovered';
  exception when insufficient_privilege then null; end;
  -- a recovered row is final for a member: no edit, no void
  begin
    update public.acc_expenses set amount = 1 where note = 'rec-test' and amount = 2501;
    raise exception 'a member edited a recovered expense';
  exception when insufficient_privilege then null; end;
  begin
    update public.acc_expenses set voided_at = now() where note = 'rec-test' and amount = 2502;
    raise exception 'a member voided a recovered expense';
  exception when insufficient_privilege then null; end;
  -- a normal expense stays the member's to edit
  update public.acc_expenses set details = 'ورق طباعة 0250 — اتعدل' where note = 'rec-test' and amount = 2503;
  get diagnostics n = row_count; if n <> 1 then raise exception 'a normal expense could not be edited'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_acc_recovered: ok'; end $$;
rollback;
