-- Tests for 0266_hr_signals (the usage plan, step 4, decision 17 — Safwat 19 Dec: «صلّح الموارد البشرية»): the HR page reads again only
-- when something says «changed» on the private topic «hr», so everything it reads has to say so. Depends on 0001 … 0266. One
-- transaction, rolled back; NOTICE 'rls_hr_signals: ok' only if every case passed. Live-safe: made-up rows, and a signal sent by a
-- transaction that never commits is never heard.

begin;

-- A plain local database has no Realtime: a stand-in that keeps what was sent, in the hosted project's shape (rls_live_sync's).
do $$
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null then
    create schema if not exists realtime;
    create table if not exists realtime.messages (topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now());
    create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as
      $f$ insert into realtime.messages (topic, extension, payload, event, private) values ($3, 'broadcast', $1, $2, $4) $f$;
    perform set_config('test.hr_stub', '1', true);
  end if;
end $$;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000266a1', 'hrsig-adm.dev@ibtekr.local', '01000002661');
insert into public.profiles (id, name, email, phone, role_id, status) values ('00000000-0000-4000-8000-0000000266a1', 'أدمن الإشارة', 'hrsig-adm.dev@ibtekr.local', '01000002661', 'admin', 'active');

-- what went on «hr» since the last look, as the events' names — and a fresh transaction's memory (the cases share one transaction)
create or replace function pg_temp.said() returns text language plpgsql as $$
declare r text;
begin
  select coalesce(string_agg(m.event, ',' order by m.event), '') into r from realtime.messages m where m.topic = 'hr';
  delete from realtime.messages where topic = 'hr';
  perform set_config('ib.hr_sent', '', true);
  return r;
end $$;

do $$
declare s text; n int; missing text;
begin
  perform pg_temp.said(); -- the seed's own signal (a profile was added)

  -- 1) every hr_ table says so — the one rule a new HR table has to keep: a statement trigger on insert, update and delete
  select string_agg(c.relname, ', ' order by c.relname) into missing
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'hr\_%'
    and not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid
                    where g.tgrelid = c.oid and not g.tgisinternal and (g.tgtype & 1) = 0 and (g.tgtype & 28) = 28
                      and p.proname = case when c.relname = 'hr_tasks' then 'hr_tasks_notify' else 'hr_notify' end);
  if missing is not null then raise exception 'HR tables without their signal (add «<table>_notify» in a migration): %', missing; end if;
  select count(*) into n from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'hr\_%';
  if n < 20 then raise exception 'case 1 looked at % hr tables only', n; end if;

  -- 2) a table that said nothing before 0266: one «changed», private, and nothing of the row on it
  insert into public.hr_holidays (name, day, days, kind, status) values ('عطلة الإشارة', '2031-01-05', 1, 'رسمية', 'متوقع');
  select count(*) into n from realtime.messages where topic = 'hr' and (event <> 'changed' or not private or extension <> 'broadcast' or (payload - 'at' - 'id') <> '{}'::jsonb);
  if n <> 0 then raise exception 'an HR signal carries more than its time, or is not a private «changed»'; end if;
  s := pg_temp.said();
  if s <> 'changed' then raise exception 'a holiday: %', s; end if;

  -- 3) once a transaction, however many statements and tables; the next transaction says it again
  update public.hr_holidays set status = 'مؤكد' where name = 'عطلة الإشارة';
  insert into public.hr_leave_types (name) values ('إجازة الإشارة');
  delete from public.hr_leave_types where name = 'إجازة الإشارة';
  select count(*) into n from realtime.messages where topic = 'hr';
  if n <> 1 then raise exception 'one signal a transaction, got %', n; end if;
  s := pg_temp.said();
  delete from public.hr_holidays where name = 'عطلة الإشارة';
  s := pg_temp.said();
  if s <> 'changed' then raise exception 'the next transaction: %', s; end if;

  -- 4) the team's rows: a member's row and a role
  update public.profiles set title = 'مسمى الإشارة' where id = '00000000-0000-4000-8000-0000000266a1';
  s := pg_temp.said();
  if s <> 'changed' then raise exception 'a profile: %', s; end if;
  insert into public.roles (id, name, permissions) values ('hr_sig_0266', 'دور الإشارة', '{}'::jsonb);
  s := pg_temp.said();
  if s <> 'changed' then raise exception 'a role: %', s; end if;

  -- 5) the settings: the row «hr» alone — another section says nothing here
  insert into public.settings (section, data) values ('hr_sig_0266', '{}'::jsonb);
  update public.settings set data = '{"a":1}'::jsonb where section = 'hr_sig_0266';
  delete from public.settings where section = 'hr_sig_0266';
  s := pg_temp.said();
  if s <> '' then raise exception 'another settings section said: %', s; end if;
  insert into public.settings (section, data) values ('hr', '{}'::jsonb) on conflict (section) do update set data = public.settings.data;
  s := pg_temp.said();
  if s <> 'changed' then raise exception 'the hr settings row: %', s; end if;

  -- 6) the tasks keep their own event (the page reads the tasks alone for it)
  insert into public.hr_tasks (member_id, title) values ('00000000-0000-4000-8000-0000000266a1', 'مهمة الإشارة');
  s := pg_temp.said();
  if s <> 'tasks' then raise exception 'a task: %', s; end if;

  -- 7) members cannot call the sender
  if has_function_privilege('authenticated', 'public.hr_notify()', 'execute') or has_function_privilege('anon', 'public.hr_notify()', 'execute') then
    raise exception 'hr_notify is callable by members';
  end if;

  -- 8) a failing send never fails the write (the stand-in only: the real function is not replaced)
  if current_setting('test.hr_stub', true) = '1' then
    create or replace function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language plpgsql as $f$ begin raise exception 'realtime is down'; end $f$;
    perform set_config('ib.hr_sent', '', true);
    insert into public.hr_holidays (name, day) values ('عطلة من غير إشارة', '2031-02-05');
    if not exists (select 1 from public.hr_holidays where name = 'عطلة من غير إشارة') then raise exception 'the write was lost with the signal'; end if;
  end if;
end $$;

do $$ begin raise notice 'rls_hr_signals: ok'; end $$;
rollback;
