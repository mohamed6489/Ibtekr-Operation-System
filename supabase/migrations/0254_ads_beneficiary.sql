-- «إعلانات» as a beneficiary of an account move (Safwat 14 Dec — «ضيفلي هنا ف المستفيد اختيار اعلانات»): money that leaves an account
-- for an ad platform (or comes back from one) is recorded on the account alone, with the platform's name in beneficiary. No expense is
-- made with it: the «الإعلانات» expense is Meta's own numbers (0153), so it would count twice. The link guard of 0143 keeps the name as
-- given (only 'account' / 'vendor' / 'member' are rewritten by it).
alter table public.acc_account_moves drop constraint if exists acc_account_moves_beneficiary_kind_check;
alter table public.acc_account_moves add constraint acc_account_moves_beneficiary_kind_check
  check (beneficiary_kind is null or beneficiary_kind in ('vendor', 'member', 'account', 'ads', 'other'));
