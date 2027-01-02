-- SF-017 · باب الكتابة: اختبار قبول 0457.
-- بيتشغّل على قاعدة فيها كل الـ migrations: `node tool-SF-pg-here-v1.mjs <repo> supabase/tests/shop_door.sql`.
-- كل تأكيد بيطلع NOTICE فيه كلمة ok؛ أي حاجة غلط بترمي استثناء.

\echo 17.7 عدّاد الحدود

do $$
declare
  first boolean; second boolean; third boolean; looked int;
  other boolean; zero boolean; anon_take boolean; anon_read boolean;
begin
  first := public.shop_rate_take('quote', 'dev-1', 2, 10);
  second := public.shop_rate_take('quote', 'dev-1', 2, 10);
  third := public.shop_rate_take('quote', 'dev-1', 2, 10);
  if not (first and second) then
    raise exception 'the first two should be allowed: % %', first, second;
  end if;
  if third then
    raise exception 'the third is over the limit of two and was allowed';
  end if;
  looked := public.shop_rate_look('quote', 'dev-1', 10);
  if looked <> 3 then
    raise exception 'look should say three, said %', looked;
  end if;
  other := public.shop_rate_take('quote', 'dev-2', 2, 10);
  if not other then
    raise exception 'another device was counted with the first one';
  end if;
  zero := public.shop_rate_take('quote', 'dev-3', 0, 10);
  if zero then
    raise exception 'a limit of zero let one through';
  end if;
  anon_read := has_table_privilege('anon', 'public.shop_rate', 'select');
  anon_take := has_function_privilege('anon', 'public.shop_rate_take(text,text,int,int)', 'execute');
  if anon_read or anon_take then
    raise exception 'anon has rights on the counter: table % · function %', anon_read, anon_take;
  end if;
  if has_function_privilege('authenticated', 'public.shop_rate_look(text,text,int)', 'execute') then
    raise exception 'authenticated can look at the counter';
  end if;
  raise notice 'ok 17.7 · the counter stops at its number, counts each device apart, and only service_role touches it';
end $$;

\echo 17.1 صفحة الدفع والمناطق

do $$
declare
  doc jsonb; ar jsonb; en jsonb; areas jsonb; none jsonb;
begin
  en := public.sf_checkout('en');
  ar := public.sf_checkout('ar');
  if en is null or ar is null then
    raise exception 'the checkout page answers nothing';
  end if;
  if jsonb_array_length(en->'states') <> 28 then
    raise exception 'the governorates are %, not 28', jsonb_array_length(en->'states');
  end if;
  if en->'states'->0->>'code' <> 'EG-01' or en->'states'->0->>'label' <> 'Cairo' then
    raise exception 'the first governorate in English is %', en->'states'->0;
  end if;
  if ar->'states'->0->>'label' <> 'القاهرة' then
    raise exception 'the first governorate in Arabic is %', ar->'states'->0->>'label';
  end if;
  if jsonb_array_length(en->'fields') <> 6 or en->'fields'->0->>'id' <> 'name' then
    raise exception 'the address fields are %', en->'fields';
  end if;
  if en->'pays' <> '["cod"]'::jsonb then
    raise exception 'the ways to pay are %', en->'pays';
  end if;
  if (en->'deposit'->>'usual')::int <> 30 or (en->'deposit'->>'custom')::int <> 50 then
    raise exception 'the deposits are %', en->'deposit';
  end if;
  if en->'words'->>'cod' = '' or jsonb_array_length(ar->'words'->'steps') <> 3 then
    raise exception 'the words of the page are %', en->'words';
  end if;
  insert into public.shop_areas (state, id, name_ar, name_en)
  values ('EG-01', 'zamalek', 'الزمالك', 'Zamalek'), ('EG-01', 'maadi', 'المعادي', 'Maadi'),
         ('EG-02', 'sidi-gaber', 'سيدي جابر', 'Sidi Gaber')
  on conflict do nothing;
  areas := public.sf_areas('EG-01', 'en');
  if jsonb_array_length(areas) <> 2 or areas->0->>'label' <> 'Maadi' then
    raise exception 'the areas of Cairo in English are %', areas;
  end if;
  if (select jsonb_agg(a->>'label' order by a->>'label' collate "C") from jsonb_array_elements(public.sf_areas('EG-01', 'ar')) a)
     <> '["الزمالك","المعادي"]'::jsonb then
    raise exception 'the areas of Cairo in Arabic are %', public.sf_areas('EG-01', 'ar');
  end if;
  none := public.sf_areas('EG-09', 'en');
  if none <> '[]'::jsonb then
    raise exception 'a governorate with no areas answers %', none;
  end if;
  if public.sf_areas('not a state', 'en') <> '[]'::jsonb then
    raise exception 'a state that is not one was accepted';
  end if;
  if has_function_privilege('authenticated', 'public.sf_checkout(text)', 'execute') then
    raise exception 'authenticated can call the checkout page';
  end if;
  raise notice 'ok 17.1 · the checkout page in both languages, the areas of one governorate, and nobody signed in calls it';
end $$;

\echo 17.12 shop_facts في نداء واحد

do $$
declare r jsonb; one jsonb;
begin
  r := public.shop_facts('en', '[]'::jsonb, '{}');
  if r->'lines' <> '[]'::jsonb then
    raise exception 'an empty ask came back with lines: %', r->'lines';
  end if;
  if r->>'lang' <> 'en' then
    raise exception 'the language is %', r->>'lang';
  end if;
  if r->'deposit'->>'usual' <> '30' or r->'free'->>'from' <> '20000' then
    raise exception 'the shop''s own deposit and free shipping are % · %', r->'deposit', r->'free';
  end if;
  r := public.shop_facts('ar', '[{"id":999999,"qty":1},{"id":"words","qty":2}]'::jsonb, '{TEN}');
  if jsonb_array_length(r->'lines') <> 2 then
    raise exception 'two lines in, % out', jsonb_array_length(r->'lines');
  end if;
  one := r->'lines'->0;
  if (one->>'found')::boolean or one->>'price' is not null then
    raise exception 'a product that is not there came back found with a price';
  end if;
  if (r->'lines'->1->>'found')::boolean then
    raise exception 'an id that is words was found';
  end if;
  if has_function_privilege('anon', 'public.shop_facts(text,jsonb,text[])', 'execute') then
    raise exception 'a visitor can read the facts of any cart';
  end if;
  raise notice 'ok 17.12 · the ask order kept, a missing product not found, the shop''s own deposit and free shipping, and only the server reads it';
end $$;

\echo 17.11 صاحب المخزون والمتاح

do $$
declare r jsonb; one jsonb;
begin
  insert into public.products (id, sku, name, price, regular_price, status, permalink, lang, type, stock_status,
    manage_stock, stock_quantity, backorders)
  values (900001, 'SKU-900001', 'Lamp EN', 2650, 2650, 'publish', '/product/lamp-900001/', 'en', 'simple', 'instock',
          true, 3, 'no'),
         (900002, 'SKU-900001', 'لمبة', 2650, 2650, 'publish', '/ar/product/lamp-900001/', 'ar', 'simple', 'instock',
          true, 1, 'no')
  on conflict (id) do nothing;
  update public.products set translation_ids = '{"ar":"900002"}'::jsonb where id = 900001;
  update public.products set translation_ids = '{"en":"900001"}'::jsonb where id = 900002;
  insert into public.sf_products (product_id) values (900001), (900002) on conflict do nothing;

  r := public.shop_facts('en', '[{"id":900001,"qty":1}]'::jsonb, '{}');
  one := r->'lines'->0;
  if not (one->>'found')::boolean then
    raise exception 'the product that is there was not found: %', one;
  end if;
  if one->>'owner' is distinct from 'p:900001' then
    raise exception 'the owner of the stock is %', one->>'owner';
  end if;
  if (one->>'left')::int <> 1 then
    raise exception 'the left is %, and the two languages hold 3 and 1', one->>'left';
  end if;
  if (one->>'price')::numeric <> 2650 then
    raise exception 'the price is %', one->>'price';
  end if;

  -- the same product asked for in Arabic is the same owner and the same number
  r := public.shop_facts('ar', '[{"id":900002,"qty":1}]'::jsonb, '{}');
  if (r->'lines'->0->>'owner') is distinct from 'p:900001' then
    raise exception 'the Arabic row has another owner: %', r->'lines'->0->>'owner';
  end if;
  if (r->'lines'->0->>'left')::int <> 1 then
    raise exception 'the Arabic row has another left: %', r->'lines'->0->>'left';
  end if;

  -- a product that takes backorders has no owner and no left: the same numbers every time
  update public.products set backorders = 'yes' where id in (900001, 900002);
  r := public.shop_facts('en', '[{"id":900001,"qty":1}]'::jsonb, '{}');
  if (r->'lines'->0->>'owner') is not null or (r->'lines'->0->>'left') is not null then
    raise exception 'a product with backorders came back owned or counted';
  end if;
  raise notice 'ok 17.11 · one owner for both languages, the smallest number of the two, and nothing counted on backorders';
end $$;

\echo 17.14 الجداول والدوال للسيرفر بس

do $$
declare t text; f text;
begin
  foreach t in array array['shop_rate', 'shop_areas'] loop
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('anon', 'public.' || t, 'insert')
       or has_table_privilege('authenticated', 'public.' || t, 'select')
       or has_table_privilege('authenticated', 'public.' || t, 'update') then
      raise exception 'public.% is readable by a visitor or a member', t;
    end if;
  end loop;
  foreach f in array array['public.shop_rate_take(text,text,int,int)', 'public.shop_rate_look(text,text,int)',
                           'public.shop_facts(text,jsonb,text[])'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is open to a visitor or a member', f;
    end if;
    if not has_function_privilege('service_role', f, 'execute') then
      raise exception '% is not open to the server', f;
    end if;
  end loop;
  raise notice 'ok 17.14 · the counters, the areas and the facts are the server''s alone, in both directions';
end $$;
