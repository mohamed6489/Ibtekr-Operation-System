-- Tests for 0199_customers_element (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-customers-element.md): what a customer's orders
-- say of him (the payment kinds, the confirmations, the sources) and the shared filters' shapes. One transaction, rolled back; NOTICE
-- 'rls_customers_element: ok' only if every case passed. Live-safe: made-up members and orders (99990001–5, phones 0109999xxxx), every
-- read scoped to them.
-- * order_pay_kind / order_source_kind name the kinds of the drawing
-- * cs_customers_more(): cs.view to call it; the orders' facts only with orders.view; kinds only; a deleted order says nothing
-- * cs_filters_ok: the eleven filters in the drawing's shapes; the shapes kept before it still pass; a wrong one is refused
-- * anon runs none of them

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000199a1', 'ce-full.dev@ibtekr.local', '010000199a1'),
  ('00000000-0000-4000-8000-0000000199a2', 'ce-noord.dev@ibtekr.local', '010000199a2'),
  ('00000000-0000-4000-8000-0000000199a3', 'ce-none.dev@ibtekr.local', '010000199a3');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000199a1', 'خدمة وأوردرات', 'ce-full.dev@ibtekr.local', '010000199a1', 'ops', 'active', '{"cs.view":"F","orders.view":"F"}'),
  ('00000000-0000-4000-8000-0000000199a2', 'خدمة من غير أوردرات', 'ce-noord.dev@ibtekr.local', '010000199a2', 'ops', 'active', '{"cs.view":"F","orders.view":"N"}'),
  ('00000000-0000-4000-8000-0000000199a3', 'من غير خدمة', 'ce-none.dev@ibtekr.local', '010000199a3', 'ops', 'active', '{"cs.view":"N","orders.view":"F"}');

-- one customer with four orders (cash on delivery from a Facebook ad, a card from Instagram, an organic search, and a deleted
-- wallet order), another with one direct order not confirmed
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at, payment_method, confirm) values
  (99990001, '99990001', 'عميل الرسمة', '01099990001', 'مكتمل', 'completed', 500, '2026-11-01T09:00:00Z', 'cod', 'مؤكد بعربون'),
  (99990002, '99990002', 'عميل الرسمة', '+20 109 999 0001', 'جاري التنفيذ', 'processing', 300, '2026-11-10T10:00:00Z', 'paymob-5394505-migs-online-vpc-egp', 'مؤكد بدون عربون'),
  (99990003, '99990003', 'عميل الرسمة', '01099990001', 'ملغي', 'cancelled', 200, '2026-11-12T11:00:00Z', 'cod', 'غير مؤكد'),
  (99990004, '99990004', 'عميل الرسمة', '01099990001', 'ملغي', 'cancelled', 100, '2026-11-13T11:00:00Z', 'paymob-5394504-uig-online-new-uig-egp', 'مؤكد بعربون'),
  (99990005, '99990005', 'عميل تاني', '01099990002', 'جاري التنفيذ', 'processing', 250, '2026-11-14T11:00:00Z', 'cod', 'غير مؤكد');
update public.orders set attr_type = 'utm', utm_source = 'fb', ad_platform = 'meta' where id = 99990001;
update public.orders set attr_type = 'referral', utm_source = 'l.instagram.com', ad_platform = null where id = 99990002;
update public.orders set attr_type = 'organic', utm_source = 'google', ad_platform = null where id = 99990003;
update public.orders set attr_type = 'utm', utm_source = 'tiktok', ad_platform = 'tiktok', deleted_at = now() where id = 99990004;
update public.orders set attr_type = 'typein', utm_source = '(direct)', ad_platform = null where id = 99990005;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

-- ---------------------------------------------------------------- the kinds
do $$ begin
  if public.order_pay_kind('cod') <> 'cod' or public.order_pay_kind('paymob-5394505-migs-online-vpc-egp') <> 'card' or public.order_pay_kind('paymob-5394504-uig-online-new-uig-egp') <> 'wallet'
     or public.order_pay_kind('paymob-5895811-bank-installments-vpc-egp') <> 'installments' or public.order_pay_kind('paymob-5628987-souhoolav3-online-souhoolav3-egp') <> 'souhoola'
     or public.order_pay_kind('bacs') <> 'other' or public.order_pay_kind('') is not null or public.order_pay_kind(null) is not null then
    raise exception 'case the payment kinds failed'; end if;
  if public.order_source_kind('typein', '(direct)', null) <> 'site' or public.order_source_kind(null, null, null) <> 'site' or public.order_source_kind('utm', null, null) <> 'site'
     or public.order_source_kind('utm', 'fb', 'meta') <> 'facebook' or public.order_source_kind('utm', 'fb-SiteLink-0', null) <> 'facebook' or public.order_source_kind('utm', 'Meta', null) <> 'facebook'
     or public.order_source_kind('utm', 'Meta+/+Facebook+Catalog+Feed+/+Instagram', null) <> 'facebook' or public.order_source_kind('referral', 'm.facebook.com', null) <> 'facebook'
     or public.order_source_kind('utm', 'th', 'meta') <> 'facebook'
     or public.order_source_kind('utm', 'ig', 'meta') <> 'instagram' or public.order_source_kind('referral', 'l.instagram.com', null) <> 'instagram'
     or public.order_source_kind('organic', 'google', null) <> 'organic' or public.order_source_kind('organic', 'bing', null) <> 'organic'
     or public.order_source_kind('referral', 'com.google.android.googlequicksearchbox', null) <> 'google' or public.order_source_kind('utm', 'google', 'google') <> 'google'
     or public.order_source_kind('utm', 'tiktok', 'tiktok') <> 'tiktok' or public.order_source_kind('utm', 'snapchat', null) <> 'snapchat'
     or public.order_source_kind('referral', 't.co', null) <> 'x' or public.order_source_kind('utm', 'twitter', null) <> 'x'
     or public.order_source_kind('referral', 'api.whatsapp.com', null) <> 'whatsapp' or public.order_source_kind('referral', 'app.titan.email', null) <> 'site' then
    raise exception 'case the source kinds failed'; end if;
end $$;

-- ---------------------------------------------------------------- what his orders say of him
-- the two customers the orders' trigger made (a member never reads cs_customers.phone — the ids are looked up here)
create temp table ce_ids as select id, phone from public.cs_customers where phone in ('01099990001', '01099990002');
grant select on ce_ids to authenticated;
do $$ begin if (select count(*) from ce_ids) <> 2 then raise exception 'case the orders made their two customers failed'; end if; end $$;
select pg_temp.as_member('00000000-0000-4000-8000-0000000199a1');
do $$ declare r record; n int; begin
  select m.* into r from public.cs_customers_more() m join ce_ids c on c.id = m.id where c.phone = '01099990001';
  if r.id is null then raise exception 'case the customer has a row failed'; end if;
  -- the cash and the card (the deleted wallet order says nothing), sorted as array_agg(distinct) gives them
  if r.payments <> array['card', 'cod'] then raise exception 'case the payment kinds of his orders failed: %', r.payments; end if;
  if r.confirms <> array['deposit', 'nodeposit'] then raise exception 'case the confirmations of his orders failed: %', r.confirms; end if;
  if r.sources <> array['facebook', 'instagram', 'organic'] then raise exception 'case the sources of his orders failed: %', r.sources; end if;
  select m.* into r from public.cs_customers_more() m join ce_ids c on c.id = m.id where c.phone = '01099990002';
  if r.payments <> array['cod'] or r.confirms <> '{}'::text[] or r.sources <> array['site'] then raise exception 'case a direct order not confirmed failed: % % %', r.payments, r.confirms, r.sources; end if;
  -- kinds only: three arrays and the id
  select count(*) into n from information_schema.routines ro join information_schema.parameters p on p.specific_name = ro.specific_name
   where ro.routine_schema = 'public' and ro.routine_name = 'cs_customers_more' and p.parameter_mode = 'OUT';
  if n <> 4 then raise exception 'case the function returns the id and three lists only failed: %', n; end if;
end $$;
reset role;

-- the orders' facts need orders.view: nothing is said of anyone without it
select pg_temp.as_member('00000000-0000-4000-8000-0000000199a2');
do $$ begin
  if exists (select 1 from public.cs_customers_more()) then raise exception 'case without orders.view nothing is returned failed'; end if;
end $$;
reset role;

-- cs.view is needed to call it at all
select pg_temp.as_member('00000000-0000-4000-8000-0000000199a3');
do $$ begin
  begin perform 1 from public.cs_customers_more(); raise exception 'case without cs.view it is refused failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------------------------------------------------------------- the shared filters' shapes
do $$ begin
  -- the drawing's eleven
  if not public.cs_filters_ok('{"chans":["x","snapchat","facebook","instagram","tiktok","google","organic","whatsapp","site"],"moods":["سعيد","متضايق"],"stages":["VIP","عميل متكرر"],
      "total":["gt:1000","lt:5000.50"],"orders":["gt:2"],"stars":["1-3","4-5"],"team":["3-4"],"last_order":["before:30","within:last30"],"last_active":["within:2026-11-01..2026-11-30"],
      "pay":["cod","card","souhoola","installments","wallet"],"confirm":["deposit","nodeposit"]}'::jsonb) then raise exception 'case the eleven filters pass failed'; end if;
  if not public.cs_filters_ok('{"last_order":["within:2026-11-01.."],"last_active":["within:..2026-11-30","before:0"]}'::jsonb) then raise exception 'case an open period passes failed'; end if;
  if not public.cs_filters_ok('{}'::jsonb) or not public.cs_filters_ok(null) then raise exception 'case no filter passes failed'; end if;
  -- what was kept before the drawing
  if not public.cs_filters_ok('{"orders":["2","5"],"total":["1000"],"stars":["5","4"],"chans":["messenger","site"]}'::jsonb) then raise exception 'case the shapes kept before pass failed'; end if;
  if not public.cs_filters_ok('{"orders":["","3"]}'::jsonb) then raise exception 'case orders with one end passes failed'; end if;
  -- the wrong ones
  if public.cs_filters_ok('{"pay":["bitcoin"]}'::jsonb) or public.cs_filters_ok('{"confirm":["maybe"]}'::jsonb) or public.cs_filters_ok('{"chans":["telegram"]}'::jsonb)
     or public.cs_filters_ok('{"team":["5"]}'::jsonb) or public.cs_filters_ok('{"stars":["2-4"]}'::jsonb) then raise exception 'case an unknown choice is refused failed'; end if;
  if public.cs_filters_ok('{"total":["gt:abc"]}'::jsonb) or public.cs_filters_ok('{"total":["gt:1000","5000"]}'::jsonb) or public.cs_filters_ok('{"orders":["gt:2.5"]}'::jsonb)
     or public.cs_filters_ok('{"orders":["ge:2"]}'::jsonb) or public.cs_filters_ok('{"total":["1000","2000"]}'::jsonb) then raise exception 'case a wrong number is refused failed'; end if;
  if public.cs_filters_ok('{"last_order":["before:x"]}'::jsonb) or public.cs_filters_ok('{"last_order":["within:.."]}'::jsonb) or public.cs_filters_ok('{"last_order":["within:someday"]}'::jsonb)
     or public.cs_filters_ok('{"last_active":["within:2026-13-01..<b>"]}'::jsonb) or public.cs_filters_ok('{"last_active":["after:3"]}'::jsonb) then raise exception 'case a wrong period is refused failed'; end if;
  if public.cs_filters_ok('{"address":["x"]}'::jsonb) or public.cs_filters_ok('[]'::jsonb) or public.cs_filters_ok('{"pay":"cod"}'::jsonb) then raise exception 'case an unknown key or shape is refused failed'; end if;
  -- a segment takes them (its column's check)
  insert into public.cs_segments (name, filters) values ('شريحة الرسمة 0199', '{"pay":["card"],"last_order":["before:30"]}'::jsonb);
  begin insert into public.cs_segments (name, filters) values ('شريحة غلط 0199', '{"pay":["bitcoin"]}'::jsonb); raise exception 'case a segment with a wrong filter is refused failed';
  exception when check_violation then null; end;
  -- a report keeps its customers as parts — a typed state in the states' own words passes the spec's check as it is
  if not public.report_spec_ok('{"parts":[{"element":"customers","type":"total","states":["gt:1000","lt:5000"],"items":[]},{"element":"customers","type":"last_order","states":["before:30","within:last30"],"items":[]},
      {"element":"customers","type":"pay","states":["card"],"items":[]}]}'::jsonb) then raise exception 'case a report''s customers parts pass failed'; end if;
end $$;

-- ---------------------------------------------------------------- the grants
do $$ begin
  if has_function_privilege('anon', 'public.cs_customers_more()', 'execute') or has_function_privilege('anon', 'public.order_pay_kind(text)', 'execute')
     or has_function_privilege('anon', 'public.order_source_kind(text, text, text)', 'execute') or has_function_privilege('anon', 'public.cs_filters_ok(jsonb)', 'execute') then
    raise exception 'case anon runs none of them failed'; end if;
  if not has_function_privilege('authenticated', 'public.cs_customers_more()', 'execute') then raise exception 'case a member may call it failed'; end if;
end $$;

do $$ begin raise notice 'rls_customers_element: ok'; end $$;
rollback;
