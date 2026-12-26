-- Tests for 0296 (docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 7–12): the customers' «معلومات إبتكر».
--   * the eight replies, in a shape ar_spec_ok takes; the words added once; «order» and «التأكيد» off the two they misled;
--   * ar_ship_cost: the usual cost of a governorate — free, old, deleted and other governorates' orders out; the lower of two as usual; null for none;
--   * ar_sale_count: published, not trashed, one row a product, really reduced; both functions the server's only.
-- Depends on 0001 … 0296. One transaction, rolled back.
begin;
do $$
declare n int; c numeric; b int;
begin
  select count(*) into n from public.ar_items where id::text like 'a2960000-%' and aud = 'customers' and active and public.ar_spec_ok(kind, spec);
  if n <> 8 then raise exception 'case the eight replies failed: %', n; end if;
  if not (select spec -> 'keys' @> '["مفيش رد"]' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000082')
    or (select spec -> 'keysEn' @> '["order"]' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000016')
    or (select spec -> 'keys' @> '["التاكيد"]' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000059') then raise exception 'case the words failed'; end if;
  if exists (select 1 from public.ar_items i where aud = 'customers' and (select count(*) from jsonb_array_elements(i.spec -> 'keys')) <> (select count(distinct w) from jsonb_array_elements(i.spec -> 'keys') w)) then raise exception 'case a word twice failed'; end if;
  if (select spec ->> 'text' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000080') not like '%{مدة_التوصيل}%' then raise exception 'case the delivery time failed'; end if;

  insert into public.orders (id, number, customer_name, status, placed_at, customer_state, raw) values
    (990001, '990001', 'ع', 'مكتمل', now() - interval '5 days', 'EG-99', '{"shipping_lines":[{"total":"160"}]}'), (990002, '990002', 'ع', 'مكتمل', now() - interval '6 days', 'EG-99', '{"shipping_lines":[{"total":"160.00"}]}'),
    (990003, '990003', 'ع', 'مكتمل', now() - interval '7 days', 'EG-99', '{"shipping_lines":[{"total":"800"}]}'), (990004, '990004', 'ع', 'مكتمل', now() - interval '7 days', 'EG-99', '{"shipping_lines":[{"total":"0"}]}'),
    (990005, '990005', 'ع', 'مكتمل', now() - interval '400 days', 'EG-99', '{"shipping_lines":[{"total":"90"}]}'), (990006, '990006', 'ع', 'مكتمل', now() - interval '3 days', 'EG-98', '{"shipping_lines":[{"total":"70"}]}'),
    (990007, '990007', 'ع', 'مكتمل', now() - interval '3 days', 'EG-98', '{"shipping_lines":[{"total":"50"}]}'), (990008, '990008', 'ع', 'مكتمل', now() - interval '3 days', 'EG-97', '{"shipping_lines":null}');
  select public.ar_ship_cost('EG-99') into c; if c is distinct from 160 then raise exception 'case the usual cost failed: %', c; end if;
  select public.ar_ship_cost('EG-98') into c; if c is distinct from 50 then raise exception 'case the lower of two failed: %', c; end if;
  select public.ar_ship_cost('EG-97') into c; if c is not null then raise exception 'case none failed: %', c; end if;

  select public.ar_sale_count() into b;
  insert into public.products (id, sku, name, status, lang, regular_price, sale_price) values (990001, 'T1', 'a', 'publish', 'en', 200, 100), (990002, 'T2', 'b', 'publish', 'ar', 200, 100), (990003, 'T3', 'c', 'draft', 'en', 200, 100), (990004, 'T4', 'd', 'publish', 'en', 200, null), (990005, 'T5', 'e', 'publish', 'en', 100, 100);
  if public.ar_sale_count() <> b + 1 then raise exception 'case the offers failed: % then %', b, public.ar_sale_count(); end if;

  if has_function_privilege('authenticated', 'public.ar_ship_cost(text)', 'execute') or has_function_privilege('anon', 'public.ar_ship_cost(text)', 'execute')
    or has_function_privilege('authenticated', 'public.ar_sale_count()', 'execute') or not has_function_privilege('service_role', 'public.ar_sale_count()', 'execute') then raise exception 'case the grants failed'; end if;
  raise notice 'rls_ar_customer_info: ok';
end $$;
rollback;
