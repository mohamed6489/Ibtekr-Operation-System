-- SF-024 · خانات التخصيص (§5): الخانة بتتقري وتتكتب، «هتبان على كام منتج» لحظي، ونوعها مابيتغيّرش بعد ما اتولدت،
-- والخانة اللي عليها أوردرات بتتقفل مش بتتمسح. كل ده على `store.money`.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000430c3', 'fields-money.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-0000000430d4', 'fields-edit.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000430c3', 'أدمن الخانات', 'fields-money.dev@ibtekr.local', 'viewer', 'active',
   '{"store.money":"F","store.edit":"F"}'),
  ('00000000-0000-4000-8000-0000000430d4', 'عضو تحرير', 'fields-edit.dev@ibtekr.local', 'viewer', 'active',
   '{"store.edit":"F"}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

do $$
declare
  v_money text := '00000000-0000-4000-8000-0000000430c3';
  v_edit  text := '00000000-0000-4000-8000-0000000430d4';
  v_ok jsonb;
  v_bad jsonb;
  v_rows jsonb;
  v_shown int;
begin
  reset role;
  -- منتجين منشورين ومنتج مسودة، عشان «هتبان على كام» يبقى له معنى
  insert into public.products (id, name, status, price, raw) values
    (943001, 'منتج ١', 'publish', 100, '{"categories":["11"]}'::jsonb),
    (943002, 'منتج ٢', 'publish', 200, '{"categories":["12"]}'::jsonb),
    (943003, 'منتج مسودة', 'draft', 300, '{"categories":["11"]}'::jsonb)
  on conflict (id) do update set status = excluded.status, raw = excluded.raw, name = excluded.name;
  delete from public.shop_fields where id like 'zz-%';
  delete from public.activity_log where entity = 'shop_field';

  -- الصلاحية: store.edit بلا store.money مابيكتبش خانة
  perform pg_temp.as_member(v_edit);
  begin
    perform public.shop_field_save('{"id":"zz-a","kind":"text","label_ar":"اسم","label_en":"Name"}'::jsonb);
    raise exception '24.x: عضو بلا store.money كتب خانة';
  exception when insufficient_privilege then
    raise notice '5.1 ok — a member without store.money cannot write a field';
  end;

  perform pg_temp.as_member(v_money);
  -- خانة على قسم واحد: المنشور بس، والمسودة مابتتحسبش
  v_ok := public.shop_field_save('{"id":"zz-a","kind":"text","label_ar":"اسم على القطعة","label_en":"Name on the piece",
    "required":true,"categories":["11"],"price":{"kind":"none"},"sort":1}'::jsonb);
  if (v_ok ->> 'ok')::boolean is not true then
    raise exception '5.2: الخانة ماتحفظتش: %', v_ok;
  end if;
  v_shown := (v_ok ->> 'shown')::int;
  if v_shown <> 1 then
    raise exception '5.2: «هتبان على» قالت % والمفروض 1 (منتج منشور واحد في القسم، والمسودة مابتتحسبش)', v_shown;
  end if;
  raise notice '5.2 ok — a field on a category counts the published products only (1, not 2)';

  -- السعر: زيادة برقم موجب، ومن غير رقم مرفوض
  v_bad := public.shop_field_save('{"id":"zz-b","kind":"number","label_ar":"مقاس","label_en":"Size","price":{"kind":"add","amount":0}}'::jsonb);
  if (v_bad -> 'bad' ->> 'path') <> 'price/amount' then
    raise exception '5.3: سعر صفر عدّى أو رجع بغير مساره: %', v_bad;
  end if;
  raise notice '5.3 ok — a surcharge of zero is refused at price/amount';

  -- النوع مابيتغيّرش بعد ما الخانة اتولدت
  v_bad := public.shop_field_save('{"id":"zz-a","kind":"number","label_ar":"اسم","label_en":"Name"}'::jsonb);
  if (v_bad -> 'bad' ->> 'why') <> 'kind-fixed' then
    raise exception '5.4: النوع اتغيّر أو رجع بغير سببه: %', v_bad;
  end if;
  raise notice '5.4 ok — a field keeps its kind after it exists';

  -- القايمة بتقرا الخانات، و«هتبان على» جواها
  v_rows := public.shop_field_list();
  if jsonb_array_length(v_rows) < 1 then
    raise exception '5.5: القايمة فاضية بعد الحفظ';
  end if;
  if not exists (select 1 from jsonb_array_elements(v_rows) e where e ->> 'id' = 'zz-a' and (e ->> 'shown')::int = 1) then
    raise exception '5.5: القايمة مش فيها الخانة أو عددها غلط: %', v_rows;
  end if;
  raise notice '5.5 ok — the list carries the field and its live «هتبان على» number';

  -- الإقفال: الخانة بتفضل، بس مقفولة
  v_ok := public.shop_field_close('zz-a');
  if (v_ok ->> 'is_on')::boolean is not false then
    raise exception '5.6: الإقفال مارجّعش is_on = false: %', v_ok;
  end if;
  if not exists (select 1 from jsonb_array_elements(public.shop_field_list()) e
                  where e ->> 'id' = 'zz-a' and (e ->> 'is_on')::boolean = false) then
    raise exception '5.6: الإقفال مسح الخانة — المفروض تقفل وتفضل';
  end if;
  raise notice '5.6 ok — closing keeps the field and the old orders keep reading it';

  -- والسجل بيقول الخانة اتغيّرت، بالاسم مش بالقيمة
  reset role;
  if not exists (select 1 from public.activity_log where entity = 'shop_field' and entity_id = 'zz-a') then
    raise exception '5.7: مفيش سطر في السجل للخانة';
  end if;
  raise notice '5.7 ok — the change is in activity_log by field name';

  delete from public.shop_fields where id like 'zz-%';
  delete from public.products where id in (943001, 943002, 943003);
  delete from public.activity_log where entity = 'shop_field';
end $$;
commit;
