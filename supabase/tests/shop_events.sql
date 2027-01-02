-- 0473 — أحداث الإعلانات والفيدز (brief-SF-028). الحراس بأرقام «خلصت لما».
begin;

-- المنصات شغّالة: الأرقام في مستند «التتبع» (وإلا مفيش صف ولا حدث)
insert into public.shop_docs (kind, key, live)
  values ('tracking', '', '{"both":{"meta":"1234567890123456","tiktok":"CABCDEF1234567890","ga4":"G-ABC123XYZ"}}'::jsonb)
  on conflict (kind, key) do update set live = excluded.live;

-- ---------------------------------------------------------------- 28.1: صف لكل منصة، في نفس معاملة الأوردر
do $$
declare v_n integer; v_platforms text[];
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (428001, '428001', 'سلمى', 'جاري التنفيذ', now(), 'store');
  select count(*), array_agg(platform order by platform) into v_n, v_platforms
    from public.shop_event_out where order_id = 428001;
  if v_n <> 3 then raise exception 'an order queued % event rows, not 3 (% )', v_n, coalesce(v_platforms::text, 'none'); end if;
  if v_platforms is distinct from array['ga4','meta','tiktok'] then
    raise exception 'the platforms are %', v_platforms::text;
  end if;
  -- والـevent_id واحد للناحيتين: رقم الأوردر
  if exists (select 1 from public.shop_event_out where order_id = 428001 and event_id is distinct from 'order-428001') then
    raise exception 'the event id is not order-<number>';
  end if;
  raise notice '28.1a ok — a store order queues one event row per platform, all with event_id order-<number>';
end $$;

-- ---------------------------------------------------------------- 28.1ب: أوردر مش من المتجر مايدخلش
do $$
declare v_n integer;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (428002, '428002', 'سلمى', 'جاري التنفيذ', now(), 'woo');
  select count(*) into v_n from public.shop_event_out where order_id = 428002;
  if v_n <> 0 then raise exception 'a non-store order queued % event rows', v_n; end if;
  raise notice '28.1b ok — a non-store order queues nothing';
end $$;

-- ---------------------------------------------------------------- 28.4: مفاتيح الرسالة قايمة مكتوبة، والتليفون بأربع كتابات = نفس الـhash
do $$
declare v_keys text[]; v_a text; v_b text; v_c text; v_d text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  select array_agg(k order by k) into v_keys from unnest(public.shop_ads_keys()) k;
  if v_keys is distinct from array['email','event_source_url','fbc','fbp','phone','ttclid','ua'] then
    raise exception 'the message keys are %', v_keys::text;
  end if;
  v_a := public.shop_ads_hash('phone', '+20 101 234 5678');
  v_b := public.shop_ads_hash('phone', '01012345678');
  v_c := public.shop_ads_hash('phone', '00201012345678');
  v_d := public.shop_ads_hash('phone', '201012345678');
  if v_a is null or v_a !~ '^[0-9a-f]{64}$' then raise exception 'the phone hash is not sha256 hex: %', coalesce(v_a, 'null'); end if;
  if not (v_a = v_b and v_b = v_c and v_c = v_d) then
    raise exception 'four writings of one phone gave different hashes';
  end if;
  if public.shop_ads_hash('email', ' Salma@Example.COM ') <> public.shop_ads_hash('email', 'salma@example.com') then
    raise exception 'the email was not normalised';
  end if;
  raise notice '28.4 ok — the keys are a written list, and four writings of one phone hash the same';
end $$;

-- ---------------------------------------------------------------- 28.5: شكل رقم البكسل، وGTM مرفوض
do $$
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  if not public.shop_pixel_ok('meta', '1234567890123456') then raise exception 'a good meta id was refused'; end if;
  if public.shop_pixel_ok('meta', 'GTM-ABC123') then raise exception 'GTM passed as a meta pixel'; end if;
  if public.shop_pixel_ok('meta', '<script>alert(1)</script>') then raise exception 'a script passed as a meta pixel'; end if;
  if not public.shop_pixel_ok('ga4', 'G-ABC123XYZ') then raise exception 'a good ga4 id was refused'; end if;
  if public.shop_pixel_ok('ga4', 'G-') then raise exception 'a short ga4 id passed'; end if;
  if not public.shop_pixel_ok('tiktok', 'CABCDEF1234567890') then raise exception 'a good tiktok id was refused'; end if;
  if public.shop_pixel_ok('tiktok', 'gtm-abc') then raise exception 'a bad tiktok id passed'; end if;
  if not public.shop_pixel_ok('ads', 'AW-123456789') then raise exception 'a good ads id was refused'; end if;
  if not public.shop_pixel_ok('clarity', 'abcdef1234') then raise exception 'a good clarity id was refused'; end if;
  raise notice '28.5 ok — every platform id has its own shape, and GTM- is refused';
end $$;

-- ---------------------------------------------------------------- 28.9: تجربة = ولا حدث، والصفوف trial
do $$
declare v_state text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.settings (section, data) values ('shop_mode', '{"live": false}'::jsonb)
    on conflict (section) do update set data = excluded.data;
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (428003, '428003', 'سلمى', 'جاري التنفيذ', now(), 'store');
  select state into v_state from public.shop_event_out where order_id = 428003 limit 1;
  if v_state is distinct from 'waiting' then raise exception 'the trial row state is %', coalesce(v_state, 'null'); end if;
  raise notice '28.9 ok — in trial the event rows wait and nothing is called';
end $$;

-- ---------------------------------------------------------------- 28.6: قايمة الأسرار مقفولة في الاتجاهين
do $$
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  if not public.app_secret_name_ok('meta_capi') then raise exception 'meta_capi is not accepted'; end if;
  if not public.app_secret_name_ok('tiktok_events') then raise exception 'tiktok_events is not accepted'; end if;
  if public.app_secret_name_ok('meta') then raise exception 'a name that should stay refused is accepted: meta'; end if;
  if public.app_secret_name_ok('tiktok') then raise exception 'a name that should stay refused is accepted: tiktok'; end if;
  if public.app_secret_name_ok('Meta_CAPI') then raise exception 'the list became case-insensitive'; end if;
  raise notice '28.6 ok — the two new tokens are accepted and the list still refuses what it refused';
end $$;

-- ---------------------------------------------------------------- 28.1ج: سلم الإعادة، وبعد خمس محاولات صف في alerts
do $$
declare v_id bigint; v_state text; v_why text; i integer; v_n integer;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.settings (section, data) values ('shop_mode', '{"live": true}'::jsonb)
    on conflict (section) do update set data = excluded.data;
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (428004, '428004', 'سلمى', 'جاري التنفيذ', now(), 'store');
  select id into v_id from public.shop_event_out where order_id = 428004 and platform = 'meta';
  for i in 1..5 loop
    -- كل دورة: الصف بقى مستحق تاني (زي ما المهمة الدقيقة بتلاقيه بعد وقت الإعادة)
    update public.shop_event_out set next_at = now() - interval '1 minute' where id = v_id;
    perform public.shop_event_take(5);
    perform public.shop_event_done(v_id, 'failed', 'meta 500');
  end loop;
  select state, why into v_state, v_why from public.shop_event_out where id = v_id;
  if v_state <> 'failed' then raise exception 'after five failures the row is %', v_state; end if;
  select count(*) into v_n from public.alerts where entity = 'shop_event_out' and entity_id = v_id::text;
  if v_n <> 1 then raise exception 'five failures left % alerts', v_n; end if;
  raise notice '28.1c ok — a refused ad event retries on the same ladder and ends failed with one alert';
end $$;

-- ---------------------------------------------------------------- 28.1د: سلم واحد للطابورين — غيّره في مكان واحد يتحرك الاتنين
do $$
declare v_mail bigint; v_event bigint; v_m timestamp; v_e timestamp; v_ord bigint;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.settings (section, data) values ('shop_mode', '{"live": true}'::jsonb)
    on conflict (section) do update set data = excluded.data;
  -- سياسة مؤقتة للاختبار: الإعادة بعد ساعتين
  create or replace function public.shop_out_next(p_tries integer) returns interval
  language sql immutable as $f$ select interval '2 hours' $f$;
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (428005, '428005', 'سلمى', 'جاري التنفيذ', now(), 'store');
  insert into public.shop_orders (order_id, key, ask_hash) values (428005, gen_random_uuid(), repeat('d', 64))
    on conflict (order_id) do nothing;
  select id into v_mail from public.shop_out_take('mail', 5) where order_id = 428005 limit 1;
  perform public.shop_out_done(v_mail, 'failed', 'resend 500');
  select next_at into v_m from public.shop_mail_out where id = v_mail;
  select id into v_event from public.shop_event_take(5) where order_id = 428005 and platform = 'meta';
  perform public.shop_event_done(v_event, 'failed', 'meta 500');
  select next_at into v_e from public.shop_event_out where id = v_event;
  if v_m is null or v_e is null then raise exception 'one of the queues did not reschedule'; end if;
  if abs(extract(epoch from (v_m - now())) - 7200) > 120 then
    raise exception 'the mail queue ignored the shared ladder: % seconds', round(extract(epoch from (v_m - now())));
  end if;
  if abs(extract(epoch from (v_e - now())) - 7200) > 120 then
    raise exception 'the event queue ignored the shared ladder: % seconds', round(extract(epoch from (v_e - now())));
  end if;
  raise notice '28.1d ok — both queues reschedule from the one shared ladder';
end $$;

-- ---------------------------------------------------------------- 28.1ز: قراية الإرسال — الرقم والقيمة وأرقام المنصات، ومن غير شارع ولا تليفون
do $$
declare v_b jsonb;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.orders (id, number, customer_name, status, placed_at, origin)
    values (428006, '428006', 'سلمى عبد الله', 'جاري التنفيذ', now(), 'store');
  update public.orders set raw = '{"meta_data": {"fbp": "fb.1.1", "ua": "Mozilla/5.0", "url": "https://ibtekr.club/ar/"}}'::jsonb
   where id = 428006;
  insert into public.shop_orders (order_id, key, ask_hash, sums)
    values (428006, gen_random_uuid(), repeat('e', 64), '{"total": 4920}'::jsonb)
    on conflict (order_id) do update set sums = excluded.sums;
  v_b := public.shop_ads_book(428006);
  if v_b is null then raise exception 'shop_ads_book returned nothing'; end if;
  if (v_b ->> 'number') is distinct from '428006' then raise exception 'the book lost the number'; end if;
  if (v_b ->> 'value')::numeric <> 4920 then raise exception 'the book lost the value: %', v_b ->> 'value'; end if;
  if (v_b #>> '{pixels,meta}') is distinct from '1234567890123456' then raise exception 'the book lost the meta pixel'; end if;
  if (v_b #>> '{pixels,ga4}') is distinct from 'G-ABC123XYZ' then raise exception 'the book lost the ga4 id'; end if;
  if (v_b #>> '{from,fbp}') is distinct from 'fb.1.1' then raise exception 'the book lost fbp'; end if;
  if (v_b ->> 'order') ~ '(street|phone|"name")' then
    raise exception 'the book carries a street, a phone or a full name: %', v_b ->> 'order';
  end if;
  raise notice '28.1z ok — the send-time read brings the number, the value, the pixels and the visit source, and no street or phone';
end $$;

-- ---------------------------------------------------------------- 28.8: الفيد 500 في المرة، والمستبعد بيتحسب ويُقال
do $$
declare v_n integer; v_n2 integer; v_say jsonb; i integer;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  insert into public.shop_docs (kind, key, live)
    values ('feeds', '', '{"both":{"list":[{"path":"/wp-content/uploads/feed.xml","format":"google","lang":"ar","on":true}]}}'::jsonb)
    on conflict (kind, key) do update set live = excluded.live;
  for i in 1..600 loop
    insert into public.products (id, sku, name, image_url, price, regular_price, status, stock_status)
      values (500000 + i, 'SKU-' || i, 'منتج ' || i, 'https://ibtekr.club/img/' || i || '.jpg', 100, 100, 'publish', 'instock');
  end loop;
  insert into public.products (id, sku, name, image_url, price, status) values (500701, 'X1', 'بلا صورة', '', 50, 'publish');
  insert into public.products (id, sku, name, image_url, price, status) values (500702, 'X2', 'مسودة', 'https://ibtekr.club/x.jpg', 50, 'draft');
  select count(*) into v_n from public.sf_feed('/wp-content/uploads/feed.xml', 1);
  select count(*) into v_n2 from public.sf_feed('/wp-content/uploads/feed.xml', 2);
  if v_n <> 500 then raise exception 'page one has % rows, not 500', v_n; end if;
  if v_n2 <> 100 then raise exception 'page two has % rows, not 100', v_n2; end if;
  v_say := public.sf_feed_say('/wp-content/uploads/feed.xml');
  if (v_say ->> 'in')::int <> 600 then raise exception 'the screen says % in, not 600', v_say ->> 'in'; end if;
  if (v_say -> 'why' ->> 'no_image')::int <> 1 then raise exception 'the screen missed the imageless product: %', v_say::text; end if;
  if (v_say -> 'why' ->> 'hidden')::int <> 1 then raise exception 'the screen missed the draft: %', v_say::text; end if;
  raise notice '28.8 ok — the feed pages 500/100 and the screen says how many in and why the rest is out';
end $$;

-- ---------------------------------------------------------------- 28.5ب: رقم مكسور مايتحفظش، والرفض باسم الخانة
do $$
declare v_said text;
begin
  reset role; perform set_config('request.jwt.claims', '', true);
  begin
    insert into public.shop_docs (kind, key, live) values ('tracking', 'bad', '{"both":{"meta":"GTM-ABC123"}}'::jsonb);
    raise exception 'a broken pixel number was saved';
  exception when others then
    v_said := sqlerrm;
    if v_said not like '%both.meta%' then raise exception 'the refusal did not name the field: %', v_said; end if;
  end;
  -- والرقم الصح بيتحفظ عادي
  insert into public.shop_docs (kind, key, live) values ('tracking', 'good', '{"both":{"meta":"1234567890123456"}}'::jsonb);
  if not exists (select 1 from public.shop_docs where kind = 'tracking' and key = 'good') then
    raise exception 'a good pixel number was refused';
  end if;
  raise notice '28.5b ok — a broken pixel number is refused by field name, and a good one is kept';
end $$;

rollback;
