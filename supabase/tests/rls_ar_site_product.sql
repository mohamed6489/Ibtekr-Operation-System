-- Tests for 0295 (docs/superpowers/plans/2026-12-23-autoreply-customers.md decision 3): the customers' «بيانات منتج من الموقع».
--   * one inquiry of the customers on the product's details with no mode picked, a shape ar_spec_ok takes, its variables the product's own;
--   * the insert again adds nothing. Depends on 0001 … 0295. One transaction, rolled back.
begin;
do $$
declare n int; t text;
begin
  select count(*) into n from public.ar_items where aud = 'customers' and kind = 'ask' and spec ->> 'el' = 'products' and spec ->> 'd' = 'details' and jsonb_array_length(spec -> 'modes') = 0;
  if n <> 1 then raise exception 'case one product inquiry failed: %', n; end if;
  select spec ->> 'text' into t from public.ar_items where id = 'a2940000-0000-4000-8000-000000000001';
  if t is null or t not like '%{المنتج}%' or t not like '%{السعر}%' or not public.ar_spec_ok('ask', (select spec from public.ar_items where id = 'a2940000-0000-4000-8000-000000000001')) then raise exception 'case its text failed'; end if;
  raise notice 'rls_ar_site_product: ok';
end $$;
rollback;
