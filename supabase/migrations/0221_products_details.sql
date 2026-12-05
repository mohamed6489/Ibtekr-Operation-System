-- 0221 — «المنتجات › التفاصيل» in the reports (Safwat 5 Dec — «عايزن نضيف لعنصر المنتج في نوع البيانات "التفاصيل" و في الوضع …
-- "السعر والمقاس والألوان والخامة والوزن والستايل" و في حالة الاختيار بيجيبلي الخامات اللي في الموقع و الالوان اللي في الموقع و المقاسات …
-- و لو سعر يخلي المستخدم يحط حد ادني و حد اقصي و لو استيل يجبلو الاستيالت الموجودة» and «في التقرير نطبق ده بشكل منظم»;
-- docs/superpowers/plans/2026-12-05-products-types.md phase B):
--   * products.attrs — the product's own attributes on the site, read by woo-sync / woo-webhook (writeProducts → attrsOf; GET only):
--     { colors: [..], size: [..], material: [..], style: [..] } by the site's own names (each list ≤ 30, a name ≤ 60). {} = read, none
--     of them; null = not read yet (every row before this) — the delta products pull reads those by their ids (attrsBackfill), 300 a
--     run, so they come in by themselves. The members read it with the rest of the mirror (the table's select grant, RLS
--     products.view) — public product data, nothing about a customer or a maker's money;
--   * report_spec_ok: a report's state may be up to 400 characters — a detail keeps the values picked under it in its state
--     ('price:1000..3000' · 'colors:Black|Beige'), still without < > or control characters.
-- Additive (a nullable column; the old code reads and writes as before). Re-runnable. Apply before woo-sync / woo-webhook are deployed
-- with attrsOf (their product upsert names the column).

alter table public.products add column if not exists attrs jsonb;
alter table public.products drop constraint if exists products_attrs_shape;
alter table public.products add constraint products_attrs_shape check (attrs is null or (jsonb_typeof(attrs) = 'object' and length(attrs::text) <= 20000));

create or replace function public.report_spec_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'parts') <> 'array' then return false; end if;
  if jsonb_array_length(p -> 'parts') not between 1 and 6 or length(p::text) > 20000 then return false; end if;
  for x in select * from jsonb_array_elements(p -> 'parts') loop
    if jsonb_typeof(x) <> 'object' then return false; end if;
    if coalesce(x ->> 'element', '') !~ '^[a-z][a-z0-9_]{0,23}$' or coalesce(x ->> 'type', '') !~ '^[a-z][a-z0-9_]{0,23}$' then return false; end if;
    if jsonb_typeof(x -> 'states') <> 'array' or jsonb_array_length(x -> 'states') not between 1 and 40 then return false; end if;
    -- 0221: up to 400 (a detail with its values — 'colors:Black|Beige'); was 80
    if exists (select 1 from jsonb_array_elements(x -> 'states') s where jsonb_typeof(s) <> 'string' or char_length(s #>> '{}') not between 1 and 400 or (s #>> '{}') ~ '[<>[:cntrl:]]') then return false; end if;
    if x ? 'items' then
      if jsonb_typeof(x -> 'items') <> 'array' or jsonb_array_length(x -> 'items') > 200 then return false; end if;
      if exists (select 1 from jsonb_array_elements(x -> 'items') s where jsonb_typeof(s) <> 'string' or char_length(s #>> '{}') not between 1 and 160 or (s #>> '{}') ~ '[<>[:cntrl:]]') then return false; end if;
    end if;
    if x ? 'filters' and not public.cs_filters_ok(x -> 'filters') then return false; end if;
  end loop;
  return true;
exception when others then return false;
end $$;
revoke execute on function public.report_spec_ok(jsonb) from public, anon;
grant execute on function public.report_spec_ok(jsonb) to authenticated, service_role;
