-- P3-fix2 (review of p3-fix1, point 2): the calendar's month is printed on the product's own sheet — under the picture on the wall
-- calendar, beside it on the desk one. Which one is the product's own row, not a name in the page.

alter table public.design_products
  add column if not exists layout text;

comment on column public.design_products.layout is 'the page''s own layout of the month, «under» (under the picture) or «beside» (beside it)';
