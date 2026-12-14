-- 0254 — «عربون عميل»: the order's deposit and its deposit in an account, one write (Safwat 14 Dec — docs/superpowers/plans/2026-12-14-perms-review.md
-- decision 4: «لما المستخدم يدوس علي خانة العربون يفتحلو بوباب … المبلغ يبقا اوتوماتيك في وضع ايداع و اقدر اختار الحساب … مصدر المبلغ عنصر
-- جديد اسمو عربون عميل»).
--
-- 1) acc_account_moves.beneficiary_kind gains 'customer' («عربون عميل») and acc_account_moves.order_id (the order the deposit is for).
--    A member never writes such a row directly (the link guard refuses it) — only order_deposit_set does, one live row per order.
-- 2) order_deposit_set(p_order, p_amount, p_account, p_date, p_note) — orders.deposit = p_amount (the orders guard: orders.edit ≠ N,
--    the archive guard: not archived) and, with an account (accounts.add = F), the order's one live «عربون عميل» deposit at that amount in
--    that account on that day (made, changed, or voided at 0). Without an account the order's deposit changes and an existing live move
--    follows its amount (0 = voided). The beneficiary is «IB-<id> — <customer name>»; no phone, no address. activity_log
--    'accounts.order_deposit' with the order id and whether an account was written.

alter table public.acc_account_moves add column if not exists order_id bigint references public.orders on delete set null;
create index if not exists acc_account_moves_order_idx on public.acc_account_moves (order_id);
create unique index if not exists acc_account_moves_order_live on public.acc_account_moves (order_id)
  where order_id is not null and voided_at is null;

alter table public.acc_account_moves drop constraint if exists acc_account_moves_beneficiary_kind_check;
alter table public.acc_account_moves add constraint acc_account_moves_beneficiary_kind_check
  check (beneficiary_kind is null or beneficiary_kind in ('vendor', 'member', 'account', 'other', 'customer'));

-- the link guard (0143) + the order's deposit: a member's own row never carries an order or «عربون عميل», and a row of an order's
-- deposit changes from the order only
create or replace function public.acc_account_link_guard() returns trigger
language plpgsql set search_path = public as $$
declare v_accts text[] := array['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن'];
begin
  if current_user not in ('anon', 'authenticated') or coalesce(current_setting('ib.acc_link', true), '') = '1' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.expense_id := null; new.vendor_move_id := null; new.pair_id := null; new.withdraw_id := null; new.order_id := null;
    if new.beneficiary_kind = 'customer' then raise exception 'linked: a customer deposit is written from its order' using errcode = '42501'; end if;
  else
    if old.expense_id is not null or old.vendor_move_id is not null then
      raise exception 'linked: change it from its expense or maker move' using errcode = '42501';
    end if;
    if old.order_id is not null or old.beneficiary_kind = 'customer' or new.beneficiary_kind = 'customer' then
      raise exception 'linked: change it from its order deposit' using errcode = '42501';
    end if;
    new.expense_id := old.expense_id; new.vendor_move_id := old.vendor_move_id; new.pair_id := old.pair_id; new.withdraw_id := old.withdraw_id;
    new.order_id := old.order_id;
  end if;
  new.beneficiary := nullif(btrim(coalesce(new.beneficiary, '')), '');
  if new.beneficiary_kind = 'account' then
    if new.beneficiary is null or not (new.beneficiary = any (v_accts)) or new.beneficiary = new.account then
      raise exception 'invalid: beneficiary' using errcode = '22023';
    end if;
  elsif new.beneficiary_kind = 'vendor' then
    if new.vendor_id is null then raise exception 'invalid: vendor' using errcode = '22023'; end if;
    select v.name into new.beneficiary from public.vendors v where v.id = new.vendor_id;
  elsif new.beneficiary_kind = 'member' then
    if new.member_id is null then raise exception 'invalid: member' using errcode = '22023'; end if;
    select p.name into new.beneficiary from public.profiles p where p.id = new.member_id;
  end if;
  if new.beneficiary_kind is distinct from 'vendor' then new.vendor_id := null; end if;
  if new.beneficiary_kind is distinct from 'member' then new.member_id := null; end if;
  return new;
end $$;
revoke execute on function public.acc_account_link_guard() from public, anon, authenticated;

create or replace function public.order_deposit_set(p_order bigint, p_amount numeric, p_account text default null,
  p_date date default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_o record; v_amt numeric(12,2) := round(coalesce(p_amount, -1), 2); v_move bigint; v_day date;
  v_acct text := nullif(btrim(coalesce(p_account, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_accts text[] := array['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن'];
begin
  if auth.uid() is null or coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.edit'), 'N') = 'N' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_acct is not null and coalesce(public.has_perm('accounts.add'), 'N') <> 'F' then
    raise exception 'not allowed: accounts' using errcode = '42501';
  end if;
  select o.id, o.total, o.deposit, o.customer_name, o.archived_at, o.deleted_at into v_o from public.orders o where o.id = p_order;
  if v_o.id is null or v_o.deleted_at is not null then raise exception 'missing' using errcode = 'P0002'; end if;
  if v_o.archived_at is not null then raise exception 'archived' using errcode = '42501'; end if;
  if v_amt < 0 or v_amt > coalesce(v_o.total, 0) then raise exception 'invalid: amount' using errcode = '22023'; end if;
  if v_acct is not null and not (v_acct = any (v_accts)) then raise exception 'invalid: account' using errcode = '22023'; end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then raise exception 'invalid: note' using errcode = '22023'; end if;
  v_day := coalesce(p_date, (now() at time zone 'Africa/Cairo')::date);

  update public.orders set deposit = v_amt where id = p_order;

  perform set_config('ib.acc_link', '1', true);
  select m.id into v_move from public.acc_account_moves m where m.order_id = p_order and m.voided_at is null;
  if v_amt = 0 then
    if v_move is not null then
      update public.acc_account_moves set voided_at = now(), voided_by = auth.uid() where id = v_move;
      v_move := null;
    end if;
  elsif v_acct is not null then
    if v_move is null then
      insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, order_id, created_by, dup_ok)
      values (v_acct, v_day, 'deposit', v_amt, v_note, 'customer',
        left('IB-' || p_order::text || coalesce(' — ' || nullif(btrim(v_o.customer_name), ''), ''), 80), p_order, auth.uid(), true)
      returning id into v_move;
    else
      update public.acc_account_moves set account = v_acct, on_date = v_day, amount = v_amt, note = coalesce(v_note, note),
        updated_at = now(), updated_by = auth.uid() where id = v_move;
    end if;
  elsif v_move is not null then
    update public.acc_account_moves set amount = v_amt, updated_at = now(), updated_by = auth.uid() where id = v_move;
  end if;
  perform set_config('ib.acc_link', '', true);

  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values (auth.uid(), 'accounts.order_deposit', 'order', p_order::text, to_jsonb(case when v_move is null then 'order' else 'order+account' end));
  return jsonb_build_object('ok', true, 'deposit', v_amt, 'move_id', v_move);
end $$;
revoke execute on function public.order_deposit_set(bigint, numeric, text, date, text) from public, anon;
grant execute on function public.order_deposit_set(bigint, numeric, text, date, text) to authenticated, service_role;

