-- P3-fix1 (REVIEW points 7 and 8): what the product calls itself on the page's buttons, whether it is the mug whose hand is drawn
-- beside the design, and its own note under the colour. Rows, not code: no line of the page names a product.

alter table public.design_products
  add column if not exists name_buttons text[] not null default '{}',
  add column if not exists mug boolean not null default false,
  add column if not exists ink_note jsonb;

comment on column public.design_products.name_buttons is 'the product''s own short names on the page''s buttons, [ar, en] («عاين المج», «عاين الكوسترات»)';
comment on column public.design_products.mug is 'the mug alone: the hand drawn beside the design and the colour note belong to it';
comment on column public.design_products.ink_note is 'the product''s own line about its ink, {ar, en}';
