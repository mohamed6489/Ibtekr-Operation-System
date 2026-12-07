-- Tests for 0232 (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2 — decisions 29, 33):
--   * ar_member_sales: the server's only (no member, no anon); a member with accounts.view = N, or not active, gets nothing; one who may
--     read the accounts gets accounts_sales' own total rows (group · orders · sales) — the same as he calls it himself;
--   * the sheets' bucket is a data bucket: «امسح كل حاجة» clears it (wipe_file_buckets) with the ones it cleared before.
-- Depends on 0001 … 0232. One transaction, rolled back; NOTICE 'rls_ar_team_money: ok' only if every case passed. Live-safe: made-up members.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000232a01', 'arm-acc.dev@ibtekr.local', '0100232a01'),
  ('00000000-0000-4000-8000-000000232a02', 'arm-view.dev@ibtekr.local', '0100232a02'),
  ('00000000-0000-4000-8000-000000232a03', 'arm-off.dev@ibtekr.local', '0100232a03');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000232a01', 'حسابات الرد', 'arm-acc.dev@ibtekr.local', '0100232a01', 'accounts', 'active'),
  ('00000000-0000-4000-8000-000000232a02', 'مشاهد الرد', 'arm-view.dev@ibtekr.local', '0100232a02', 'viewer', 'active'),
  ('00000000-0000-4000-8000-000000232a03', 'موقوف الرد', 'arm-off.dev@ibtekr.local', '0100232a03', 'accounts', 'suspended');

do $$
declare n int; m int;
begin
  -- the server's only
  if has_function_privilege('authenticated', 'public.ar_member_sales(uuid,date,date)', 'execute') then raise exception 'case members cannot call it failed'; end if;
  if has_function_privilege('anon', 'public.ar_member_sales(uuid,date,date)', 'execute') then raise exception 'case anon cannot call it failed'; end if;
  if not has_function_privilege('service_role', 'public.ar_member_sales(uuid,date,date)', 'execute') then raise exception 'case the server calls it failed'; end if;
  -- the sheets' bucket clears with the data, and the ones before it still do
  if not ('ar-sheets' = any (public.wipe_file_buckets())) then raise exception 'case the sheets are wiped failed'; end if;
  if not (public.wipe_file_buckets() @> array['hr-docs', 'tickets', 'cs-media', 'studio', 'ai-images', 'marketing', 'vendor-photos', 'vendor-contracts']) then
    raise exception 'case the buckets before 0232 are kept failed'; end if;
end $$;

-- a member who may not read the accounts, and one not active: nothing (a viewer has accounts.view = N)
do $$
begin
  if coalesce(public.member_perm_raw('00000000-0000-4000-8000-000000232a02', 'accounts.view'), 'N') <> 'N' then raise exception 'case the viewer is N (setup) failed'; end if;
  if exists (select 1 from public.ar_member_sales('00000000-0000-4000-8000-000000232a02', current_date - 30, current_date)) then raise exception 'case N gets nothing failed'; end if;
  if exists (select 1 from public.ar_member_sales('00000000-0000-4000-8000-000000232a03', current_date - 30, current_date)) then raise exception 'case a suspended member gets nothing failed'; end if;
  if exists (select 1 from public.ar_member_sales(null, current_date - 30, current_date)) then raise exception 'case no member gets nothing failed'; end if;
end $$;

-- the accounts' member: the same totals as accounts_sales called as him (his claims), no maker row
do $$
declare a int; b int;
begin
  select count(*) into a from public.ar_member_sales('00000000-0000-4000-8000-000000232a01', current_date - 400, current_date);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000232a01', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select count(*) into b from public.accounts_sales(current_date - 400, current_date) s where s.is_total;
  perform set_config('request.jwt.claims', '', true);
  if a <> b then raise exception 'case the totals are accounts_sales'' own failed (% vs %)', a, b; end if;
end $$;

do $$ begin raise notice 'rls_ar_team_money: ok'; end $$;
rollback;
