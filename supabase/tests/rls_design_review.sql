-- 0341–0348: the cart's lines, the review and its moves, the customer's answers, what the reviewer reads, and what the clean-up may take.
\set ON_ERROR_STOP 1
begin;
create function pg_temp.ok(p boolean, m text) returns void language plpgsql as $$ begin if p is not true then raise exception 'case % failed', m; end if; end $$;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5c01','r-cs@x.local','0100d5c01'),('00000000-0000-4000-8000-0000000d5c02','r-acc@x.local','0100d5c02'),('00000000-0000-4000-8000-0000000d5c03','r-ds@x.local','0100d5c03');
insert into public.profiles (id, name, email, phone, role_id, status) values
 ('00000000-0000-4000-8000-0000000d5c01','cs','r-cs@x.local','0100d5c01','cs','active'),('00000000-0000-4000-8000-0000000d5c02','acc','r-acc@x.local','0100d5c02','accounts','active'),
 ('00000000-0000-4000-8000-0000000d5c03','ds','r-ds@x.local','0100d5c03','designer','active');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000d50c1','maker C');
insert into public.products (id, name, lang) values (9900021,'Tee','en');
insert into public.design_products (id, product_id, active, dpi, file) values ('00000000-0000-4000-8000-0000000dd021', 9900021, true, 300, 'png');
insert into public.design_areas (id, design_product_id, side, w_mm, h_mm) values ('00000000-0000-4000-8000-0000000da001','00000000-0000-4000-8000-0000000dd021','front',150,200),('00000000-0000-4000-8000-0000000da002','00000000-0000-4000-8000-0000000dd021','back',100,100);
insert into public.designs (id, design_product_id, token_hash, doc, doc_version, area_id) values ('00000000-0000-4000-8000-0000000de021','00000000-0000-4000-8000-0000000dd021', repeat('1',64), '{"v":3}', 4, '00000000-0000-4000-8000-0000000da001');
-- the cart: two versions, twice, then one of them deleted
create temp table rows_ (j jsonb) on commit drop;
insert into rows_ values ('[{"key":"v1","price":"100","hash":"2222222222222222222222222222222222222222222222222222222222222222","doc":{"v":3,"variants":[{"id":"v1","order":["00000000-0000-4000-8000-0000000da001","00000000-0000-4000-8000-0000000da002"]}]}},
 {"key":"v2","price":"120","hash":"3333333333333333333333333333333333333333333333333333333333333333","doc":{"v":3,"variants":[{"id":"v2","areas":[{"id":"00000000-0000-4000-8000-0000000da001"}]}]}}]');
do $$ declare a jsonb; b jsonb; j jsonb := (select x.j from rows_ x); begin
  a := public.design_cart_rows('00000000-0000-4000-8000-0000000de021', repeat('1',64), j); b := public.design_cart_rows('00000000-0000-4000-8000-0000000de021', repeat('1',64), j);
  perform pg_temp.ok(a -> 'rows' = b -> 'rows' and jsonb_array_length(a -> 'rows') = 2, 'two presses make one set');
end $$;
insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910021,'9910021','عميل','جاري التنفيذ','processing',250, now());
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) select 9920021, 9910021, 9900021, 'Tee', 1, 250, '00000000-0000-4000-8000-0000000d50c1', id from public.designs where variant_key = 'v1';
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); was jsonb := (select doc from public.designs where id = v); begin
  perform public.design_cart_rows('00000000-0000-4000-8000-0000000de021', repeat('1',64), jsonb_build_array(jsonb_build_object('key','v1','hash',repeat('4',64),'price','90','doc','{"v":3,"changed":true}'::jsonb)));
  perform pg_temp.ok((select doc from public.designs where id = v) = was and (select status from public.designs where id = v) = 'pending_review', 'an ordered line is not written over by a later press');
  perform pg_temp.ok((select count(*) from public.designs where variant_key = 'v1') = 2 and not exists (select 1 from public.designs where variant_key = 'v2'), 'the new press has its own row, and the deleted version left');
end $$;
-- who reviews
set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5c02","role":"authenticated"}';
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); begin
  perform pg_temp.ok(not public.design_can('review') and public.design_review_list() is null, 'accounts do not review');
  begin perform public.design_review_act(coalesce(v, '00000000-0000-4000-8000-0000000de021'), 'ask', 'x'); raise exception 'case refused failed'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5c03","role":"authenticated"}';
do $$ begin perform pg_temp.ok(public.design_can('library') and (select doc from public.designs where order_item_id = 9920021) is not null, 'the design team reviews without the orders page'); end $$;
-- a draft nobody ordered is the customer's own: its photos, its history and its folder are closed to the reviewer
savepoint draft; reset role;
insert into public.designs (id, design_product_id, token_hash) values ('00000000-0000-4000-8000-0000000de0ff','00000000-0000-4000-8000-0000000dd021', repeat('f',64));
insert into public.design_assets (design_id, storage_path, mime, bytes, w, h) values ('00000000-0000-4000-8000-0000000de0ff','00000000-0000-4000-8000-0000000de0ff/a.jpg','image/jpeg',10,1,1), ('00000000-0000-4000-8000-0000000de021','00000000-0000-4000-8000-0000000de021/a.jpg','image/jpeg',10,1,1);
insert into public.design_events (design_id, what) values ('00000000-0000-4000-8000-0000000de0ff','confirmed');
set local role authenticated;
do $$ begin
  perform pg_temp.ok(not public.design_reviewable('00000000-0000-4000-8000-0000000de0ff') and not public.design_reviewable('') and not public.design_reviewable('x'), 'a draft is not opened');
  perform pg_temp.ok(public.design_reviewable('00000000-0000-4000-8000-0000000de021') and public.design_reviewable((select id::text from public.designs where order_item_id = 9920021)), 'the ordered one is, and the one it was made from');
  perform pg_temp.ok((select array_agg(design_id::text) from public.design_assets) = array['00000000-0000-4000-8000-0000000de021'] and not exists (select 1 from public.design_events where design_id = '00000000-0000-4000-8000-0000000de0ff'), 'the photos and the history: the ordered design''s only');
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5c02","role":"authenticated"}';
do $$ begin perform pg_temp.ok(not public.design_reviewable('00000000-0000-4000-8000-0000000de021'), 'and only for who reviews'); end $$;
rollback to savepoint draft;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5c01","role":"authenticated"}';
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); f jsonb; r jsonb; ver int := (select doc_version from public.designs where order_item_id = 9920021); begin
  perform pg_temp.ok(public.design_can('review') and not public.design_can('library'), 'cs reviews, and does not make templates');
  begin execute 'select token_hash from public.designs'; raise exception 'case token hash failed'; exception when insufficient_privilege then null; end;
  begin update public.designs set status = 'approved' where id = v; raise exception 'case direct write failed'; exception when insufficient_privilege then null; end;
  r := public.design_review_list();
  perform pg_temp.ok(jsonb_array_length(r) = 1 and r #>> '{0,who}' = 'عميل' and r #>> '{0,maker}' = 'maker C' and r #>> '{0,order}' = '9910021' and (r #>> '{0,paid}')::boolean = false and (r #>> '{0,faces}')::int = 2, 'the list: whose, who makes it, and no deposit yet');
  perform pg_temp.ok(r::text !~ 'phone|address|token|price', 'nothing of the customer but his name');
  f := jsonb_build_array(jsonb_build_object('area','00000000-0000-4000-8000-0000000da001','path', v || '/a.png','w',1772,'h',2362,'kind','png'));
  perform pg_temp.ok(public.design_approve(v, ver, f) ->> 'reason' = 'file', 'the back has no file');
  f := f || jsonb_build_object('area','00000000-0000-4000-8000-0000000da002','path', v || '/b.png','w',1181,'h',1180,'kind','png');
  perform pg_temp.ok(public.design_approve(v, ver, f) ->> 'reason' = 'size', 'one pixel off');
  f := jsonb_set(f, '{1,h}', '1181');
  perform pg_temp.ok(public.design_approve(v, ver + 1, f) ->> 'reason' = 'version', 'another version');
  perform pg_temp.ok(public.design_approve(v, ver, jsonb_set(f, '{0,path}', '"00000000-0000-4000-8000-0000000de021/a.png"')) ->> 'reason' = 'file', 'another design''s file');
  perform pg_temp.ok((public.design_approve(v, ver, f) ->> 'ok')::boolean, 'approved');
  perform pg_temp.ok(public.design_approve(v, ver, f) ->> 'reason' = 'status', 'the second reviewer comes late');
  r := public.design_review_act(v, 'back');
  perform pg_temp.ok((r ->> 'ok')::boolean and (select print_path is null and status = 'pending_review' from public.designs where id = v), 'taken back');
  perform pg_temp.ok(public.design_review_act(v, 'ask', '  ') ->> 'reason' = 'note' and (public.design_review_act(v, 'ask', 'كبّر الكلام') ->> 'ok')::boolean, 'asked');
  perform pg_temp.ok((select count(*) from public.design_events where design_id = v) = 4, 'the history');
end $$;
-- the customer's edit comes back for review, closed
reset role; set local role service_role;
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); h text := (select token_hash from public.designs where order_item_id = 9920021); n int; r jsonb; begin
  perform public.design_link_new(v, repeat('5',64), 'edit', 7); perform public.design_link_new(v, repeat('6',64), 'edit', 7);
  perform pg_temp.ok(public.design_link_take(repeat('5',64),'edit') is null and public.design_link_take(repeat('6',64),'edit') = v, 'one link at a time');
  n := (public.design_save(v, h, (select doc_version from public.designs where id = v), '{"v":3,"variants":[{"order":["00000000-0000-4000-8000-0000000da002"]}]}') ->> 'version')::int;
  r := public.design_confirm(v, h, n, '[]');
  perform pg_temp.ok((r ->> 'sent')::boolean and (select status = 'pending_review' and locked_at is not null and wait is null from public.designs where id = v), 'his edit is waiting for us');
  perform pg_temp.ok(public.design_save(v, h, n, '{}') ->> 'reason' = 'locked', 'and closed');
end $$;
reset role; set local role authenticated;
-- ours: his agreement
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); begin perform pg_temp.ok((public.design_review_act(v, 'team') ->> 'ok')::boolean, 'team'); end $$;
reset role; set local role service_role;
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); h text := (select token_hash from public.designs where order_item_id = 9920021); n int; begin
  n := (public.design_save(v, h, (select doc_version from public.designs where id = v), '{"v":3,"ours":1,"variants":[{"order":["00000000-0000-4000-8000-0000000da002"]}]}') ->> 'version')::int;
  perform pg_temp.ok((public.design_confirm(v, h, n, '[]') ->> 'team')::boolean and (select wait from public.designs where id = v) = 'team', 'still ours');
end $$;
reset role; set local role authenticated;
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); n int := (select doc_version from public.designs where order_item_id = 9920021); f jsonb; r jsonb; begin
  f := jsonb_build_array(jsonb_build_object('area','00000000-0000-4000-8000-0000000da002','path', v || '/c.png','w',1181,'h',1181,'kind','png'));
  r := public.design_approve(v, n, f, true);
  perform pg_temp.ok(r ->> 'status' = 'needs_changes' and (select status from public.designs where id = v) = 'needs_changes', 'the maker is given nothing before he agrees');
end $$;
reset role; set local role service_role;
do $$ declare v uuid := (select id from public.designs where order_item_id = 9920021); begin
  perform public.design_link_new(v, repeat('7',64), 'approve', 7);
  perform pg_temp.ok((public.design_link_decide(repeat('7',64), 'ok') ->> 'status') = 'approved' and public.design_link_decide(repeat('7',64), 'ok') ->> 'reason' = 'link', 'agreed once');
end $$;
-- «اطلب تاني»: the copy has the drawing
insert into public.order_items (id, order_id, product_id, name, qty, total, design_id) select 9920022, 9910021, 9900021, 'Tee', 1, 250, id from public.designs where order_item_id = 9920021;
do $$ begin perform pg_temp.ok((select doc ->> 'ours' = '1' and status = 'pending_review' and confirmed_version = doc_version from public.designs where order_item_id = 9920022), 'a copy with its drawing'); end $$;
reset role;
-- the clean-up: never an order's, nor the design whose line was ordered; a lone old draft goes
insert into public.designs (id, design_product_id, token_hash) values ('00000000-0000-4000-8000-0000000de022','00000000-0000-4000-8000-0000000dd021', repeat('8',64));
update public.designs set updated_at = now() - interval '200 days' where true;
do $$ declare p jsonb := public.design_files_plan(); begin
  perform pg_temp.ok(p -> 'designs' = '["00000000-0000-4000-8000-0000000de022"]'::jsonb, 'only the lone draft: ' || (p -> 'designs')::text);
  perform public.design_files_done(array(select id from public.designs));
  perform pg_temp.ok((select count(*) from public.designs where id = '00000000-0000-4000-8000-0000000de022') = 0 and exists (select 1 from public.designs where id = '00000000-0000-4000-8000-0000000de021'), 'and nothing else');
  begin delete from public.designs where order_item_id = 9920021; raise exception 'case ordered design deleted failed'; exception when check_violation then null; end;
  perform pg_temp.ok(public.design_rate_take(repeat('9',64), 'preview', 2, 60) and public.design_rate_take(repeat('9',64), 'preview', 2, 60) and not public.design_rate_take(repeat('9',64), 'preview', 2, 60), 'the picture''s own limit');
end $$;
do $$ begin raise notice 'rls_design_review: ok'; end $$;
rollback;
