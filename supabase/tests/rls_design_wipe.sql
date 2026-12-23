-- 0294: «امسح كل حاجة» مع وجود تصميمات ونسخ منها.
\set ON_ERROR_STOP 1
begin;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-0000000d5b01','w-adm@x.local','0100d5b01');
insert into public.profiles (id, name, email, phone, role_id, status) values ('00000000-0000-4000-8000-0000000d5b01','adm','w-adm@x.local','0100d5b01','admin','active');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000000d50b1','maker W');
insert into public.products (id, name, lang) values (9900011,'Magic mug W','en');
insert into public.design_products (id, product_id, active) values ('00000000-0000-4000-8000-0000000dd011', 9900011, true);
insert into public.designs (id, design_product_id, token_hash) values ('00000000-0000-4000-8000-0000000de011','00000000-0000-4000-8000-0000000dd011', repeat('d',64));
insert into public.orders (id, number, customer_name, status, woo_status, total, placed_at) values (9910011,'9910011','عميل','جاري التنفيذ','processing',250, now());
insert into public.order_items (id, order_id, product_id, name, qty, total, vendor_id, design_id) values (9920011, 9910011, 9900011,'a',1,250,'00000000-0000-4000-8000-0000000d50b1','00000000-0000-4000-8000-0000000de011'),(9920012, 9910011, 9900011,'b',1,250,'00000000-0000-4000-8000-0000000d50b1','00000000-0000-4000-8000-0000000de011');
do $$ begin if (select count(*) from public.designs where copied_from is not null) <> 1 then raise exception 'a copy'; end if; end $$;
set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000d5b01","role":"authenticated","aal":"aal2"}';
select public.data_wipe(array['orders'], 'حذف الداتا من السيستم بشكل نهائي', false) as orders;
reset role;
do $$ begin
  if exists (select 1 from public.designs) or exists (select 1 from public.orders) then raise exception 'left something'; end if;
  if not exists (select 1 from public.design_products) then raise exception 'the products'' setup stays with the products'; end if;
end $$;
set local role authenticated;
select public.data_wipe(array['products'], 'حذف الداتا من السيستم بشكل نهائي', false) as products;
reset role;
do $$ begin if exists (select 1 from public.design_products) then raise exception 'setup left'; end if; raise notice 'rls_design_wipe: ok'; end $$;
rollback;
