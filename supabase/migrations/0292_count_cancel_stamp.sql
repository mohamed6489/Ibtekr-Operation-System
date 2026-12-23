-- 0292 — a cancelled count shows in «جرد سابق» with who cancelled it and when
-- (docs/superpowers/plans/2026-12-22-count-add-piece.md decision 8).
-- Safwat 23 Dec 2026: «خلي الجرد الملغي يظهر في جرد سابق», and for its date and «بواسطة»: «اللي لغاه وإمتى لغاه».
--
-- inv_counts.cancelled_at / cancelled_by are the server's stamp, like approved_at / approved_by (0044) and the pause (0107):
-- set the moment a member turns the count «cancelled» (now, and the member himself — never figures he sent), null while it is
-- open or once it is approved, and kept as stamped afterwards (a closed count stays closed anyway — inv_guard). The server itself
-- (migrations, security-definer functions, team_wipe nulling a member's references) writes what it writes; when it cancels a
-- count with no stamp it gets one too.
-- The counts cancelled before this (on live: CNT-09, CNT-11, CNT-12) take theirs once, from the activity log's
-- «inventory.count.cancel» row of the count (the earliest one after the count started) — history to show, never a decision.
-- The table's grants (0044: select, insert, update to authenticated) and its RLS (inventory.view / inventory.edit) cover the two
-- columns. Nothing is removed here. Re-runnable.

alter table public.inv_counts add column if not exists cancelled_at timestamptz;
alter table public.inv_counts add column if not exists cancelled_by uuid references public.profiles;

-- the counts cancelled before the stamp: the earliest log row after the count started (a second run finds none left)
update public.inv_counts c set cancelled_at = a.at, cancelled_by = a.actor
  from (select distinct on (x.id) x.id, l.at, l.actor
          from public.inv_counts x
          join public.activity_log l on l.entity_id = x.id::text
         where x.status = 'cancelled' and x.cancelled_at is null
           and l.action = 'inventory.count.cancel' and l.entity = 'inventory' and l.actor is not null and l.at >= x.started_at
         order by x.id, l.at) a
 where c.id = a.id and c.status = 'cancelled' and c.cancelled_at is null;

-- runs after inv_guard and the pause guard: the triggers of a table fire in name order (…_guard · …_pause · …_stamp), so a
-- member's new count is already «open» here and a forbidden change has already been refused
create or replace function public.inv_count_cancel_stamp() returns trigger
language plpgsql set search_path = public as $$
declare
  member boolean := current_user in ('anon', 'authenticated');
begin
  if new.status <> 'cancelled' then
    if member then new.cancelled_at := null; new.cancelled_by := null; end if;  -- open or approved: never cancelled
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'cancelled' then
      if member then new.cancelled_at := old.cancelled_at; new.cancelled_by := old.cancelled_by; end if;  -- keeps its stamp
      return new;
    end if;
  end if;
  -- the count turns «cancelled» now
  if member then
    new.cancelled_at := now(); new.cancelled_by := auth.uid();
  elsif new.cancelled_at is null then
    new.cancelled_at := now(); new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
  end if;
  return new;
end $$;

create or replace trigger inv_counts_stamp before insert or update on public.inv_counts
  for each row execute function public.inv_count_cancel_stamp();
