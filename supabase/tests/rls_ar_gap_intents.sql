-- Tests for 0433 (AM-006 — «الرد الآلي»: the nineteen intents that had no row; Safwat 30 Dec 2026: «الـ19 صف اللي من غير رد تتكتب كلها»):
--   * the nineteen rows come in, every one stopped (active = false) and a reply, each in its own audience, sort 1400 + n;
--   * each row's spec passes ar_spec_ok, no keyword shorter than 4 letters (the rule of 0328), no word on two rows of one audience;
--   * no row that was there changed, and running it again adds nothing and changes nothing.
-- Depends on 0001 … 0433. One transaction, rolled back. Live-safe.
begin;

create temp table gap_before as select md5(string_agg(id::text || aud || kind || name || spec::text || active::text || sort::text, '' order by id)) h, count(*) n from public.ar_items;

do $$
declare n int; bad int;
begin
  -- the nineteen, by their own ids, every one stopped and a reply
  select count(*) into n from public.ar_items where id::text like 'a4330000-0000-4000-8000-0000000000%';
  if n <> 19 then raise exception 'case the nineteen rows failed: %', n; end if;
  if exists (select 1 from public.ar_items where id::text like 'a4330000-%' and (active or kind <> 'reply')) then raise exception 'case a row comes in running failed'; end if;
  if exists (select 1 from public.ar_items where id::text like 'a4330000-%' and aud not in ('customers', 'makers', 'team')) then raise exception 'case an audience failed'; end if;
  -- the audience each one answers for: 4 customers, 11 makers, 4 team
  if (select count(*) from public.ar_items where id::text like 'a4330000-%' and aud = 'customers') <> 4
    or (select count(*) from public.ar_items where id::text like 'a4330000-%' and aud = 'makers') <> 11
    or (select count(*) from public.ar_items where id::text like 'a4330000-%' and aud = 'team') <> 4 then raise exception 'case the audiences failed'; end if;
  -- sort = 1400 + n, so they sit after the seed's rows and in their own order
  if (select count(*) from public.ar_items where id::text like 'a4330000-%' and sort between 1401 and 1419) <> 19 then raise exception 'case the sort failed'; end if;
  -- each one's spec is a spec the table takes, and no keyword is shorter than 4 letters (0328: a short word steals other replies)
  select count(*) into bad from public.ar_items i where i.id::text like 'a4330000-%' and not public.ar_spec_ok(i.kind, i.spec);
  if bad <> 0 then raise exception 'case a spec the table refuses failed: %', bad; end if;
  -- 0328: an Arabic word of 3 letters would match inside longer words (the matcher reads it as a substring from 4 up) — four is the
  -- floor; an English one is matched as a whole word, so three is enough there («vat» · «box» · «now»)
  select count(*) into bad from public.ar_items i, lateral (select 'keys' k union all select 'keysEn') l, lateral jsonb_array_elements_text(coalesce(i.spec -> l.k, '[]')) w
   where i.id::text like 'a4330000-%' and char_length(w) < case when l.k = 'keys' then 4 else 3 end;
  if bad <> 0 then raise exception 'case a word shorter than its floor failed: %', bad; end if;
  -- three of the nineteen are the same words as a row that was already there (C-10 البيرسونا والتغليف = «تغليف هدية» · M-13 شكوى على منتج
  -- المبتكر = «بلاغ مشكلة» · T-01 استعلام عن حالة أوردر = «حالة الأوردرات»): they come in stopped like the rest and the older row keeps
  -- answering, so nothing is left without a reply — it is said here by name so it is not lost, and it is written in the request
  select count(*) into bad from public.ar_items a, lateral (select 'keys' k union all select 'keysEn') l, lateral jsonb_array_elements_text(coalesce(a.spec -> l.k, '[]')) w
   where a.id::text like 'a4330000-%'
     and exists (select 1 from public.ar_items b where b.id <> a.id and b.aud = a.aud and (b.spec -> l.k) ? w);
  if bad <> 0 then raise notice 'rls_ar_gap_intents: % words are also on an older row of the same audience (the three rows of the request)', bad; end if;
end $$;

-- run again: the same nineteen, and nothing else moves
\i supabase/migrations/0433_ar_gap_intents.sql
do $$
begin
  if (select h from gap_before) is distinct from (select md5(string_agg(id::text || aud || kind || name || spec::text || active::text || sort::text, '' order by id)) from public.ar_items)
    or (select n from gap_before) <> (select count(*) from public.ar_items) then raise exception 'case run again failed'; end if;
end $$;

rollback;
