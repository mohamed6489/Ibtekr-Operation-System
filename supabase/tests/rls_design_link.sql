-- 0294: «اعمل تصميمك» — رقم التصميم على سطر الأوردر، النسخ، اللينكات المؤقتة، ومين يشوف إيه.
\set ON_ERROR_STOP 1
set client_min_messages = notice;
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5a01','d-ops@x.local','0100d5a01'),('00000000-0000-4000-8000-0000000d5a02','d-no@x.local','0100d5a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
 ('00000000-0000-4000-8000-0000000d5a01','ops','d-ops@x.local','0100d5a01','ops','active','{"orders.view":"F","orders.status":"F"}'),
 ('00000000-0000-4000-8000-0000000d5a02','no','d-no@x.local','0100d5a02','viewer','active','{"orders.view":"N","products.view":"N"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000d50a1','maker A'),('00000000-0000-4000-8000-0000000d50a2','maker B');
insert into public.products (id, name, lang, translation_ids) values (9900001,'Magic mug','en','{"en":9900001,"ar":9900002}'),(9900002,'المج السحري','ar','{"en":9900001,"ar":9900002}'),(9900003,'other','en',null);
insert into public.design_products (id, product_id, active) values ('00000000-0000-4000-8000-0000000dd001', 9900001, true);
do $$ begin
  if public.design_product_of(9900001) is distinct from public.design_product_of(9900002) or public.design_product_of(9900002) is null then raise exception 'ar/en reach the same row'; end if;
  if public.design_product_of(9900003) is not null then raise exception 'other product'; end if;
end $$;
insert into public.designs (id, design_product_id, token_hash) values
 ('00000000-0000-4000-8000-0000000de001','00000000-0000-4000-8000-0000000dd001', repeat('a',64)),
 ('00000000-0000-4000-8000-0000000de002','00000000-0000-4000-8000-0000000dd001', repeat('b',64));
insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910001,'9910001','عميل','جاري التنفيذ','processing',250, now()),(9910002,'9910002','عميل','جاري التنفيذ','processing',250, now());
set local role service_role;
-- the webhook path: insert … on conflict update, exactly the shape of the shared writer
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, removed, design_id) values (9920001, 9910001, 9900001,'Magic mug',1,250,'00000000-0000-4000-8000-0000000d50a1',false,'00000000-0000-4000-8000-0000000de001')
 on conflict (id) do update set name = excluded.name, qty = excluded.qty, design_id = excluded.design_id;
do $$ declare d record; begin
  select * into d from public.designs where id = '00000000-0000-4000-8000-0000000de001';
  if d.status <> 'pending_review' or d.order_item_id <> 9920001 or d.order_id <> 9910001 or d.locked_at is null then raise exception 'linked: %', d; end if;
end $$;
-- the backup sync writes the same line again, then once without the number
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, removed, design_id) values (9920001, 9910001, 9900001,'Magic mug',2,500,'00000000-0000-4000-8000-0000000d50a1',false,'00000000-0000-4000-8000-0000000de001')
 on conflict (id) do update set name = excluded.name, qty = excluded.qty, design_id = excluded.design_id;
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, removed, design_id) values (9920001, 9910001, 9900001,'Magic mug',2,500,'00000000-0000-4000-8000-0000000d50a1',false,null)
 on conflict (id) do update set name = excluded.name, qty = excluded.qty, design_id = excluded.design_id;
do $$ begin
  if (select design_id from public.order_items where id = 9920001) is distinct from '00000000-0000-4000-8000-0000000de001' then raise exception 'the number stays'; end if;
  if (select count(*) from public.designs) <> 2 then raise exception 'no copy from a repeat'; end if;
end $$;
-- a number nobody knows: the line is written all the same, and the log says so
insert into public.order_items (id, order_id, name, qty, total, design_id) values (9920002, 9910001,'x',1,10,'00000000-0000-4000-8000-0000000dffff') on conflict (id) do update set design_id = excluded.design_id;
do $$ begin
  if not exists (select 1 from public.order_items where id = 9920002) then raise exception 'the line is kept'; end if;
  if not exists (select 1 from public.woo_sync_log where entity = 'design' and result = 'error' and detail ->> 'reason' = 'design_missing') then raise exception 'logged'; end if;
end $$;
-- «اطلب تاني»: the same design on another line = its own copy
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) values (9920003, 9910002, 9900001,'Magic mug',1,250,'00000000-0000-4000-8000-0000000d50a2','00000000-0000-4000-8000-0000000de001') on conflict (id) do update set design_id = excluded.design_id;
do $$ declare c record; begin
  select * into c from public.designs where order_item_id = 9920003;
  if c.copied_from <> '00000000-0000-4000-8000-0000000de001' or c.status <> 'pending_review' or c.order_id <> 9910002 then raise exception 'copy: %', c; end if;
end $$;
-- the links
insert into public.design_links (hash, design_id, kind, expires_at) values (repeat('c',64),'00000000-0000-4000-8000-0000000de002','cart', now() + interval '10 minutes'),(repeat('d',64),'00000000-0000-4000-8000-0000000de002','edit', now() + interval '7 days'),(repeat('e',64),'00000000-0000-4000-8000-0000000de002','edit', now() - interval '1 minute');
do $$ begin
  if public.design_link_take(repeat('c',64),'cart') is null then raise exception 'first take'; end if;
  if public.design_link_take(repeat('c',64),'cart') is not null then raise exception 'second take'; end if;
  if public.design_link_take(repeat('d',64),'edit') is null or public.design_link_take(repeat('d',64),'edit') is null then raise exception 'edit opens again'; end if;
  if public.design_link_take(repeat('e',64),'edit') is not null then raise exception 'expired'; end if;
  if public.design_link_take(repeat('d',64),'cart') is not null then raise exception 'other kind'; end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a01","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.designs) <> 2 then raise exception 'the member sees the ordered designs only (%)', (select count(*) from public.designs); end if;
  begin perform token_hash from public.designs limit 1; raise exception 'the token print is readable'; exception when insufficient_privilege then null; end;
  begin update public.designs set status = 'approved'; raise exception 'a member writes'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.design_links; raise exception 'links readable'; exception when insufficient_privilege then null; end;
  begin perform public.design_product_of(9900001); raise exception 'server function'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5a02","role":"authenticated"}';
do $$ begin if (select count(*) from public.designs) <> 0 or (select count(*) from public.design_products) <> 0 then raise exception 'without the permission'; end if; end $$;
reset role;
set local role anon;
do $$ begin begin perform 1 from public.designs; raise exception 'anon'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin raise notice 'rls_design_link: ok'; end $$;
rollback;
