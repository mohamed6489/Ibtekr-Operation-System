-- Tests for 0224 («الرد الآلي» in the notifications — Safwat 6 Dec, docs/superpowers/plans/2026-12-06-autoreply-alerts.md):
--   * the main section «الرد الآلي» (its icon «bot») right after «الرسائل», no other main section on its place, and its four
--     sub-sections in the catalogue's order: «مستني موافقة» · «السيستم اتعلّم» · «الإرسال» · «تحديث»;
--   * the 19 rules, one per state of the element, on the bell only, active, the level «الكل», no importance of their own, «لحظي»
--     except «اقتراحات مستنية قرارك» (10:00); «مستني موافقة» to «الإدارة» + «خدمة العملاء» + «العمليات والشحن» + «متابعة المبتكرين», the
--     rest to «الإدارة» + «خدمة العملاء»; the two states' minutes (10 / 30) and the visibility from their importance;
--   * a member reads them (the bell) and cannot write them.
-- A database without sections (0224 adds nothing there) checks the last case only. Depends on 0001 … 0224. One transaction, rolled
-- back; NOTICE 'rls_autoreply_alerts: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000224a01', 'ar-cs.dev@ibtekr.local', '0100224a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000224a01', 'خدمة عملاء الرد الآلي', 'ar-cs.dev@ibtekr.local', '0100224a01', 'cs', 'active');

do $$
declare m uuid; v_msgs int; v_sort int; subs text[]; got text[]; want text[]; r record;
  ap text[] := array(select x from unnest(array['admin', 'cs', 'ops', 'vendors_followup']) x where exists (select 1 from public.roles where id = x));
  cs text[] := array(select x from unnest(array['admin', 'cs']) x where exists (select 1 from public.roles where id = x));
begin
  if not exists (select 1 from public.notif_sections) then
    if exists (select 1 from public.notif_rules where element = 'autoreply') then raise exception 'case nothing without sections failed'; end if;
    return;
  end if;
  select id, sort into m, v_sort from public.notif_sections where parent_id is null and name = 'الرد الآلي';
  if m is null then raise exception 'case the main section failed'; end if;
  if (select icon from public.notif_sections where id = m) is distinct from 'bot' then raise exception 'case the main section''s icon failed'; end if;
  select sort into v_msgs from public.notif_sections where parent_id is null and name = 'الرسائل';
  if v_msgs is not null and v_sort <> v_msgs + 1 then raise exception 'case right after «الرسائل» failed: % / %', v_msgs, v_sort; end if;
  if (select count(*) from public.notif_sections where parent_id is null and sort = v_sort) <> 1 then raise exception 'case alone on its place failed'; end if;

  select array_agg(name order by sort, name) into subs from public.notif_sections where parent_id = m;
  if subs is distinct from array['مستني موافقة', 'السيستم اتعلّم', 'الإرسال', 'تحديث'] then raise exception 'case the four sub-sections failed: %', subs; end if;

  select array_agg(type || '.' || state order by type, state) into got from public.notif_rules where element = 'autoreply';
  want := array(select x from unnest(array['approvals.new', 'approvals.near', 'approvals.expired', 'approvals.unsaved', 'approvals.rejected',
    'learned.unknown', 'learned.pending', 'sending.failed', 'sending.held', 'sending.cap', 'sending.handoff', 'sending.ext',
    'update.item_add', 'update.item_edit', 'update.item_delete', 'update.item_on', 'update.item_off', 'update.live_on', 'update.live_off']) x order by x);
  if got is distinct from want then raise exception 'case one rule per state failed: %', got; end if;

  for r in select n.*, s.name as sub, s.parent_id as main from public.notif_rules n join public.notif_sections s on s.id = n.section_id
    where n.element = 'autoreply' loop
    if r.main <> m then raise exception 'case % under the main section failed', r.state; end if;
    if r.sub <> (case r.type when 'approvals' then 'مستني موافقة' when 'learned' then 'السيستم اتعلّم' when 'sending' then 'الإرسال' else 'تحديث' end) then
      raise exception 'case % under its type''s sub-section failed: %', r.state, r.sub;
    end if;
    if r.channels <> '{bell}'::text[] or not r.active or r.audience <> 'all' or r.level is not null or r.mode <> 'single' or r.created_by is not null then
      raise exception 'case % on the bell, active, for everyone failed', r.state;
    end if;
    -- the recipients are a set: compared in one order (the roles' own order on disk moves with every update of a role — 0329)
    if array(select x from unnest(r.roles) x order by x) is distinct from array(select x from unnest(case when r.type = 'approvals' then ap else cs end) x order by x) then raise exception 'case %''s recipients failed: %', r.state, r.roles; end if;
    if r.type = 'learned' and r.state = 'pending' then
      if r.instant or r.at <> '10:00' or r.repeat <> '24h' then raise exception 'case the suggestions at 10:00 every day failed'; end if;
    elsif not r.instant then raise exception 'case % «لحظي» failed', r.state;
    end if;
    if r.param is distinct from (case r.state when 'near' then 10::numeric when 'unsaved' then 30::numeric end) then raise exception 'case %''s minutes failed: %', r.state, r.param; end if;
    if r.show || ' ' || r.hours <> (case
      when r.state in ('expired', 'failed') then 'fixed 72'
      when r.state in ('near', 'unsaved', 'pending', 'held') then 'until_state 0'
      when r.state in ('new', 'cap', 'handoff', 'live_on', 'live_off') then 'until_read 6'
      else 'until_read 2' end) then raise exception 'case %''s visibility failed: % %', r.state, r.show, r.hours;
    end if;
  end loop;
end $$;

-- a member of the team reads the rules (the bell) and cannot write them
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000224a01","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.notif_rules where element = 'autoreply';
  if exists (select 1 from public.notif_sections) and n <> 19 then raise exception 'case a member reads the 19 rules failed: %', n; end if;
  begin
    update public.notif_rules set active = false where element = 'autoreply';
    if found then raise exception 'case a member cannot switch a rule off failed'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.notif_rules (section_id, name, element, type, state, roles)
      select section_id, 'قاعدة من عضو', 'autoreply', 'sending', 'failed', '{cs}' from public.notif_rules where element = 'autoreply' limit 1;
    if found then raise exception 'case a member cannot add a rule failed'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$ begin raise notice 'rls_autoreply_alerts: ok'; end $$;

rollback;
