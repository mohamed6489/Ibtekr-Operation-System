-- Tests for 0290 (the product a photo is of — Safwat 22 Dec, docs/superpowers/plans/2026-12-23-product-photo-search.md): the trigger keeps a
-- row per photo of a product of the register (never a variation's, an English product's Arabic translation, or one in the trash) and a
-- photo that stays keeps its print; a member with products.view reads what is to prepare and what to compare with and writes nothing; one who
-- may edit the products writes a print — once, never over one that is there; one without products.view does nothing; no direct write.
-- One transaction, rolled back; NOTICE 'rls_product_photos: ok' only if every case passed. Live-safe: made-up members and products.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000290a01', 'photos.view@ibtekr.local', '0100290a01'), ('00000000-0000-4000-8000-000000290a02', 'photos.none@ibtekr.local', '0100290a02'), ('00000000-0000-4000-8000-000000290a03', 'photos.edit@ibtekr.local', '0100290a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000290a01', 'بيدوّر بالصورة', 'photos.view@ibtekr.local', '0100290a01', 'cs', 'active', '{"products.view":"F","products.edit":"N"}'),
  ('00000000-0000-4000-8000-000000290a02', 'من غير منتجات', 'photos.none@ibtekr.local', '0100290a02', 'cs', 'active', '{"products.view":"N"}'),
  ('00000000-0000-4000-8000-000000290a03', 'بيعدّل المنتجات', 'photos.edit@ibtekr.local', '0100290a03', 'cs', 'active', '{"products.view":"F","products.edit":"F"}');

-- the products as woo-sync writes them: an English one and its translation, a lone Arabic one, a variation, one in the trash, one not read yet
insert into public.products (id, sku, name, status, lang, type, translation_ids, photos) values
  (912870001, 'ZZ-287-1', 'Test 287', 'publish', 'en', 'simple', '{"en":912870001,"ar":912870002}', '["https://shop.test/wp-content/uploads/a.webp","https://shop.test/wp-content/uploads/b.webp","http://shop.test/no.webp"]'),
  (912870002, 'ZZ-287-1', 'اختبار 287', 'publish', 'ar', 'simple', '{"en":912870001,"ar":912870002}', '["https://shop.test/wp-content/uploads/a.webp"]'),
  (912870003, 'ZZ-287-3', 'عربي لوحده', 'publish', 'ar', 'simple', null, '["https://shop.test/wp-content/uploads/lone.webp"]'),
  (912870004, 'ZZ-287-4', 'Test 287 - 60*90', 'publish', 'en', 'variation', null, '["https://shop.test/wp-content/uploads/v.webp"]'),
  (912870005, 'ZZ-287-5', 'Test trash', 'trash', 'en', 'simple', null, '["https://shop.test/wp-content/uploads/t.webp"]'),
  (912870006, 'ZZ-287-6', 'Test unread', 'publish', 'en', 'simple', null, null);

do $$ declare n int; begin
  select count(*) into n from public.product_photos where product_id = 912870001; if n <> 2 then raise exception 'case the English product''s https photos failed (%)', n; end if;
  if exists (select 1 from public.product_photos where product_id in (912870002, 912870004, 912870005, 912870006)) then raise exception 'case a translation / a variation / the trash has none failed'; end if;
  if (select count(*) from public.product_photos where product_id = 912870003) <> 1 then raise exception 'case a lone Arabic product failed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000290a02","role":"authenticated"}';
do $$ begin
  if exists (select 1 from public.product_photos where product_id between 912870001 and 912870009) then raise exception 'case no products.view reads nothing failed'; end if;
  begin perform public.product_photos_state(); raise exception 'case no products.view: the state failed'; exception when insufficient_privilege then null; end;
  begin perform public.product_photos_next(10, null); raise exception 'case no products.view: the next ones failed'; exception when insufficient_privilege then null; end;
  begin perform public.product_prints_pack(null, 0, 10); raise exception 'case no products.view: the prints failed'; exception when insufficient_privilege then null; end;
  begin perform public.product_prints_put('mnv3s-1', '[]'::jsonb, null); raise exception 'case no products.view: writing failed'; exception when insufficient_privilege then null; end;
end $$;

-- who may only see the products: what is to prepare, what to compare with — and no print of theirs, nor a photo marked as one the site did not give
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000290a01","role":"authenticated"}';
do $$ declare a bigint; s record; n int; p1 text := repeat('A', 343) || '='; begin
  select id into a from public.product_photos where url like '%/a.webp'; select * into s from public.product_photos_state(); if s.total < 3 or s.writer is not false then raise exception 'case the state of who only sees failed: %', row_to_json(s); end if;
  if (select x.product_id from public.product_photos_next(200, null) x where x.id = a) is distinct from 912870001 then raise exception 'case the photo''s product failed'; end if;
  begin n := public.product_prints_put('mnv3s-1', jsonb_build_array(jsonb_build_object('id', a, 'print', p1)), null); raise exception 'case who only sees writes no print failed'; exception when insufficient_privilege then null; end;
  begin n := public.product_prints_put('mnv3s-1', '[]'::jsonb, array[a]); raise exception 'case who only sees marks no photo failed'; exception when insufficient_privilege then null; end;
  if (public.product_prints_pack(null, a - 1, 1) ->> 'model') <> 'mnv3s-1' then raise exception 'case the prints for who only sees failed'; end if;
end $$;

-- who may edit them
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000290a03","role":"authenticated"}';
do $$ declare a bigint; b bigint; l bigint; n int; v jsonb; s record; p1 text := repeat('A', 343) || '='; p2 text := repeat('B', 343) || '='; since timestamptz; begin
  select id into a from public.product_photos where url like '%/a.webp'; select id into b from public.product_photos where url like '%/b.webp'; select id into l from public.product_photos where url like '%/lone.webp';
  if a is null or b is null or l is null then raise exception 'case a member who may edit reads them failed'; end if;
  if (select count(*) from public.product_photos_next(200, null) x where x.id in (a, b, l)) <> 3 then raise exception 'case the ones still to prepare failed'; end if;
  if exists (select 1 from public.product_photos_next(200, least(a, b, l)) x where x.id in (a, b, l)) then raise exception 'case before failed'; end if;
  -- a print is written once
  n := public.product_prints_put('mnv3s-1', jsonb_build_array(jsonb_build_object('id', a, 'print', p1)), array[l]); if n <> 1 then raise exception 'case the first print failed (%)', n; end if;
  n := public.product_prints_put('mnv3s-1', jsonb_build_array(jsonb_build_object('id', a, 'print', p2)), array[a]); if n <> 0 then raise exception 'case never over one that is there failed (%)', n; end if;
  if (select print from public.product_photos where id = a) <> p1 or (select tries from public.product_photos where id = a) <> 0 or (select made_by from public.product_photos where id = a) is distinct from '00000000-0000-4000-8000-000000290a03' then raise exception 'case the first print stays failed'; end if;
  -- a photo the site did not give is left after three
  perform public.product_prints_put('mnv3s-1', '[]'::jsonb, array[l]); perform public.product_prints_put('mnv3s-1', '[]'::jsonb, array[l]);
  if exists (select 1 from public.product_photos_next(200, null) x where x.id in (a, l)) or not exists (select 1 from public.product_photos_next(200, null) x where x.id = b) then raise exception 'case what is left to prepare failed'; end if;
  if not exists (select 1 from public.product_photos_next(200, null, true) x where x.id = l) or exists (select 1 from public.product_photos_next(200, null, true) x where x.id = a) then raise exception 'case the ones left asked again failed'; end if;
  select * into s from public.product_photos_state(); if s.ready < 1 or s.bad < 1 or s.unread < 1 or s.total < 3 or s.writer is not true then raise exception 'case the counts failed: %', row_to_json(s); end if;
  -- the prints to compare with
  v := public.product_prints_pack(null, a - 1, 1); if (v ->> 'n')::int <> 1 or v ->> 'model' <> 'mnv3s-1' or (v -> 'ids' ->> 0)::bigint <> 912870001 or v ->> 'prints' <> p1 or (v ->> 'after')::bigint <> a then raise exception 'case the prints packed failed: %', left(v::text, 200); end if;
  since := (v ->> 'at')::timestamptz + interval '1 second'; v := public.product_prints_pack(since, 0, 10); if (v ->> 'n')::int <> 0 or v ->> 'prints' <> '' then raise exception 'case nothing new since failed'; end if;
  -- what is not a print, or another engine's, is refused
  begin perform public.product_prints_put('mnv3s-1', jsonb_build_array(jsonb_build_object('id', b, 'print', 'x')), null); raise exception 'case not a print failed'; exception when invalid_parameter_value then null; end;
  begin perform public.product_prints_put('other-9', jsonb_build_array(jsonb_build_object('id', a, 'print', p2)), null); raise exception 'case another engine failed'; exception when invalid_parameter_value then null; end;
  begin perform public.product_prints_put('mnv3s-1', '{}'::jsonb, null); raise exception 'case not a list failed'; exception when invalid_parameter_value then null; end;
  -- no direct write
  begin insert into public.product_photos (product_id, url) values (912870001, 'https://shop.test/x.webp'); raise exception 'case no direct insert failed'; exception when insufficient_privilege then null; end;
  begin update public.product_photos set print = null where id = a; raise exception 'case no direct update failed'; exception when insufficient_privilege then null; end;
  begin delete from public.product_photos where id = a; raise exception 'case no direct delete failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- the site changed the photos: the one that stays keeps its print, the dropped one goes, the new one waits; the trash takes them off, back puts them back
do $$ begin
  update public.products set photos = '["https://shop.test/wp-content/uploads/c.webp","https://shop.test/wp-content/uploads/a.webp"]' where id = 912870001;
  if (select count(*) from public.product_photos where product_id = 912870001) <> 2 or exists (select 1 from public.product_photos where url like '%/b.webp') then raise exception 'case a dropped photo failed'; end if;
  if (select print from public.product_photos where url like '%/a.webp') is null or (select print from public.product_photos where url like '%/c.webp') is not null then raise exception 'case the photo that stays keeps its print failed'; end if;
  update public.products set status = 'trash', trashed_at = now() where id = 912870001; if exists (select 1 from public.product_photos where product_id = 912870001) then raise exception 'case the trash failed'; end if;
  update public.products set status = 'draft', trashed_at = null where id = 912870001; if (select count(*) from public.product_photos where product_id = 912870001) <> 2 then raise exception 'case back from the trash failed'; end if;
  if not exists (select 1 from public.data_wipe_map() where section = 'products' and tbl = 'product_photos') then raise exception 'case the wipe map has it failed'; end if;
  begin update public.products set photos = '{}' where id = 912870001; raise exception 'case a list only failed'; exception when check_violation then null; end;
  raise notice 'rls_product_photos: ok';
end $$;

rollback;
