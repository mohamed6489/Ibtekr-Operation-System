-- 0219 — the old conversations of a WhatsApp number linked by QR (Safwat 5 Dec — «عايز زرار لتحميل المحادثات القديمة»;
-- docs/superpowers/plans/2026-12-05-wa-any-number.md decision 5):
-- * cs_wa_state.history: the admin's ask on the number's bridge row — { days (7 · 30 · 90), asked_at, by, state (asked → loading →
--   done), linked_at, at, count, chats, done_at }. cs-wa writes it (wa_history, state, history); the bridge reads the days in the
--   answer to «state» and sends what WhatsApp hands the device linked again. The table stays the server's only (0042: no grant to a
--   member) — the admin reads the ask's days, state and counts through cs-wa «wa_status».
-- Re-runnable.

alter table public.cs_wa_state add column if not exists history jsonb;
alter table public.cs_wa_state drop constraint if exists cs_wa_state_history_check;
alter table public.cs_wa_state add constraint cs_wa_state_history_check check (history is null or jsonb_typeof(history) = 'object');
