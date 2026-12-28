-- 0317 — the customer's birth date on his profile (Safwat 27 Dec): the bot asks one optional question at the end of the welcome, once in
-- the customer's lifetime, and the occasions read the answer from here instead of asking him again.
--   * bday — 'MM-DD', the shape the site's seller already keeps for a visitor's birthday (`seller-say.js` memOf, `site-seller.js` bd-save).
--     The day and the month only: a greeting needs nothing more, and the year is a thing nobody asked him for.
--   * bday_asked_at — when the question was put to him. Set once; null = never asked (that is what «مرة واحدة في حياته» is read from).
-- Additive and nullable: nothing reads either column until the code that asks lands, and dropping the two leaves everything else as it
-- was — this file is the package that can be dropped on its own.
-- The bot writes it with the service role (`_shared/ar-run.ts`); a member's own session changes it only with `cs.manage`, which is
-- `cs_customers_guard`'s rule for every column but mood and tags. Re-runnable.

alter table public.cs_customers add column if not exists bday text;
alter table public.cs_customers drop constraint if exists cs_customers_bday_check;
alter table public.cs_customers add constraint cs_customers_bday_check
  check (bday is null or bday ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');
alter table public.cs_customers add column if not exists bday_asked_at timestamptz;

comment on column public.cs_customers.bday is 'عيد ميلاده «MM-DD» — من سؤال واحد في ترحيب البوت (0317)، من غير سنة';
comment on column public.cs_customers.bday_asked_at is 'إمتى اتسأل عن تاريخ ميلاده — null = لسه ما اتسألش (0317)';
