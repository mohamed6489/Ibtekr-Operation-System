-- RLS / rule tests for 0192_price_scans (docs/superpowers/plans/2026-12-01-price-scan.md — «أسعار المنافسين» بجوجل لينس): a product's
-- competitors' prices are the server's row — read with products.view, never written by a member; one row a product (read again = the
-- row replaced); it goes with its product; the table is the products section's in the wipe, and the 48-hour clean-up takes a read
-- older than 60 days. Depends on 0001 … 0192.
-- One transaction rolled back; prints NOTICE 'rls_price_scans: ok' only if every case passed. Live-safe.

begin;

insert into public.roles (id, name, description, is_system, permissions, sort) values
  ('ps_view', 'منتجات عرض بس (اختبار أسعار المنافسين)', 'test', false, '{"products.view": "F"}'::jsonb, 98),
  ('ps_none', 'من غير منتجات (اختبار أسعار المنافسين)', 'test', false, '{"products.view": "N", "orders.view": "F"}'::jsonb, 99);
insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000192a1', 'ps-view.dev@ibtekr.local', '01000192a01'),
  ('00000000-0000-4000-8000-0000000192a2', 'ps-none.dev@ibtekr.local', '01000192a02'),
  ('00000000-0000-4000-8000-0000000192a3', 'ps-adm.dev@ibtekr.local', '01000192a03');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u where u.email like 'ps-%.dev@ibtekr.local';
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000000192a1', 'عرض المنتجات', 'ps-view.dev@ibtekr.local', '01000192a01', 'ps_view', 'active'),
  ('00000000-0000-4000-8000-0000000192a2', 'من غير منتجات', 'ps-none.dev@ibtekr.local', '01000192a02', 'ps_none', 'active'),
  ('00000000-0000-4000-8000-0000000192a3', 'أدمن الأسعار', 'ps-adm.dev@ibtekr.local', '01000192a03', 'admin', 'active');

-- the server's rows: three products, a read now, one 61 days old and one 59 days old
insert into public.products (id, sku, name, price) values (-19201, 'PS-1', 'منتج الاختبار 1', 1500), (-19202, 'PS-2', 'منتج الاختبار 2', 800), (-19203, 'PS-3', 'منتج الاختبار 3', 100);
insert into public.price_scans (product_id, sku, name, our_price, matches, seen) values
  (-19201, 'PS-1', 'منتج الاختبار 1', 1500, '[{"source": "a.example.com", "title": "شبهه", "link": "https://a.example.com/p", "price": 1250, "currency": "EGP", "stock": true, "thumb": null}]'::jsonb, '{"all": 5, "own": 1, "unpriced": 3}'::jsonb);
insert into public.price_scans (product_id, name, scanned_at) values (-19202, 'منتج الاختبار 2', now() - interval '61 days'), (-19203, 'منتج الاختبار 3', now() - interval '59 days');

do $$ begin
  -- one row a product; its shape's checks
  begin insert into public.price_scans (product_id, name) values (-19201, 'تاني'); raise exception 'case one row a product failed'; exception when unique_violation then null; end;
  begin insert into public.price_scans (product_id, name) values (-19299, 'منتج مش موجود'); raise exception 'case a read is a product''s failed'; exception when foreign_key_violation then null; end;
  begin update public.price_scans set matches = '{"a": 1}'::jsonb where product_id = -19201; raise exception 'case the matches are a list failed'; exception when check_violation then null; end;
  begin update public.price_scans set matches = (select jsonb_agg(jsonb_build_object('n', g)) from generate_series(1, 21) g) where product_id = -19201; raise exception 'case 20 matches at most failed'; exception when check_violation then null; end;
  begin update public.price_scans set seen = '[]'::jsonb where product_id = -19201; raise exception 'case the counts are an object failed'; exception when check_violation then null; end;
  begin update public.price_scans set name = 'اسم <b>' where product_id = -19201; raise exception 'case a name without tags failed'; exception when check_violation then null; end;
  begin update public.price_scans set name = '   ' where product_id = -19201; raise exception 'case a name is needed failed'; exception when check_violation then null; end;
  begin update public.price_scans set our_price = -1 where product_id = -19201; raise exception 'case our price is not negative failed'; exception when check_violation then null; end;
  -- the wipe's map: the products section's, and the older tables stay
  if not exists (select 1 from public.data_wipe_map() where section = 'products' and tbl = 'price_scans') then raise exception 'case the table is in the products wipe failed'; end if;
  if (select count(*) from public.data_wipe_map()) <> (select count(distinct tbl) from public.data_wipe_map()) then raise exception 'case no table twice in the wipe''s map failed'; end if;
  if not exists (select 1 from public.data_wipe_map() where section = 'marketing' and tbl = 'mkt_rival_ads')
     or not exists (select 1 from public.data_wipe_map() where section = 'inventory' and tbl = 'inv_lots')
     or not exists (select 1 from public.data_wipe_map() where section = 'logs' and tbl = 'ai_agent_state') then raise exception 'case the map keeps its older tables failed'; end if;
end $$;

set local role authenticated;

-- ================================================================ products.view: reads, writes nothing
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000192a1","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.price_scans where product_id in (-19201, -19202, -19203)) <> 3 then raise exception 'case products.view reads the prices failed'; end if;
  if (select matches -> 0 ->> 'source' from public.price_scans where product_id = -19201) <> 'a.example.com' then raise exception 'case the matches are read failed'; end if;
  begin insert into public.price_scans (product_id, name) values (-19203, 'من عضو'); raise exception 'case a member writes no read failed'; exception when insufficient_privilege then null; end;
  begin update public.price_scans set our_price = 1 where true; raise exception 'case a member edits no read failed'; exception when insufficient_privilege then null; end;
  begin delete from public.price_scans where true; raise exception 'case a member deletes no read failed'; exception when insufficient_privilege then null; end;
  begin perform public.data_cleanup('{}', '{}', '{}'); raise exception 'case a member cleans nothing failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ the admin: reads, and writes nothing either (the server's rows)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000192a3","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.price_scans where product_id in (-19201, -19202, -19203)) <> 3 then raise exception 'case the admin reads the prices failed'; end if;
  begin update public.price_scans set our_price = 1 where true; raise exception 'case the admin edits no read failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ no products.view (the orders alone): nothing
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000192a2","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.price_scans) <> 0 then raise exception 'case without products.view nothing is read failed'; end if;
end $$;

-- ================================================================ nobody signed in: the table is not theirs
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  begin perform 1 from public.price_scans limit 1; raise exception 'case anon reads nothing failed'; exception when insufficient_privilege then null; end;
end $$;

-- ================================================================ the server: read again, the clean-up, the product's own delete
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare r jsonb;
begin
  r := public.data_cleanup('{}', '{}', '{}');
  if not (r ? 'price_scans') or (r ->> 'price_scans')::int < 1 then raise exception 'case the clean-up counts the old reads failed: %', r; end if;
  if not (r ? 'rival_ads' and r ? 'sync_log' and r ? 'alerts' and r ? 'agent_notes' and r ? 'chats' and r ? 'studio_batches' and r ? 'video_jobs') then raise exception 'case the clean-up keeps its older rules failed: %', r; end if;
  if exists (select 1 from public.price_scans where product_id = -19202) then raise exception 'case a read older than 60 days goes failed'; end if;
  if (select count(*) from public.price_scans where product_id in (-19201, -19203)) <> 2 then raise exception 'case a later read stays failed'; end if;
  -- read again = the row replaced in place (the upsert the server makes)
  insert into public.price_scans (product_id, sku, name, our_price, matches, seen, scanned_at) values (-19203, 'PS-3', 'منتج الاختبار 3', 120, '[]'::jsonb, '{"all": 0}'::jsonb, now())
    on conflict (product_id) do update set our_price = excluded.our_price, matches = excluded.matches, seen = excluded.seen, scanned_at = excluded.scanned_at;
  if (select count(*) from public.price_scans where product_id = -19203) <> 1 or (select our_price from public.price_scans where product_id = -19203) <> 120
     or (select scanned_at from public.price_scans where product_id = -19203) < now() - interval '1 minute' then raise exception 'case a product read again is one row with the new read failed'; end if;
  -- a read goes with its product
  delete from public.products where id = -19201;
  if exists (select 1 from public.price_scans where product_id = -19201) then raise exception 'case a product''s read goes with it failed'; end if;
  if not exists (select 1 from public.price_scans where product_id = -19203) then raise exception 'case the other product''s read stays failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_price_scans: ok'; end $$;
rollback;
