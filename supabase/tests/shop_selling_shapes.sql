-- SF-024 · شكل المستندين: «الشحن» و«الدفع» بقوا أنواع معروفة، والفحص بيرفض الخانة الغلط بمسارها.
-- الشكل نفسه مكتوب في storefront/lib/doc-shapes.js وبيتولّد منه 0487 بـ tools/storefront/shapes.mjs.
begin;
do $$
declare
  v_shipping jsonb := '{"both":{"zones":[{"key":"cairo","name":"القاهرة","states":[{"code":"EG-01"}],"plain":150,
    "classes":[{"kind":"heavy","price":245}]}],"kinds":[{"kind":"heavy"}],"free":[{"open":false,"from":20000}],
    "prices":[{"zone":"cairo","price":150}],"count":1}}'::jsonb;
  v_checkout jsonb := '{"both":{"methods":[{"key":"cod","on":true}],"deposit":[{"percent":50}],"kit":true,"call":"خلال ٢٤ ساعة"},
    "ar":{"terms":"الشروط","warranty":"الضمان","methods":[{"key":"cod","name":"عند الاستلام","on":true}]},
    "en":{"terms":"Terms","warranty":"Warranty","methods":[{"key":"cod","name":"Cash on delivery","on":true}]}}'::jsonb;
  v_bad jsonb;
begin
  reset role;
  if (select count(*) from public.shop_shapes where kind in ('shipping', 'checkout') and money) <> 2 then
    raise exception '24.7: الشكلين مش في shop_shapes أو مش فلوس';
  end if;
  if (select count(*) from public.shop_kinds where kind in ('coupon', 'field') and write_key = 'store.money') <> 2 then
    raise exception '24.7: الكوبون والخانة مش على store.money في shop_kinds';
  end if;
  raise notice '24.7 ok — shipping and checkout are kinds with money, and coupon and field write on store.money';

  -- المستندان السليمان بيعدّوا
  v_bad := public.shop_doc_ok('shipping', v_shipping);
  if v_bad is not null then
    raise exception '24.7: مستند الشحن السليم اترفض: %', v_bad;
  end if;
  v_bad := public.shop_doc_ok('checkout', v_checkout);
  if v_bad is not null then
    raise exception '24.7: مستند الدفع السليم اترفض: %', v_bad;
  end if;
  raise notice '24.7 ok — a clean shipping document and a clean checkout document both pass the shape';

  -- خانة مش في الشكل: بترجع بمسارها
  v_bad := public.shop_doc_ok('shipping', jsonb_set(v_shipping, '{both,nope}', '1'::jsonb));
  if (v_bad ->> 'path') <> 'both.nope' then
    raise exception '24.7: الخانة الزيادة رجعت بـ % والمفروض both.nope', v_bad;
  end if;
  raise notice '24.7 ok — a field the shape does not know comes back at both.nope';

  -- منطقة من غير اسم: required، والمسار جوّه القايمة
  v_bad := public.shop_doc_ok('shipping', jsonb_set(v_shipping, '{both,zones,0,name}', 'null'::jsonb));
  if (v_bad ->> 'path') <> 'both.zones[0].name' then
    raise exception '24.7: المنطقة من غير اسم رجعت بـ % والمفروض both.zones[0].name', v_bad;
  end if;
  raise notice '24.7 ok — a zone with no name comes back at both.zones[0].name';

  -- ولغة مش من التلاتة
  v_bad := public.shop_doc_ok('checkout', jsonb_set(v_checkout, '{de}', '{}'::jsonb));
  if (v_bad ->> 'why') <> 'unknown' then
    raise exception '24.7: لغة زيادة عدّت أو رجعت بغير unknown: %', v_bad;
  end if;
  raise notice '24.7 ok — a fourth language is refused';
end $$;
commit;
