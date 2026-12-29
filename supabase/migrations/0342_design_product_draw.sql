-- P5 (his review, 11:10 PM): the cups' engraving has to read on the cup, not on a white sheet. The page draws the product itself where
-- it has a picture of it — the mug today — so a product can say what the page should draw. `mug` stays the mug's own column (the hand
-- beside the design and the colour note belong to it); this one names the vessel: 'cup' is a glass, and null is the sheet as before.

alter table public.design_products
  add column if not exists draw text;

comment on column public.design_products.draw is 'what the page draws for this product: cup = a glass with the design etched into it; null = the design on its own sheet';
