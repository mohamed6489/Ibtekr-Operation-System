-- Tests for 0298 (docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 13–20): the customers' own words.
--   * the four new replies, in a shape ar_spec_ok takes; who wants to sell here = a request for «متابعة المبتكرين», a quantity = one for «خدمة العملاء»; no phone in a text;
--   * the words moved off the reply they misled, on the right one; no list past 60 words, none twice in a list, none in two of the customers' replies and requests by mistake;
--   * run again: nothing changes — and what the team wrote on the page (a text, a word of its own, a reply stopped) stays.
-- Depends on 0001 … 0302. One transaction, rolled back.
begin;
do $$
declare n int; w text;
begin
  select count(*) into n from public.ar_items where id::text like 'a2980000-%' and aud = 'customers' and kind = 'reply' and active and public.ar_spec_ok(kind, spec) and spec ->> 'text' !~ '\d{8,}' and coalesce(spec ->> 'textEn', '') <> '';
  if n <> 4 then raise exception 'case the four replies failed: %', n; end if;
  if (select spec -> 'after' ->> 'team' from public.ar_items where id = 'a2980000-0000-4000-8000-000000000003') is distinct from 'vendors_followup'
    or (select spec -> 'after' ->> 'team' from public.ar_items where id = 'a2980000-0000-4000-8000-000000000004') is distinct from 'cs' then raise exception 'case whose request failed'; end if;
  if (select count(*) from public.ar_items where id::text like 'a2980000-%' and spec -> 'after' ->> 'act' = 'ticket') <> 2 then raise exception 'case two of them open a request failed'; end if;

  -- off the one they misled, and on the one they mean
  for w in select x from unnest(array['لون تاني']) x loop
    if (select spec -> 'keys' ? w from public.ar_items where id = 'a2230000-0000-4000-8000-000000000020') or not (select spec -> 'keys' ? w from public.ar_items where id = 'a2230000-0000-4000-8000-000000000006') then raise exception 'case the colour failed'; end if;
  end loop;
  if (select spec -> 'keys' ?| array['لسه'] from public.ar_items where id = 'a2230000-0000-4000-8000-000000000011')
    or (select spec -> 'keys' ? 'شكل' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000009')
    or (select spec -> 'keys' ?| array['ادفع كاش', 'ادفع فيزا'] from public.ar_items where id = 'a2230000-0000-4000-8000-000000000077')
    or (select spec -> 'keys' ? 'تاكيد الاوردر' or spec -> 'keysEn' ? 'confirmed' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000059')
    or (select spec -> 'keys' ? 'ادفع ازاي' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000014') then raise exception 'case a word that misled is still there'; end if;

  select count(*) into n from public.ar_items i where aud = 'customers' and (jsonb_array_length(i.spec -> 'keys') > 60 or jsonb_array_length(coalesce(i.spec -> 'keysEn', '[]')) > 60 or not public.ar_spec_ok(i.kind, i.spec));
  if n <> 0 then raise exception 'case the lists fit failed: %', n; end if;
  if exists (select 1 from public.ar_items i, lateral (select 'keys' k union all select 'keysEn') l where aud = 'customers'
    and (select count(*) from jsonb_array_elements(coalesce(i.spec -> l.k, '[]'))) <> (select count(distinct x) from jsonb_array_elements(coalesce(i.spec -> l.k, '[]')) x)) then raise exception 'case a word twice failed'; end if;
  -- room left for the team's own words (and for what «السيستم اتعلّم» adds)
  select string_agg(name, ' · ') into w from public.ar_items where aud = 'customers' and jsonb_array_length(spec -> 'keys') > 56;
  if w is not null then raise exception 'case room for the team failed: %', w; end if;

  if (select spec ->> 'text' from public.ar_items where id = 'a2230000-0000-4000-8000-000000000192') not like '%اكتب سؤالك%' then raise exception 'case «عندي سؤال» failed'; end if;
end $$;

-- what the team did on the page after it …
update public.ar_items set spec = jsonb_set(spec, '{text}', '"كلام الفريق"') where id in ('a2980000-0000-4000-8000-000000000001', 'a2230000-0000-4000-8000-000000000192');
update public.ar_items set active = false where id = 'a2980000-0000-4000-8000-000000000004';
update public.ar_items set spec = jsonb_set(spec, '{keys}', (spec -> 'keys') || '["كلمه الفريق"]') where id = 'a2230000-0000-4000-8000-000000000004';
create temp table before_again as select id, name, active, spec from public.ar_items;
\ir ../migrations/0298_ar_customer_words.sql
-- (0302 took a few of 0298's words off again — decision 32: the two run in their order)
\ir ../migrations/0302_ar_brain.sql
do $$
declare w text;
begin
  select string_agg(coalesce(a.name, b.name), ' · ') into w from public.ar_items a full join before_again b using (id) where a.id is null or b.id is null or a.active is distinct from b.active or a.spec is distinct from b.spec;
  if w is not null then raise exception 'case run again failed: %', w; end if;
  raise notice 'rls_ar_customer_words: ok';
end $$;
rollback;
