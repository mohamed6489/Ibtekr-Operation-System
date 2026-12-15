-- 0262 — «حساب انستاباي», a sixth real account (Safwat 15 Dec — «اضيف للحسابات، حساب انستاباي»; plan
-- docs/superpowers/plans/2026-12-15-instapay.md). Every place that names the accounts takes it next to «محفظة إلكترونية»: the
-- account checks (account moves, expenses, maker moves, payroll, shipping companies, a shipment's money, Bosta's cash-outs) and the
-- functions that name them (the account-moves guard, the order deposit, the shipping company, a shipment's money, Bosta's cash-out,
-- the salaries' transfer, a member's pay, an advance). Its balance starts at zero (no move). Nothing else changes: a list that leaves
-- an account out on purpose (Bosta's cash-out has no «حساب بوسطة», the payroll no «أوبريشن») keeps leaving it out.
-- The order deposit popup offers «حساب البنك · محفظة إلكترونية · حساب انستاباي» only — the page's choice; old deposits keep theirs.
-- Re-runnable: a check or a function that already names it is left alone.

do $$
declare
  r record; def text;
  w constant text := '''محفظة إلكترونية''';
  n constant text := '''محفظة إلكترونية'', ''حساب انستاباي''';
begin
  for r in
    select c.oid, c.conname, c.conrelid::regclass as rel from pg_constraint c
     where c.contype = 'c' and c.connamespace = 'public'::regnamespace
       and pg_get_constraintdef(c.oid) like '%' || w || '%' and pg_get_constraintdef(c.oid) not like '%حساب انستاباي%'
  loop
    def := replace(pg_get_constraintdef(r.oid), w, n);
    execute format('alter table %s drop constraint %I', r.rel, r.conname);
    execute format('alter table %s add constraint %I %s', r.rel, r.conname, def);
  end loop;

  for r in
    select p.oid from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and p.proname in ('acc_account_link_guard', 'order_deposit_set', 'shipping_company_save', 'tracking_money_set', 'bosta_cashout_set',
                         'hr_payroll_transfer', 'hr_pay_member', 'hr_advance_give', 'hr_payroll_pay')
       and p.prosrc like '%' || w || '%' and p.prosrc not like '%حساب انستاباي%'
  loop
    execute replace(pg_get_functiondef(r.oid), w, n);
  end loop;
end $$;
