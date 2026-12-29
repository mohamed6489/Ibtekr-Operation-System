-- P5 (PLAN section 10, `to_cart`): a design made several times at once is several lines of the cart — one row for each variant, its
-- own number and its own price. The design keeps the ids of the rows it made, so a second press of «أضف للسلة» reuses them instead of
-- adding the same variants again.

alter table public.designs
  add column if not exists lines jsonb not null default '[]'::jsonb;

comment on column public.designs.lines is 'the other rows this design made for the cart, [{id, no}], one per variant; [] for a design made once';
