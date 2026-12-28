-- 0349: who keeps the products, the library and the settings; what each save takes and refuses; and the numbers counted as they happen.
\set ON_ERROR_STOP 1
begin;
create function pg_temp.ok(p boolean, m text) returns void language plpgsql as $$ begin if p is not true then raise exception 'case % failed', m; end if; end $$;
create function pg_temp.me(p text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true) $$;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d9c01','t-ad@x.local','0100d9c01'),('00000000-0000-4000-8000-0000000d9c02','t-op@x.local','0100d9c02'),('00000000-0000-4000-8000-0000000d9c03','t-ds@x.local','0100d9c03'),('00000000-0000-4000-8000-0000000d9c04','t-ac@x.local','0100d9c04');
insert into public.profiles (id, name, email, phone, role_id, status) values
 ('00000000-0000-4000-8000-0000000d9c01','ad','t-ad@x.local','0100d9c01','admin','active'),('00000000-0000-4000-8000-0000000d9c02','op','t-op@x.local','0100d9c02','ops','active'),
 ('00000000-0000-4000-8000-0000000d9c03','ds','t-ds@x.local','0100d9c03','designer','active'),('00000000-0000-4000-8000-0000000d9c04','ac','t-ac@x.local','0100d9c04','accounts','active');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000d90c1','maker S');
insert into public.products (id, name, lang, sku, price, vendor_id, translation_ids) values (9900091,'Mug','en','MG-1',300,'00000000-0000-4000-8000-0000000d90c1','{"ar":9900092}'),(9900092,'مج','ar','MG-1',300,'00000000-0000-4000-8000-0000000d90c1','{"en":9900091}'),(9900093,'No maker','en','NM-1',100,null,'{}');
delete from public.design_fonts; insert into public.design_fonts (slug, name_ar, name_en, family, weight, file_path, position, active, is_default) values ('marhey','مرحي','Marhey','Marhey',600,'design-lib/fonts/marhey-600.woff2',1,true,true);
set local role authenticated;
-- ---------------- closed to the others
select pg_temp.me('00000000-0000-4000-8000-0000000d9c04');
do $$ declare f text; begin
  foreach f in array array['design_setup()', 'design_product_save(''{}'')', 'design_product_set(gen_random_uuid(), ''on'')', 'design_template_save(''{}'')', 'design_template_set(''x'', ''on'')', 'design_occasion_save(''{}'')',
    'design_occasion_drop(''x'')', 'design_library_order(''fonts'', ''{}'')', 'design_font_add(''{}'')', 'design_font_set(''x'', ''on'')', 'design_settings_save(''{}'')', 'design_numbers(current_date, current_date)', 'design_space()'] loop
    begin execute 'select public.' || f; raise exception 'case % is open', f; exception when insufficient_privilege then null; end;
  end loop;
  perform pg_temp.ok(public.design_settings_all() is null, 'the settings are the admin''s');
end $$;
-- ---------------- the products: ops
select pg_temp.me('00000000-0000-4000-8000-0000000d9c02');
create temp table k (n text primary key, v text) on commit drop;
do $$ declare r jsonb; s jsonb; v uuid; begin
  r := public.design_product_save('{"product_id":"9900092","shape":"full","print":"print","file":"png","dpi":300,"tools":["photo","text"],"active":true,"areas":[{"side":"front","name_ar":"الوش","name_en":"Front","w_mm":null,"h_mm":null}]}');
  v := (r ->> 'id')::uuid;
  perform pg_temp.ok((r ->> 'ok')::boolean and not (r ->> 'active')::boolean and r -> 'missing' = '["size"]', 'without its size it is kept and stays closed');
  perform pg_temp.ok((select product_id from public.design_products where id = v) = 9900091, 'the Arabic product is the English one''s row');
  perform pg_temp.ok(public.design_product_set(v, 'on') ->> 'reason' = 'missing', 'and cannot be opened');
  r := public.design_product_save('{"product_id":"9900091","active":true,"name_box":[10,20,30,5],"areas":[{"side":"front","name_ar":"الوش","name_en":"Front","w_mm":210,"h_mm":92,"pic":"https://ibtekr.club/a.webp","pic_w":800,"pic_h":600,"img_x":0.1,"img_y":0.2,"img_w":0.5,"img_h":0.4},{"side":"back","name_ar":"الضهر","name_en":"Back","off":true}]}');
  perform pg_temp.ok((r ->> 'active')::boolean, 'measured: it opens, and a closed place needs no size');
  insert into k values ('p', v::text), ('back', (select id::text from public.design_areas where design_product_id = v and side = 'back'));
  perform public.design_product_save('{"product_id":"9900091","areas":[{"side":"front","name_ar":"الوش","name_en":"Front","w_mm":210,"h_mm":92}]}');
  perform pg_temp.ok((select gone_at is not null from public.design_areas where id = (select k.v::uuid from k where n = 'back')) and (select clip from public.design_areas where design_product_id = v and side = 'front') = 'rect', 'a place taken away is marked, not deleted');
  perform pg_temp.ok(public.design_product_save('{"product_id":"9900091","dpi":77}') ->> 'reason' = 'invalid', 'a bad value is refused');
  perform pg_temp.ok((select dpi from public.design_products where id = v) = 300, 'a bad value changes nothing');
  perform pg_temp.ok(public.design_product_save('{"product_id":"9900091","areas":[{"side":"front","name_ar":"أ","name_en":"a","w_mm":10,"h_mm":10,"pic":"https://evil.example/a.png"}]}') ->> 'reason' = 'invalid', 'a picture from another site is refused');
  perform pg_temp.ok(public.design_product_save('{"product_id":"9900091","fields":[{"id":"x","ar":"<img src=x>"}]}') ->> 'field' = 'args', 'markup is refused');
  r := public.design_product_save('{"product_id":"9900093","active":true,"areas":[{"side":"front","name_ar":"أ","name_en":"a","w_mm":10,"h_mm":10}]}');
  perform pg_temp.ok(not (r ->> 'active')::boolean and r -> 'missing' = '["maker"]', 'no maker, not opened');
  perform public.design_product_set((r ->> 'id')::uuid, 'drop');
  s := public.design_setup();
  perform pg_temp.ok((select count(*) from jsonb_array_elements(s -> 'products') x where x ->> 'product_id' in ('9900091', '9900093')) = 1 and not (s::text like '%commission%'), 'the dropped one left the list');
  perform pg_temp.ok((select x ->> 'name' from jsonb_array_elements(s -> 'products') x where x ->> 'product_id' = '9900091') = 'مج', 'by its Arabic name');
  begin perform public.design_template_save('{"name_ar":"x"}'); raise exception 'case ops keeps no templates'; exception when insufficient_privilege then null; end;
  begin insert into public.design_products (product_id) values (9900093); raise exception 'case a direct write'; exception when insufficient_privilege then null; end;
end $$;
-- ---------------- the library: the design team
select pg_temp.me('00000000-0000-4000-8000-0000000d9c03');
do $$ declare r jsonb; v text; o text; f text; d text := (select slug from public.design_fonts where is_default); v_n int; begin
  begin perform public.design_settings_save('{}'); raise exception 'case the designer keeps no settings'; exception when insufficient_privilege then null; end;
  r := public.design_occasion_save('{"name_ar":"تجربة","name_en":"Trial","starts_on":"2026-12-01","ends_on":"2027-01-01"}'); o := r ->> 'slug';
  perform pg_temp.ok((r ->> 'ok')::boolean and public.design_occasion_save('{"name_ar":"تجربة","name_en":"T"}') ->> 'reason' = 'taken' and public.design_occasion_save('{"name_ar":"ب","name_en":"b","starts_on":"2026-12-01"}') ->> 'field' = 'dates', 'the occasion');
  r := public.design_template_save(jsonb_build_object('name_ar', 'قالب', 'name_en', 'T', 'occasions', jsonb_build_array(o), 'on', true, 'products', jsonb_build_array((select k.v from k where n = 'p')), 'art', '{"path":"templates/a.webp","w":800,"h":600}'::jsonb,
    'doc', jsonb_build_object('w', 210, 'h', 92, 'bg', '#FFFFFF', 'objs', jsonb_build_array(jsonb_build_object('k','frame','x',1,'y',1,'w',10,'h',10,'sh','zigzag','evil','<script>'), jsonb_build_object('k','text','x',1,'y',1,'w',10,'h',10,'f',d,'c','#112233','t','{"ar":"أهلا"}'::jsonb), jsonb_build_object('k','art','s','x')))));
  v := r ->> 'id';
  perform pg_temp.ok((r ->> 'ok')::boolean and (select elements from public.design_templates where id = v) = jsonb_build_array('{"k":"frame","x":1,"y":1,"w":10,"h":10,"sh":"rect"}'::jsonb, jsonb_build_object('k','text','x',1,'y',1,'w',10,'h',10,'f',d,'c','#112233','al','center','t','{"ar":"أهلا","en":"أهلا"}'::jsonb)), 'only the keys the page draws');
  perform pg_temp.ok((select artwork from public.design_templates where id = v) = '<image href="design-lib:templates/a.webp" x="0" y="0" width="800" height="600" preserveAspectRatio="none"/>', 'the drawing is a picture of ours');
  perform pg_temp.ok(public.design_template_save('{"name_ar":"س","art":{"path":"../x.svg","w":1,"h":1}}') ->> 'field' = 'art' and public.design_template_save('{"name_ar":"س","art":{"path":"templates/a\"onload.webp","w":1,"h":1}}') ->> 'field' = 'art', 'no other path');
  perform pg_temp.ok(exists (select 1 from public.design_product_templates where template_id = v and active) and public.design_occasion_drop(o) ->> 'reason' = 'used', 'on its product, and its occasion is held');
  r := public.design_template_save(jsonb_build_object('name_ar', 'نسخة', 'art', jsonb_build_object('from', v)));
  perform pg_temp.ok((select artwork from public.design_templates where id = r ->> 'id') = (select artwork from public.design_templates where id = v) and (select archived from public.design_templates where id = r ->> 'id'), 'a copy keeps the drawing and starts closed');
  perform public.design_template_set(v, 'drop');
  perform pg_temp.ok((select gone_at is not null and archived from public.design_templates where id = v) and not exists (select 1 from public.design_product_templates where template_id = v and active) and public.design_occasion_drop(o) ->> 'ok' = 'true', 'dropped: marked, and off its products');
  perform pg_temp.ok(public.design_font_add('{"name":"خط","family":"A\";}x{","path":"design-lib/fonts/a.ttf","source":"file"}') ->> 'field' = 'font' and public.design_font_add('{"name":"خط","family":"Alpha","path":"https://x/a.ttf","source":"file"}') ->> 'field' = 'font', 'a font is a plain name and a file of ours');
  r := public.design_font_add('{"name":"خط","family":"Alpha Font","path":"design-lib/fonts/alpha.ttf","source":"google","latin":true}'); f := r ->> 'slug';
  perform pg_temp.ok((r ->> 'ok')::boolean and public.design_font_add('{"name":"خط","family":"alpha font","path":"design-lib/fonts/a.ttf","source":"file"}') ->> 'reason' = 'taken', 'once');
  perform pg_temp.ok(public.design_font_set(d, 'off') ->> 'reason' = 'default' and public.design_font_set(d, 'drop') ->> 'reason' = 'default', 'the default stays open');
  perform public.design_font_set(f, 'default'); select count(*) into v_n from public.design_fonts where is_default;
  perform pg_temp.ok(v_n = 1 and (select is_default from public.design_fonts where slug = f), 'one default'); perform public.design_font_set(d, 'default'); perform public.design_font_set(f, 'drop');
  perform pg_temp.ok((select gone_at is not null from public.design_fonts where slug = f), 'a font that is dropped is marked');
end $$;
-- ---------------- the settings: the admin
select pg_temp.me('00000000-0000-4000-8000-0000000d9c01');
do $$ declare b text; begin
  foreach b in array array['{"mb":0}', '{"mb":51}', '{"mb":1.5}', '{"types":[]}', '{"types":["SVG"]}', '{"btn_ar":""}', '{"btn_ar":"<b>"}', '{"review":"none"}', '{"after":"now"}', '{"dep":0}', '{"warn":{"weak":"maybe"}}', '{"warn":{"x":"stop"}}', '{"chan":{"wa":false,"mail":false}}',
    '{"can":{"review":{"admin":["manager"]}}}', '{"can":{"review":{"cs":["boss"]}}}', '{"can":{"money":{}}}', '{"nudge_days":9,"giveup_days":3}', '{"on":"yes"}', '[]'] loop
    perform pg_temp.ok(public.design_settings_save(b::jsonb) ->> 'reason' = 'invalid', b);
  end loop;
  perform pg_temp.ok(public.design_settings_save('{"after":"paid","mb":10,"nope":1}') ->> 'ok' = 'true', 'the settings are kept');
  perform pg_temp.ok(public.design_settings_all() ->> 'after' = 'paid' and public.design_settings_all() ->> 'btn_ar' = 'ابدأ التصميم' and not public.design_settings_all() ? 'nope', 'kept, over the defaults, and nothing it does not know');
  perform pg_temp.ok(public.design_numbers(current_date - 30, current_date) ? 'sales' and public.design_space() ? 'limit_mb', 'the numbers and the space');
  begin perform public.design_numbers(current_date, current_date - 1); raise exception 'case a period backwards'; exception when invalid_parameter_value then null; end;
end $$;
reset role;
-- ---------------- the numbers
do $$ declare p uuid := (select k.v::uuid from k where n = 'p'); a jsonb; b jsonb; d uuid := '00000000-0000-4000-8000-0000000d9e01'; begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000d9c01","role":"authenticated"}', true); a := public.design_numbers(current_date - 1, current_date + 1);
  insert into public.designs (id, design_product_id, token_hash, doc) values (d, p, repeat('9', 64), '{"v":3,"areas":{"a":{"tpl":"happy-day"}}}');
  update public.designs set doc_version = 1 where id = d; update public.designs set doc_version = 2 where id = d; update public.designs set doc_version = 3 where id = d;
  perform public.design_seen(d, repeat('8', 64)); perform pg_temp.ok((select viewed_at from public.designs where id = d) is null, 'its own token');
  perform public.design_seen(d, repeat('9', 64)); perform public.design_seen(d, repeat('9', 64));
  update public.designs set confirmed_at = now(), cart_at = now() where id = d;
  insert into public.designs (id, design_product_id, token_hash, doc_version, copied_from) values ('00000000-0000-4000-8000-0000000d9e02', p, repeat('7', 64), 5, d);
  insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910091,'9910091','عميل','جاري التنفيذ','processing',250, now());
  insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) values (9920091, 9910091, 9900091, 'Mug', 1, 250, '00000000-0000-4000-8000-0000000d90c1', d);
  b := public.design_numbers(current_date - 1, current_date + 1);
  perform pg_temp.ok((select bool_and((b ->> x)::int - (a ->> x)::int = 1) from unnest(array['opened', 'made', 'seen', 'cart', 'ordered', 'orders']) x) and (b ->> 'sales')::numeric - (a ->> 'sales')::numeric = 250, 'one visit, one design, one order');
  perform pg_temp.ok((b #>> '{templates,happy-day}')::int = 1 and (b #>> array['products', p::text, 'sold'])::int = 1, 'the template and the product');
  perform pg_temp.ok((select rule from public.designs where id = d) = '{"review":"all","after":"paid","dep":50}', 'the rules of its day');
  perform public.design_settings_save('{"after":"confirmed"}');
  perform pg_temp.ok((select rule ->> 'after' from public.designs where id = d) = 'paid', 'a later rule does not change it');
  update public.orders set status = 'ملغي' where id = 9910091; b := public.design_numbers(current_date - 1, current_date + 1);
  perform pg_temp.ok((b ->> 'ordered')::int = (a ->> 'ordered')::int, 'a cancelled order is not a sale');
  update public.orders set status = 'جاري التنفيذ' where id = 9910091;
end $$;
-- ---------------- the message that goes by itself
do $$ declare d uuid := '00000000-0000-4000-8000-0000000d9e01'; begin
  update public.designs set status = 'needs_changes', wait = 'edit', sent = array['wa'], sent_at = now() - interval '4 days' where id = d;
  perform pg_temp.ok(public.design_tell_due() @> jsonb_build_array(jsonb_build_object('id', d, 'kind', 'nudge')), 'asked four days ago');
  update public.designs set told = array['nudge'] where id = d; perform pg_temp.ok(not public.design_tell_due() @> jsonb_build_array(jsonb_build_object('id', d)), 'once');
end $$;
-- ---------------- the originals: every design that prints from them, and the rule of a copy born on an order line
do $$ declare p uuid := (select k.v::uuid from k where n = 'p'); g uuid := gen_random_uuid(); v uuid := gen_random_uuid(); c uuid := gen_random_uuid(); begin
  insert into public.designs (id, design_product_id, token_hash, status, printed_at, order_id, variant_group) values (g, p, repeat('1', 64), 'printed', now() - interval '900 days', 9910091, g), (v, p, repeat('2', 64), 'printed', now() - interval '900 days', 9910091, g);
  perform pg_temp.ok(public.design_originals_spent(g, 90, 30), 'printed long ago, every version of it');
  insert into public.designs (id, design_product_id, token_hash, status, copied_from) values (c, p, repeat('3', 64), 'draft', v);
  perform pg_temp.ok(not public.design_originals_spent(g, 90, 30), 'a copy of its other version is being made now');
  insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id) values (9920092, 9910091, 9900091, 'Mug', 1, 250, '00000000-0000-4000-8000-0000000d90c1');
  insert into public.designs (design_product_id, token_hash, status, copied_from, order_id, order_item_id) values (p, repeat('4', 64), 'pending_review', g, 9910091, 9920092);
  perform pg_temp.ok((select rule ->> 'after' from public.designs where token_hash = repeat('4', 64)) = 'confirmed', 'born on a line, with the rules of its day');
end $$;
rollback;
\echo rls_design_admin ok
