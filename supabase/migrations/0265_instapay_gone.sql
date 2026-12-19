-- 0265 — «حساب انستاباي» leaves the system (Safwat 19 Dec — «ازالة انستا باي من الحسابات لانها هيا هيا حساب البنك … هنشيلها من
-- السيستم كامل»; plan docs/superpowers/plans/2026-12-15-instapay.md, decision 4). InstaPay is the bank account itself, so:
--   1. every move on it goes to «حساب البنك» (on live: 10 customer deposits, 8,200 EGP, 15–19 Dec — Safwat: «انقلهم لحساب البنك»);
--      the same for any other table that names it (none on live) — the order, amount, day and customer of each stay as they were;
--   2. every account check and every function that names it (0262 put it next to «محفظة إلكترونية») drops it again.
-- Re-runnable: nothing left to move or to drop = nothing happens. A function or a check that still names it after this = an error.

update public.acc_account_moves set account = 'حساب البنك' where account = 'حساب انستاباي';
update public.acc_account_moves set beneficiary = 'حساب البنك'
 where beneficiary_kind = 'account' and beneficiary = 'حساب انستاباي' and account <> 'حساب البنك';
update public.acc_expenses set account = 'حساب البنك' where account = 'حساب انستاباي';
update public.acc_vendor_moves set account = 'حساب البنك' where account = 'حساب انستاباي';
update public.bosta_cashouts set account = 'حساب البنك' where account = 'حساب انستاباي';
update public.hr_payroll_paid set account = 'حساب البنك' where account = 'حساب انستاباي';
update public.hr_payroll set paid_account = 'حساب البنك' where paid_account = 'حساب انستاباي';
update public.order_tracking_money set account = 'حساب البنك' where account = 'حساب انستاباي';
update public.shipping_companies set account = 'حساب البنك' where account = 'حساب انستاباي';

do $$
declare
  r record; def text;
  gone constant text := ',\s*''حساب انستاباي''(::text)?';
begin
  for r in
    select c.oid, c.conname, c.conrelid::regclass as rel from pg_constraint c
     where c.contype = 'c' and c.connamespace = 'public'::regnamespace and pg_get_constraintdef(c.oid) like '%حساب انستاباي%'
  loop
    def := regexp_replace(pg_get_constraintdef(r.oid), gone, '', 'g');
    if def like '%حساب انستاباي%' then raise exception '0265: % still names InstaPay', r.conname; end if;
    execute format('alter table %s drop constraint %I', r.rel, r.conname);
    execute format('alter table %s add constraint %I %s', r.rel, r.conname, def);
  end loop;

  for r in
    select p.oid, p.proname from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosrc like '%حساب انستاباي%'
  loop
    def := regexp_replace(pg_get_functiondef(r.oid), gone, '', 'g');
    if def like '%حساب انستاباي%' then raise exception '0265: % still names InstaPay', r.proname; end if;
    execute def;
  end loop;
end $$;
