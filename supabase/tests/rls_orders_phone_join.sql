-- Tests for 0304_orders_phone_join (usage plan decision 29, 24 Dec): orders_v reads the phone by joins — the masked one on the order
-- (customer_phone_masked, kept by a trigger) and the full one in order_phones (kept by a trigger, readable with orders.view and
-- sensitive.customer_phone = F only) — instead of order_customer_phone(id) on every row, and who reads what is the same:
--   * the view has no per-row phone function any more, and joins order_phones;
--   * the triggers keep both on every insert and phone change (a direct write of the masked one is overwritten), and an order's
--     full phone goes with it;
--   * for every member the phones the view gives = order_customer_phone's (the old rule), order for order: the admin and
--     sensitive.customer_phone F the full phone, any other level the masked one, orders.view N no row;
--   * order_phones is the F reader's only; the members read the masked column, never the raw one, and write neither table.
-- Depends on 0001 … 0304. One transaction, rolled back; NOTICE 'rls_orders_phone_join: ok' only if every case passed. Live-safe:
-- made-up members and orders.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000304a01', 'phj-adm.dev@ibtekr.local', '0100304a01'),
  ('00000000-0000-4000-8000-000000304a02', 'phj-f.dev@ibtekr.local', '0100304a02'),
  ('00000000-0000-4000-8000-000000304a03', 'phj-m.dev@ibtekr.local', '0100304a03'),
  ('00000000-0000-4000-8000-000000304a04', 'phj-n.dev@ibtekr.local', '0100304a04');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000304a01', 'أدمن التليفونات', 'phj-adm.dev@ibtekr.local', '01099304001', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000304a02', 'تليفون كامل', 'phj-f.dev@ibtekr.local', '01099304002', 'ops', 'active', '{"orders.view":"F","sensitive.customer_phone":"F"}'),
  ('00000000-0000-4000-8000-000000304a03', 'تليفون مخفي', 'phj-m.dev@ibtekr.local', '01099304003', 'ops', 'active', '{"orders.view":"F","sensitive.customer_phone":"N"}'),
  ('00000000-0000-4000-8000-000000304a04', 'من غير أوردرات', 'phj-n.dev@ibtekr.local', '01099304004', 'ops', 'active', '{"orders.view":"N"}');
insert into public.orders (id, number, customer_name, customer_phone, status, placed_at) values
  (930401, '930401', 'عميل أول', '01100007039', 'قيد الانتظار', now() - interval '2 hours'),
  (930402, '930402', 'عميل تاني', '01011112222', 'قيد الانتظار', now() - interval '1 hour'),
  (930403, '930403', 'عميل من غير رقم', null, 'قيد الانتظار', now());

-- the view: no per-row phone function, the full phones joined
do $$
declare d text := pg_get_viewdef('public.orders_v'::regclass, true);
begin
  if d ~ 'order_customer_phone' then raise exception 'case the view calls no per-row phone function failed: %', d; end if;
  if d !~ 'order_phones' then raise exception 'case the view joins order_phones failed: %', d; end if;
  if (select c.reloptions::text from pg_class c where c.oid = 'public.orders_v'::regclass) !~ 'security_invoker=true'
    then raise exception 'case the view stays security_invoker failed'; end if;
end $$;

-- the triggers: both kept on insert, on a phone change, and against a direct write; the full phone goes with its order
do $$
begin
  if (select phone from public.order_phones where order_id = 930401) is distinct from '01100007039' then raise exception 'case an order''s full phone is copied on insert failed'; end if;
  if (select customer_phone_masked from public.orders where id = 930401) is distinct from public.mask_phone('01100007039') then raise exception 'case an order''s masked phone is set on insert failed'; end if;
  if not exists (select 1 from public.order_phones where order_id = 930403 and phone is null) then raise exception 'case an order with no phone has its row too failed'; end if;
  update public.orders set customer_phone = '01222223333' where id = 930402;
  if (select phone from public.order_phones where order_id = 930402) is distinct from '01222223333' then raise exception 'case a phone change moves the full phone failed'; end if;
  if (select customer_phone_masked from public.orders where id = 930402) is distinct from public.mask_phone('01222223333') then raise exception 'case a phone change moves the masked phone failed'; end if;
  update public.orders set customer_phone_masked = 'x' where id = 930401;
  if (select customer_phone_masked from public.orders where id = 930401) is distinct from public.mask_phone('01100007039') then raise exception 'case a direct write of the masked phone is overwritten failed'; end if;
  update public.orders set note = 'ملاحظة' where id = 930401;
  if (select customer_phone_masked from public.orders where id = 930401) is distinct from public.mask_phone('01100007039') then raise exception 'case another write leaves the masked phone failed'; end if;
  insert into public.orders (id, number, customer_name, customer_phone, status, placed_at) values (930409, '930409', 'يتمسح', '01033334444', 'قيد الانتظار', now());
  if not exists (select 1 from public.order_phones where order_id = 930409) then raise exception 'case the setup: a fresh order''s phone failed'; end if;
  delete from public.orders where id = 930409;
  if exists (select 1 from public.order_phones where order_id = 930409) then raise exception 'case an order''s full phone goes with it failed'; end if;
end $$;

-- what each member reads through the view, and the old rule's answer for the same member
create function pg_temp.seen() returns text[] language sql as $$
  select coalesce(array_agg(id::text || '=' || coalesce(customer_phone, '-') order by id), '{}') from public.orders_v where id between 930401 and 930403 $$;
create function pg_temp.old_rule() returns text[] language sql as $$
  select coalesce(array_agg(id::text || '=' || coalesce(public.order_customer_phone(id), '-') order by id), '{}') from public.orders_v where id between 930401 and 930403 $$;
grant execute on function pg_temp.seen(), pg_temp.old_rule() to authenticated;

set local role authenticated;

-- the admin: the full phones
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000304a01","role":"authenticated"}', true);
do $$ begin
  if pg_temp.seen() <> array['930401=01100007039', '930402=01222223333', '930403=-'] then raise exception 'case the admin reads the full phones failed: %', pg_temp.seen(); end if;
  if pg_temp.seen() <> pg_temp.old_rule() then raise exception 'case the admin: the same as the old rule failed'; end if;
end $$;

-- sensitive.customer_phone F: the full phones, and order_phones
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000304a02","role":"authenticated"}', true);
do $$ begin
  if public.has_perm('sensitive.customer_phone') <> 'F' then raise exception 'case the setup: sensitive.customer_phone F failed'; end if;
  if pg_temp.seen() <> array['930401=01100007039', '930402=01222223333', '930403=-'] then raise exception 'case F reads the full phones failed: %', pg_temp.seen(); end if;
  if pg_temp.seen() <> pg_temp.old_rule() then raise exception 'case F: the same as the old rule failed'; end if;
  if (select count(*) from public.order_phones where order_id between 930401 and 930403) <> 3 then raise exception 'case F reads order_phones failed'; end if;
  begin
    insert into public.order_phones (order_id, phone) values (930403, '01000000000');
    raise exception 'case F writes no full phone failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- any other level: the masked phones — never the full ones, the raw column closed
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000304a03","role":"authenticated"}', true);
do $$ declare x text;
begin
  if public.has_perm('sensitive.customer_phone') = 'F' then raise exception 'case the setup: not F failed'; end if;
  if pg_temp.seen() <> array['930401=' || public.mask_phone('01100007039'), '930402=' || public.mask_phone('01222223333'), '930403=-']
    then raise exception 'case another level reads the masked phones failed: %', pg_temp.seen(); end if;
  if pg_temp.seen() <> pg_temp.old_rule() then raise exception 'case another level: the same as the old rule failed'; end if;
  if exists (select 1 from public.order_phones) then raise exception 'case another level reads no full phone failed'; end if;
  if (select count(*) from public.orders_v where customer_phone = '01100007039') <> 0 then raise exception 'case a filter on the full phone finds nothing failed'; end if;
  if (select customer_phone_masked from public.orders where id = 930401) is distinct from public.mask_phone('01100007039') then raise exception 'case the masked column is readable failed'; end if;
  begin
    select customer_phone into x from public.orders where id = 930401;
    raise exception 'case the raw phone stays closed failed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.orders set customer_phone_masked = 'x' where id = 930401;
    raise exception 'case the masked column is not writable failed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- orders.view N: no row
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000304a04","role":"authenticated"}', true);
do $$ begin
  if public.has_perm('orders.view') <> 'N' then raise exception 'case the setup: orders.view N failed'; end if;
  if pg_temp.seen() <> '{}' then raise exception 'case orders.view N reads no order failed: %', pg_temp.seen(); end if;
  if exists (select 1 from public.order_phones) then raise exception 'case orders.view N reads no full phone failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_orders_phone_join: ok'; end $$;

rollback;
