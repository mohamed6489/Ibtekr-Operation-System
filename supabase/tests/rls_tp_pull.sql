-- Tests for 0353 («الطرف التالت» — the pull of a shop's products, T2): the writes the pull and the manager make, the way Postgres runs
-- them. The pull's upsert is ON CONFLICT (store_id, channel_ref) — what PostgREST sends for supabase-js' onConflict 'store_id,channel_ref'
-- — and it must find its index; two rows of the shop on one product of ours (its variations matched by name, or the product listed
-- twice) are two rows, not a refusal of the whole page; the manager's own link stays one row per product and never touches a pulled row;
-- the bookmark is the server's alone; and a row with no product of ours shows in the list (review T2-v1).
-- One transaction, rolled back; NOTICE 'rls_tp_pull: ok' only if every case passed. Live-safe: made-up members far from the team's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000353a01', 'tp-pull-manager.dev@ibtekr.local', '0100353a01'),
  ('00000000-0000-4000-8000-000000353a02', 'tp-pull-viewer.dev@ibtekr.local', '0100353a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000353a01', 'سحب طرف تالت إدارة', 'tp-pull-manager.dev@ibtekr.local', '0100353a01', 'ops', 'active', '{"thirdparty.view":"F","thirdparty.manage":"F"}'),
  ('00000000-0000-4000-8000-000000353a02', 'سحب طرف تالت عرض', 'tp-pull-viewer.dev@ibtekr.local', '0100353a02', 'ops', 'active', '{"thirdparty.view":"F","thirdparty.manage":"N"}');
insert into public.products (id, sku, name, status, lang) values (990353001, 'IBTTP0353', 'منتج سحب 0353', 'publish', 'en');

-- ------------------------------------------------------------------ 1 · the pull's own writes (the server — service_role)
do $$
declare sid bigint;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  -- the same shop row written twice (a second pull) is one row, updated — the upsert finds the ref index
  insert into public.tp_products (store_id, product_id, channel_ref, channel_sku, channel_name, method, state)
    values (sid, 990353001, 'v-0353-1', 'IBTTP0353', 'منتج سحب', 'sku', 'matched')
    on conflict (store_id, channel_ref) do update set state = excluded.state, channel_name = excluded.channel_name;
  insert into public.tp_products (store_id, product_id, channel_ref, channel_sku, channel_name, method, state)
    values (sid, 990353001, 'v-0353-1', 'IBTTP0353', 'منتج سحب تاني', 'sku', 'matched')
    on conflict (store_id, channel_ref) do update set state = excluded.state, channel_name = excluded.channel_name;
  if (select count(*) from public.tp_products where store_id = sid and channel_ref = 'v-0353-1') <> 1 then
    raise exception 'case the pull''s upsert keeps one row per shop row failed';
  end if;
  if (select channel_name from public.tp_products where store_id = sid and channel_ref = 'v-0353-1') <> 'منتج سحب تاني' then
    raise exception 'case the pull''s upsert updates the row failed';
  end if;
  -- two more rows of the shop on the same product of ours, with no variation of ours (matched by name): kept, not refused
  insert into public.tp_products (store_id, product_id, channel_ref, channel_name, method, state)
    values (sid, 990353001, 'v-0353-2', 'منتج سحب S', 'name', 'review'), (sid, 990353001, 'v-0353-3', 'منتج سحب M', 'name', 'review')
    on conflict (store_id, channel_ref) do update set state = excluded.state;
  if (select count(*) from public.tp_products where store_id = sid and product_id = 990353001) <> 3 then
    raise exception 'case two shop rows on one product of ours are two rows failed';
  end if;
  -- a row the pull could not match has no product of ours at all
  insert into public.tp_products (store_id, product_id, channel_ref, channel_name, method, state)
    values (sid, null, 'v-0353-4', 'حاجة مش عندنا', 'none', 'unmatched')
    on conflict (store_id, channel_ref) do update set state = excluded.state;
  -- the bookmark is the server's
  insert into public.tp_pull_state (store, cursor, page, done) values ('jumia', '100', 1, false)
    on conflict (store) do update set cursor = excluded.cursor;
end $$;

-- ------------------------------------------------------------------ 2 · the manager's own link: one manual row, and the pulled rows stay
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353a01","role":"authenticated"}';

do $$
declare sid bigint;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  perform public.tp_product_link('jumia', 990353001, 'MAN-0353', null, null, 'manual', 'ربط يدوي');
  perform public.tp_product_link('jumia', 990353001, 'MAN-0353-B', null, null, 'manual', 'ربط يدوي تاني');
  if (select count(*) from public.tp_products where store_id = sid and product_id = 990353001 and channel_ref is null) <> 1 then
    raise exception 'case the manual link is one row per product failed';
  end if;
  if (select channel_sku from public.tp_products where store_id = sid and product_id = 990353001 and channel_ref is null) <> 'MAN-0353-B' then
    raise exception 'case the manual link updates its own row failed';
  end if;
  if exists (select 1 from public.tp_products where store_id = sid and channel_ref is not null and method = 'manual') then
    raise exception 'case the manual link leaves the pulled rows as the pull wrote them failed';
  end if;
  -- the list shows the row with no product of ours, by the shop's own name, and every pulled row with its ref
  if not exists (select 1 from jsonb_array_elements(public.tp_products_list('jumia')) x
                  where x ->> 'channel_ref' = 'v-0353-4' and x ->> 'product_id' is null and x ->> 'product_name' = 'حاجة مش عندنا') then
    raise exception 'case the list shows a row with no product of ours failed';
  end if;
  if (select count(*) from jsonb_array_elements(public.tp_products_list('jumia')) x where x ->> 'channel_ref' like 'v-0353-%') <> 4 then
    raise exception 'case the list shows every pulled row failed';
  end if;
  -- the bookmark: no member reads or moves it
  begin
    perform 1 from public.tp_pull_state;
    raise exception 'case a member reads the bookmark failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ------------------------------------------------------------------ 3 · a member who cannot manage cannot link
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353a02","role":"authenticated"}';

do $$ begin
  begin
    perform public.tp_product_link('jumia', 990353001, 'X', null, null, 'manual', null);
    raise exception 'case a viewer links failed';
  exception when insufficient_privilege then null;
  end;
  -- the viewer reads the pulled columns the page shows (column grants, D11)
  perform channel_ref, channel_image, variation_id from public.tp_products limit 1;
end $$;

-- ------------------------------------------------------------------ 4 · «امسح كل حاجة»: the bookmark sits with the products it bookmarks
reset role;
do $$ begin
  if not exists (select 1 from public.data_wipe_map() m where m.section = 'products' and m.tbl = 'tp_pull_state') then
    raise exception 'case the wipe map holds tp_pull_state in the products failed';
  end if;
end $$;

do $$ begin raise notice 'rls_tp_pull: ok'; end $$;
rollback;
