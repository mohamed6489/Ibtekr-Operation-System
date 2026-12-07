-- Tests for 0233 (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2b — decisions 36–37):
--   * ar_member_customers: the server's only (no member, no anon); a member with cs.view = N, or not active, gets nothing; one who may
--     read the customers gets cs_customers_list's own rows (the same count as he calls it himself), and never a phone, an Instagram,
--     an address, a city or a province (the columns are not in the result at all).
-- Depends on 0001 … 0233. One transaction, rolled back; NOTICE 'rls_ar_team_customers: ok' only if every case passed. Live-safe: made-up members.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000233a01', 'arc-cs.dev@ibtekr.local', '0100233a01'),
  ('00000000-0000-4000-8000-000000233a02', 'arc-acc.dev@ibtekr.local', '0100233a02'),
  ('00000000-0000-4000-8000-000000233a03', 'arc-off.dev@ibtekr.local', '0100233a03');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000233a01', 'خدمة الرد', 'arc-cs.dev@ibtekr.local', '0100233a01', 'cs', 'active'),
  ('00000000-0000-4000-8000-000000233a02', 'حسابات الرد', 'arc-acc.dev@ibtekr.local', '0100233a02', 'accounts', 'active'),
  ('00000000-0000-4000-8000-000000233a03', 'موقوف الرد', 'arc-off.dev@ibtekr.local', '0100233a03', 'cs', 'suspended');

do $$
begin
  if has_function_privilege('authenticated', 'public.ar_member_customers(uuid)', 'execute') then raise exception 'case members cannot call it failed'; end if;
  if has_function_privilege('anon', 'public.ar_member_customers(uuid)', 'execute') then raise exception 'case anon cannot call it failed'; end if;
  if not has_function_privilege('service_role', 'public.ar_member_customers(uuid)', 'execute') then raise exception 'case the server calls it failed'; end if;
  -- the result has no phone, no Instagram, no address, no city, no province
  if exists (select 1 from information_schema.routines r join information_schema.parameters p on p.specific_name = r.specific_name
             where r.routine_schema = 'public' and r.routine_name = 'ar_member_customers' and p.parameter_mode = 'OUT'
               and p.parameter_name in ('phone', 'ig', 'address', 'address2', 'city', 'province')) then raise exception 'case no phone or address in the result failed'; end if;
end $$;

-- a member who may not read the customers, and one not active: nothing (the accounts role has cs.view = N)
do $$
begin
  if coalesce(public.member_perm_raw('00000000-0000-4000-8000-000000233a02', 'cs.view'), 'N') <> 'N' then raise exception 'case accounts is N (setup) failed'; end if;
  if exists (select 1 from public.ar_member_customers('00000000-0000-4000-8000-000000233a02')) then raise exception 'case N gets nothing failed'; end if;
  if exists (select 1 from public.ar_member_customers('00000000-0000-4000-8000-000000233a03')) then raise exception 'case a suspended member gets nothing failed'; end if;
  if exists (select 1 from public.ar_member_customers(null)) then raise exception 'case no member gets nothing failed'; end if;
end $$;

-- the customer service's member: the same rows as cs_customers_list called as him
do $$
declare a int; b int;
begin
  select count(*) into a from public.ar_member_customers('00000000-0000-4000-8000-000000233a01');
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000233a01', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select count(*) into b from public.cs_customers_list();
  perform set_config('request.jwt.claims', '', true);
  if a <> b then raise exception 'case the rows are cs_customers_list''s own failed (% vs %)', a, b; end if;
end $$;

do $$ begin raise notice 'rls_ar_team_customers: ok'; end $$;
rollback;
