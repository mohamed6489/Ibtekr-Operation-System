-- Tests for 0307_vendor_sub_categories (Instinct's sub-category picker, fixed — 2026-12-26-instinct-items.md item 5). Depends on
-- 0001 … 0307. One transaction, rolled back; prints NOTICE 'rls_vendor_sub_categories: ok' only if every case passed. Live-safe.
-- * members read vendors.sub_categories, never write it directly; vendor_sub_categories_set — the admin or vendors.edit = F
-- * a newly picked id must be a sub-category on the site (a parent) → else 22023; 100 at most; a repeat kept once in order
-- * an id already on the row stays; vendors.edit P / N → 42501; closed to anon

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000307a1', 'sc-vf.dev@ibtekr.local',  '01000307a1'),
  ('00000000-0000-4000-8000-0000000307a2', 'sc-cs.dev@ibtekr.local',  '01000307a2');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'sc-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000307a1', 'متابعة الفرعي', 'sc-vf.dev@ibtekr.local', '01000307a1', 'vendors_followup', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000307a2', 'خدمة الفرعي',   'sc-cs.dev@ibtekr.local', '01000307a2', 'cs',               'active', '{}');
insert into public.woo_categories (id, name, slug, parent_id) values
  (970001, 'Sub Test Decor', 'sub-test-decor', null),
  (970002, 'Sub Test Lamps', 'sub-test-lamps', 970001),
  (970003, 'Sub Test Wall', 'sub-test-wall', 970002);
insert into public.vendors (id, name, status, lead_days, joined_at) values
  ('00000000-0000-4000-8000-0000000307d1', 'ورشة الفرعي', 'active', 7, '2026-12-26');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

do $$ begin
  if not has_column_privilege('authenticated', 'public.vendors', 'sub_categories', 'SELECT') then raise exception 'case read sub_categories failed'; end if;
  if has_column_privilege('authenticated', 'public.vendors', 'sub_categories', 'UPDATE') then raise exception 'case no direct write failed'; end if;
  if has_function_privilege('anon', 'public.vendor_sub_categories_set(uuid, int[])', 'execute')
     or not has_function_privilege('authenticated', 'public.vendor_sub_categories_set(uuid, int[])', 'execute') then raise exception 'case function grants failed'; end if;
end $$;

select pg_temp.as_member('00000000-0000-4000-8000-0000000307a1');
do $$ declare r jsonb; begin
  r := public.vendor_sub_categories_set('00000000-0000-4000-8000-0000000307d1', array[970003, 970002, 970003]);
  if r->'sub_categories' <> '[970003, 970002]'::jsonb then raise exception 'case a repeat kept once in order failed: %', r; end if;
  begin perform public.vendor_sub_categories_set('00000000-0000-4000-8000-0000000307d1', array[970001]);
    raise exception 'case a main category refused failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.vendor_sub_categories_set('00000000-0000-4000-8000-0000000307d1', array(select generate_series(1, 101)));
    raise exception 'case 100 at most failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.vendor_sub_categories_set('00000000-0000-4000-8000-0000000307ff', array[970002]);
    raise exception 'case an unknown maker failed';
  exception when sqlstate 'P0002' then null; end;
end $$;
reset role;

-- an id already on the row stays after the category becomes a main one
update public.woo_categories set parent_id = null where id = 970002;
select pg_temp.as_member('00000000-0000-4000-8000-0000000307a1');
do $$ declare r jsonb; begin
  r := public.vendor_sub_categories_set('00000000-0000-4000-8000-0000000307d1', array[970002]);
  if r->'sub_categories' <> '[970002]'::jsonb then raise exception 'case an id already on the row stays failed: %', r; end if;
end $$;
reset role;

select pg_temp.as_member('00000000-0000-4000-8000-0000000307a2'); -- cs: vendors.edit N
do $$ begin
  begin perform public.vendor_sub_categories_set('00000000-0000-4000-8000-0000000307d1', array[970003]);
    raise exception 'case vendors.edit N refused failed';
  exception when sqlstate '42501' then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_vendor_sub_categories: ok'; end $$;
rollback;
