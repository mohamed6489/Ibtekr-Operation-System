-- SF-024 · فحص الشحن من الداتابيز (24.6): المستند السليم بيعدي، و12 إعداد مكسور مابيتنشرش، وكل واحد بجملته.
begin;
do $$
declare
  v_base jsonb := '{"kinds":["heavy","furniture"],"free":{"open":false,"from":20000},"zones":[
    {"key":"cairo","name":"القاهرة","states":["EG-01","EG-25"],"cost":150,"plain":0,"classes":{"heavy":245}},
    {"key":"alex","name":"الإسكندرية","states":["EG-02"],"cost":null,"plain":160,"classes":{"furniture":800}}],
    "prices":[{"zone":"cairo","cart":{"plain":1},"price":150},{"zone":"alex","cart":{"plain":1},"price":160}],"count":2}'::jsonb;
  v_case record;
  v_got jsonb;
  v_n int := 0;
  v_bad int := 0;
begin
  reset role;
  if public.shop_more_shipping(v_base) is not null then
    raise exception '24.6: المستند السليم اترفض: %', public.shop_more_shipping(v_base);
  end if;

  for v_case in
    select * from (values
      ('state in two zones',   jsonb_set(v_base, '{zones,1,states}', '["EG-01"]'::jsonb), 'zones/alex/states', 'state-twice'),
      ('governorate unknown',  jsonb_set(v_base, '{zones,1,states}', '["EG-99"]'::jsonb), 'zones/alex/states', 'state-unknown'),
      ('zone without states',  jsonb_set(v_base, '{zones,1,states}', '[]'::jsonb), 'zones/alex/states', 'states-empty'),
      ('zone key twice',       jsonb_set(v_base, '{zones,1,key}', '"cairo"'::jsonb), 'zones/cairo', 'twice'),
      ('zone key empty',       jsonb_set(v_base, '{zones,1,key}', '""'::jsonb), 'zones', 'key-required'),
      ('plain negative',       jsonb_set(v_base, '{zones,1,plain}', '-1'::jsonb), 'zones/alex/plain', 'price'),
      ('cost negative',        jsonb_set(v_base, '{zones,0,cost}', '-50'::jsonb), 'zones/cairo/cost', 'price'),
      ('class price negative', jsonb_set(v_base, '{zones,0,classes,heavy}', '-5'::jsonb), 'zones/cairo/classes/heavy', 'price'),
      ('class not sold',       jsonb_set(v_base, '{zones,0,classes,glass}', '100'::jsonb), 'zones/cairo/classes/glass', 'class-unknown'),
      ('free from negative',   jsonb_set(v_base, '{free,from}', '-1'::jsonb), 'free/from', 'price'),
      ('price for a zone that is not there', jsonb_set(v_base, '{prices,1,zone}', '"nowhere"'::jsonb), 'prices/2', 'zone-unknown'),
      ('count says 3, rows are 2', jsonb_set(v_base, '{count}', '3'::jsonb), 'count', 'count-mismatch')
    ) as t(what, doc, path, why)
  loop
    v_n := v_n + 1;
    v_got := public.shop_more_shipping(v_case.doc);
    if v_got is null then
      raise exception '24.6 (%) : عدّى وهو مكسور', v_case.what;
    end if;
    if (v_got ->> 'path') <> v_case.path or (v_got ->> 'why') <> v_case.why then
      raise exception '24.6 (%) : قلت %/% وفعلاً %/%', v_case.what, v_case.path, v_case.why, v_got ->> 'path', v_got ->> 'why';
    end if;
    v_bad := v_bad + 1;
    raise notice '24.6 ok — % — refused: % (%)', v_case.what, v_got ->> 'why', v_got ->> 'path';
  end loop;

  -- «مش بنشحن للمحافظة دي» مكتوبة بالكلام: plain = null قيمة، مش إعداد مكسور
  if public.shop_more_shipping(jsonb_set(v_base, '{zones,1,plain}', 'null'::jsonb)) is not null then
    raise exception '24.6: «مش بنشحن» اترفضت وهي قيمة مش خطأ';
  end if;

  raise notice '24.6 ok — the clean document passes';
  if v_n <> 12 or v_bad <> 12 then
    raise exception '24.6: % حالة، % منهم اترفضوا — المفروض 12 و12', v_n, v_bad;
  end if;
  raise notice '24.6 ok — 12 broken shipping settings, each refused with its own sentence; the clean document and «مش بنشحن» pass';
end $$;
commit;
