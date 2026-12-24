-- 0303 — the messages' read rule as a join (usage plan decision 28, 24 Dec — docs/superpowers/plans/2026-12-14-usage-architecture.md).
-- cs_messages_select called cs_conv_visible(conversation_id) on every row: a SECURITY DEFINER function (so never inlined) that looks
-- the conversation up — twice for a member with cs.view P — and asks has_perm, ≈ 14 buffers a row. A page of 1,000 messages took
-- ≈ 1.4 s (4,825 reads 6 → 24 Dec, ≈ 6,800 s — the database's biggest single cost; the light reload's read ≈ 0.5 s × 2,939 more).
-- The same rule written as «the conversation is one I can read» — the subquery on cs_conversations runs under its own policy as
-- the reader (cs_conversations_select: has_perm and is_admin once per statement) — lets the planner join once: ≈ 12 ms for the
-- same page on live. Who reads what does not change: the team's threads the admin's only, cs.view P the threads assigned to him,
-- N none, and a deleted message's trace nobody's (0272). The insert keeps cs_conv_visible (one row a write).
drop policy if exists cs_messages_select on public.cs_messages;
create policy cs_messages_select on public.cs_messages for select to authenticated
  using (kind <> 'gone' and exists (select 1 from public.cs_conversations c where c.id = conversation_id));
