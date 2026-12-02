-- Tests for the orders' quick filters (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-order-quick-filters.md). No migration of
-- their own: the shared ones live in the settings row «quick», key `orderFilters`, and a member's own in user_prefs «orders.filters».
-- What the page relies on, pinned here:
--   * settings_public() hands every active member the row «quick» whole (0056) — the admin's list reaches them as he wrote it;
--   * the admin alone writes a settings row (0002) — a member's insert, update or delete of «quick» changes nothing;
--   * user_prefs is the member's own (0006): he writes his «orders.filters», nobody else reads or changes it;
--   * a member who is not active gets nothing.
-- One transaction rolled back; prints NOTICE 'rls_order_quick_filters: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000198a1', 'qf-admin.dev@ibtekr.local', '01000198a01'),
  ('00000000-0000-4000-8000-0000000198a2', 'qf-ops.dev@ibtekr.local', '01000198a02'),
  ('00000000-0000-4000-8000-0000000198a3', 'qf-cs.dev@ibtekr.local', '01000198a03'),
  ('00000000-0000-4000-8000-0000000198a4', 'qf-off.dev@ibtekr.local', '01000198a04');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000198a1', 'أدمن الفلاتر', 'qf-admin.dev@ibtekr.local', '01000198a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-0000000198a2', 'عمليات الفلاتر', 'qf-ops.dev@ibtekr.local', '01000198a02', 'ops', 'active'),
  ('00000000-0000-4000-8000-0000000198a3', 'خدمة الفلاتر', 'qf-cs.dev@ibtekr.local', '01000198a03', 'cs', 'active'),
  ('00000000-0000-4000-8000-0000000198a4', 'موقوف الفلاتر', 'qf-off.dev@ibtekr.local', '01000198a04', 'ops', 'suspended');

create temp table qf_saved on commit drop as select data from public.settings where section = 'quick';
grant select on qf_saved to authenticated;

-- ---- the admin writes the shared list (the row is there since 0056; an upsert either way), keeping what else the row holds
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000198a1","role":"authenticated"}';
insert into public.settings (section, data) values ('quick', '{}'::jsonb) on conflict (section) do nothing;
update public.settings set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('orderFilters', jsonb_build_array(
    jsonb_build_object('id', 'd-single', 'name', 'أوردرات فردية', 'scope', 'all', 'fb', '{"op":"and","items":[{"f":"mk","op":"eq","v":"فردي (مبتكر واحد)"}]}'::jsonb),
    jsonb_build_object('id', 's-cs', 'name', 'لخدمة العملاء', 'scope', 'role', 'role', 'cs', 'fb', '{"op":"and","items":[{"f":"cf","op":"eq","v":"غير مؤكد"}]}'::jsonb)))
  where section = 'quick';
do $$ begin
  if (select jsonb_array_length(data -> 'orderFilters') from public.settings where section = 'quick') <> 2 then raise exception 'case the admin writes the shared list failed'; end if;
  if (select (data - 'orderFilters') from public.settings where section = 'quick') is distinct from (select coalesce((select data - 'orderFilters' from qf_saved), '{}'::jsonb)) then
    raise exception 'case the rest of the row stays failed';
  end if;
end $$;

-- ---- every active member reads it whole with settings_public(), and cannot change it
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000198a2","role":"authenticated"}';
do $$
declare q jsonb := public.settings_public() -> 'quick' -> 'orderFilters'; n int;
begin
  if jsonb_typeof(q) <> 'array' or jsonb_array_length(q) <> 2 then raise exception 'case a member reads the list failed: %', q; end if;
  if q -> 0 ->> 'name' <> 'أوردرات فردية' or q -> 0 -> 'fb' -> 'items' -> 0 ->> 'f' <> 'mk' or q -> 1 ->> 'role' <> 'cs' then raise exception 'case the list comes as written failed: %', q; end if;
  update public.settings set data = '{"orderFilters":[]}'::jsonb where section = 'quick'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'case a member cannot rewrite the list failed'; end if;
  delete from public.settings where section = 'quick'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'case a member cannot delete the row failed'; end if;
  begin
    insert into public.settings (section, data) values ('quick', '{"orderFilters":[]}'::jsonb) on conflict (section) do update set data = excluded.data;
    raise exception 'case a member cannot upsert the row failed';
  exception when insufficient_privilege then null; end;
  if jsonb_array_length(public.settings_public() -> 'quick' -> 'orderFilters') <> 2 then raise exception 'case the list is untouched failed'; end if;
end $$;

-- ---- a member's own: his preferences alone
insert into public.user_prefs (user_id, key, data) values ('00000000-0000-4000-8000-0000000198a2', 'orders.filters', '[{"id":"m-1","name":"بتاعي","fb":{"op":"and","items":[{"f":"st","op":"eq","v":"معلّق"}]}}]'::jsonb);
do $$ begin
  if (select data -> 0 ->> 'name' from public.user_prefs where key = 'orders.filters' and user_id = '00000000-0000-4000-8000-0000000198a2') <> 'بتاعي' then raise exception 'case a member keeps his own failed'; end if;
  begin
    insert into public.user_prefs (user_id, key, data) values ('00000000-0000-4000-8000-0000000198a3', 'orders.filters', '[]'::jsonb);
    raise exception 'case a member cannot write another member''s failed';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000198a3","role":"authenticated"}';
do $$
declare n int;
begin
  if exists (select 1 from public.user_prefs where user_id = '00000000-0000-4000-8000-0000000198a2') then raise exception 'case another member reads nothing of his failed'; end if;
  update public.user_prefs set data = '[]'::jsonb where user_id = '00000000-0000-4000-8000-0000000198a2'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'case another member changes nothing of his failed'; end if;
  -- the role's filter is in the list every member gets (the page shows it to the role's members and the admin — the plan's decision 7)
  if public.settings_public() -> 'quick' -> 'orderFilters' -> 1 ->> 'id' <> 's-cs' then raise exception 'case the role''s filter reaches its member failed'; end if;
end $$;
-- the admin too reads nobody's own filters
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000198a1","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.user_prefs where user_id = '00000000-0000-4000-8000-0000000198a2') then raise exception 'case the admin reads no member''s own failed'; end if;
end $$;

-- ---- a member who is not active
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000198a4","role":"authenticated"}';
do $$ begin
  begin perform public.settings_public(); raise exception 'case a suspended member reads nothing failed'; exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_order_quick_filters: ok'; end $$;
rollback;
