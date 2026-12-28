-- 0323 — «منتجات بالكلام» (Safwat 26 Dec, voice 4:11 PM · his four decisions, 27 Dec): the assistant reads a move / a «شيل» / new products
-- from the member's words and resolves them to the products of one maker or one category. Both lookups filter the products mirror
-- (4,211 products, two language rows each) by a container, in the plan's own resolution on the server (_shared/product-plan.js
-- resolvePlan) and in the chat's count before anything runs. Neither had an index: both were a filtered scan of the mirror.
-- The trash rows are out of every step (decision 1: the assistant never deletes), so the maker's index skips them.
create index if not exists products_vendor_live_idx on public.products (vendor_id) where status <> 'trash';
create index if not exists products_cats_idx on public.products using gin (category_ids);
comment on index public.products_vendor_live_idx is 'a maker''s live products — the chat''s «منتجات Art Craft» and the plan''s resolution (0323, Safwat 27 Dec)';
comment on index public.products_cats_idx is 'a category''s products — the chat''s «منتجات قسم السجاد», the sub-categories'' counts and the plan''s resolution (0323, Safwat 27 Dec)';
