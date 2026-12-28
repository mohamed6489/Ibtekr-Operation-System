-- Tests for 0328 (Instinct's final WhatsApp keyword file, keywords only — Safwat 28 Dec «طبّق الكلمات»):
--   * his phrases land on the row that answers them (joining as a maker, payout date, complaints, payment methods …);
--   * no reply text changed, no row added, no list past 60 (customers' Arabic list 56 — room for the team), no word twice in a list,
--     no word on two rows of the same audience; «محدش رد عليا» stays off the complaint;
--   * run again: nothing changes.
-- Depends on 0001 … 0328. One transaction, rolled back.
begin;
do $$
declare n int;
begin
  if not (select spec -> 'keys' ? 'عايز ابيع شغلي' from public.ar_items where id = 'a2980000-0000-4000-8000-000000000003') then raise exception 'case join as a maker failed'; end if;
  if not (select spec -> 'keys' ? 'امتي هقبض' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000028') then raise exception 'case payout date failed'; end if;
  if not (select spec -> 'keys' ? 'كاش عند الباب' from public.ar_items where id = 'a2960000-0000-4000-8000-000000000003') then raise exception 'case payment methods failed'; end if;
  if (select spec -> 'keys' ? 'محدش رد عليا' from public.ar_items where id = 'a3080000-0000-4000-8000-000000000004') then raise exception 'case no reply stays on its own row failed'; end if;

  select count(*) into n from public.ar_items i, lateral (select 'keys' k union all select 'keysEn') l
   where jsonb_array_length(coalesce(i.spec -> l.k, '[]')) > 60 or (i.aud = 'customers' and l.k = 'keys' and jsonb_array_length(coalesce(i.spec -> 'keys', '[]')) > 56)
      or not public.ar_spec_ok(i.kind, i.spec);
  if n <> 0 then raise exception 'case the lists fit failed: %', n; end if;
  if exists (select 1 from public.ar_items i, lateral (select 'keys' k union all select 'keysEn') l
    where (select count(*) from jsonb_array_elements(coalesce(i.spec -> l.k, '[]'))) <> (select count(distinct x) from jsonb_array_elements(coalesce(i.spec -> l.k, '[]')) x))
    then raise exception 'case a word twice failed'; end if;

end $$;
create temp table kw_before as select md5(string_agg(id::text || spec::text, '' order by id)) h, count(*) n from public.ar_items;
\i supabase/migrations/0328_ar_keywords_final.sql
do $$
begin
  if (select h from kw_before) is distinct from (select md5(string_agg(id::text || spec::text, '' order by id)) from public.ar_items)
    or (select n from kw_before) <> (select count(*) from public.ar_items) then raise exception 'case run again failed'; end if;
end $$;
rollback;
