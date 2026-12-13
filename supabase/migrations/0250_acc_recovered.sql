-- 0250 — «مصاريف مستردة» (Safwat 13 Dec — docs/superpowers/plans/2026-12-12-recoverable.md decision 6):
--   * acc_expenses.recovered_at: an expense that turned out to be money Ibtekr paid up front for a maker (a deposit, the transport)
--     and got back from his account. It leaves the expenses (the page, the assistant, the auto-reply's money answers) and shows in the
--     accounts tab «مصاريف مستردة» as «مسترد». No account balance moves — the row's account stays as it was (Safwat's answer 3).
--   * The server sets it (this migration, a later server function); a member never writes it, and a recovered row is final for members.
--   * The old sheet rows (imported 19 Nov — category «المصروفات» with details «عربون …» / «مواصلات …»: 13 deposits, 194 transport) are
--     marked recovered once (Safwat's answer 1, option أ).
-- Re-runnable. Depends on 0019 and 0105.

alter table public.acc_expenses add column if not exists recovered_at timestamptz;

-- a member's insert / update never touches recovered_at, and a recovered row stays as it is (its void too — it is not an expense any more)
create or replace function public.acc_expenses_recovered_guard() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    if new.recovered_at is not null then raise exception 'not allowed: recovered_at' using errcode = '42501'; end if;
    return new;
  end if;
  if old.recovered_at is not null or new.recovered_at is distinct from old.recovered_at then
    raise exception 'not allowed: recovered' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.acc_expenses_recovered_guard() from public, anon, authenticated;
drop trigger if exists acc_expenses_recovered_guard on public.acc_expenses;
create trigger acc_expenses_recovered_guard before insert or update on public.acc_expenses
  for each row execute function public.acc_expenses_recovered_guard();

-- the old sheet rows: deposits and transport paid for the makers, recorded as expenses on 19 Nov
update public.acc_expenses
   set recovered_at = now()
 where recovered_at is null and voided_at is null and direction = 'withdraw' and category = 'المصروفات'
   and created_at < timestamptz '2026-11-20 00:00:00+02'
   and (btrim(details) like 'عربون%' or btrim(details) like 'مواصلات%');
