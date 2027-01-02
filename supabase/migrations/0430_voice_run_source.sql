-- 0430 — «البائع الذكي»: a voice run is written with its own source (Safwat 29 Dec — «جرب بنفسك من علي السيستم لغاية ما تولد صوت»; the plan
-- docs/superpowers/plans/2026-12-26-smart-seller.md «التاسك 5»). 0316 widened ai_runs.action with 'voice' and its ai_voice_take() writes
-- source 'voice' too, which ai_runs_source_check (0126) never took: every reservation failed (23514), so not one line could be made. The
-- check takes 'voice' beside the others, nothing else changes, and no row is touched. Re-runnable.
alter table public.ai_runs drop constraint if exists ai_runs_source_check;
alter table public.ai_runs add constraint ai_runs_source_check
  check (source is null or source in ('data', 'image', 'product', 'studio', 'tool', 'edit', 'import', 'campaign', 'template', 'post', 'buyer', 'video', 'chat', 'filter', 'agent', 'trends', 'research', 'voice'));
