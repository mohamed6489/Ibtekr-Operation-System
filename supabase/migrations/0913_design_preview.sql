-- P7: the design's own picture, the one the cart line, the order and the email show.
--
-- The page draws it with the same render.js the print file uses and uploads it; this is where its path is kept. A picture per design,
-- not per variant: a variant's own row has its own preview (each line of the cart shows the design it is). The name is fixed — a second
-- upload of the same design replaces the first, so a customer editing their design for an hour leaves one file, not two hundred.
alter table public.designs add column if not exists preview_path text;
-- the same shape every file in the designs bucket has: the design's own id, then a name
alter table public.designs drop constraint if exists designs_preview_path_check;
alter table public.designs add constraint designs_preview_path_check
  check (preview_path is null or preview_path ~ '^[0-9a-f-]{36}/preview\.png$');
