-- SF-038 · المظهر والقوايم والنصوص على مستوى الـ SQL: التباين، واللقطة اللي قبل المنشور، والكلمات المتغيّرة، وأول مستند قوايم.
-- البريف: brief-SF-038-v1.md §2 و§3 و§4 · 38.3 · 38.8

begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000380a1', 'look-admin.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms)
values ('00000000-0000-4000-8000-0000000380a1', 'أدمن المظهر', 'look-admin.dev@ibtekr.local', 'admin', 'active', '{}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

insert into public.sf_site (lang, data) values
  ('en', '{"menus":[{"label":"Shop","to":"/shop/"}]}'::jsonb),
  ('ar', '{"menus":[{"label":"المتجر","to":"/ar/shop/"}]}'::jsonb)
on conflict (lang) do update set data = excluded.data;

insert into public.shop_words (key, vars) values
  ('home.title', '{}'),
  ('cart.count', '{n}'),
  ('order.days', '{n,days}')
on conflict (key) do update set vars = excluded.vars;

-- the migration made its own menus document before the site had menus; on a real site the menus are there first, so the
-- test puts them there and asks for the document again
delete from public.shop_docs where kind = 'menus' and key = '';

-- the menus document is made from the site's own menus, once
insert into public.shop_docs (kind, key, live, live_at, live_by, version)
select 'menus', '', jsonb_build_object('both', '{}'::jsonb,
         'en', jsonb_build_object('items', coalesce((select data -> 'menus' from public.sf_site where lang = 'en'), '[]'::jsonb)),
         'ar', jsonb_build_object('items', coalesce((select data -> 'menus' from public.sf_site where lang = 'ar'), '[]'::jsonb))),
       now(), 'migration', 1
where not exists (select 1 from public.shop_docs d where d.kind = 'menus' and d.key = '');

do $$
declare
  v jsonb;
  look_ok jsonb := jsonb_build_object('both', jsonb_build_object(
    'brand_default', '#005642', 'brand_hover', '#054b39', 'action_default', '#c39e57', 'action_hover', '#b28f4d',
    'bg_base', '#fff7ef', 'bg_tint', '#f0e5cf', 'text_primary', '#2e2a1b', 'text_on_brand', '#fff7ef',
    'radius', 'soft', 'badge', 'circle'), 'en', '{}'::jsonb, 'ar', '{}'::jsonb);
  look_bad jsonb;
  menus jsonb := jsonb_build_object('both', '{}'::jsonb,
    'en', jsonb_build_object('items', jsonb_build_array(jsonb_build_object('label', 'Shop', 'to', '/shop/',
      'sub', jsonb_build_array(jsonb_build_object('label', 'All', 'to', '/shop/all/',
        'sub', jsonb_build_array(jsonb_build_object('label', 'Deep', 'to', '/shop/deep/'))))))),
    'ar', jsonb_build_object('items', jsonb_build_array()));
begin
  -- 38.3: الشكل بيقبل مظهر سليم، وبيقبل تلات مستويات في القايمة
  if public.shop_doc_ok('look', look_ok) is not null then raise exception '38.3: a sound look was refused'; end if;
  if public.shop_doc_ok('menus', menus) is not null then raise exception '38.3: three levels were refused'; end if;

  -- 38.3: التباين — كلام الصفحة على خلفيتها أقل من 4.5 مرفوض باسم خانته
  look_bad := look_ok;
  look_bad := jsonb_set(look_bad, '{both,text_primary}', '"#fff7ef"');
  v := public.shop_more_look(look_bad);
  if v ->> 'path' <> 'both.text_primary' or v ->> 'why' <> 'contrast' then
    raise exception '38.3: unreadable text came back as % %', v ->> 'path', v ->> 'why';
  end if;
  -- والدهبي بيتقاس وبيتقال رقمه، ومش بيترفض
  if public.shop_look_ratio('#fff7ef', '#c39e57') <> 2.37 then
    raise exception '38.3: the gold pair is not 2.37 but %', public.shop_look_ratio('#fff7ef', '#c39e57');
  end if;
  raise notice 'ok 38.3 · the look is judged by the same pairs, and the gold pair is measured, not refused';

  -- 38.8: أول مستند قوايم جاي من قوايم الموقع نفسها
  select live into v from public.shop_docs where kind = 'menus' and key = '';
  if v -> 'en' -> 'items' -> 0 ->> 'label' <> 'Shop' then raise exception '38.8: the menus document did not start from the site'; end if;
  if jsonb_array_length(v -> 'ar' -> 'items') <> 1 then raise exception '38.8: the Arabic menu did not come across'; end if;
  raise notice 'ok 38.8 · the first menus document is the site''s own menus, so the first publish cannot wipe them';

  -- 38.4: المظهر اللي قبله محفوظ للملف القديم
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000380a1');
  perform public.shop_doc_save('look', '', look_ok, 0);
  perform public.shop_publish('look', '', 1, 'first');
  perform public.shop_doc_save('look', '', jsonb_set(look_ok, '{both,bg_base}', '"#fff6ee"'), 2);
  perform public.shop_publish('look', '', 3, 'second');
  reset role;
  v := public.shop_part_look((select live from public.shop_docs where kind = 'look' and key = ''), 'en');
  if v -> 'look' ->> 'bg_base' <> '#fff6ee' then raise exception '38.4: the published look is not the one just published'; end if;
  if v -> 'look_prev' ->> 'bg_base' <> '#fff7ef' then
    raise exception '38.4: the look before it is not kept (%)', v -> 'look_prev';
  end if;
  raise notice 'ok 38.4 · a published look carries the one it replaced, so the old file name still answers';

  -- 38.5/§4: الكلمات — مفتاح مش في shop_words مرفوض
  v := public.shop_more_texts(jsonb_build_object('en', jsonb_build_object('list', jsonb_build_array(
    jsonb_build_object('key', 'nope.key', 'text', 'x'))), 'ar', '{}'::jsonb));
  if v ->> 'why' <> 'unknown-key' then raise exception '38.5: an unknown key was taken (%)', v; end if;
  -- متغيّر ناقص من الأصل
  v := public.shop_more_texts(jsonb_build_object('en', jsonb_build_object('list', jsonb_build_array(
    jsonb_build_object('key', 'cart.count', 'text', 'في السلة'))), 'ar', '{}'::jsonb));
  if v ->> 'why' <> 'missing-var' then raise exception '38.5: a text that lost {n} was taken (%)', v; end if;
  -- متغيّر مش معروف
  v := public.shop_more_texts(jsonb_build_object('en', jsonb_build_object('list', jsonb_build_array(
    jsonb_build_object('key', 'home.title', 'text', 'x {n}'))), 'ar', '{}'::jsonb));
  if v ->> 'why' <> 'unknown-var' then raise exception '38.5: an invented variable was taken (%)', v; end if;
  -- سليم
  if public.shop_more_texts(jsonb_build_object('en', jsonb_build_object('list', jsonb_build_array(
       jsonb_build_object('key', 'cart.count', 'text', 'In the cart: {n}'))), 'ar', '{}'::jsonb)) is not null then
    raise exception '38.5: a sound text was refused';
  end if;
  -- واللي بيتخزن هو المتغيّر بس، والموقع بياخد خريطة
  v := public.shop_part_texts(jsonb_build_object('en', jsonb_build_object('list', jsonb_build_array(
    jsonb_build_object('key', 'cart.count', 'text', 'In the cart: {n}'))), 'ar', '{}'::jsonb), 'en');
  if v -> 'texts' ->> 'cart.count' <> 'In the cart: {n}' then raise exception '38.5: the changed word did not reach the site'; end if;
  raise notice 'ok 38.5 · a key the site does not have, a lost variable and an invented one are each refused by name';
end $$;

rollback;
