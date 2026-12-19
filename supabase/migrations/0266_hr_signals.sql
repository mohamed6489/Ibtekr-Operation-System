-- 0266_hr_signals — the usage plan, step 4, decision 17 (Safwat 19 Dec: «صلّح الموارد البشرية»;
-- docs/superpowers/plans/2026-12-14-usage-architecture.md).
--
-- The HR adapter read all of HR again every minute in every open tab (27 requests a minute — 38% of the pages' requests 6–19 Dec),
-- and that reload was what carried a change of most HR tables to the other members: only hr_attendance, hr_overtime, hr_requests,
-- hr_scores, hr_meetings, hr_payroll (0046), hr_notes_log (0089) and hr_payroll_edits (0196) said «changed» on the private topic
-- «hr» (hr_tasks says «tasks», 0048). The page now reads again only when something says so — so everything it reads says so:
--   1. every other hr_ table (the members' rows, the pay, the holidays, the leave types, the evaluations, the paid members, …);
--   2. the team's rows the HR lists are built from: profiles and roles (hr_team(), hr_task_people(), hr_can_see());
--   3. the settings row «hr» (hr_settings()) — that row alone, never another section;
-- and hr_notify() says it once a transaction (a payroll transfer writes a row per member).
--
-- A signal is `{ at }` on a private topic the active members already listen to: no row, no name, no number. Nothing here changes
-- a row or who may read it. Safe to run again.

-- once a transaction: the message is delivered after the commit, so the first statement's signal covers the rest
create or replace function public.hr_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null then return null; end if;
  if coalesce(current_setting('ib.hr_sent', true), '') = '1' then return null; end if;
  perform set_config('ib.hr_sent', '1', true);
  execute 'select realtime.send($1, $2, $3, $4)' using jsonb_build_object('at', now()), 'changed', 'hr', true;
  return null;
exception when others then return null; -- a signal never fails the write
end $$;
revoke execute on function public.hr_notify() from public, anon, authenticated;

-- 1. every hr_ table says «changed» (hr_tasks keeps its own event «tasks» — the tasks alone are read for it)
do $$
declare t text;
begin
  for t in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'hr\_%' and c.relname <> 'hr_tasks'
    order by c.relname
  loop
    if not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid
                   where g.tgrelid = format('public.%I', t)::regclass and not g.tgisinternal and p.proname = 'hr_notify') then
      execute format('create trigger %I after insert or update or delete on public.%I for each statement execute function public.hr_notify()', t || '_notify', t);
    end if;
  end loop;
end $$;

-- 2. the team's rows, and 3. the settings row «hr» alone (the other sections are written many times a day by the server and are
-- not HR's). Each is created when it is missing — nothing is dropped, so a second run changes nothing.
do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'profiles_hr_notify') then
    create trigger profiles_hr_notify after insert or update or delete on public.profiles for each statement execute function public.hr_notify();
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.roles'::regclass and tgname = 'roles_hr_notify') then
    create trigger roles_hr_notify after insert or update or delete on public.roles for each statement execute function public.hr_notify();
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.settings'::regclass and tgname = 'settings_hr_notify') then
    create trigger settings_hr_notify after insert or update on public.settings for each row when (new.section = 'hr') execute function public.hr_notify();
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.settings'::regclass and tgname = 'settings_hr_gone_notify') then
    create trigger settings_hr_gone_notify after delete on public.settings for each row when (old.section = 'hr') execute function public.hr_notify();
  end if;
end $$;
