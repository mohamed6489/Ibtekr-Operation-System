-- SF-022 · لوحة المتجر على مستوى الـ SQL: المسودة والنشر والرجوع، والصلاحية بنوع المستند، والنسخة، ومفتاح المعاينة.
-- البريف: brief-SF-022-v1.md §2 و§3 و§4 · 22.3 · 22.4 · 22.5 · 22.6

begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000220a1', 'board-admin.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-0000000220a2', 'board-view.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-0000000220a3', 'board-edit.dev@ibtekr.local'),
  ('00000000-0000-4000-8000-0000000220a4', 'board-money.dev@ibtekr.local');

insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000220a1', 'أدمن اللوحة', 'board-admin.dev@ibtekr.local', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000220a2', 'بس يشوف', 'board-view.dev@ibtekr.local',
   (select id from public.roles where id <> 'admin' limit 1), 'active', '{"store.view":"F"}'),
  ('00000000-0000-4000-8000-0000000220a3', 'بيعدّل', 'board-edit.dev@ibtekr.local',
   (select id from public.roles where id <> 'admin' limit 1), 'active', '{"store.view":"F","store.edit":"F"}'),
  ('00000000-0000-4000-8000-0000000220a4', 'الفلوس', 'board-money.dev@ibtekr.local',
   (select id from public.roles where id <> 'admin' limit 1), 'active', '{"store.view":"F","store.money":"F"}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

do $$
declare
  v jsonb;
  v_good jsonb := jsonb_build_object(
    'both', jsonb_build_object('whatsapp', '201000000000', 'phone', '0223456789', 'mail', 'hi@ibtekr.club'),
    'en', jsonb_build_object('hours', 'Sat to Thu, 10 to 6'),
    'ar', jsonb_build_object('hours', 'السبت للخميس، 10 لـ 6'));
  v_saved int;
  v_pub jsonb;
  v_token text;
  v_site jsonb;
  refused boolean;
begin
  -- 22.4: الشكل نفسه — أول خانة غلط بمسارها، والسليم null
  if public.shop_doc_ok('contact', v_good) is not null then raise exception '22.4: a sound document was refused'; end if;
  v := public.shop_doc_ok('contact', jsonb_build_object('both', '{}'::jsonb, 'en', '{}'::jsonb, 'ar', '{}'::jsonb));
  if v ->> 'path' <> 'both.whatsapp' or v ->> 'why' <> 'required' then
    raise exception '22.4: a missing WhatsApp came back as % %', v ->> 'path', v ->> 'why';
  end if;
  -- مفتاح زيادة مرفوض، وبنفس المسار اللي المتصفح بيقوله
  v := public.shop_doc_ok('contact', jsonb_build_object('both', jsonb_build_object('whatsapp', '2', 'code_channel', '1234'), 'en', '{}'::jsonb, 'ar', '{}'::jsonb));
  if v ->> 'path' <> 'both.code_channel' or v ->> 'why' <> 'unknown' then
    raise exception '22.4: a key the shape does not know came back as % %', v ->> 'path', v ->> 'why';
  end if;
  -- سكريبت في خانة نص: مسموح كنص (الرسم هو اللي بيهرب)، بس مش في خانة لينك
  v := public.shop_doc_ok('contact', jsonb_build_object('both', jsonb_build_object('whatsapp', '2', 'mail', '<script>alert(1)</script>'), 'en', '{}'::jsonb, 'ar', '{}'::jsonb));
  if v is not null then raise exception '22.4: text was judged as markup (%)', v ->> 'why'; end if;
  -- نوع مش في shop_kinds مرفوض
  v := public.shop_doc_ok('nope', v_good);
  if v ->> 'why' <> 'unknown-kind' then raise exception '22.4: an unknown kind was not refused'; end if;
  raise notice 'ok 22.4 · the shape and the path agree on the SQL side';

  -- نوع عادي (مش فلوس) عشان الفرق بين الصلاحيتين يبان: الشكل بتاعه صف في shop_shapes وshop_kinds زي أي حزمة
  insert into public.shop_shapes (kind, shape, money, site, tell) values
    ('look', '{"both":{"name":{"t":"words","req":true,"max":40}},"en":{},"ar":{}}'::jsonb, false, true, false)
    on conflict (kind) do nothing;
  insert into public.shop_kinds (kind, read_key, write_key) values ('look', 'store.view', 'store.edit')
    on conflict (kind) do nothing;

  -- 22.3: خمس أدوار على نوع فلوس (contact)
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a1');
  v := public.shop_doc_save('contact', '', v_good, 0);
  v_saved := (v ->> 'version')::int;
  if v_saved <> 1 then raise exception '22.3: the admin''s first save is version %', v_saved; end if;
  reset role;

  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a2');
  refused := false;
  begin perform public.shop_doc_save('contact', '', v_good, 1); exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception '22.3: store.view alone saved a money document'; end if;
  -- الفلوس مش بتتقرا بـ store.view كمان: مستند فلوس = store.money على القراية والكتابة
  refused := false;
  begin perform public.shop_doc('contact', ''); exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception '22.3: store.view read a money document'; end if;
  -- ونوع عادي بيتقرا بـ store.view، ومابيتكتبش بيه
  v := public.shop_doc('look', '');
  if v ->> 'kind' <> 'look' then raise exception '22.3: store.view cannot read a plain document'; end if;
  refused := false;
  begin perform public.shop_doc_save('look', '', '{"both":{"name":"x"},"en":{},"ar":{}}'::jsonb, 0);
  exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception '22.3: store.view saved a plain document'; end if;
  reset role;

  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a3');
  v := public.shop_doc_save('look', '', '{"both":{"name":"شكل"},"en":{},"ar":{}}'::jsonb, 0);
  if (v ->> 'version')::int <> 1 then raise exception '22.3: store.edit could not save a plain document (%)', v; end if;
  reset role;

  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a3');
  refused := false;
  begin perform public.shop_doc_save('contact', '', v_good, 1); exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception '22.3: store.edit saved a money document'; end if;
  reset role;

  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a4');
  v := public.shop_doc_save('contact', '', v_good, 1);
  if (v ->> 'version')::int <> 2 then raise exception '22.3: store.money could not save the money document'; end if;
  v_pub := public.shop_publish('contact', '', 2, 'أول نشر');
  if (v_pub ->> 'version')::int <> 3 then raise exception '22.5: publish did not move the version (%)', v_pub; end if;
  reset role;
  raise notice 'ok 22.3 · admin and store.money publish a money document; store.view and store.edit are refused';

  -- النشر كتب sf_site بالعربي والإنجليزي، ومن غير رقم أكواد الدخول
  select data into v_site from public.sf_site where lang = 'ar';
  if v_site -> 'contact' ->> 'whatsapp' <> '201000000000' then raise exception '22.1: the Arabic site did not take the number'; end if;
  if v_site -> 'contact' ->> 'hours' <> 'السبت للخميس، 10 لـ 6' then raise exception '22.1: the Arabic hours did not land'; end if;
  if v_site -> 'contact' ? 'code_channel' then raise exception '22.1: the code number reached the site'; end if;
  select data into v_site from public.sf_site where lang = 'en';
  if v_site -> 'contact' ->> 'hours' <> 'Sat to Thu, 10 to 6' then raise exception '22.1: the English hours did not land'; end if;
  if (select count(*) from public.shop_history where kind = 'contact' and key = '') <> 1 then
    raise exception '22.1: the publish left no history row';
  end if;
  if not exists (select 1 from public.activity_log where action = 'store.publish' and entity = 'contact') then
    raise exception '22.1: the publish left no activity row';
  end if;
  if not exists (select 1 from public.alerts where kind = 'store' and entity_id = '') then
    raise exception '22.1: publishing a money document told nobody';
  end if;
  raise notice 'ok 22.1 · publish wrote the site, the history, the log and the alert';

  -- 22.5: جلستين على نفس النسخة — التانية stale، ومفيش تعديل بيضيع
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a4');
  v := public.shop_doc_save('contact', '', v_good || '{"en":{"hours":"A"}}'::jsonb, 3);
  if (v ->> 'version')::int <> 4 then raise exception '22.5: the first of two sessions did not save'; end if;
  v := public.shop_doc_save('contact', '', v_good || '{"en":{"hours":"B"}}'::jsonb, 3);
  if v ->> 'stale' <> 'true' then raise exception '22.5: the second session on the old version was not stale (%)', v; end if;
  reset role;
  if (select draft -> 'en' ->> 'hours' from public.shop_docs where kind = 'contact' and key = '') <> 'A' then
    raise exception '22.5: the stale save overwrote the newer draft';
  end if;
  raise notice 'ok 22.5 · two sessions on one version: the second is told, and nothing is lost';

  -- 22.6: مفتاح المعاينة
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a1');
  v := public.shop_preview_open();
  v_token := v ->> 'token';
  reset role;
  if length(v_token) <> 64 or v_token !~ '^[0-9a-f]{64}$' then raise exception '22.6: the key is not 32 bytes of hex (%)', length(v_token); end if;
  if not public.shop_preview_ok(v_token) then raise exception '22.6: a fresh key was refused'; end if;
  if public.shop_preview_ok('0' || substr(v_token, 2)) then raise exception '22.6: a changed key was accepted'; end if;
  if (select hash from public.shop_previews order by at desc limit 1) = v_token then raise exception '22.6: the key itself is stored'; end if;
  update public.shop_previews set dies_at = now() - interval '1 minute';
  if public.shop_preview_ok(v_token) then raise exception '22.6: an expired key still opens'; end if;
  raise notice 'ok 22.6 · a key works for 30 minutes, only its hash is kept, and a changed or expired key opens nothing';

  -- 22.6: sf_preview — نفس رد الدالة، وفوقه المسودات؛ ومفتاح غلط = null
  v := public.shop_preview_open();
  v_token := v ->> 'token';
  if public.sf_preview('nope', jsonb_build_object('read', 'sf_site', 'args', jsonb_build_object('lang', 'ar'))) is not null then
    raise exception '22.6: a wrong key answered a read';
  end if;
  -- مسودة مش منشورة على «التواصل»: مش باينة في الموقع، وباينة في المعاينة
  v_saved := (select version from public.shop_docs where kind = 'contact' and key = '');
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a4');
  perform public.shop_doc_save('contact', '', v_good || '{"both":{"whatsapp":"201999999999"}}'::jsonb, v_saved);
  reset role;
  if public.sf_site('ar') -> 'contact' ->> 'whatsapp' <> '201000000000' then
    raise exception '22.2: the draft reached the live site before publishing';
  end if;
  v := public.sf_preview(v_token, jsonb_build_object('read', 'sf_site', 'args', jsonb_build_object('lang', 'ar')));
  if v -> 'contact' ->> 'whatsapp' <> '201999999999' then
    raise exception '22.6: the preview did not show the draft (%)', v -> 'contact';
  end if;
  if v -> 'contact' ? 'code_channel' then raise exception '22.6: the preview carried the code number'; end if;
  if public.sf_preview(v_token, jsonb_build_object('read', 'shop_orders')) is not null then
    raise exception '22.6: the preview answered a read it does not know';
  end if;
  raise notice 'ok 22.2/22.6 · a draft is invisible on the site and visible in the preview, and nothing else is';

  -- الرجوع: نسخة قديمة ترجع كمسودة، والنشر خطوة لوحده
  v := (select id from public.shop_history where kind = 'contact' order by at desc limit 1);
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000220a4');
  v := public.shop_restore((v #>> '{}')::bigint);
  if v -> 'draft' is null then raise exception '22.5: restore brought nothing back'; end if;
  reset role;
  if (select live -> 'both' ->> 'whatsapp' from public.shop_docs where kind = 'contact' and key = '') is null then
    raise exception '22.5: restore published by itself';
  end if;
  raise notice 'ok 22.5 · an old version comes back as a draft, and publishing it is a second step';
end $$;

rollback;
