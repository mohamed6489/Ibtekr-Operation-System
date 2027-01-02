-- 0464 · SF-037: the design's line in the cart, and a bundle sold as its pieces. The brief says 0393; 0393 and 0463 are
-- SF-020b's (the answers' labels and the thanks page's photos), so this is 0464 — migrations are append-only and a number
-- reused is a file overwritten. Brief: brief-SF-037-v1.md §2 and §3.
--   · sf_products.bundle — the kit's pieces and its discount, written by the studio (SF-041), read here and priced at the
--     moment of the call (bundle-rules.js), never stored as a price
--   · designs.site — which site the customer started the design from, 'old' or 'new'; empty reads as the old one
--   · order_items.design_id — the design a line carries, which the existing trigger closes when the order lands

-- the kit: { pieces: [{ product, variation, qty }], discount } or null. A shape that is not that is not a kit.
alter table public.sf_products add column if not exists bundle jsonb;

-- the kit's shape, as a function because a check may not hold a subquery
create or replace function public.sf_bundle_ok(b jsonb) returns boolean
language sql immutable
as $$
  select case
    when b is null then true
    when jsonb_typeof(b) <> 'object' then false
    when jsonb_typeof(b -> 'discount') <> 'number' then false
    when (b ->> 'discount')::numeric < 0 or (b ->> 'discount')::numeric > 90 then false
    when jsonb_typeof(b -> 'pieces') <> 'array' then false
    when jsonb_array_length(b -> 'pieces') not between 1 and 12 then false
    when exists (
      select 1 from jsonb_array_elements(b -> 'pieces') as one
      where jsonb_typeof(one) <> 'object'
        or (one ->> 'product') is null or (one ->> 'product') !~ '^[0-9]{1,18}$'
        or coalesce(one ->> 'qty', '1') !~ '^[0-9]{1,3}$'
    ) then false
    else true
  end
$$;
comment on function public.sf_bundle_ok(jsonb) is
  'شكل الطقم: { pieces: [{ product, variation, qty }] , discount } — 1 لـ 12 قطعة، وخصم 0 لـ 90.';

alter table public.sf_products drop constraint if exists sf_products_bundle_shape;
alter table public.sf_products add constraint sf_products_bundle_shape check (public.sf_bundle_ok(bundle));

comment on column public.sf_products.bundle is
  'الطقم: { pieces: [{ product, variation, qty }], discount } أو null. السعر بيتحسب وقت النداء من أسعار القطع.';

-- where the customer started the design: the return trip goes back to that site and nowhere else
alter table public.designs add column if not exists site text;
alter table public.designs drop constraint if exists designs_site_known;
alter table public.designs add constraint designs_site_known check (site is null or site in ('old', 'new'));
comment on column public.designs.site is
  'الموقع اللي الزبون بدأ منه التصميم: old أو new، والفاضي = القديم. عنوان الرجوع من القايمة المسموحة بس.';

-- the design a line carries: the trigger order_items_take_design closes it when the order lands
alter table public.order_items add column if not exists design_id uuid references public.designs (id) on delete set null;
create index if not exists order_items_design on public.order_items (design_id) where design_id is not null;
comment on column public.order_items.design_id is
  'التصميم اللي السطر بيحمله (SF-037). التريجر order_items_take_design بيقفله وبيحط رقم الأوردر.';
