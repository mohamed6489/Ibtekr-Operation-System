-- Tests for 0247 (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2b2 — decision 40):
--   * ar_member_convs: the server's only; cs.view N / not active / a wrong segment = nothing; one who may read gets the open
--     conversations cs_conv_visible gives him (P = the ones assigned to him), never a handle, a name or an external id (not in the result)
--   * ar_member_agent_can: the server's only; = ai_agent_can as the member; a suspended member = false
-- Depends on 0001 … 0247. One transaction, rolled back; NOTICE 'rls_ar_team_more: ok' only if every case passed. Live-safe: made-up rows.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000247a01', 'arm-cs.dev@ibtekr.local', '0100247a01'),
  ('00000000-0000-4000-8000-000000247a02', 'arm-acc.dev@ibtekr.local', '0100247a02'),
  ('00000000-0000-4000-8000-000000247a03', 'arm-off.dev@ibtekr.local', '0100247a03'),
  ('00000000-0000-4000-8000-000000247a04', 'arm-view.dev@ibtekr.local', '0100247a04');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000247a01', 'خدمة الرد ٢', 'arm-cs.dev@ibtekr.local', '0100247a01', 'cs', 'active'),
  ('00000000-0000-4000-8000-000000247a02', 'حسابات الرد ٢', 'arm-acc.dev@ibtekr.local', '0100247a02', 'accounts', 'active'),
  ('00000000-0000-4000-8000-000000247a03', 'موقوف الرد ٢', 'arm-off.dev@ibtekr.local', '0100247a03', 'cs', 'suspended'),
  ('00000000-0000-4000-8000-000000247a04', 'مشاهد الرد ٢', 'arm-view.dev@ibtekr.local', '0100247a04', 'viewer', 'active');
insert into public.cs_conversations (id, seg, platform, channel, status, assignee) values
  ('00000000-0000-4000-8000-000000247c01', 'customers', 'messenger', 'messenger', 'مستنية ردنا', '00000000-0000-4000-8000-000000247a04'),
  ('00000000-0000-4000-8000-000000247c02', 'customers', 'messenger', 'messenger', 'مستنية ردنا', null),
  ('00000000-0000-4000-8000-000000247c03', 'customers', 'messenger', 'messenger', 'اتحلت', null);

do $$
begin
  if has_function_privilege('authenticated', 'public.ar_member_convs(uuid, text)', 'execute') then raise exception 'case members cannot call ar_member_convs failed'; end if;
  if has_function_privilege('anon', 'public.ar_member_convs(uuid, text)', 'execute') then raise exception 'case anon cannot call ar_member_convs failed'; end if;
  if not has_function_privilege('service_role', 'public.ar_member_convs(uuid, text)', 'execute') then raise exception 'case the server calls ar_member_convs failed'; end if;
  if has_function_privilege('authenticated', 'public.ar_member_agent_can(uuid, text)', 'execute') then raise exception 'case members cannot call ar_member_agent_can failed'; end if;
  if not has_function_privilege('service_role', 'public.ar_member_agent_can(uuid, text)', 'execute') then raise exception 'case the server calls ar_member_agent_can failed'; end if;
  if exists (select 1 from information_schema.routines r join information_schema.parameters p on p.specific_name = r.specific_name
             where r.routine_schema = 'public' and r.routine_name = 'ar_member_convs' and p.parameter_mode = 'OUT'
               and p.parameter_name in ('handle', 'external_id', 'customer_id', 'vendor_id', 'member_id', 'name')) then raise exception 'case no handle or person in the result failed'; end if;
end $$;

do $$
declare n int;
begin
  -- cs.view N (accounts), not active, no member, a wrong segment: nothing
  if exists (select 1 from public.ar_member_convs('00000000-0000-4000-8000-000000247a02', 'customers')) then raise exception 'case N gets nothing failed'; end if;
  if exists (select 1 from public.ar_member_convs('00000000-0000-4000-8000-000000247a03', 'customers')) then raise exception 'case a suspended member gets nothing failed'; end if;
  if exists (select 1 from public.ar_member_convs(null, 'customers')) then raise exception 'case no member gets nothing failed'; end if;
  if exists (select 1 from public.ar_member_convs('00000000-0000-4000-8000-000000247a01', 'team')) then raise exception 'case the team segment is never read failed'; end if;
  -- F (cs): both open ones, not the resolved one
  select count(*) into n from public.ar_member_convs('00000000-0000-4000-8000-000000247a01', 'customers') where id::text like '00000000-0000-4000-8000-000000247c0%';
  if n <> 2 then raise exception 'case F sees the open ones failed (%)', n; end if;
  -- P (viewer — cs.view P): only the one assigned to him
  if coalesce(public.member_perm_raw('00000000-0000-4000-8000-000000247a04', 'cs.view'), 'N') = 'P' then
    select count(*) into n from public.ar_member_convs('00000000-0000-4000-8000-000000247a04', 'customers') where id::text like '00000000-0000-4000-8000-000000247c0%';
    if n <> 1 then raise exception 'case P sees his own failed (%)', n; end if;
  end if;
end $$;

do $$
declare a boolean; b boolean;
begin
  a := public.ar_member_agent_can('00000000-0000-4000-8000-000000247a01', 'cs');
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000247a01', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  b := coalesce(public.ai_agent_can('cs'), false);
  perform set_config('request.jwt.claims', '', true);
  if a is distinct from b then raise exception 'case = ai_agent_can as him failed (% vs %)', a, b; end if;
  if public.ar_member_agent_can('00000000-0000-4000-8000-000000247a03', 'cs') then raise exception 'case a suspended member is false failed'; end if;
  if public.ar_member_agent_can(null, 'cs') then raise exception 'case no member is false failed'; end if;
end $$;

do $$ begin raise notice 'rls_ar_team_more: ok'; end $$;
rollback;
