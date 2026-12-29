-- P3-fix2 (REVIEW-P3-fix1 point 6): the choices a product starts on — the t-shirt's white, men's, L — are the page's own rows
-- (page/products.js `opts`), so the product's row carries them and the customer never reaches the cart with an empty size.

alter table public.design_products
  add column if not exists opts jsonb not null default '{}'::jsonb;

comment on column public.design_products.opts is 'the choices a design starts on, {field key: value}, from the page''s own product row';
