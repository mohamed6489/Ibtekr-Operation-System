-- Tests for 0254 («عربون عميل» — Safwat 14 Dec): order_deposit_set writes the order's deposit and, with an account (accounts.add = F),
-- one live «عربون عميل» deposit for the order (changed in place, voided at 0, following the amount when no account is sent); a member
-- without orders.edit / accounts.add is refused; an amount over the total, an unknown account or an archived order is refused; a member
-- never writes a 'customer' row directly nor edits the order's move. One transaction, rolled back; NOTICE 'rls_order_deposit: ok' only
-- if every case passed. Live-safe: made-up members and orders far from the site's.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000254a01', 'dep-cs.dev@ibtekr.local', '0100254a01'),
  ('00000000-0000-4000-8000-000000254a02', 'dep-noacc.dev@ibtekr.local', '0100254a02'),
  ('00000000-0000-4000-8000-000000254a03', 'dep-view.dev@ibtekr.local', '0100254a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000254a01', 'خدمة عربون', 'dep-cs.dev@ibtekr.local', '0100254a01', 'cs', 'active', '{"orders.view":"F","orders.edit":"F","accounts.add":"F","accounts.view":"F"}'),
  ('00000000-0000-4000-8000-000000254a02', 'من غير حسابات', 'dep-noacc.dev@ibtekr.local', '0100254a02', 'cs', 'active', '{"orders.view":"F","orders.edit":"F","accounts.add":"N","accounts.view":"N"}'),
  ('00000000-0000-4000-8000-000000254a03', 'مشاهد', 'dep-view.dev@ibtekr.local', '0100254a03', 'viewer', 'active', '{"orders.view":"F","orders.edit":"N","accounts.add":"F"}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (925401, '925401', 'عميل عربون', '01000254001', 'جاري التنفيذ', 'processing', 'cod', 2000, 0, now()),
  (925402, '925402', 'عميل أرشيف', '01000254002', 'مكتمل', 'completed', 'cod', 500, 0, now());
update public.orders set archived_at = now() where id = 925402;

set local role authenticated;

-- the viewer (orders.edit N) is refused
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000254a03","role":"authenticated"}';
do $$ begin
  begin perform public.order_deposit_set(925401, 500, 'حساب البنك', null, null); raise exception 'case viewer failed';
  exception when insufficient_privilege then null; end;
end $$;

-- without accounts.add: the deposit alone, an account refused
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000254a02","role":"authenticated"}';
do $$ declare j jsonb; begin
  begin perform public.order_deposit_set(925401, 500, 'حساب البنك', null, null); raise exception 'case no accounts.add + account failed';
  exception when insufficient_privilege then null; end;
  j := public.order_deposit_set(925401, 300, null, null, null);
  if (j->>'move_id') is not null then raise exception 'case deposit alone made a move: %', j; end if;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000254a01","role":"authenticated"}';
do $$ declare j jsonb; r record; v bigint; begin
  if (select deposit from public.orders where id = 925401) <> 300 then raise exception 'case deposit 300 failed'; end if;
  -- refused: over the total, an unknown account, an archived order
  begin perform public.order_deposit_set(925401, 2500, 'حساب البنك', null, null); raise exception 'case over total failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.order_deposit_set(925401, 500, 'حساب تاني', null, null); raise exception 'case unknown account failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.order_deposit_set(925402, 100, 'حساب البنك', null, null); raise exception 'case archived failed';
  exception when insufficient_privilege then null; end;
  -- with an account: one «عربون عميل» deposit
  j := public.order_deposit_set(925401, 500, 'حساب البنك', '2026-12-14', 'إنستاباي');
  v := (j->>'move_id')::bigint;
  select * into r from public.acc_account_moves where id = v;
  if r.direction <> 'deposit' or r.amount <> 500 or r.account <> 'حساب البنك' or r.beneficiary_kind <> 'customer' or r.order_id <> 925401
     or r.beneficiary <> 'IB-925401 — عميل عربون' or r.on_date <> '2026-12-14' then raise exception 'case the move failed: %', row_to_json(r); end if;
  if (select deposit from public.orders where id = 925401) <> 500 then raise exception 'case deposit 500 failed'; end if;
  -- again: the same row changes (another account, another amount)
  j := public.order_deposit_set(925401, 700, 'محفظة إلكترونية', null, null);
  if (j->>'move_id')::bigint <> v then raise exception 'case one row per order failed: %', j; end if;
  if (select count(*) from public.acc_account_moves where order_id = 925401 and voided_at is null) <> 1 then raise exception 'case one live failed'; end if;
  if (select amount from public.acc_account_moves where id = v) <> 700 or (select account from public.acc_account_moves where id = v) <> 'محفظة إلكترونية' then raise exception 'case changed in place failed'; end if;
  -- no account: the move follows the amount
  perform public.order_deposit_set(925401, 650, null, null, null);
  if (select amount from public.acc_account_moves where id = v) <> 650 then raise exception 'case follows the amount failed'; end if;
  -- a member's own write: no customer row, no edit of the order's move
  begin
    insert into public.acc_account_moves (account, on_date, direction, amount, beneficiary_kind, beneficiary) values ('حساب البنك', '2026-12-14', 'deposit', 10, 'customer', 'x');
    raise exception 'case direct customer insert failed';
  exception when insufficient_privilege then null; end;
  begin
    update public.acc_account_moves set amount = 1 where id = v;
    raise exception 'case direct edit of the order move failed';
  exception when insufficient_privilege then null; end;
  -- 0: the move is voided
  perform public.order_deposit_set(925401, 0, null, null, null);
  if (select voided_at from public.acc_account_moves where id = v) is null then raise exception 'case void at 0 failed'; end if;
  if (select deposit from public.orders where id = 925401) <> 0 then raise exception 'case deposit 0 failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_order_deposit: ok'; end $$;
rollback;
