-- 0352 — «الطقم» (B2, 28 Dec): the studio's batch takes a fourth type, «Bundle» — a bundle of pieces that already live on the site,
-- sold together at one offer price (docs/superpowers/plans/2026-12-28-bundles.md; the money is app/js/pages/bundle-rules.js =
-- supabase/functions/_shared/bundle-rules.js). Two checks carry the type, and both are replaced here with the same list:
--   * studio_batches.type (0023) — the batch the studio's own page writes
--   * image_imports.batch_type (0027) — the studio's import row, written for the same batch
-- Rule D12: the whole list, read off the live constraints before this file was written — no value dropped, one added.
-- Nothing else changes: no table, no grant (0023's insert / update on studio_batches cover it), no policy, no data_wipe_map entry.
-- Re-runnable.

alter table public.studio_batches drop constraint if exists studio_batches_type_check;
alter table public.studio_batches add constraint studio_batches_type_check check (type in ('Simple', 'Variable', 'Bundle'));

alter table public.image_imports drop constraint if exists image_imports_batch_type_check;
alter table public.image_imports add constraint image_imports_batch_type_check check (batch_type in ('Simple', 'Variable', 'Bundle'));
