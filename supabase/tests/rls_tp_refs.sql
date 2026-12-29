-- Tests for 0353 v2 (T2 — the manager's three decisions on a row the pull wrote): «أكّد المطابقة» · «اربط بمنتج» · «فك» — and the two
-- marks the pull keeps (seen_at · gone). The rules: a confirm turns a «محتاجة مراجعة» row into a manual link by its ref; a link by ref
-- joins a «مش لاقيينه» row to a product of ours (and its variation); a «فك» takes the link off, keeps the row, and says the admin
-- refused it — the pull never links it again. The list the page reads shows the marks, and a member without thirdparty.manage can do none
-- of the three. One transaction, rolled back; NOTICE 'rls_tp_refs: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000353b01', 'tp-refs-manager.dev@ibtekr.local', '0100353b01'),
  ('00000000-0000-4000-8000-000000353b02', 'tp-refs-viewer.dev@ibtekr.local', '0100353b02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000353b01', 'قرارات طرف تالت', 'tp-refs-manager.dev@ibtekr.local', '0100353b01', 'ops', 'active', '{"thirdparty.view":"F","thirdparty.manage":"F"}'),
  ('00000000-0000-4000-8000-000000353b02', 'عرض طرف تالت', 'tp-refs-viewer.dev@ibtekr.local', '0100353b02', 'ops', 'active', '{"thirdparty.view":"F","thirdparty.manage":"N"}');
insert into public.products (id, sku, name, status, lang) values
  (990353101, 'IBTTP353A', 'منتج قرار أ', 'publish', 'en'),
  (990353102, 'IBTTP353B', 'منتج قرار ب', 'publish', 'en');
-- a live variation of «ب» (review T2-v3: «اربط بمنتج» takes a variation of the product it links, nothing else)
insert into public.products (id, sku, name, status, lang, type, raw) values (990353110, 'IBTTP353B-S', 'منتج قرار ب — S', 'publish', 'en', 'variation', '{"parent_id":990353102}');

-- the pull's rows: one for review (a name that agrees), one with nothing, one linked by its SKU
do $$
declare sid bigint;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  insert into public.tp_products (store_id, product_id, channel_ref, channel_sku, channel_name, method, state, seen_at)
    values (sid, 990353101, 'r-353-1', 'X-1', 'اسم قريب', 'name', 'review', now()),
           (sid, null,      'r-353-2', 'X-2', 'مالوش', 'none', 'unmatched', now()),
           (sid, 990353101, 'r-353-3', 'IBTTP353A', 'منتج قرار أ', 'sku', 'matched', now());
end $$;

-- ------------------------------------------------------------------ a member without thirdparty.manage does none of the three
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353b02","role":"authenticated"}';
do $$
begin
  begin perform public.tp_product_confirm('jumia', 'r-353-1'); raise exception 'case a viewer confirms failed';
  exception when insufficient_privilege then null; end;
  begin perform public.tp_product_link_ref('jumia', 'r-353-2', 990353102); raise exception 'case a viewer links failed';
  exception when insufficient_privilege then null; end;
  begin perform public.tp_product_unlink_ref('jumia', 'r-353-3'); raise exception 'case a viewer unlinks failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ------------------------------------------------------------------ the manager
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353b01","role":"authenticated"}';
do $$
declare sid bigint; v jsonb;
begin
  select id into sid from public.tp_stores where key = 'jumia';

  -- «أكّد»: the review row becomes a manual link, and it is stamped
  v := public.tp_product_confirm('jumia', 'r-353-1');
  if (select state from public.tp_products where store_id = sid and channel_ref = 'r-353-1') <> 'matched' then
    raise exception 'case confirm makes the row matched failed';
  end if;
  if (select method from public.tp_products where store_id = sid and channel_ref = 'r-353-1') <> 'manual' then
    raise exception 'case confirm says manual failed';
  end if;
  if (select confirmed_at from public.tp_products where store_id = sid and channel_ref = 'r-353-1') is null then
    raise exception 'case confirm stamps the moment failed';
  end if;

  -- «اربط بمنتج»: the unmatched row joins a product of ours, and its variation when it is one
  v := public.tp_product_link_ref('jumia', 'r-353-2', 990353102, '990353110');
  if (select product_id from public.tp_products where store_id = sid and channel_ref = 'r-353-2') <> 990353102 then
    raise exception 'case link by ref joins the product failed';
  end if;
  if (select variation_id from public.tp_products where store_id = sid and channel_ref = 'r-353-2') <> '990353110' then
    raise exception 'case link by ref keeps the variation failed';
  end if;
  if (select state from public.tp_products where store_id = sid and channel_ref = 'r-353-2') <> 'matched' then
    raise exception 'case link by ref makes the row matched failed';
  end if;

  -- «فك»: the link comes off, the row stays, and it says the admin refused it
  v := public.tp_product_unlink_ref('jumia', 'r-353-3');
  if (select product_id from public.tp_products where store_id = sid and channel_ref = 'r-353-3') is not null then
    raise exception 'case unlink by ref takes the product off failed';
  end if;
  if (select state from public.tp_products where store_id = sid and channel_ref = 'r-353-3') <> 'unmatched' then
    raise exception 'case unlink by ref says unmatched failed';
  end if;
  if (select link_refused from public.tp_products where store_id = sid and channel_ref = 'r-353-3') is not true then
    raise exception 'case unlink by ref marks the refusal failed';
  end if;
  if (select count(*) from public.tp_products where store_id = sid and channel_ref = 'r-353-3') <> 1 then
    raise exception 'case unlink by ref keeps the row failed';
  end if;

  -- a ref that is not there is refused, not silently ignored
  begin perform public.tp_product_confirm('jumia', 'no-such-ref'); raise exception 'case a ref that is not there failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tp_product_unlink_ref('jumia', 'no-such-ref'); raise exception 'case an unlink of a ref that is not there failed';
  exception when invalid_parameter_value then null; end;

  -- the list the page reads says the marks, and «مش لاقيينه» shows without a product of ours
  if not exists (select 1 from jsonb_array_elements(public.tp_products_list('jumia')) x
    where x ->> 'channel_ref' = 'r-353-3' and (x ->> 'link_refused')::boolean is true and x ->> 'state' = 'unmatched') then
    raise exception 'case the list shows the refusal failed';
  end if;
  if not exists (select 1 from jsonb_array_elements(public.tp_products_list('jumia')) x where x ->> 'seen_at' is not null) then
    raise exception 'case the list shows when the row was seen failed';
  end if;
end $$;

-- ------------------------------------------------------------------ the pull's marks: gone is a flag, never a delete
reset role; -- the pull writes as the server
set local role service_role;
do $$
declare sid bigint;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  update public.tp_products set gone = true where store_id = sid and channel_ref = 'r-353-1';
  if (select count(*) from public.tp_products where store_id = sid and channel_ref = 'r-353-1') <> 1 then
    raise exception 'case a gone row is kept failed';
  end if;
  if not exists (select 1 from jsonb_array_elements(public.tp_products_list('jumia')) x where x ->> 'channel_ref' = 'r-353-1' and (x ->> 'gone')::boolean is true) then
    raise exception 'case the list shows a gone row failed';
  end if;
end $$;


-- ------------------------------------------------------------------ v3 (review T2-v2): the page is one statement, the decision survives it, and «فك» leaves the shop's rows
-- H2: a page whose rows do not all carry the same keys is written whole (the refused row's short object used to write NULL into `method`
-- and the database refused the page — 23502). H1: a row a member confirmed keeps their link over the pull, whatever the rules say now.
do $$
declare sid bigint; out jsonb; r record;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  insert into public.products (id, sku, name, status, lang) values (990353103, 'IBTTP353C', 'منتج قرار ج', 'publish', 'en');
  -- a row the admin confirmed by hand, and a row they refused
  insert into public.tp_products (store_id, product_id, channel_ref, channel_name, method, state, confirmed_at)
    values (sid, 990353103, 'w-353-1', 'متأكد', 'manual', 'matched', now());
  insert into public.tp_products (store_id, product_id, channel_ref, channel_name, method, state, link_refused)
    values (sid, null, 'w-353-2', 'مرفوض', 'none', 'unmatched', true);
  -- one page: the rules matched w-353-1 by name this time, and w-353-2's object is short (the shape that broke v2)
  out := public.tp_pull_write('jumia', jsonb_build_array(
    jsonb_build_object('channel_ref', 'w-353-1', 'channel_sku', 'X-1', 'channel_name', 'متأكد', 'product_id', 990353103, 'variation_id', null,
      'method', 'name', 'state', 'review', 'price', 100, 'margin_pct', 20),
    jsonb_build_object('channel_ref', 'w-353-2', 'channel_sku', 'X-2')), now());
  if out is null then raise exception 'case the mixed page was written failed'; end if;
  -- the counts are the states really saved: the confirmed row is still matched, the refused one still unmatched
  if (out ->> 'matched')::int <> 1 or (out ->> 'unmatched')::int <> 1 then
    raise exception 'case the page counts what was saved failed: %', out;
  end if;
  select state, method, product_id, confirmed_at is not null as confirmed, link_refused into r
    from public.tp_products where store_id = sid and channel_ref = 'w-353-1';
  if r.state <> 'matched' or r.method <> 'manual' or r.product_id <> 990353103 or not r.confirmed then
    raise exception 'case the pull wrote over the confirmed row failed: % % % %', r.state, r.method, r.product_id, r.confirmed;
  end if;
  select state, method, product_id, link_refused into r from public.tp_products where store_id = sid and channel_ref = 'w-353-2';
  if r.state <> 'unmatched' or r.method <> 'none' or r.product_id is not null or not r.link_refused then
    raise exception 'case the pull wrote over the refused row failed';
  end if;
  -- and the shop's own columns are written either way
  if not exists (select 1 from public.tp_products where store_id = sid and channel_ref = 'w-353-2' and channel_sku = 'X-2') then
    raise exception 'case the shop columns were not written failed';
  end if;
end $$;

-- H3: the rows the shop did not carry in this cycle are «اتشال من المتجر» — judged by the cycle's own start, never by this press's
do $$
declare sid bigint; n int;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  update public.tp_products set seen_at = '2026-12-01T00:00:00Z', gone = false where store_id = sid and channel_ref = 'w-353-2';
  update public.tp_products set seen_at = '2026-12-29T00:00:00Z', gone = false where store_id = sid and channel_ref = 'w-353-1';
  n := public.tp_pull_gone('jumia', '2026-12-20T00:00:00Z');
  if n < 1 then raise exception 'case gone marked nothing failed'; end if;
  if not (select gone from public.tp_products where store_id = sid and channel_ref = 'w-353-2') then
    raise exception 'case a row not seen this cycle is not gone failed';
  end if;
  if (select gone from public.tp_products where store_id = sid and channel_ref = 'w-353-1') then
    raise exception 'case a row seen this cycle was marked gone failed';
  end if;
  if public.tp_pull_gone('jumia', null) <> 0 then raise exception 'case a cycle with no start marked rows failed'; end if;
end $$;

-- the two pull statements are the server's: a member never calls them
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353b01","role":"authenticated"}';
do $$
begin
  begin perform public.tp_pull_write('jumia', '[]'::jsonb, now()); raise exception 'case a member wrote a pull page failed';
  exception when insufficient_privilege then null; end;
  begin perform public.tp_pull_gone('jumia', now()); raise exception 'case a member marked rows gone failed';
  exception when insufficient_privilege then null; end;
end $$;

-- H4: «فك» from a product's row takes the manager's own link off and leaves the shop's rows where they are
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353b01","role":"authenticated"}';
reset role; -- the manual row is seeded as the server (a member writes rows only through the RPCs)
set local role service_role;
do $$
declare sid bigint;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  insert into public.tp_products (store_id, product_id, channel_ref, channel_name, method, state)
    values (sid, 990353103, null, 'ربط بإيد', 'manual', 'matched');
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353b01","role":"authenticated"}';
do $$
declare sid bigint; v jsonb;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  v := public.tp_product_unlink('jumia', 990353103);
  if (v ->> 'removed')::int <> 1 then raise exception 'case unlink removed % rows failed', v ->> 'removed'; end if;
  if exists (select 1 from public.tp_products where store_id = sid and channel_ref = 'w-353-1') = false then
    raise exception 'case unlink took the shop row with it failed';
  end if;
end $$;

-- H7: the variations of a product, for «اربط بمنتج» — its own, not trashed, and never the Arabic copy
reset role; -- the products are seeded as the server
set local role service_role;
do $$
begin
  insert into public.products (id, sku, name, status, lang, type, raw) values
    (990353104, 'IBTTP353P', 'منتج بألوان', 'publish', 'en', 'variable', '{"id":990353104}'),
    (990353105, 'IBTTP353V1', 'منتج بألوان — أحمر', 'publish', 'en', 'variation', '{"parent_id":990353104}'),
    (990353106, 'IBTTP353V2', 'منتج بألوان — أزرق', 'trash', 'en', 'variation', '{"parent_id":990353104}'),
    (990353107, 'IBTTP353V3', 'نسخة عربي', 'publish', 'ar', 'variation', '{"parent_id":990353104}');
  -- review T2-v3: the Arabic copy of an English product, and a trashed product — never a product to link to
  insert into public.products (id, sku, name, status, lang, translation_ids) values
    (990353108, 'IBTTP353A', 'منتج قرار أ بالعربي', 'publish', 'ar', '{"en":990353101,"ar":990353108}'),
    (990353109, 'IBTTP353T', 'منتج ممسوح', 'trash', 'en', null);
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000353b01","role":"authenticated"}';
do $$
declare out jsonb; pid bigint := 990353104;
begin
  out := public.tp_product_variations(pid);
  if jsonb_array_length(out) <> 1 then raise exception 'case variations of a product failed: %', out; end if;
  if out -> 0 ->> 'sku' <> 'IBTTP353V1' then raise exception 'case the wrong variation came back: %', out -> 0 ->> 'sku'; end if;
end $$;

-- review T2-v3: «اربط بمنتج» takes one of our records only, and a variation of THAT product (the manager, as above)
do $$
declare sid bigint; v jsonb;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  -- the variation row as the product, the Arabic copy, a trashed product: refused
  begin perform public.tp_product_link_ref('jumia', 'r-353-2', 990353105, null); raise exception 'case a variation as the product failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.tp_product_link_ref('jumia', 'r-353-2', 990353108, null); raise exception 'case the Arabic copy as the product failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.tp_product_link_ref('jumia', 'r-353-2', 990353109, null); raise exception 'case a trashed product failed';
  exception when sqlstate '22023' then null; end;
  -- a variation of another product, a trashed one, the Arabic copy's: refused; its own live one: linked
  begin perform public.tp_product_link_ref('jumia', 'r-353-2', 990353101, '990353105'); raise exception 'case another product''s variation failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.tp_product_link_ref('jumia', 'r-353-2', 990353104, '990353106'); raise exception 'case a trashed variation failed';
  exception when sqlstate '22023' then null; end;
  v := public.tp_product_link_ref('jumia', 'r-353-2', 990353104, '990353105');
  if v ->> 'variation_id' <> '990353105' or (v ->> 'product_id')::bigint <> 990353104 then raise exception 'case its own variation failed: %', v; end if;
end $$;

-- review T2-v3: the manager's price and margin («السعر» — tp_price_set) are never written over by a pull
reset role;
set local role service_role;
do $$
declare sid bigint; r record;
begin
  select id into sid from public.tp_stores where key = 'jumia';
  update public.tp_products set price = 500, margin_pct = 20 where store_id = sid and channel_ref = 'r-353-3';
  perform public.tp_pull_write('jumia', jsonb_build_array(jsonb_build_object('channel_ref', 'r-353-3', 'channel_sku', 'IBTTP353A',
    'channel_name', 'منتج قرار أ', 'channel_image', null, 'product_id', 990353101, 'variation_id', null, 'method', 'sku', 'state', 'matched')), now());
  select price, margin_pct into r from public.tp_products where store_id = sid and channel_ref = 'r-353-3';
  if r.price is distinct from 500 or r.margin_pct is distinct from 20 then raise exception 'case the pull keeps the manager''s price failed: % · %', r.price, r.margin_pct; end if;
end $$;

do $$ begin raise notice 'rls_tp_refs: ok'; end $$;
rollback;
