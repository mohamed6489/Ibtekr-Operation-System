-- 0203 — the saved reports (0195): a shared report is its maker's to change only while he may still give that «مين يشوفه»
-- (docs/superpowers/plans/2026-12-02-report-edit-scope.md).
--
-- 0195 let the member who made a report edit and delete it whoever it was shown to, and asked «may he give this "مين يشوفه"?»
-- only when a save changed it. So a report the admin shared wider than its maker may — an employee's own report given to the
-- company, or to a team he does not manage — stayed his to rewrite: its name (the title of the bell row every member gets when it
-- is sent), its parts and its time. The same for a team's report after its maker stopped managing the team.
--
-- The rule now — one for the two writes and for `can_edit`: the admin any report; its maker while he may give the «مين يشوفه» it
-- has (report_scope_ok: «ليا بس» always, a team while he manages it, the company never). A report shared beyond that is the
-- admin's to manage: its maker reads it like the others it is shown to (and hides it for himself in «تخصيص التقارير»), and it is
-- his again once the admin gives it a «مين يشوفه» he may give. A save still checks the «مين يشوفه» it asks for against whoever
-- saves — now every time, kept or changed.
--
-- Functions only: no table and no row changes. The one-argument report_can_edit(uuid) of 0195 goes (nothing else used it).
-- Re-runnable; needs 0195.

-- who may change a report (edit it, delete it): the admin; its maker while its «مين يشوفه» is one he may give
create or replace function public.report_can_edit(p_owner uuid, p_scope text, p_role text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active')
     and (public.is_admin() or (p_owner = auth.uid() and public.report_scope_ok(p_scope, p_role)))
$$;
revoke execute on function public.report_can_edit(uuid, text, text) from public, anon;
grant execute on function public.report_can_edit(uuid, text, text) to authenticated, service_role;

-- the reports the member sees, with who made each (a name only) and whether he may edit it; `mine` = it shows in his pages by
-- default (his own, the company's, his roles') — the admin reads the others' too, to manage them
create or replace function public.reports_list() returns table (id uuid, name text, spec jsonb, shape text, scope text, role_id text, home text, send jsonb,
  last_sent timestamptz, created_by uuid, owner_name text, created_at timestamptz, updated_at timestamptz, can_edit boolean, mine boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.name, r.spec, r.shape, r.scope, r.role_id, r.home, r.send, r.last_sent, r.created_by, coalesce(p.name, ''), r.created_at, r.updated_at,
         public.report_can_edit(r.created_by, r.scope, r.role_id),
         r.created_by = auth.uid() or r.scope = 'company' or (r.scope = 'role' and r.role_id = any (public.quick_my_roles()))
    from public.reports r left join public.profiles p on p.id = r.created_by
   where public.report_can_see(r.scope, r.role_id, r.created_by)
   order by r.created_at
$$;

-- p = { id?, name, spec, shape, scope, role?, home, send? } → the row id. A new report is its maker's; an edit keeps its maker and is
-- for the admin, and for him while the report's «مين يشوفه» is one he may give. The «مين يشوفه» asked for is checked against
-- whoever saves it, kept or changed.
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
    -- the report as it stands is his to change (a report shared beyond what he may give is the admin's) …
    if not found or not public.report_can_edit(v_old.created_by, v_old.scope, v_old.role_id) then raise exception 'not found' using errcode = 'P0002'; end if;
    -- … and what he asks for is his to give
    if not public.report_scope_ok(v_scope, v_role) then raise exception 'not allowed: scope' using errcode = '42501'; end if;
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
  if not found or not public.report_can_edit(v_old.created_by, v_old.scope, v_old.role_id) then raise exception 'not found' using errcode = 'P0002'; end if;
  delete from public.reports where id = p_id;
  -- what it sent to the bell goes with it (notify's rows — kind «report:smart», entity_id 'smart:<report>:<day>T<time>')
  delete from public.alerts where kind = 'report:smart' and entity_id like 'smart:' || p_id::text || ':%';
  perform public.log_activity('report.delete', 'report', p_id::text, jsonb_build_object('scope', v_old.scope), null);
end $$;

revoke execute on function public.reports_list(), public.report_save(jsonb), public.report_delete(uuid) from public, anon;
grant execute on function public.reports_list(), public.report_save(jsonb), public.report_delete(uuid) to authenticated, service_role;

-- 0195's maker-only check: nothing reads it any more
drop function if exists public.report_can_edit(uuid);
