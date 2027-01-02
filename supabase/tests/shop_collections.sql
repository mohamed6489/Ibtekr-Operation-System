-- SF-039 · 39.2: خمساشر قاعدة مكسورة أو خبيثة — كل واحدة بترفض بسببها. البريف: brief-SF-039-v1.md §4
begin;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

do $$
declare
  bad jsonb; n int := 0; r record;
begin
  for r in select * from (values
    (1, '{"when":[{"field":"price","from":100,"to":50}]}'::jsonb, 'when[0].to'),
    (2, '{"when":[{"field":"style","value":"boho''; drop table products"}]}', 'when[0].value'),
    (3, '{"when":[{"field":"style","value":"a or 1=1"}]}', 'when[0].value'),
    (4, '{"when":[{"field":"style","value":"<script>"}]}', 'when[0].value'),
    (5, '{"match":"every","when":[{"field":"style","value":"boho"}]}', 'match'),
    (6, '{"when":[]}', 'when'),
    (7, '{"when":[{"field":"made-up","value":"x"}]}', 'when[0].field'),
    (8, '{"when":[{"field":"price","from":-5}]}', 'when[0].from'),
    (9, '{"when":[{"field":"sale","value":"yes"}]}', 'when[0].value'),
    (10, '{"when":[{"field":"style","value":"boho","raw":"1=1"}]}', 'when[0].raw'),
    (11, '{"when":[{"field":"style","value":"boho"}],"sql":"select 1"}', 'sql'),
    (12, '{"when":[{"field":"style","value":""}]}', 'when[0].value'),
    (13, '{"when":"boho"}', 'when'),
    (14, '{"when":[{"field":"style","value":"boho"},{"field":"brand","value":"x"},{"field":"color","value":"y"},{"field":"material","value":"z"},{"field":"sale","value":true},{"field":"new","value":true},{"field":"price","from":1},{"field":"name","value":"a"},{"field":"category","value":"c"}]}', 'when'),
    (15, '{"when":[{"field":"new","value":true,"days":900}]}', 'when[0].days')
  ) v(n, rule, want) loop
    bad := public.shop_collection_rule_ok(r.rule);
    if bad is null then raise exception '39.2 case %: a broken rule was accepted: %', r.n, r.rule; end if;
    if (bad ->> 'path') <> r.want then
      raise exception '39.2 case %: refused at % instead of %', r.n, bad ->> 'path', r.want;
    end if;
    n := n + 1;
  end loop;
  -- and a sound rule passes, both ways of matching
  if public.shop_collection_rule_ok('{"match":"any","when":[{"field":"style","value":"boho"},{"field":"price","to":1000}]}'::jsonb) is not null then
    raise exception '39.2 — a sound rule was refused';
  end if;
  if public.shop_collection_rule_ok('{"when":[{"field":"sale","value":true}]}'::jsonb) is not null then
    raise exception '39.2 — a sound rule with no match was refused';
  end if;
  raise notice '39.2 ok — % broken or hostile rules refused, each with its own path, and the sound ones pass', n;
end $$;

-- 39.1: مجموعة بقاعدة وتانية بالإيد — من المستند للصف، باللغتين، والقاعدة المكسورة بترفض قبل أي كتابة
do $$
declare v_out jsonb; v_row public.shop_collections; v_n int;
begin
  reset role;
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000428a1', 'collections.dev@ibtekr.local')
  on conflict do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-0000000428a1', 'أدمن المجموعات', 'collections.dev@ibtekr.local', 'admin', 'active', '{}')
  on conflict do nothing;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000428a1');

  -- a rule collection
  v_out := public.shop_put_collection(jsonb_build_object(
    'both', jsonb_build_object('slug_en', 'boho-under-1000', 'slug_ar', 'boho-taht-1000', 'picture', '/media/2027/01/x-0123abcd.webp', 'sort', 3),
    'en', jsonb_build_object('name', 'Boho under 1,000', 'words', 'ستايل بوهيمي', 'kind', 'rule', 'match', 'all',
      'when', jsonb_build_array(jsonb_build_object('field', 'style', 'value', 'boho'), jsonb_build_object('field', 'price', 'to', 1000))),
    'ar', jsonb_build_object('name', 'بوهيمي بأقل من ١٠٠٠', 'words', 'كلام عربي')));
  if (v_out ->> 'id') is null then raise exception '39.1 — the rule collection was not written: %', v_out; end if;
  reset role;
  select * into v_row from public.shop_collections where id = (v_out ->> 'id')::bigint;
  if v_row.slug_ar <> 'boho-taht-1000' or v_row.name_ar <> 'بوهيمي بأقل من ١٠٠٠' then raise exception '39.1 — the Arabic side is missing'; end if;
  if v_row.kind <> 'rule' or (v_row.rule #>> '{match}') <> 'all' or jsonb_array_length(v_row.rule -> 'when') <> 2 then
    raise exception '39.1 — the rule is not the document''s: %', v_row.rule;
  end if;
  if (v_row.picture ->> 'src') <> '/media/2027/01/x-0123abcd.webp' then raise exception '39.1 — the picture is not on the row'; end if;

  -- a hand collection
  v_out := public.shop_put_collection(jsonb_build_object(
    'both', jsonb_build_object('slug_en', 'chosen', 'slug_ar', 'mokhtar'),
    'en', jsonb_build_object('name', 'Chosen', 'kind', 'hand', 'ids', jsonb_build_array(11, 12, 13)),
    'ar', jsonb_build_object('name', 'مختار')));
  reset role;
  select * into v_row from public.shop_collections where id = (v_out ->> 'id')::bigint;
  if v_row.kind <> 'hand' or v_row.ids <> array[11, 12, 13]::bigint[] then raise exception '39.1 — the hand collection ids are wrong: %', v_row.ids; end if;

  -- a broken rule never reaches the table
  select count(*) into v_n from public.shop_collections;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000428a1');
  v_out := public.shop_put_collection(jsonb_build_object(
    'both', jsonb_build_object('slug_en', 'bad', 'slug_ar', 'bad-ar'),
    'en', jsonb_build_object('name', 'Bad', 'kind', 'rule', 'when', jsonb_build_array(jsonb_build_object('field', 'style', 'value', 'x''; drop table products'))),
    'ar', jsonb_build_object('name', 'وحش')));
  if v_out -> 'bad' is null then raise exception '39.1 — a hostile rule was written: %', v_out; end if;
  reset role;
  if (select count(*) from public.shop_collections) <> v_n then raise exception '39.1 — the refused rule still wrote a row'; end if;

  raise notice '39.1 ok — a rule collection and a hand one, both languages, and a hostile rule refused before any write';
end $$;


-- 39.3: المنتج بيدخل ويخرج لوحده، والمخفي والمسودة عمرهم ما يبانوا — نفس قاعدة الظهور في كل حاجة
do $$
declare v_ids bigint[]; v_hand bigint[];
begin
  reset role;
  insert into public.products (id, name, price, status, vendor_id, updated_at, permalink, lang) values
    (9101, 'Boho basket', 600, 'publish', null, now() - interval '2 days', 'https://ibtekr.club/product/boho-basket/', 'en'),
    (9102, 'Boho lamp', 1500, 'publish', null, now() - interval '2 days', 'https://ibtekr.club/product/boho-lamp/', 'en'),
    (9103, 'Boho draft', 500, 'draft', null, now() - interval '2 days', 'https://ibtekr.club/product/boho-draft/', 'en'),
    (9104, 'Boho hidden', 500, 'publish', null, now() - interval '2 days', 'https://ibtekr.club/product/boho-hidden/', 'en')
  on conflict (id) do nothing;
  insert into public.sf_products (product_id, catalog_visibility, attributes) values
    (9101, 'visible', '[{"slug":"style","name":"Style","values":["boho","modern"]}]'::jsonb),
    (9102, 'visible', '[{"slug":"style","name":"Style","values":["boho"]}]'::jsonb),
    (9103, 'visible', '[{"slug":"style","name":"Style","values":["boho"]}]'::jsonb),
    (9104, 'hidden', '[{"slug":"style","name":"Style","values":["boho"]}]'::jsonb)
  on conflict (product_id) do update set catalog_visibility = excluded.catalog_visibility, attributes = excluded.attributes;

  v_ids := public.shop_collection_ids('{"match":"all","when":[{"field":"style","value":"boho"},{"field":"price","to":1000}]}'::jsonb);
  if not (9101 = any (v_ids)) then raise exception '39.3 — the boho basket under 1,000 is not in the collection: %', v_ids; end if;
  if 9102 = any (v_ids) then raise exception '39.3 — a product over the price came in: %', v_ids; end if;
  if 9103 = any (v_ids) then raise exception '39.3 — a draft came in: %', v_ids; end if;
  if 9104 = any (v_ids) then raise exception '39.3 — a hidden product came in: %', v_ids; end if;

  -- the lamp drops under 1,000 and enters on its own, with no table touched
  update public.products set price = 900 where id = 9102;
  v_ids := public.shop_collection_ids('{"match":"all","when":[{"field":"style","value":"boho"},{"field":"price","to":1000}]}'::jsonb);
  if not (9102 = any (v_ids)) then raise exception '39.3 — the lamp did not enter after its price changed: %', v_ids; end if;
  -- and the basket goes back over: it leaves
  update public.products set price = 1200 where id = 9101;
  v_ids := public.shop_collection_ids('{"match":"all","when":[{"field":"style","value":"boho"},{"field":"price","to":1000}]}'::jsonb);
  if 9101 = any (v_ids) then raise exception '39.3 — a product stayed after its price left the range: %', v_ids; end if;

  -- a hand collection obeys the same visibility rule
  v_hand := public.shop_collection_ids(null, array[9101, 9103, 9104]::bigint[], 'hand');
  if v_hand <> array[9101]::bigint[] then raise exception '39.3 — a hand collection showed a draft or a hidden product: %', v_hand; end if;

  raise notice '39.3 ok — a product enters and leaves on its own when its price moves, and a draft or hidden one never shows (rule or hand)';
end $$;


-- 39.4: ستة آلاف منتج وقاعدة بأربع شروط ≤ 150 مللي — الوقت متقاس، مش موعود بيه
do $$
declare v_ms numeric; v_n int; v_ids bigint[]; t0 timestamptz;
begin
  reset role;
  insert into public.products (id, name, price, status, updated_at)
  select 200000 + g, 'Product ' || g, 100 + (g % 2000), 'publish', now() - interval '2 days'
    from generate_series(1, 6000) g
  on conflict (id) do nothing;
  insert into public.sf_products (product_id, catalog_visibility, attributes, chosen_categories)
  select 200000 + g, 'visible',
         jsonb_build_array(jsonb_build_object('slug', 'style', 'name', 'Style',
           'values', jsonb_build_array(case when g % 3 = 0 then 'boho' else 'modern' end))),
         array[(case when g % 5 = 0 then 42 else 7 end)]::bigint[]
    from generate_series(1, 6000) g
  on conflict (product_id) do nothing;
  insert into public.sf_terms (taxonomy, term_id, lang, name, slug) values ('product_cat', 42, 'en', 'Decor', 'decor')
  on conflict do nothing;
  select count(*) into v_n from public.products where id > 200000;
  if v_n < 6000 then raise exception '39.4 — the fixture did not land: % products', v_n; end if;

  t0 := clock_timestamp();
  v_ids := public.shop_collection_ids('{"match":"all","when":[{"field":"style","value":"boho"},{"field":"price","from":200,"to":1500},{"field":"category","value":"decor"},{"field":"sale","value":false}]}'::jsonb);
  v_ms := round(extract(milliseconds from clock_timestamp() - t0)::numeric, 1);
  if v_ms > 150 then raise exception '39.4 — four conditions took % ms on 6,000 products', v_ms; end if;
  -- and the query really matched: a fast query that matches nothing is not a measurement
  if cardinality(v_ids) < 10 then raise exception '39.4 — the rule came back with % products, so the time means nothing', cardinality(v_ids); end if;
  raise notice '39.4 ok — four conditions on 6,000 products in % ms (the budget is 150), and % products came back', v_ms, cardinality(v_ids);
end $$;


-- 39.1 (القايمة): العدد لحظي — منتج يخرج من القاعدة العدد ينقص، والقايمة محتاجة store.view
do $$
declare v_rows jsonb; v_one jsonb; v_before int; v_after int;
begin
  reset role;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000428a1');
  v_rows := public.shop_collections_rows();
  if jsonb_array_length(v_rows) < 2 then raise exception '39.1 — the list is empty: %', v_rows; end if;
  select e into v_one from jsonb_array_elements(v_rows) e where e ->> 'slug_en' = 'boho-under-1000';
  if v_one is null then raise exception '39.1 — the rule collection is not in the list'; end if;
  if (v_one ->> 'name_ar') <> 'بوهيمي بأقل من ١٠٠٠' then raise exception '39.1 — the Arabic name is missing from the list'; end if;
  v_before := (v_one ->> 'count')::int;
  -- the lamp's price moves out of the rule: the number in the list moves with it
  reset role;
  update public.products set price = 5000 where id = 9102;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000428a1');
  select e into v_one from jsonb_array_elements(public.shop_collections_rows()) e where e ->> 'slug_en' = 'boho-under-1000';
  v_after := (v_one ->> 'count')::int;
  if v_after <> v_before - 1 then raise exception '39.1 — the count did not move with the products (% then %)', v_before, v_after; end if;
  -- and a member without store.view is refused
  reset role;
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000428a2', 'nobody.dev@ibtekr.local') on conflict do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-0000000428a2', 'بدون صلاحية', 'nobody.dev@ibtekr.local', 'cs', 'active', '{}')
  on conflict (id) do update set role_id = 'cs', custom_perms = '{}';
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000428a2');
  begin
    perform public.shop_collections_rows();
    raise exception '39.1 — a member without store.view read the collections';
  exception when insufficient_privilege then null;
  end;
  raise notice '39.1 (list) ok — the count is live (% → % when a product left the rule), and a member without store.view is refused', v_before, v_after;
end $$;


-- 39.1 (العنوان): المجموعة الشغالة ليها سطر في sf_links باللغتين، والمقفولة مالهاش
do $$
declare v jsonb; v_on jsonb;
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  v := public.sf_links();
  if v is null then raise exception '39.1 — sf_links answered nothing (the door is shut in this test)'; end if;
  v_on := v -> 'rows';
  if not exists (select 1 from jsonb_array_elements(v_on) e where e ->> 'kind' = 'collection' and e ->> 'path' = '/collection/boho-under-1000/') then
    raise exception '39.1 — the English address is not in sf_links';
  end if;
  if not exists (select 1 from jsonb_array_elements(v_on) e where e ->> 'kind' = 'collection' and e ->> 'path' = '/ar/collection/boho-taht-1000/') then
    raise exception '39.1 — the Arabic address is not in sf_links';
  end if;
  -- a collection switched off is not in the links
  update public.shop_collections set is_on = false where slug_en = 'chosen';
  v := public.sf_links();
  if exists (select 1 from jsonb_array_elements(v -> 'rows') e where e ->> 'path' like '%/collection/chosen/%') then
    raise exception '39.1 — a collection that is off is still in sf_links';
  end if;
  raise notice '39.1 (address) ok — a live collection is at /collection/<slug>/ in both languages, and one that is off is not';
end $$;


-- 39.1 (الصفحة): عنوان المجموعة وكروتها في اللغتين، ومجموعة مقفولة مالهاش صفحة، والفاضية noindex
do $$
declare v jsonb; v_empty jsonb;
begin
  reset role;
  update public.shop_collections set is_on = true where slug_en = 'chosen';
  update public.products set price = 900 where id = 9102;   -- the lamp back inside the rule, so the page has a card
  v := public.sf_collection('boho-under-1000', 'en');
  if v is null then raise exception '39.1 — the collection page answered nothing'; end if;
  if (v ->> 'path') <> '/collection/boho-under-1000/' then raise exception '39.1 — wrong English address: %', v ->> 'path'; end if;
  if (v ->> 'other') <> '/ar/collection/boho-taht-1000/' then raise exception '39.1 — wrong twin: %', v ->> 'other'; end if;
  if (v ->> 'name') <> 'Boho under 1,000' then raise exception '39.1 — wrong name'; end if;
  if jsonb_array_length(v -> 'items') < 1 then raise exception '39.1 — the page has no cards: %', v -> 'count'; end if;
  if jsonb_array_length(v -> 'items') > (v ->> 'count')::int then raise exception '39.1 — more cards than products'; end if;
  -- the Arabic side answers its own slug
  v := public.sf_collection('boho-taht-1000', 'ar');
  if (v ->> 'name') <> 'بوهيمي بأقل من ١٠٠٠' then raise exception '39.1 — the Arabic name is wrong: %', v ->> 'name'; end if;
  if (v ->> 'path') <> '/ar/collection/boho-taht-1000/' then raise exception '39.1 — wrong Arabic address'; end if;
  -- a collection that is off has no page
  update public.shop_collections set is_on = false where slug_en = 'chosen';
  if public.sf_collection('chosen', 'en') is not null then raise exception '39.1 — a collection that is off still has a page'; end if;
  raise notice '39.1 (page) ok — the collection answers at its own address in both languages, its cards are never more than its count, and an off one has no page';
end $$;

rollback;
