-- 0456 · SF-015 · جداول الفلوس: اللي المفروض يترفض، واللي المفروض يعدّي، ومين بيقرا ومين بيكتب.
-- بيتشغّل بعد المايجريشنات، ومابيغيّرش حاجة دايمة.

do $$
declare n int;
begin
  -- الشحن: سبع مناطق بس، واللي أولها made- متألّف ومايدخلش
  select jsonb_array_length(live->'zones') into n from public.shop_docs where kind = 'shipping' and key = '';
  if n <> 7 then raise exception 'shop_money: % shipping zones, expected 7', n; end if;
  if exists (select 1 from jsonb_array_elements((select live->'zones' from public.shop_docs where kind = 'shipping')) z
              where z->>'key' like 'made-%') then
    raise exception 'shop_money: a made- zone was seeded';
  end if;

  -- الخانات: التلاتة، ولكل واحدة نوع من الخمسة وسعر
  select count(*) into n from public.shop_fields where is_on;
  if n < 3 then raise exception 'shop_money: % fields seeded, expected at least 3', n; end if;
  if exists (select 1 from public.shop_fields where kind not in ('size', 'text', 'photos', 'number', 'choice')) then
    raise exception 'shop_money: a field of a kind the shop does not have';
  end if;

  -- الكود: حروف كبيرة بس، والكود القصير أو الغريب يترفض
  begin
    insert into public.shop_coupons (code, kind, amount) values ('lower', 'percent', 10);
    raise exception 'shop_money: a lowercase code was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.shop_coupons (code, kind, amount) values ('AB', 'percent', 10);
    raise exception 'shop_money: a two-letter code was accepted';
  exception when check_violation then null;
  end;

  -- النسبة: فوق 100 مرفوضة، وصفر مرفوض، والمبلغ الثابت موجب
  begin
    insert into public.shop_coupons (code, kind, amount) values ('OVER100', 'percent', 101);
    raise exception 'shop_money: a percentage over 100 was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.shop_coupons (code, kind, amount) values ('ZERO', 'percent', 0);
    raise exception 'shop_money: a coupon of nothing was accepted';
  exception when check_violation then null;
  end;

  -- اللي المفروض يعدّي
  insert into public.shop_coupons (code, kind, amount) values ('TEN', 'percent', 10)
    on conflict (code) do nothing;
  insert into public.shop_coupons (code, kind, amount) values ('HUNDRED', 'cart', 100)
    on conflict (code) do nothing;

  -- الاستخدام: صف واحد لكل (كود، أوردر)، والتليفون بصمته مش رقمه
  insert into public.shop_coupon_uses (code, order_id, phone_tag) values ('TEN', '231045', 'hmac-abc')
    on conflict do nothing;
  begin
    insert into public.shop_coupon_uses (code, order_id, phone_tag) values ('TEN', '231045', 'hmac-abc');
    raise exception 'shop_money: the same order used the coupon twice';
  exception when unique_violation then null;
  end;
  begin
    insert into public.shop_coupon_uses (code, order_id, phone_tag) values ('NOSUCH', '1', null);
    raise exception 'shop_money: a use of a coupon that does not exist was accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

-- مين بيقرا ومين بيكتب: مفيش صلاحية لعضو، والخدمة بس
do $$
declare bad text;
begin
  select string_agg(t, ', ') into bad
    from unnest(array['shop_docs', 'shop_fields', 'shop_coupons', 'shop_coupon_uses']) t
   where has_table_privilege('anon', 'public.' || t, 'select')
      or has_table_privilege('anon', 'public.' || t, 'insert')
      or has_table_privilege('authenticated', 'public.' || t, 'insert')
      or has_table_privilege('authenticated', 'public.' || t, 'update');
  if bad is not null then raise exception 'shop_money: a member can read or write %', bad; end if;
  if not has_table_privilege('service_role', 'public.shop_coupons', 'select') then
    raise exception 'shop_money: the service cannot read the coupons';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename like 'shop_%') then
    raise exception 'shop_money: a policy was written on a money table';
  end if;
end $$;

select 'shop_money: ok' as result;

-- sf_product.fields: خانات المنتج بلغة الصفحة، بالشكل اللي في العقد §4
do $$
declare f jsonb; g jsonb;
begin
  insert into public.shop_fields (id, kind, label_en, label_ar, required, rules, price, sort, is_on, products)
  values ('testfield', 'text', 'Write it', 'اكتبه', true, '{"least":1,"most":10}'::jsonb,
          '{"kind":"add","amount":25}'::jsonb, 99, true, array[113770]::bigint[])
  on conflict (id) do update set products = excluded.products, is_on = true;

  f := public.sf_fields(113770, array[5673]::bigint[], 'ar');
  select x into g from jsonb_array_elements(f) x where x->>'id' = 'testfield';
  if g is null then raise exception 'shop_money: the product field is missing'; end if;
  if g->>'label' <> 'اكتبه' then raise exception 'shop_money: the Arabic label is %', g->>'label'; end if;
  if (g->'price'->>'amount')::int <> 25 then raise exception 'shop_money: the price of the field is %', g->'price'; end if;
  if (g->>'least')::int <> 1 or (g->>'most')::int <> 10 then raise exception 'shop_money: the bounds are %', g; end if;

  f := public.sf_fields(113770, array[5673]::bigint[], 'en');
  select x into g from jsonb_array_elements(f) x where x->>'id' = 'testfield';
  if g->>'label' <> 'Write it' then raise exception 'shop_money: the English label is %', g->>'label'; end if;

  -- خانة على قسم مش من قسم المنتج ما بتظهرش
  insert into public.shop_fields (id, kind, label_en, label_ar, required, rules, price, sort, is_on, categories)
  values ('othercat', 'text', 'x', 'x', false, '{}'::jsonb, '{"kind":"none"}'::jsonb, 98, true, array[999999]::bigint[])
  on conflict (id) do update set categories = excluded.categories, is_on = true;
  if exists (select 1 from jsonb_array_elements(public.sf_fields(113770, array[5673]::bigint[], 'en')) e
              where e->>'id' = 'othercat') then
    raise exception 'shop_money: a field of another category came back';
  end if;

  -- والمقاس بيرجع بأجزائه وحدودها (الخانة مربوطة بمنتجات، فبنسأل عن واحد منها)
  if not exists (select 1 from jsonb_array_elements(public.sf_fields(137924, '{}'::bigint[], 'ar')) e
                  where e->>'id' = 'size' and e->'parts'->'length'->>'label' = 'الطول (سم)') then
    raise exception 'shop_money: the size field came back without its parts';
  end if;
end $$;
