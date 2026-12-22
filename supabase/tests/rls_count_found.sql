-- Rule tests for the count's found pieces, its zone joins and its cancel (count-add-piece, Safwat 22 Dec —
-- docs/superpowers/plans/2026-12-22-count-add-piece.md). No migration: the rules of 0044 / 0107 as the page now uses them.
--   decision 1: a piece found in the count = a lot with NO move and a line counted as typed — «في السيستم» is the server's 0, and the
--     approval (inv_count_approve: counted − on hand) brings it in once, a «تسوية جرد» move with the line's note; one taken out again
--     (counted 0, its lot closed) adds nothing.
--   decision 5: a piece that entered the zone after the count started joins it — on conflict (count_id, lot_id) do nothing.
--   decision 3: «إلغاء الجرد» = status «cancelled» by a member with inventory.edit (a paused count too); its lines are frozen after it.
-- Runs in one transaction and rolls back; prints NOTICE 'rls_count_found: ok' only if every case passed. Live-safe: everything it
-- makes (three made-up members, the lots, the counts) is rolled back.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000001c1', 'found-ops.dev@ibtekr.local', '01000001c01'),
  ('00000000-0000-4000-8000-0000000001c2', 'found-adm.dev@ibtekr.local', '01000001c02'),
  ('00000000-0000-4000-8000-0000000001c3', 'found-view.dev@ibtekr.local', '01000001c03');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u
where u.id in ('00000000-0000-4000-8000-0000000001c1', '00000000-0000-4000-8000-0000000001c2', '00000000-0000-4000-8000-0000000001c3');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000001c1', 'جرد قطع عمليات', 'found-ops.dev@ibtekr.local', '01000001c01', 'ops', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000001c2', 'جرد قطع أدمن', 'found-adm.dev@ibtekr.local', '01000001c02', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000001c3', 'جرد قطع مشاهد', 'found-view.dev@ibtekr.local', '01000001c03', 'viewer', 'active', '{}');

create temp table found_ids (k text primary key, v text) on commit drop;
grant all on found_ids to authenticated;

-- ================================================================ ops (inventory.edit F, no approve): the count, a found piece, a join

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001c1","role":"authenticated"}', true);

do $$
declare l uuid; f uuid; g uuid; late uuid; n bigint;
begin
  -- a piece in the hub (2 pieces) and the count that holds it
  insert into public.inv_lots (reason, status, sku, name, loc, cost) values ('متاح للبيع', 'متاح', 'IBT-FOUND-01', 'قطعة في المخزن', 'R', 100) returning id into l;
  insert into public.inv_moves (lot_id, type, qty, label, reason) values (l, 'in', 2, 'دخول — للبيع', 'متاح للبيع');
  insert into public.inv_counts (zone) values ('المرتجعات R') returning id into n;
  insert into public.inv_count_lines (count_id, lot_id, system) values (n, l, 0);
  if (select system from public.inv_count_lines where count_id = n and lot_id = l) <> 2 then raise exception 'case the system figure is the server''s failed'; end if;
  -- decision 1: a found piece — a lot with no move (0 pieces) and its line counted 3; «في السيستم» is 0 whatever the member sends
  insert into public.inv_lots (reason, status, sku, name, loc, cost, note, ref) values ('متاح للبيع', 'متاح', 'IBT-FOUND-02', 'قطعة لقيناها', 'R', 0, 'اتلقت في الجرد', 'CNT-' || n) returning id into f;
  insert into public.inv_count_lines (count_id, lot_id, system, counted, note) values (n, f, 99, 3, 'اتلقت في الجرد');
  if (select system from public.inv_count_lines where count_id = n and lot_id = f) <> 0 then raise exception 'case a found piece is 0 in the system failed'; end if;
  if public.inv_lot_on_hand(f) <> 0 then raise exception 'case a found piece is not in the hub before the approval failed'; end if;
  -- a second found piece, taken out again before the approval: counted 0 and its lot closed
  insert into public.inv_lots (reason, status, sku, name, loc, cost, note) values ('تصوير', 'مستني تصوير', 'IBT-FOUND-03', 'قطعة اتشالت', 'P', 0, 'اتلقت في الجرد') returning id into g;
  insert into public.inv_count_lines (count_id, lot_id, system, counted, note) values (n, g, 0, 1, 'اتلقت في الجرد');
  update public.inv_count_lines set counted = 0, note = 'اتشالت من الجرد' where count_id = n and lot_id = g;
  update public.inv_lots set closed_at = now() where id = g and closed_at is null;
  if (select closed_at from public.inv_lots where id = g) is null then raise exception 'case a found lot taken out is closed failed'; end if;
  -- decision 5: a piece that entered after the count started joins it; joining it again changes nothing (on conflict do nothing)
  insert into public.inv_lots (reason, status, sku, name, loc, cost) values ('متاح للبيع', 'متاح', 'IBT-FOUND-04', 'قطعة دخلت بعده', 'R', 50) returning id into late;
  insert into public.inv_moves (lot_id, type, qty, label, reason) values (late, 'in', 4, 'دخول — للبيع', 'متاح للبيع');
  insert into public.inv_count_lines (count_id, lot_id, system) values (n, late, 0) on conflict (count_id, lot_id) do nothing;
  insert into public.inv_count_lines (count_id, lot_id, system, counted) values (n, late, 0, 7) on conflict (count_id, lot_id) do nothing;
  if (select system from public.inv_count_lines where count_id = n and lot_id = late) <> 4 or (select counted from public.inv_count_lines where count_id = n and lot_id = late) is not null then
    raise exception 'case a late piece joins with its pieces now, once failed'; end if;
  -- the real piece counted as the system has it (2) — no difference
  update public.inv_count_lines set counted = 2 where count_id = n and lot_id = l;
  -- ops does not approve (inventory.approve)
  begin
    perform public.inv_count_approve(n);
    raise exception 'case ops does not approve failed';
  exception when insufficient_privilege then null;
  end;
  insert into found_ids values ('count', n::text), ('lot', l::text), ('found', f::text), ('gone', g::text), ('late', late::text);
end $$;

-- ================================================================ a viewer (inventory.edit N): no found piece, no cancel

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001c3","role":"authenticated"}', true);
do $$
declare n bigint := (select v::bigint from found_ids where k = 'count'); rc int;
begin
  begin
    insert into public.inv_lots (reason, status, sku, name, note) values ('متاح للبيع', 'متاح', 'IBT-FOUND-09', 'قطعة مشاهد', 'اتلقت في الجرد');
    raise exception 'case a viewer adds no found piece failed';
  exception when insufficient_privilege then null;
  end;
  update public.inv_counts set status = 'cancelled' where id = n and status = 'open';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'case a viewer does not cancel a count failed'; end if;
end $$;

-- ================================================================ admin: the approval brings the found piece in — once

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001c2","role":"authenticated"}', true);
do $$
declare n bigint := (select v::bigint from found_ids where k = 'count'); l uuid := (select v::uuid from found_ids where k = 'lot');
  f uuid := (select v::uuid from found_ids where k = 'found'); g uuid := (select v::uuid from found_ids where k = 'gone'); late uuid := (select v::uuid from found_ids where k = 'late'); a int;
begin
  a := public.inv_count_approve(n);
  if a <> 1 then raise exception 'case the approval adjusts the found piece only (%) failed', a; end if;
  if public.inv_lot_on_hand(f) <> 3 then raise exception 'case the found piece is in the hub after the approval failed'; end if;
  if (select count(*) from public.inv_moves where lot_id = f) <> 1
     or not exists (select 1 from public.inv_moves where lot_id = f and type = 'adjust' and qty = 3 and label = 'تسوية جرد' and note = 'اتلقت في الجرد' and ref = 'CNT-' || n) then
    raise exception 'case one «تسوية جرد» move of + 3 with the line''s note failed'; end if;
  if exists (select 1 from public.inv_moves where lot_id in (l, g, late) and type = 'adjust') then raise exception 'case no move for the matched, the taken out and the uncounted failed'; end if;
  if public.inv_lot_on_hand(l) <> 2 or public.inv_lot_on_hand(late) <> 4 then raise exception 'case the other pieces as they were failed'; end if;
  -- approved: its lines are frozen
  begin
    update public.inv_count_lines set counted = 9 where count_id = n and lot_id = f;
    raise exception 'case an approved count''s lines are frozen failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ================================================================ ops: «إلغاء الجرد» — nothing in the hub changes; a paused one too

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001c1","role":"authenticated"}', true);
do $$
declare n bigint; f uuid; l uuid := (select v::uuid from found_ids where k = 'lot'); late uuid := (select v::uuid from found_ids where k = 'late'); rc int;
begin
  insert into public.inv_counts (zone) values ('كل المخزن') returning id into n;
  insert into public.inv_count_lines (count_id, lot_id, system, counted) values (n, l, 0, 5);
  insert into public.inv_lots (reason, status, sku, name, loc, cost, note) values ('متاح للبيع', 'متاح', 'IBT-FOUND-05', 'قطعة جرد اتلغى', 'R', 0, 'اتلقت في الجرد') returning id into f;
  insert into public.inv_count_lines (count_id, lot_id, system, counted, note) values (n, f, 0, 2, 'اتلقت في الجرد');
  update public.inv_counts set paused_at = now() where id = n;
  -- cancelled while paused: allowed, the pause cleared
  update public.inv_counts set status = 'cancelled' where id = n and status = 'open';
  get diagnostics rc = row_count;
  if rc <> 1 or (select status from public.inv_counts where id = n) <> 'cancelled' or (select paused_at from public.inv_counts where id = n) is not null then raise exception 'case a paused count is cancelled failed'; end if;
  update public.inv_lots set closed_at = now() where id = f and closed_at is null;
  if public.inv_lot_on_hand(l) <> 2 or public.inv_lot_on_hand(f) <> 0 then raise exception 'case a cancelled count changes nothing in the hub failed'; end if;
  if exists (select 1 from public.inv_moves where lot_id in (l, f) and ref = 'CNT-' || n) then raise exception 'case a cancelled count writes no move failed'; end if;
  -- cancelled: its lines are frozen, no line joins, and it stays cancelled
  begin
    update public.inv_count_lines set counted = 1 where count_id = n and lot_id = l;
    raise exception 'case a cancelled count''s lines are frozen failed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.inv_count_lines (count_id, lot_id, system) values (n, late, 0) on conflict (count_id, lot_id) do nothing;
    raise exception 'case a cancelled count takes no join failed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.inv_counts set status = 'open' where id = n;
    raise exception 'case a cancelled count stays cancelled failed';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin raise notice 'rls_count_found: ok'; end $$;
rollback;
