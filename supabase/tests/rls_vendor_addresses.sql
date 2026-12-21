-- Tests for 0280_vendor_addresses («عناوين المبتكر», Safwat 21 Dec). One transaction, rolled back; NOTICE 'rls_vendor_addresses: ok'
-- only if every case passed. Live-safe: a made-up maker and members.
begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000280a1', 'va-adm.dev@ibtekr.local'), ('00000000-0000-4000-8000-0000000280a2', 'va-view.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status) values
  ('00000000-0000-4000-8000-0000000280a1', 'أدمن العناوين', 'va-adm.dev@ibtekr.local', 'admin', 'active'),
  ('00000000-0000-4000-8000-0000000280a2', 'مشاهد العناوين', 'va-view.dev@ibtekr.local', 'viewer', 'active');
insert into public.vendors (id, name, phone, status) values ('00000000-0000-4000-8000-0000000280b1', 'مبتكر عناوين الاختبار', '01000280001', 'active');

do $$ begin
  if has_column_privilege('authenticated', 'public.vendor_addresses', 'bosta_id', 'UPDATE') or has_column_privilege('authenticated', 'public.vendor_addresses', 'bosta_id', 'INSERT')
     or not has_column_privilege('authenticated', 'public.vendor_addresses', 'first_line', 'UPDATE') then
    raise exception 'case the column grants failed';
  end if;
end $$;

-- the admin adds two (the store one and another), edits one; a second store row is refused
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000000280a1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
insert into public.vendor_addresses (id, vendor_id, name, first_name, last_name, phone, state, district, first_line, is_store) values
  ('00000000-0000-4000-8000-0000000280c1', '00000000-0000-4000-8000-0000000280b1', 'عنوان 1', 'أحمد', 'علي', '01012345678', 'EG-01', 'dst1', 'شارع التحرير 12', true),
  ('00000000-0000-4000-8000-0000000280c2', '00000000-0000-4000-8000-0000000280b1', 'عنوان 2', 'أحمد', 'علي', '01012345678', 'EG-02', 'dst2', 'شارع الهرم الكبير', false);
update public.vendor_addresses set first_line = 'شارع التحرير 14' where id = '00000000-0000-4000-8000-0000000280c1';
do $$ begin
  begin
    insert into public.vendor_addresses (vendor_id, name, first_name, last_name, phone, state, district, first_line, is_store) values
      ('00000000-0000-4000-8000-0000000280b1', 'عنوان 3', 'أ', 'ب', '01012345678', 'EG-01', 'dst1', 'شارع تالت كبير', true);
    raise exception 'case one store address failed';
  exception when unique_violation then null;
  end;
  begin
    insert into public.vendor_addresses (vendor_id, name, first_name, last_name, phone, state, district, first_line) values
      ('00000000-0000-4000-8000-0000000280b1', 'عنوان', 'أ', 'ب', '0101', 'EG-01', 'dst1', 'شارع رابع كبير');
    raise exception 'case a bad phone failed';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- the server registers it on Bosta; then no member edits or deletes it (woo-sync does, Bosta first)
select set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
update public.vendor_addresses set bosta_id = 'LOCX1', bosta_at = now() where id = '00000000-0000-4000-8000-0000000280c2';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000000280a1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
do $$ declare n int; begin
  begin
    update public.vendor_addresses set first_line = 'شارع اتغير كبير' where id = '00000000-0000-4000-8000-0000000280c2';
    raise exception 'case a Bosta row refused an edit failed';
  exception when insufficient_privilege then null;
  end;
  delete from public.vendor_addresses where id = '00000000-0000-4000-8000-0000000280c2';
  get diagnostics n = row_count; if n <> 0 then raise exception 'case a Bosta row refused a delete failed'; end if;
end $$;
reset role;

-- a viewer reads, never writes
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000000280a2', 'role', 'authenticated', 'aal', 'aal2')::text, true);
do $$ declare n int; begin
  if (select count(*) from public.vendor_addresses where vendor_id = '00000000-0000-4000-8000-0000000280b1') <> 2 then raise exception 'case the viewer reads failed'; end if;
  begin
    insert into public.vendor_addresses (vendor_id, name, first_name, last_name, phone, state, district, first_line) values
      ('00000000-0000-4000-8000-0000000280b1', 'عنوان', 'أ', 'ب', '01012345678', 'EG-01', 'dst1', 'شارع خامس كبير');
    raise exception 'case the viewer refused failed';
  exception when insufficient_privilege then null;
  end;
  delete from public.vendor_addresses where id = '00000000-0000-4000-8000-0000000280c1';
  get diagnostics n = row_count; if n <> 0 then raise exception 'case the viewer delete failed'; end if;
end $$;
reset role;

-- the admin deletes a row that is not on Bosta; the maker gone = his rows gone
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000000280a1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
delete from public.vendor_addresses where id = '00000000-0000-4000-8000-0000000280c1';
reset role;
select set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
delete from public.vendors where id = '00000000-0000-4000-8000-0000000280b1';
do $$ begin
  if exists (select 1 from public.vendor_addresses where vendor_id = '00000000-0000-4000-8000-0000000280b1') then raise exception 'case the cascade failed'; end if;
end $$;

do $$ begin raise notice 'rls_vendor_addresses: ok'; end $$;
rollback;
