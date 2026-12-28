-- 0918 (P7/P9): the reviewer sees the design he is approving. The team's grant on `designs` was the row's state only — number, status,
-- order, line — so the review popup could say «D-1052 · مستني المراجعة» and nothing else. A reviewer who cannot see the drawing is
-- approving a mug he has not looked at (the owner, 28 Dec: «التصميم نفسه في بوب أب المراجعة … FINAL مايتقبلش من غيره»).
--
-- What is granted is the drawing and the place it prints in, and nothing of the customer: no token, no notes, no photos' paths, no price.
grant select (doc, doc_version, doc_at, area_id, design_product_id, preview_path) on public.designs to authenticated;

comment on column public.designs.doc is 'the design itself (the customer''s document). The review reads it to draw the design it approves; the customer''s token is not in it';
