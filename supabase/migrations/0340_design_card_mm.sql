-- P5 (review of 09f046c2, second review, point 4): a product whose board holds many pieces — the memory game's twelve cards — is
-- designed on the board the page lays them out on, and the size of one piece is kept on its own row for the print file (P6).

alter table public.design_products
  add column if not exists card_mm jsonb;

comment on column public.design_products.card_mm is 'the print size of one piece, {w, h} in millimetres, where the board holds many (the memory game''s card); null elsewhere';

-- and the threads a sewn name is embroidered in (point 5 of the same review): the page's own eight, or the product's own list
alter table public.design_products
  add column if not exists threads jsonb;

comment on column public.design_products.threads is 'the thread colours a sewn name may be made in, [#rrggbb], from the page''s own list; null for a product that is not sewn';
