-- Tests for 0262 («حساب انستاباي» — Safwat 15 Dec): the sixth account is in every account check and every function that names the
-- accounts; an order deposit goes into it; a move on it is a real account move; an unknown account is still refused. One transaction,
-- rolled back; NOTICE 'rls_instapay: ok' only if every case passed. Live-safe: a made-up member and order far from the site's.

begin;

do $$ declare n int; begin
  select count(*) into n from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace
   and pg_get_constraintdef(oid) like '%محفظة إلكترونية%' and pg_get_constraintdef(oid) not like '%حساب انستاباي%';
  if n <> 0 then raise exception 'case every account check takes it failed (% left)', n; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%محفظة إلكترونية%' and prosrc not like '%حساب انستاباي%';
  if n <> 0 then raise exception 'case every function takes it failed (% left)', n; end if;
end $$;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000262a01', 'insta.dev@ibtekr.local', '0100262a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000262a01', 'حسابات انستاباي', 'insta.dev@ibtekr.local', '0100262a01', 'cs', 'active',
   '{"orders.view":"F","orders.edit":"F","accounts.add":"F","accounts.view":"F"}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (926201, '926201', 'عميل انستاباي', '01000262001', 'جاري التنفيذ', 'processing', 'cod', 3000, 0, now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000262a01","role":"authenticated"}';
do $$ declare j jsonb; r record; begin
  j := public.order_deposit_set(926201, 800, 'حساب انستاباي', null, null);
  select * into r from public.acc_account_moves where id = (j->>'move_id')::bigint;
  if r.account <> 'حساب انستاباي' or r.amount <> 800 or r.direction <> 'deposit' then raise exception 'case deposit into instapay failed: %', row_to_json(r); end if;
  begin perform public.order_deposit_set(926201, 800, 'حساب مش موجود', null, null); raise exception 'case unknown account failed';
  exception when invalid_parameter_value then null; end;
  insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary)
  values ('حساب انستاباي', current_date, 'withdraw', 100, 'تجربة', 'other', 'تجربة');
  begin
    insert into public.acc_account_moves (account, on_date, direction, amount, beneficiary_kind, beneficiary)
    values ('انستاباي', current_date, 'withdraw', 100, 'other', 'تجربة');
    raise exception 'case a wrong name failed';
  exception when check_violation then null; end;
end $$;

reset role;
do $$ begin raise notice 'rls_instapay: ok'; end $$;
rollback;
