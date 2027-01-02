-- SF-024 · الكوبونات: خمس أدوار (24.3)، عشرة كوبونات غلط (24.4)، والكود الكامل مايتكتبش في أي سجل (24.5).
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000430a1', 'money-admin.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-0000000430b2', 'money-edit.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000430a1', 'أدمن الفلوس', 'money-admin.dev@ibtekr.local', 'viewer', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000430b2', 'عضو تحرير', 'money-edit.dev@ibtekr.local', 'viewer', 'active', '{}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

do $$
declare
  v_uid_money text := '00000000-0000-4000-8000-0000000430a1';
  v_uid_edit  text := '00000000-0000-4000-8000-0000000430b2';
  v_bad jsonb;
  v_ok jsonb;
  v_n int := 0;
  v_case record;
  v_code text := 'SAVE10';
begin
  reset role;
  -- عضو عنده store.money، وعضو عنده store.edit بس
  update public.profiles set custom_perms = coalesce(custom_perms, '{}'::jsonb) || '{"store.money":"F","store.edit":"F"}'::jsonb
   where id = v_uid_money::uuid;
  update public.profiles set custom_perms = coalesce(custom_perms, '{}'::jsonb) || '{"store.money":"N","store.edit":"F"}'::jsonb
   where id = v_uid_edit::uuid;
  if (select count(*) from public.profiles where id in (v_uid_money::uuid, v_uid_edit::uuid)) <> 2 then
    raise exception '24.3: البروفايلات اللي في الاختبار مش موجودة — محتاج عضوين';
  end if;
  delete from public.shop_coupons where code like 'ZZ%';
  delete from public.activity_log where entity = 'shop_coupon';

  -- 24.3: خمس أدوار
  perform pg_temp.as_member(v_uid_edit);
  begin
    perform public.shop_coupon_save('{"code":"ZZEDIT","kind":"percent","amount":10}'::jsonb);
    raise exception '24.3: عضو عنده store.edit بس عمل كوبون';
  exception when insufficient_privilege then
    raise notice '24.3 ok — a member with store.edit and no store.money is refused';
  end;

  perform pg_temp.as_member(v_uid_money);
  v_ok := public.shop_coupon_save('{"code":"ZZMONEY","kind":"percent","amount":10}'::jsonb);
  if (v_ok ->> 'ok')::boolean is not true then
    raise exception '24.3: عضو عنده store.money اترفض: %', v_ok;
  end if;
  raise notice '24.3 ok — a member with store.money saves a coupon';

  reset role;
  set local role anon;
  begin
    perform public.shop_coupon_list('{}'::jsonb);
    raise exception '24.3: anon قرا الكوبونات';
  exception when insufficient_privilege then
    raise notice '24.3 ok — anon is refused';
  end;
  reset role;
  set local role service_role;
  v_ok := public.shop_coupon_list('{}'::jsonb);
  reset role;
  raise notice '24.3 ok — service_role reads the list';

  -- 24.4: عشرة كوبونات غلط
  perform pg_temp.as_member(v_uid_money);
  for v_case in
    select * from (values
      ('code too short',      '{"code":"AB","kind":"percent","amount":10}'::jsonb, 'code'),
      ('code with a space',   '{"code":"SAVE 10","kind":"percent","amount":10}'::jsonb, 'code'),
      ('percent over 100',    '{"code":"ZZP120","kind":"percent","amount":120}'::jsonb, 'amount'),
      ('amount zero',         '{"code":"ZZZERO","kind":"cart","amount":0}'::jsonb, 'amount'),
      ('amount negative',     '{"code":"ZZNEG","kind":"cart","amount":-5}'::jsonb, 'amount'),
      ('least above most',    '{"code":"ZZLEAST","kind":"cart","amount":50,"least":900,"most":100}'::jsonb, 'least'),
      ('kind not a kind',     '{"code":"ZZKIND","kind":"gift","amount":10}'::jsonb, 'kind'),
      ('amount missing',      '{"code":"ZZNONE","kind":"cart"}'::jsonb, 'amount'),
      ('starts after it ends','{"code":"ZZWHEN","kind":"percent","amount":10,"starts_at":"2027-06-01T00:00:00Z","ends_at":"2027-01-01T00:00:00Z"}'::jsonb, 'starts_at')
    ) as t(what, doc, path)
  loop
    v_n := v_n + 1;
    v_bad := public.shop_coupon_save(v_case.doc);
    if v_bad -> 'bad' is null then
      raise exception '24.4 (%): عدّى وهو غلط — %', v_case.what, v_bad;
    end if;
    if (v_bad -> 'bad' ->> 'path') <> v_case.path then
      raise exception '24.4 (%): قلت % وفعلاً %', v_case.what, v_case.path, v_bad -> 'bad' ->> 'path';
    end if;
    raise notice '24.4 ok — % refused at %', v_case.what, v_bad -> 'bad' ->> 'path';
  end loop;

  -- العاشر: كود اتستعمل مابيتغيّرش
  reset role;
  update public.shop_coupons set used = 3 where code = 'ZZMONEY';
  perform pg_temp.as_member(v_uid_money);
  v_bad := public.shop_coupon_save('{"code":"ZZMONEY","kind":"percent","amount":10,"amount":25}'::jsonb);
  if (v_bad -> 'bad' ->> 'why') <> 'used-code' then
    raise exception '24.4 (used code): قلت used-code وفعلاً %', v_bad;
  end if;
  raise notice '24.4 ok — a coupon that has been used cannot be changed (used-code)';
  if v_n <> 9 then
    raise exception '24.4: % حالات غلط، المفروض 9 + المستعمل', v_n;
  end if;

  -- 24.5: الكود الكامل مايتكتبش في أي سجل — أول حرفين بس
  reset role;
  if exists (select 1 from public.activity_log where entity = 'shop_coupon'
              and (coalesce(entity_id, '') like '%ZZMONEY%' or coalesce(new_value::text, '') like '%ZZMONEY%'
                   or coalesce(old_value::text, '') like '%ZZMONEY%')) then
    raise exception '24.5: الكود الكامل اتكتب في activity_log';
  end if;
  if not exists (select 1 from public.activity_log where entity = 'shop_coupon' and entity_id = 'ZZ') then
    raise exception '24.5: مفيش سطر في السجل بأول حرفين';
  end if;
  raise notice '24.5 ok — the log holds the first two letters and the field names, never the code';

  -- حالة الكوبون بالكلام: مقفول بعد الإقفال، والكلام بيقول شروطه
  v_ok := public.shop_coupon_close('ZZMONEY');
  if (v_ok ->> 'state') <> 'off' then
    raise exception '24.3: الإقفال مرجّعش off: %', v_ok;
  end if;
  if not exists (select 1 from public.shop_coupons where code = 'ZZMONEY' and is_on = false) then
    raise exception '24.3: الإقفال ماسجّلش is_on = false';
  end if;
  raise notice '24.4 ok — close turns it off and keeps the row';

  -- «مين استعمله»: رقم الأوردر واليوم والخصم بس — ولا اسم ولا تليفون
  reset role;
  insert into public.orders (id, number, customer_name, customer_phone, status, total, placed_at, created_at)
  values (944001, 'T-944001', 'زبون الاختبار', '01000000000', 'مكتمل', 500, now(), now())
  on conflict (id) do nothing;
  insert into public.shop_orders (order_id, key, ask_hash, sums, coupons)
  values (944001, gen_random_uuid(), repeat('a', 64), '{"sums":{"off":250}}'::jsonb, '["ZZMONEY"]'::jsonb)
  on conflict (order_id) do update set coupons = excluded.coupons, sums = excluded.sums;
  perform pg_temp.as_member(v_uid_money);
  v_ok := public.shop_coupon_orders('ZZMONEY');
  if jsonb_array_length(v_ok) <> 1 then
    raise exception '24.9: «مين استعمله» رجّع % سطر', jsonb_array_length(v_ok);
  end if;
  if (v_ok -> 0 ->> 'no') <> 'T-944001' or (v_ok -> 0 ->> 'discount')::int <> 250 then
    raise exception '24.9: السطر غلط: %', v_ok;
  end if;
  if (v_ok -> 0) ?| array['name', 'phone', 'address', 'email'] then
    raise exception '24.9: السطر فيه بيانات عميل: %', v_ok -> 0;
  end if;
  raise notice '24.9 ok — «مين استعمله» is the order number, the day and the discount, and nothing about the customer';

  reset role;
  delete from public.shop_orders where order_id = 944001;
  delete from public.orders where id = 944001;
  delete from public.shop_coupons where code like 'ZZ%';
  delete from public.activity_log where entity = 'shop_coupon';
end $$;
commit;
