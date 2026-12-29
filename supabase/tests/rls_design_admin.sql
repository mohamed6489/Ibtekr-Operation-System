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
-- ---------------- how a product is made and seen: what the page does not send stays, what it sends is checked
do $$ declare r jsonb; b text; v uuid := (select k.v::uuid from k where n = 'p'); d public.design_products; begin
  -- a product that turns, and where «صورة بس» puts the photo on it
  perform pg_temp.ok(public.design_product_save('{"product_id":"9900091","turn":{"around":240,"own":true,"box":[10,5,80,90],"face":[20,30,40.5,30]},"faces":["front","left"],"mug":true,"draw":"magic"}') ->> 'ok' = 'true', 'a product that turns');
  select * into d from public.design_products where id = v;
  perform pg_temp.ok(d.turn = '{"around":240,"own":true,"box":[10,5,80,90],"face":[20,30,40.5,30]}' and d.faces = array['front','left'] and d.draw = 'magic' and d.mug, 'kept as it was sent');
  foreach b in array array['{"turn":{"around":5,"box":[1,2,3,4]}}', '{"turn":{"around":240,"box":[1,2,3]}}', '{"turn":{"around":240,"box":[1,2,3,400]}}', '{"turn":{"around":240,"box":[1,2,3,"4"]}}', '{"turn":{"around":240,"box":[1,2,3,4],"face":[1]}}', '{"turn":[]}', '{"faces":["top"]}', '{"faces":["front","left","right","front"]}'] loop
    perform pg_temp.ok(public.design_product_save('{"product_id":"9900091"}'::jsonb || b::jsonb) ->> 'reason' = 'invalid', b);
  end loop;
  perform public.design_product_save('{"product_id":"9900091","dpi":300}'); select * into d from public.design_products where id = v;
  perform pg_temp.ok(d.turn ->> 'around' = '240' and d.draw = 'magic' and cardinality(d.faces) = 2, 'a save that does not say it leaves it');
  perform public.design_product_save('{"product_id":"9900091","turn":null,"faces":[],"draw":"cup"}'); select * into d from public.design_products where id = v;
  perform pg_temp.ok(d.turn is null and d.faces is null and d.draw is null, 'taken away; the page asks for one drawing only, the mug that comes black');
  -- the row's own outlines: whether the end of the print is drawn goes with the way it is designed
  reset role; update public.design_products set frame = true, scene = 'gold', note = '{"ar":"بيوصلك أسود","en":"It comes black"}', draw = 'cup' where id = v; set local role authenticated;
  perform public.design_product_save('{"product_id":"9900091","shape":"full"}'); select * into d from public.design_products where id = v;
  perform pg_temp.ok(d.frame and d.scene = 'gold' and d.note ->> 'en' = 'It comes black' and d.draw = 'cup', 'the same way it is designed: its look stays');
  perform public.design_product_save('{"product_id":"9900091","shape":"engrave"}'); select * into d from public.design_products where id = v;
  perform pg_temp.ok(d.frame is null and d.scene = 'gold', 'another way it is designed asks again'); perform public.design_product_save('{"product_id":"9900091","shape":"full"}');
  -- the pictures of its colours are files of ours
  perform pg_temp.ok(public.design_product_save('{"product_id":"9900091","fields":[{"key":"color","ar":"اللون","en":"Colour","choices":[{"value":"#FFFFFF","ar":"أبيض","en":"White","pic":"design-lib:products/w.webp"}]}]}') ->> 'ok' = 'true', 'a colour with its picture');
  foreach b in array array['"https://ibtekr.club/a.webp"', '"design-lib:templates/a.webp"', '"design-lib:products/../a.webp"', '7'] loop
    perform pg_temp.ok(public.design_product_save(jsonb_build_object('product_id', '9900091', 'fields', jsonb_build_array(jsonb_build_object('key', 'color', 'choices', jsonb_build_array(jsonb_build_object('value', '#FFFFFF', 'pic', b::jsonb)))))) ->> 'field' = 'fields', b);
  end loop;
end $$;
do $$ declare r jsonb; b text; v uuid := (select k.v::uuid from k where n = 'p'); a record; begin
  -- a place: what the seed wrote on it — its question, its choice, its first template, its outline — is not lost by a save that has no word for it
  r := public.design_product_save('{"product_id":"9900091","shape":"steps","areas":[{"side":"cover","name_ar":"الغلاف","name_en":"Cover","w_mm":210,"h_mm":210,"clip":"M0 0H10L12 5 10 10H0Z","opt":"dir","opt_value":"p","first_template":"x-full","page_key":"cover","question":{"ar":"مين؟","en":"Who?","kind":"photo","on":"front"},"pic":"design-lib:products/c.png","pic_w":600,"pic_h":400,"pic_dark":true,"img_x":0.1,"img_y":0.1,"img_w":0.8,"img_h":0.8}]}');
  perform pg_temp.ok((r ->> 'ok')::boolean, 'a place with everything on it: ' || r::text);
  perform public.design_product_save('{"product_id":"9900091","areas":[{"side":"cover","name_ar":"الأول","name_en":"First","w_mm":200,"h_mm":200}]}');
  select name_ar, w_mm, opt, opt_value, first_template, page_key, question, clip, pic, pic_dark, img_x into a from public.design_areas where design_product_id = v and side = 'cover';
  perform pg_temp.ok(a.name_ar = 'الأول' and a.w_mm = 200 and a.opt = 'dir' and a.opt_value = 'p' and a.first_template = 'x-full' and a.page_key = 'cover' and a.question ->> 'kind' = 'photo' and a.clip = 'M0 0H10L12 5 10 10H0Z', 'what was not said stays');
  perform pg_temp.ok(a.pic is null and a.pic_dark is null and a.img_x is null, 'its picture is said every time: none is none');
  perform public.design_product_save('{"product_id":"9900091","areas":[{"side":"cover","name_ar":"الأول","name_en":"First","w_mm":200,"h_mm":200,"clip":"heart","question":null,"page_key":null,"opt":null,"opt_value":null,"first_template":null}]}');
  select name_ar, w_mm, opt, opt_value, first_template, page_key, question, clip, pic, pic_dark, img_x into a from public.design_areas where design_product_id = v and side = 'cover';
  perform pg_temp.ok(a.clip = 'heart' and a.question is null and a.page_key is null and a.opt is null and a.first_template is null, 'and what was said changes');
  foreach b in array array['{"clip":"star"}', '{"clip":"M0 0C1 1 2 2 3 3Z"}', '{"clip":"M0 0H10\"/><script>Z"}', '{"question":{"ar":"أ","en":"a","kind":"video"}}', '{"question":{"ar":"أ","kind":"text"}}', '{"question":{"ar":"أ","en":"a","kind":"photo","on":"../x"}}', '{"page_key":"Cover 1"}', '{"side":"Front"}', '{"pic_w":9000}', '{"img_w":"wide"}'] loop
    perform pg_temp.ok(public.design_product_save(jsonb_build_object('product_id', '9900091', 'areas', jsonb_build_array('{"side":"cover","name_ar":"أ","name_en":"a","w_mm":10,"h_mm":10}'::jsonb || b::jsonb))) ->> 'reason' = 'invalid', b);
  end loop;
  perform pg_temp.ok(public.design_product_save('{"product_id":"9900091","areas":[{"side":"a","name_ar":"أ","name_en":"a","w_mm":10,"h_mm":10},{"side":"a","name_ar":"ب","name_en":"b","w_mm":10,"h_mm":10}]}') ->> 'reason' = 'invalid', 'two places of one name');
  perform pg_temp.ok((select clip = 'heart' and w_mm = 200 from public.design_areas where design_product_id = v and side = 'cover'), 'a save that was refused changed nothing');
  perform public.design_product_save('{"product_id":"9900091","shape":"full","areas":[{"side":"front","name_ar":"الوش","name_en":"Front","w_mm":210,"h_mm":92}]}');
  perform pg_temp.ok((select active from public.design_products where id = v), 'and the product is still open');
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
-- ---------------- «العميل يقدر», and a drawing over the photos or under them
do $$ declare r jsonb; v text; x text; e jsonb; f text := (select slug from public.design_fonts where is_default); begin
  r := public.design_template_save(jsonb_build_object('name_ar', 'ثابت', 'art', '{"path":"templates/b.webp","w":100,"h":50,"over":true}'::jsonb, 'doc', jsonb_build_object('w', 100, 'h', 50, 'objs', jsonb_build_array(
    jsonb_build_object('k', 'text', 'x', 1, 'y', 1, 'z', 5, 'f', f, 'c', '#112233', 't', 'أ', 'hold', 'all'), jsonb_build_object('k', 'text', 'x', 1, 'y', 1, 'z', 5, 'f', f, 'c', '#112233', 't', 'ب', 'hold', 'pos'),
    jsonb_build_object('k', 'text', 'x', 1, 'y', 1, 'z', 5, 'f', f, 'c', '#112233', 't', 'ج', 'hold', 'none'), jsonb_build_object('k', 'frame', 'x', 1, 'y', 1, 'w', 5, 'h', 5, 'sh', 'heart', 'hold', 'pos'), jsonb_build_object('k', 'frame', 'x', 1, 'y', 1, 'w', 5, 'h', 5, 'hold', 'all')))));
  v := r ->> 'id'; select elements into e from public.design_templates where id = v;
  perform pg_temp.ok((select jsonb_agg(coalesce(y ->> 'hold', '-')) from jsonb_array_elements(e) y) = '["all","pos","-","pos","-"]', 'held words, held places; a place for a photo is never closed to it: ' || e::text);
  perform pg_temp.ok(e #>> '{3,sh}' = 'heart' and (select artwork is null and artwork_over like '%templates/b.webp%' from public.design_templates where id = v), 'its drawing is over the photos');
  perform public.design_template_save(jsonb_build_object('id', v, 'art', '{"over":true}'::jsonb)); perform pg_temp.ok((select artwork is null and artwork_over is not null from public.design_templates where id = v), 'said again, the same');
  x := public.design_template_save(jsonb_build_object('name_ar', 'نسخته', 'art', jsonb_build_object('from', v))) ->> 'id';
  perform pg_temp.ok((select artwork is null and artwork_over is not null and size_w = 100 and jsonb_array_length(elements) = 5 from public.design_templates where id = x), 'a copy has it where the first has it');
  perform public.design_template_save(jsonb_build_object('id', x, 'art', jsonb_build_object('from', v, 'over', false))); perform pg_temp.ok((select artwork is not null and artwork_over is null from public.design_templates where id = x), 'or under them');
  perform public.design_template_save(jsonb_build_object('id', v, 'art', '{"over":false}'::jsonb)); perform pg_temp.ok((select artwork like '%templates/b.webp%' and artwork_over is null and art_path = 'templates/b.webp' from public.design_templates where id = v), 'and back under');
  perform public.design_template_save(jsonb_build_object('id', v, 'art', '{}'::jsonb)); perform pg_temp.ok((select artwork is null and artwork_over is null and size_w is null and art_path is null from public.design_templates where id = v), 'no drawing');
  perform public.design_template_save(jsonb_build_object('id', v, 'art', '{"over":true}'::jsonb)); perform pg_temp.ok((select artwork is null and artwork_over is null from public.design_templates where id = v), 'nothing to move');
  perform public.design_template_set(v, 'drop'); perform public.design_template_set(x, 'drop');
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
  insert into public.design_templates (id, name_ar, name_en) values ('happy-day', 'يوم سعيد', 'Happy day');
  -- its sheets carry the template they began with, drawn or not: a template counts once a design, and a name that is no template does not
  insert into public.designs (id, design_product_id, token_hash, doc) values (d, p, repeat('9', 64), '{"v":3,"areas":[{"id":"a","tpl":"happy-day","objs":[]},{"id":"b","tpl":"happy-day","objs":[{"k":"art","tpl":"happy-day"}]},{"id":"c","tpl":"not-one","objs":[{"k":"text","t":"happy-day"}]}]}');
  update public.designs set doc_version = 1 where id = d; update public.designs set doc_version = 2 where id = d; update public.designs set doc_version = 3 where id = d;
  perform public.design_seen(d, repeat('8', 64)); perform pg_temp.ok((select viewed_at from public.designs where id = d) is null, 'its own token');
  perform public.design_seen(d, repeat('9', 64)); perform public.design_seen(d, repeat('9', 64));
  update public.designs set confirmed_at = now(), cart_at = now() where id = d;
  insert into public.designs (id, design_product_id, token_hash, doc_version, copied_from) values ('00000000-0000-4000-8000-0000000d9e02', p, repeat('7', 64), 5, d);
  insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910091,'9910091','عميل','جاري التنفيذ','processing',250, now());
  insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) values (9920091, 9910091, 9900091, 'Mug', 1, 250, '00000000-0000-4000-8000-0000000d90c1', d);
  b := public.design_numbers(current_date - 1, current_date + 1);
  perform pg_temp.ok((select bool_and((b ->> x)::int - (a ->> x)::int = 1) from unnest(array['opened', 'made', 'seen', 'cart', 'ordered', 'orders']) x) and (b ->> 'sales')::numeric - (a ->> 'sales')::numeric = 250, 'one visit, one design, one order');
  perform pg_temp.ok((b #>> '{templates,happy-day}')::int = 1 and not (b -> 'templates') ? 'not-one' and (b #>> array['products', p::text, 'sold'])::int = 1, 'the template and the product');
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
-- ---------------- the drawings of a product's own pages: with the product, never among the templates, and a save leaves them on it
do $$ declare p uuid := (select k.v::uuid from k where n = 'p'); s jsonb; one jsonb; begin
  insert into public.design_templates (id, name_ar, name_en, artwork, page) values ('own-page', 'صفحة', 'Page', '<g></g>', true); insert into public.design_product_templates (design_product_id, template_id, active) values (p, 'own-page', true);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000d9c01","role":"authenticated"}', true);
  s := public.design_setup(); select x into one from jsonb_array_elements(s -> 'products') x where x ->> 'id' = p::text;
  perform pg_temp.ok(not s -> 'templates' @> '[{"id":"own-page"}]' and not (one -> 'templates') ? 'own-page' and one -> 'drawn' @> '[{"id":"own-page","art":true}]', 'its own page');
  perform public.design_product_save(jsonb_build_object('id', p, 'templates', '[]'::jsonb));
  perform pg_temp.ok((select active from public.design_product_templates where design_product_id = p and template_id = 'own-page'), 'a save leaves it');
  perform pg_temp.ok(public.design_template_set('own-page', 'drop') ->> 'reason' = 'template', 'and nobody drops it from the list');
end $$;
-- ---------------- «معاينة بالذكاء الاصطناعي»: kept with the product, three for a design, a day for everybody, and one that failed is given back
do $$ declare p uuid := (select k.v::uuid from k where n = 'p'); a uuid := gen_random_uuid(); h text := repeat('a', 64); r jsonb; begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000d9c01","role":"authenticated"}', true);
  perform pg_temp.ok(not (select ai from public.design_products where id = p), 'off until it is picked');
  r := public.design_product_save(jsonb_build_object('product_id', (select product_id from public.design_products where id = p), 'ai', true)); perform pg_temp.ok((select ai from public.design_products where id = p), 'picked and kept');
  r := public.design_product_save(jsonb_build_object('product_id', (select product_id from public.design_products where id = p))); perform pg_temp.ok((select ai from public.design_products where id = p), 'a save that says nothing of it leaves it');
  insert into public.designs (id, design_product_id, token_hash) values (a, p, h);
  perform pg_temp.ok(public.design_ai_take(a, repeat('b', 64), 3, 85) ->> 'reason' = 'design', 'its own token');
  perform pg_temp.ok((public.design_ai_take(a, h, 3, 4) ->> 'left')::int = 2, 'one'); perform public.design_ai_back(a, h); perform pg_temp.ok((select ai_n from public.designs where id = a) = 0, 'given back');
  perform public.design_ai_take(a, h, 3, 4); perform public.design_ai_take(a, h, 3, 4); perform pg_temp.ok((public.design_ai_take(a, h, 3, 4) ->> 'left')::int = 0, 'the third');
  perform pg_temp.ok(public.design_ai_take(a, h, 3, 4) ->> 'reason' = 'max', 'no fourth'); update public.designs set ai_n = 0 where id = a;
  perform pg_temp.ok(public.design_ai_take(a, h, 3, 4) ->> 'reason' = 'day' and (select ai_n from public.designs where id = a) = 0, 'the day is over, and nothing is counted on him');
  update public.designs set locked_at = now() where id = a; perform pg_temp.ok(public.design_ai_take(a, h, 3, 85) ->> 'reason' = 'locked', 'an ordered design');
  perform pg_temp.ok(not has_function_privilege('anon', 'public.design_ai_take(uuid, text, integer, integer)', 'execute') and not has_function_privilege('authenticated', 'public.design_ai_take(uuid, text, integer, integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.design_ai_back(uuid, text)', 'execute') and not has_column_privilege('authenticated', 'public.designs', 'ai_n', 'update'), 'the function only');
end $$;
rollback;
\echo rls_design_admin ok
