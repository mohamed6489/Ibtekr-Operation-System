-- 0278 — «تحصيل خارجي» (Safwat 21 Dec, decision 12 in docs/superpowers/plans/2026-12-15-ship-money-pickup.md).
-- What the maker's own courier collected from a customer is his to keep up to his earning on that order; the rest is Ibtekr's.
-- The accounts page shows only Ibtekr's part from the first day (not the whole amount until «مكتمل»), so:
--   1. maker_collections(): every «تحصيل المبتكر» move with what it was, the maker's earning on that order and Ibtekr's share —
--      a settled move = what its own collection request took (the real figure from Dokan), an open one = the order's lines at the
--      rate Dokan put on them (estimated = true). Read by accounts.view <> N; no customer data.
--   2. acc_settle_withdrawal leaves a collection move alone: it waits for its own request at «مكتمل» (woo-sync collectRun /
--      acc_settle_collect). Before, an ordinary withdrawal approved first would take the whole collected amount from the maker's
--      payout and then nothing would take his earning back when the order completed.

create or replace function public.maker_collections()
returns table (move_id bigint, vendor_id uuid, order_id bigint, on_date date, amount numeric, earning numeric, share numeric, settled boolean, estimated boolean)
language sql stable security definer set search_path = public as $$
  select m.id, m.vendor_id, m.order_id, m.on_date, m.amount,
         e.earning, case when e.earning is null then null else round(m.amount - e.earning, 2) end,
         m.settled_by is not null, e.estimated
    from public.acc_vendor_moves m
    cross join lateral (
      select coalesce(
               (select s.consumed from public.acc_vendor_settlements s join public.dokan_withdrawals w on w.id = s.withdraw_id
                 where s.withdraw_id = m.settled_by and w.internal and s.moves = 1),
               (select round(sum(coalesce(i.total_set, i.total) - coalesce(i.total_set, i.total) * i.commission_rate / 100 - coalesce(i.commission_fee, 0)), 2)
                  from public.order_items i
                 where i.order_id = m.order_id and i.vendor_id = m.vendor_id and not i.removed and i.dropped_at is null
                   and i.status is distinct from 'ملغي'
                having count(*) > 0 and bool_and(i.commission_rate is not null))) as earning,
             not exists (select 1 from public.acc_vendor_settlements s join public.dokan_withdrawals w on w.id = s.withdraw_id
                          where s.withdraw_id = m.settled_by and w.internal and s.moves = 1) as estimated
    ) e
   where m.kind = 'تحصيل المبتكر' and m.voided_at is null and m.direction = 'withdraw'
     and (public.is_admin() or coalesce(public.has_perm('accounts.view'), 'N') <> 'N')
$$;
revoke execute on function public.maker_collections() from public, anon;
grant execute on function public.maker_collections() to authenticated, service_role;

create or replace function public.acc_settle_withdrawal(p_withdraw bigint, p_source text, p_by uuid default null)
returns public.acc_vendor_settlements
language plpgsql security definer set search_path = public as $$
declare
  w record; s public.acc_vendor_settlements;
  d date := (now() at time zone 'Africa/Cairo')::date;
  net numeric(14,2) := 0; n integer := 0; cin numeric(14,2); open_amt numeric(14,2); cons numeric(14,2);
begin
  if p_source is null or p_source not in ('system', 'dokan') then
    raise exception 'invalid: source' using errcode = '22023';
  end if;
  select id, vendor_id, amount, status into w from public.dokan_withdrawals where id = p_withdraw;
  if not found then
    raise exception 'withdraw not found' using errcode = 'P0002';
  end if;
  if w.status is distinct from 'approved' or w.vendor_id is null or w.amount is null then
    raise exception 'invalid: not approved' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('acc_settle:' || w.vendor_id::text, 0));
  select * into s from public.acc_vendor_settlements where withdraw_id = p_withdraw;
  if found then
    return s;
  end if;
  select x.carry_out into cin from public.acc_vendor_settlements x where x.vendor_id = w.vendor_id order by x.created_at desc, x.id desc limit 1;
  cin := coalesce(cin, 0);
  with m as (
    update public.acc_vendor_moves set settled_by = p_withdraw, settled_at = now()
    where vendor_id = w.vendor_id and voided_at is null and settled_by is null and on_date <= d
      and kind is distinct from 'تحصيل المبتكر' -- 0278: a collection waits for its own request at «مكتمل»
    returning direction, amount
  )
  select coalesce(sum(case when m.direction = 'withdraw' then m.amount else -m.amount end), 0), count(*) into net, n from m;
  open_amt := net + cin;
  cons := case when open_amt > 0 then least(w.amount, open_amt) else open_amt end;
  insert into public.acc_vendor_settlements (withdraw_id, vendor_id, amount, moves_net, carry_in, consumed, carry_out, cash, moves, source, approved_by, settled_on)
  values (p_withdraw, w.vendor_id, w.amount, net, cin, cons, open_amt - cons, w.amount - cons, n, p_source, p_by, d)
  returning * into s;
  return s;
end $$;
revoke execute on function public.acc_settle_withdrawal(bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.acc_settle_withdrawal(bigint, text, uuid) to service_role;
