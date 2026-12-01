-- 0195 — Safwat 1 Dec [#2, #5, #15, #16, #17] (docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4): one definition for a
-- report — the smart one (sent at its time, with a period) and the custom one (shown in a page, on the page's own period) are the
-- same row: its elements › data type › states (and the customers' filters), its shape (a number · a chart · a table), who sees it,
-- and — when it is sent too — its time. The rows are computed in the member's browser by the pages' own functions under his own
-- rights; a definition holds no data.
--
-- Who sees a report [#17]:
--   * «الشركة كلها» (company) — every active member; only the admin may give it
--   * «فريق معين» (role) — the members of that role (main or extra) and its manager; the admin any role, a role's manager his own
--   * «ليا بس» (me) — its maker (and the admin, who may edit or delete any report)
-- Edit and delete: the member who made it and the admin, nobody else. The others hide it for themselves in «تخصيص التقارير»
-- (user_prefs — never here). The table is select-only for the members (RLS on the same rule); the writes are report_save /
-- report_delete (security definer). The notify engine alone writes last_sent.
--
-- The customers' filters [#5] are the same in the report, in the customers' table and in a segment's conditions: cs_segments takes
-- them as `filters` (cs_filters_ok). Re-runnable.

-- ---------------------------------------------------------------- the shapes
-- the customers' filters: moods (تقييم العميل) · stars (التقييم 1–5) · stages (الحالة) · orders [from, to] (عدد الأوردرات — either end
-- may stay empty) · chans (القنوات) · total [n] (إجمالي الشراء أكتر من n)
create or replace function public.cs_filters_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare k text; v jsonb; x jsonb;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'object' then return false; end if;
  for k, v in select * from jsonb_each(p) loop
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 12 then return false; end if;
    if k = 'moods' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('سعيد', 'متوسط', 'متضايق')) then return false; end if;
    elsif k = 'stars' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('1', '2', '3', '4', '5')) then return false; end if;
    elsif k = 'stages' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('استفسار', 'مهتم', 'عميل', 'عميل متكرر', 'VIP')) then return false; end if;
    elsif k = 'chans' then
      if exists (select 1 from jsonb_array_elements_text(v) t where t not in ('whatsapp', 'messenger', 'instagram', 'tiktok', 'site')) then return false; end if;
    elsif k = 'orders' then
      if jsonb_array_length(v) not in (0, 2) then return false; end if;
      if exists (select 1 from jsonb_array_elements_text(v) t where t <> '' and t !~ '^[0-9]{1,6}$') then return false; end if;
    elsif k = 'total' then
      if jsonb_array_length(v) > 1 then return false; end if;
      if exists (select 1 from jsonb_array_elements_text(v) t where t !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$') then return false; end if;
    else return false;
    end if;
  end loop;
  return true;
exception when others then return false;
end $$;

-- a report's parts: { parts: [{ element, type, states: [..], items: [..], filters: {..} }] } — 1 to 6 parts
create or replace function public.report_spec_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'parts') <> 'array' then return false; end if;
  if jsonb_array_length(p -> 'parts') not between 1 and 6 or length(p::text) > 20000 then return false; end if;
  for x in select * from jsonb_array_elements(p -> 'parts') loop
    if jsonb_typeof(x) <> 'object' then return false; end if;
    if coalesce(x ->> 'element', '') !~ '^[a-z][a-z0-9_]{0,23}$' or coalesce(x ->> 'type', '') !~ '^[a-z][a-z0-9_]{0,23}$' then return false; end if;
    if jsonb_typeof(x -> 'states') <> 'array' or jsonb_array_length(x -> 'states') not between 1 and 40 then return false; end if;
    if exists (select 1 from jsonb_array_elements(x -> 'states') s where jsonb_typeof(s) <> 'string' or char_length(s #>> '{}') not between 1 and 80 or (s #>> '{}') ~ '[<>[:cntrl:]]') then return false; end if;
    if x ? 'items' then
      if jsonb_typeof(x -> 'items') <> 'array' or jsonb_array_length(x -> 'items') > 200 then return false; end if;
      if exists (select 1 from jsonb_array_elements(x -> 'items') s where jsonb_typeof(s) <> 'string' or char_length(s #>> '{}') not between 1 and 160 or (s #>> '{}') ~ '[<>[:cntrl:]]') then return false; end if;
    end if;
    if x ? 'filters' and not public.cs_filters_ok(x -> 'filters') then return false; end if;
  end loop;
  return true;
exception when others then return false;
end $$;

-- when a report is sent too: { at: 'HH:MM', repeat: daily | weekly | monthly, days: [1–7 (the week's day, 1 = Saturday) | 1–28 (the
-- month's day)], period: the preset its rows take the day it is sent }
create or replace function public.report_send_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare v_repeat text; n int;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'object' then return false; end if;
  if coalesce(p ->> 'at', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return false; end if;
  v_repeat := coalesce(p ->> 'repeat', '');
  if v_repeat not in ('daily', 'weekly', 'monthly') then return false; end if;
  if coalesce(p ->> 'period', '') not in ('today', 'yesterday', 'last7', 'last14', 'last28', 'last30', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'max') then return false; end if;
  if v_repeat = 'daily' then return not (p ? 'days') or jsonb_typeof(p -> 'days') = 'array' and jsonb_array_length(p -> 'days') = 0; end if;
  if jsonb_typeof(p -> 'days') <> 'array' then return false; end if;
  n := jsonb_array_length(p -> 'days');
  if n < 1 or n > 7 then return false; end if;
  if exists (select 1 from jsonb_array_elements(p -> 'days') d where jsonb_typeof(d) <> 'number' or (d #>> '{}') !~ '^[0-9]{1,2}$'
       or (d #>> '{}')::int < 1 or (d #>> '{}')::int > case when v_repeat = 'weekly' then 7 else 28 end) then return false; end if;
  return true;
exception when others then return false;
end $$;
revoke execute on function public.cs_filters_ok(jsonb), public.report_spec_ok(jsonb), public.report_send_ok(jsonb) from public, anon;
grant execute on function public.cs_filters_ok(jsonb), public.report_spec_ok(jsonb), public.report_send_ok(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- the table
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  spec jsonb not null,
  shape text not null default 'table',
  scope text not null default 'me',
  role_id text references public.roles(id) on delete cascade,
  home text not null,                                  -- the page (or tab) it shows in by default: «reports:<tab>» — its first element's tab
  send jsonb,                                          -- null = shown in the pages only
  last_sent timestamptz,                               -- the engine's (service_role)
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade, -- a member's reports go with him (set-up rows)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reports_name_check check (char_length(btrim(name)) between 1 and 80 and name !~ '[<>[:cntrl:]]'),
  constraint reports_shape_check check (shape in ('number', 'chart', 'table')),
  constraint reports_scope_check check (scope in ('company', 'role', 'me')),
  constraint reports_scope_role_check check ((scope = 'role') = (role_id is not null)),
  constraint reports_home_check check (home ~ '^[a-z][a-z0-9:_-]{1,40}$'),
  constraint reports_spec_check check (public.report_spec_ok(spec)),
  constraint reports_send_check check (public.report_send_ok(send))
);
create index if not exists reports_owner_idx on public.reports (created_by);
create index if not exists reports_send_idx on public.reports (id) where send is not null;

-- who sees a report, who edits it, and which «مين يشوفه» the signed-in member may give
create or replace function public.report_can_see(p_scope text, p_role text, p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active')
     and (p_owner = auth.uid() or public.is_admin() or p_scope = 'company'
       or (p_scope = 'role' and (p_role = any (public.quick_my_roles()) or public.quick_role_manager(p_role))))
$$;
create or replace function public.report_can_edit(p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active') and (p_owner = auth.uid() or public.is_admin())
$$;
create or replace function public.report_scope_ok(p_scope text, p_role text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active')
     and case p_scope
       when 'me' then p_role is null
       when 'company' then p_role is null and public.is_admin()
       when 'role' then p_role is not null and exists (select 1 from public.roles r where r.id = p_role and not r.hidden) and public.quick_role_manager(p_role)
       else false end
$$;
revoke execute on function public.report_can_see(text, text, uuid), public.report_can_edit(uuid), public.report_scope_ok(text, text) from public, anon;
grant execute on function public.report_can_see(text, text, uuid), public.report_can_edit(uuid), public.report_scope_ok(text, text) to authenticated, service_role;

alter table public.reports enable row level security;
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated
  using ((select public.report_can_see(scope, role_id, created_by)));
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant all on public.reports to service_role;

-- ---------------------------------------------------------------- the reads and the writes
-- the reports the member sees, with who made each (a name only) and whether he may edit it; `mine` = it shows in his pages by
-- default (his own, the company's, his roles') — the admin reads the others' too, to manage them
create or replace function public.reports_list() returns table (id uuid, name text, spec jsonb, shape text, scope text, role_id text, home text, send jsonb,
  last_sent timestamptz, created_by uuid, owner_name text, created_at timestamptz, updated_at timestamptz, can_edit boolean, mine boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.name, r.spec, r.shape, r.scope, r.role_id, r.home, r.send, r.last_sent, r.created_by, coalesce(p.name, ''), r.created_at, r.updated_at,
         public.report_can_edit(r.created_by),
         r.created_by = auth.uid() or r.scope = 'company' or (r.scope = 'role' and r.role_id = any (public.quick_my_roles()))
    from public.reports r left join public.profiles p on p.id = r.created_by
   where public.report_can_see(r.scope, r.role_id, r.created_by)
   order by r.created_at
$$;

-- p = { id?, name, spec, shape, scope, role?, home, send? } → the row id. A new report is its maker's; an edit keeps its maker and is
-- for him and the admin only. The scope is checked against whoever saves it.
create or replace function public.report_save(p jsonb) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid; v_old public.reports%rowtype; v_name text := btrim(coalesce(p ->> 'name', '')); v_shape text := coalesce(p ->> 'shape', 'table');
  v_scope text := coalesce(p ->> 'scope', 'me'); v_role text := nullif(p ->> 'role', ''); v_home text := coalesce(p ->> 'home', '');
  v_spec jsonb := p -> 'spec'; v_send jsonb := case when jsonb_typeof(p -> 'send') = 'object' then p -> 'send' else null end;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  if char_length(v_name) not between 1 and 80 or v_name ~ '[<>[:cntrl:]]' then raise exception 'invalid: name' using errcode = '22023'; end if;
  if v_shape not in ('number', 'chart', 'table') then raise exception 'invalid: shape' using errcode = '22023'; end if;
  if v_scope not in ('company', 'role', 'me') then raise exception 'invalid: scope' using errcode = '22023'; end if;
  if v_scope <> 'role' then v_role := null; end if;
  if v_scope = 'role' and (v_role is null or not exists (select 1 from public.roles r where r.id = v_role and not r.hidden)) then raise exception 'invalid: role' using errcode = '22023'; end if;
  if v_home !~ '^[a-z][a-z0-9:_-]{1,40}$' then raise exception 'invalid: home' using errcode = '22023'; end if;
  if not public.report_spec_ok(v_spec) then raise exception 'invalid: spec' using errcode = '22023'; end if;
  if not public.report_send_ok(v_send) then raise exception 'invalid: send' using errcode = '22023'; end if;
  if nullif(p ->> 'id', '') is not null then
    begin v_id := (p ->> 'id')::uuid; exception when others then raise exception 'invalid: id' using errcode = '22023'; end;
    select * into v_old from public.reports where id = v_id for update;
    if not found or not public.report_can_edit(v_old.created_by) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- who it is shown to changes only within what the member saving it may give (a report kept as it was is not asked again)
    if (v_scope, coalesce(v_role, '')) is distinct from (v_old.scope, coalesce(v_old.role_id, '')) and not public.report_scope_ok(v_scope, v_role) then
      raise exception 'not allowed: scope' using errcode = '42501'; end if;
    update public.reports set name = v_name, spec = v_spec, shape = v_shape, scope = v_scope, role_id = v_role, home = v_home, send = v_send,
      last_sent = case when v_send is distinct from v_old.send then null else last_sent end, updated_at = now() where id = v_id;
    perform public.log_activity('report.save', 'report', v_id::text, jsonb_build_object('scope', v_old.scope), jsonb_build_object('scope', v_scope, 'shape', v_shape, 'sent', v_send is not null));
  else
    if not public.report_scope_ok(v_scope, v_role) then raise exception 'not allowed: scope' using errcode = '42501'; end if;
    if (select count(*) from public.reports where created_by = auth.uid()) >= 100 then raise exception 'invalid: too many' using errcode = '22023'; end if;
    insert into public.reports (name, spec, shape, scope, role_id, home, send, created_by)
      values (v_name, v_spec, v_shape, v_scope, v_role, v_home, v_send, auth.uid()) returning id into v_id;
    perform public.log_activity('report.add', 'report', v_id::text, null, jsonb_build_object('scope', v_scope, 'shape', v_shape, 'sent', v_send is not null));
  end if;
  return v_id;
end $$;

create or replace function public.report_delete(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_old public.reports%rowtype;
begin
  select * into v_old from public.reports where id = p_id for update;
  if not found or not public.report_can_edit(v_old.created_by) then raise exception 'not found' using errcode = 'P0002'; end if;
  delete from public.reports where id = p_id;
  -- what it sent to the bell goes with it (notify's rows — kind «report:smart», entity_id 'smart:<report>:<day>T<time>')
  delete from public.alerts where kind = 'report:smart' and entity_id like 'smart:' || p_id::text || ':%';
  perform public.log_activity('report.delete', 'report', p_id::text, jsonb_build_object('scope', v_old.scope), null);
end $$;

revoke execute on function public.reports_list(), public.report_save(jsonb), public.report_delete(uuid) from public, anon;
grant execute on function public.reports_list(), public.report_save(jsonb), public.report_delete(uuid) to authenticated, service_role;

-- the open screens read the reports again when one changes (0104 — the «settings» group's signal; a name only, never a row)
do $$
begin
  if to_regprocedure('public.live_changed()') is not null then
    drop trigger if exists reports_live on public.reports;
    create trigger reports_live after insert or update or delete on public.reports for each statement execute function public.live_changed('settings');
  end if;
end $$;

-- ---------------------------------------------------------------- a segment's conditions = the same filters [#5]
alter table public.cs_segments add column if not exists filters jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cs_segments_filters_check') then
    alter table public.cs_segments add constraint cs_segments_filters_check check (public.cs_filters_ok(filters));
  end if;
end $$;
