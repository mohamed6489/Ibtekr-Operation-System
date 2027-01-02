-- SF-024 · 24.7: نشر سعر شحن جديد — السلة المفتوحة عند الزبون بتاخد الجديد مع أول حساب، والأوردر القديم ثابت.
begin;
do $$
declare
  v_before jsonb;
  v_after jsonb;
  v_sums jsonb;
begin
  reset role;
  -- سعر شحن منشور 150، وأوردر قديم اتحفظ بإجمالي 5,450
  insert into public.shop_docs (kind, key, live, version) values ('ship', '', '{"zones":[{"key":"cairo","cost":150}]}'::jsonb, 1)
  on conflict (kind, key) do update set live = excluded.live, draft = null, version = 1;
  insert into public.orders (id, number, customer_name, status, total, placed_at, created_at)
  values (945001, 'T-945001', 'زبون', 'مكتمل', 5450, now(), now()) on conflict (id) do nothing;
  insert into public.shop_orders (order_id, key, ask_hash, sums) values (945001, gen_random_uuid(), repeat('b', 64),
    '{"sums":{"goods":5300,"off":0,"ship":150,"total":5450}}'::jsonb)
  on conflict (order_id) do update set sums = excluded.sums;

  v_before := public.shop_facts('ar', '[]'::jsonb, '{}'::text[]);
  if (v_before -> 'shipDoc' -> 'zones' -> 0 ->> 'cost')::int <> 150 then
    raise exception '24.7: السعر المنشور قبل مش 150: %', v_before -> 'shipDoc';
  end if;

  -- نشر سعر جديد: 200
  update public.shop_docs set live = '{"zones":[{"key":"cairo","cost":200}]}'::jsonb, version = 2
   where kind = 'ship' and key = '';
  v_after := public.shop_facts('ar', '[]'::jsonb, '{}'::text[]);
  if (v_after -> 'shipDoc' -> 'zones' -> 0 ->> 'cost')::int <> 200 then
    raise exception '24.7: السلة المفتوحة ماخدتش السعر الجديد: %', v_after -> 'shipDoc';
  end if;
  raise notice '24.7 ok — the next quote takes the newly published shipping price (150 → 200)';

  -- والأوردر القديم ثابت: اللي الزبون وافق عليه ماتغيّرش
  select sums into v_sums from public.shop_orders where order_id = 945001;
  if (v_sums -> 'sums' ->> 'ship')::int <> 150 or (v_sums -> 'sums' ->> 'total')::int <> 5450 then
    raise exception '24.7: الأوردر القديم اتغيّر: %', v_sums;
  end if;
  raise notice '24.7 ok — the order placed before the change keeps the price it was agreed at';

  delete from public.shop_orders where order_id = 945001;
  delete from public.orders where id = 945001;
  update public.shop_docs set live = null where kind = 'ship' and key = '';
end $$;
commit;
