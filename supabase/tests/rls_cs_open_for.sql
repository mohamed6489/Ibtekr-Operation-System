-- Tests for 0261 (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-chat-popup.md decision 2): the chat popup opens the order's
-- customer / the maker on WhatsApp from the system.
--   * cs_conv_open_for is cs.reply = F's with cs.view ≠ N and the page's own right (orders.view / vendors.view);
--   * the order's customer (made by the order — 0034): a new thread on a customers' number with his phone, his; again = the same thread;
--     his thread there already is the one opened (a «محادثاتي» member never opens a colleague's);
--   * the maker: his thread on a makers' number; the number's own thread (no maker yet) takes him;
--   * a bad kind / ref, an unknown order, an order with no phone are refused.
-- Depends on 0001 … 0261. One transaction, rolled back; NOTICE 'rls_cs_open_for: ok' only if every case passed. Live-safe: made-up
-- members, orders, makers and conversations (nothing is sent).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000261a01', 'cof-cs.dev@ibtekr.local', '0100261a01'),
  ('00000000-0000-4000-8000-000000261a02', 'cof-mine.dev@ibtekr.local', '0100261a02'),
  ('00000000-0000-4000-8000-000000261a03', 'cof-view.dev@ibtekr.local', '0100261a03'),
  ('00000000-0000-4000-8000-000000261a04', 'cof-noord.dev@ibtekr.local', '0100261a04');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000261a01', 'خدمة عملاء البوب أب', 'cof-cs.dev@ibtekr.local', '01099261001', 'cs', 'active', '{"orders.view":"F","vendors.view":"F"}'),
  ('00000000-0000-4000-8000-000000261a02', 'محادثاتي بس', 'cof-mine.dev@ibtekr.local', '01099261002', 'cs', 'active', '{"cs.view":"P","orders.view":"F"}'),
  ('00000000-0000-4000-8000-000000261a03', 'من غير رد', 'cof-view.dev@ibtekr.local', '01099261003', 'cs', 'active', '{"cs.reply":"N","orders.view":"F"}'),
  ('00000000-0000-4000-8000-000000261a04', 'من غير أوردرات', 'cof-noord.dev@ibtekr.local', '01099261004', 'cs', 'active', '{"orders.view":"N","vendors.view":"N"}');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (926101, '926101', 'عميل البوب أب', '01099261101', 'جاري التنفيذ', 'processing', 'cod', 500, 0, now()),
  (926102, '926102', 'عميل تاني', '01099261102', 'جاري التنفيذ', 'processing', 'cod', 500, 0, now()),
  (926103, '926103', 'من غير رقم', null, 'جاري التنفيذ', 'processing', 'cod', 500, 0, now());
insert into public.vendors (id, woo_vendor_id, name, status, raw, phone) values
  ('00000000-0000-4000-8000-000000261b01', 9926101, 'مبتكر البوب أب تجربة', 'active', '{}', '01099261201'),
  ('00000000-0000-4000-8000-000000261b02', 9926102, 'مبتكر الرقم تجربة', 'active', '{}', '01099261202');
-- a colleague's thread of the second customer, and the number's own thread of the second maker (nobody's yet)
insert into public.cs_conversations (id, seg, platform, channel, customer_id, external_id, status, assignee)
  select '00000000-0000-4000-8000-000000261d01', 'customers', 'whatsapp', ch.id, c.id, '01099261102', 'مستنية ردنا', '00000000-0000-4000-8000-000000261a01'
    from public.cs_customers c, (select id from public.cs_channels where id ~ '^wa[1-9][0-9]?$' and audience = 'customers'
      order by (status = 'connected') desc, (id = 'wa1') desc, id limit 1) ch where c.phone = '01099261102';
insert into public.cs_conversations (id, seg, platform, channel, external_id, status)
  select '00000000-0000-4000-8000-000000261d02', 'vendors', 'whatsapp', ch.id, '01099261202', 'مستنية ردنا'
    from (select id from public.cs_channels where id ~ '^wa[1-9][0-9]?$' and audience = 'vendors'
      order by (status = 'connected') desc, (id = 'wa2') desc, id limit 1) ch;

-- the customer the first order made (0034), read here — a member does not read cs_customers.phone
select set_config('test.c1', (select id::text from public.cs_customers where phone = '01099261101'), true);

-- ---- no cs.reply: nothing opens
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000261a03","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_conv_open_for('order', '926101'); raise exception 'case no cs.reply opens nothing failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- no orders.view / vendors.view: not from a page he cannot see
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000261a04","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_conv_open_for('order', '926101'); raise exception 'case no orders.view failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_conv_open_for('vendor', '00000000-0000-4000-8000-000000261b01'); raise exception 'case no vendors.view failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- customer service
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000261a01","role":"authenticated"}', true);
do $$
declare a uuid; b uuid; r record;
begin
  -- the order's customer: a new thread on a customers' number with his phone, his, assigned to the member, nothing sent
  a := public.cs_conv_open_for('order', '926101');
  select c.seg, c.platform, c.external_id, c.status, c.assignee, c.customer_id, ch.audience into r
    from public.cs_conversations c join public.cs_channels ch on ch.id = c.channel where c.id = a;
  if r.seg <> 'customers' or r.platform <> 'whatsapp' or r.audience <> 'customers' or r.external_id <> '01099261101' or r.status <> 'مستنية العميل'
     or r.assignee <> '00000000-0000-4000-8000-000000261a01'
     or r.customer_id is null or r.customer_id::text <> current_setting('test.c1') then
    raise exception 'case the order''s customer: a new thread failed (%)', r;
  end if;
  if exists (select 1 from public.cs_messages where conversation_id = a) then raise exception 'case nothing is sent failed'; end if;
  b := public.cs_conv_open_for('order', '926101');
  if b <> a then raise exception 'case again = the same thread failed'; end if;
  -- his thread there already is the one opened
  a := public.cs_conv_open_for('order', '926102');
  if a <> '00000000-0000-4000-8000-000000261d01' then raise exception 'case his thread there already failed'; end if;
  -- the maker: a new thread on a makers' number with his phone
  a := public.cs_conv_open_for('vendor', '00000000-0000-4000-8000-000000261b01');
  select c.seg, c.vendor_id, c.external_id, ch.audience into r from public.cs_conversations c join public.cs_channels ch on ch.id = c.channel where c.id = a;
  if r.seg <> 'vendors' or r.audience <> 'vendors' or r.vendor_id <> '00000000-0000-4000-8000-000000261b01' or r.external_id <> '01099261201' then
    raise exception 'case the maker: a new thread failed (%)', r;
  end if;
  -- the number's own thread takes the maker
  a := public.cs_conv_open_for('vendor', '00000000-0000-4000-8000-000000261b02');
  if a <> '00000000-0000-4000-8000-000000261d02'
     or (select vendor_id from public.cs_conversations where id = a) is distinct from '00000000-0000-4000-8000-000000261b02'::uuid then
    raise exception 'case the number''s thread takes the maker failed';
  end if;
  -- refused: a bad kind, a bad ref, an unknown order, an order with no phone
  begin perform public.cs_conv_open_for('member', '1'); raise exception 'case a bad kind failed'; exception when invalid_parameter_value then null; end;
  begin perform public.cs_conv_open_for('order', '1; drop'); raise exception 'case a bad ref failed'; exception when invalid_parameter_value then null; end;
  begin perform public.cs_conv_open_for('order', '999999999'); raise exception 'case an unknown order failed'; exception when no_data_found then null; end;
  begin perform public.cs_conv_open_for('order', '926103'); raise exception 'case an order with no phone failed'; exception when invalid_parameter_value then null; end;
end $$;
reset role;

-- ---- «محادثاتي»: a colleague's thread is not his; a new one he opens is his
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000261a02","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_conv_open_for('order', '926102'); raise exception 'case a colleague''s thread failed';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_cs_open_for: ok'; end $$;
rollback;
