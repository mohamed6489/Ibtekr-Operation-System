-- Tests for 0265 («حساب انستاباي» leaves — Safwat 19 Dec: InstaPay is the bank account; 0262 had added it): no account check and no
-- function names it any more; an order deposit into it is refused and one into the bank goes through; a move on it is refused; and
-- no row anywhere still holds it. One transaction, rolled back; NOTICE 'rls_instapay_gone: ok' only if every case passed. Live-safe:
-- a made-up member and order far from the site's.

begin;

do $$ declare n int; begin
  select count(*) into n from pg_constraint where connamespace = 'public'::regnamespace and pg_get_constraintdef(oid) like '%حساب انستاباي%';
  if n <> 0 then raise exception 'case no account check names it failed (% left)', n; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%حساب انستاباي%';
  if n <> 0 then raise exception 'case no function names it failed (% left)', n; end if;
  select count(*) into n from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace and pg_get_constraintdef(oid) like '%محفظة إلكترونية%';
  if n < 7 then raise exception 'case the account checks are still there failed (%)', n; end if;
  select (select count(*) from public.acc_account_moves where account = 'حساب انستاباي' or beneficiary = 'حساب انستاباي')
       + (select count(*) from public.acc_expenses where account = 'حساب انستاباي')
       + (select count(*) from public.acc_vendor_moves where account = 'حساب انستاباي') into n;
  if n <> 0 then raise exception 'case no row holds it failed (%)', n; end if;
end $$;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000265a01', 'insta.gone@ibtekr.local', '0100265a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000265a01', 'حسابات البنك', 'insta.gone@ibtekr.local', '0100265a01', 'cs', 'active',
   '{"orders.view":"F","orders.edit":"F","accounts.add":"F","accounts.view":"F"}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (926501, '926501', 'عميل البنك', '01000265001', 'جاري التنفيذ', 'processing', 'cod', 3000, 0, now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000265a01","role":"authenticated"}';
do $$ declare j jsonb; r record; begin
  begin perform public.order_deposit_set(926501, 800, 'حساب انستاباي', null, null); raise exception 'case deposit into instapay is refused failed';
  exception when invalid_parameter_value then null; end;
  j := public.order_deposit_set(926501, 800, 'حساب البنك', null, null);
  select * into r from public.acc_account_moves where id = (j->>'move_id')::bigint;
  if r.account <> 'حساب البنك' or r.amount <> 800 then raise exception 'case deposit into the bank failed: %', row_to_json(r); end if;
  begin
    insert into public.acc_account_moves (account, on_date, direction, amount, beneficiary_kind, beneficiary)
    values ('حساب انستاباي', current_date, 'withdraw', 100, 'other', 'تجربة');
    raise exception 'case a move on instapay is refused failed';
  exception when check_violation then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_instapay_gone: ok'; end $$;
rollback;
