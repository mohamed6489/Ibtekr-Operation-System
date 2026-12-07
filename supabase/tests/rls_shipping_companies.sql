-- Tests for 0237 (the shipping plan task 2 — Safwat 7 Dec): Bosta is a built-in company (api, «حساب بوسطة»); the admin adds a
-- company by hand (manual, its id from the server), edits it, orders the list, and deletes one that never shipped — Bosta and a
-- company with a shipment are never deleted; a member who sees orders reads the rows and writes none (the RPCs and the table);
-- a member with neither orders nor accounts reads nothing; bad input is refused. Depends on 0001 … 0237. One transaction, rolled
-- back; NOTICE 'rls_shipping_companies: ok' only if every case passed. Live-safe: made-up members, names far from real ones.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000237a01', 'ship-admin.dev@ibtekr.local', '0100237a01'),
  ('00000000-0000-4000-8000-000000237a02', 'ship-ops.dev@ibtekr.local', '0100237a02'),
  ('00000000-0000-4000-8000-000000237a03', 'ship-none.dev@ibtekr.local', '0100237a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000237a01', 'أدمن شحن', 'ship-admin.dev@ibtekr.local', '0100237a01', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000237a02', 'عمليات شحن', 'ship-ops.dev@ibtekr.local', '0100237a02', 'ops', 'active', '{"orders.view":"F","orders.status":"F"}'),
  ('00000000-0000-4000-8000-000000237a03', 'من غير أوردرات', 'ship-none.dev@ibtekr.local', '0100237a03', 'viewer', 'active', '{"orders.view":"N","accounts.view":"N"}');

do $$
declare r record;
begin
  select * into r from public.shipping_companies where id = 'bosta';
  if r is null or r.kind <> 'api' or not r.builtin or r.account <> 'حساب بوسطة' or r.track_url !~ '\{tracking\}' then raise exception 'case Bosta built in failed: %', row_to_json(r); end if;
end $$;

-- the admin
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000237a01","role":"authenticated","aal":"aal2"}';
do $$
declare v text; r record;
begin
  v := public.shipping_company_save('{"name":"أوبر تجربة 237","track_url":"https://example.com/t/{tracking}","account":"أوبريشن"}');
  select * into r from public.shipping_companies where id = v;
  if r is null or r.kind <> 'manual' or r.builtin or not r.active or r.account <> 'أوبريشن' then raise exception 'case add failed: %', row_to_json(r); end if;
  -- edit: switched off, the account changes; the kind stays manual whatever the input says
  perform public.shipping_company_save(jsonb_build_object('id', v, 'name', 'أوبر تجربة 237', 'account', 'حساب البنك', 'active', false, 'kind', 'api'));
  select * into r from public.shipping_companies where id = v;
  if r.active or r.account <> 'حساب البنك' or r.kind <> 'manual' then raise exception 'case edit failed: %', row_to_json(r); end if;
  -- Bosta edits keep its kind; Bosta is never deleted
  perform public.shipping_company_save('{"id":"bosta","name":"بوسطة","account":"حساب بوسطة","track_url":"https://bosta.co/tracking-shipments?shipment-number={tracking}"}');
  if (select kind from public.shipping_companies where id = 'bosta') <> 'api' then raise exception 'case Bosta keeps api failed'; end if;
  begin perform public.shipping_company_delete('bosta'); raise exception 'case Bosta deleted failed'; exception when invalid_parameter_value then null; end;
  -- bad input
  begin perform public.shipping_company_save('{"name":"x"}'); raise exception 'case short name failed'; exception when invalid_parameter_value then null; end;
  begin perform public.shipping_company_save('{"name":"شركة <b>","account":"حساب البنك"}'); raise exception 'case markup name failed'; exception when invalid_parameter_value then null; end;
  begin perform public.shipping_company_save('{"name":"شركة لينك","track_url":"http://example.com/{tracking}"}'); raise exception 'case http link failed'; exception when invalid_parameter_value then null; end;
  begin perform public.shipping_company_save('{"name":"شركة حساب","account":"حساب تاني"}'); raise exception 'case unknown account failed'; exception when invalid_parameter_value then null; end;
  begin perform public.shipping_company_save('{"name":"شركة لوجو","logo":"data:image/svg+xml;base64,PHN2Zz4="}'); raise exception 'case svg logo failed'; exception when invalid_parameter_value then null; end;
  begin perform public.shipping_company_save('{"name":"بوسطة"}'); raise exception 'case taken name failed'; exception when unique_violation then null; end;
  -- order
  perform public.shipping_company_order(array[v, 'bosta']);
  if (select sort from public.shipping_companies where id = v) <> 0 or (select sort from public.shipping_companies where id = 'bosta') <> 1 then raise exception 'case order failed'; end if;
  -- delete one that never shipped
  perform public.shipping_company_delete(v);
  if exists (select 1 from public.shipping_companies where id = v) then raise exception 'case delete failed'; end if;
  perform public.shipping_company_save('{"name":"مندوب تجربة 237","account":"حساب البنك"}');
end $$;
reset role;

-- a company with a shipment is never deleted
do $$
declare v text := (select id from public.shipping_companies where name = 'مندوب تجربة 237');
begin
  insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at)
  values (923701, '923701', 'عميل شحنة يدوي', '01000237001', 'قيد الشحن', 'processing', 'cod', 400, 0, now());
  insert into public.order_tracking (order_id, company, stage) values (923701, v, 'waiting');
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000237a01","role":"authenticated","aal":"aal2"}';
do $$
begin
  begin perform public.shipping_company_delete((select id from public.shipping_companies where name = 'مندوب تجربة 237')); raise exception 'case in use deleted failed';
  exception when foreign_key_violation then null; end;
end $$;

-- a member who sees orders: reads, never writes
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000237a02","role":"authenticated"}';
do $$
begin
  if (select count(*) from public.shipping_companies where id = 'bosta') <> 1 then raise exception 'case orders.view reads failed'; end if;
  begin perform public.shipping_company_save('{"name":"شركة عضو","account":"حساب البنك"}'); raise exception 'case member save failed'; exception when insufficient_privilege then null; end;
  begin perform public.shipping_company_order(array['bosta']); raise exception 'case member order failed'; exception when insufficient_privilege then null; end;
  begin update public.shipping_companies set active = false where id = 'bosta'; raise exception 'case member update failed'; exception when insufficient_privilege then null; end;
  begin insert into public.shipping_companies (id, name) values ('zz', 'شركة مباشرة'); raise exception 'case member insert failed'; exception when insufficient_privilege then null; end;
end $$;

-- a member with neither orders nor accounts: nothing
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000237a03","role":"authenticated"}';
do $$
begin
  if exists (select 1 from public.shipping_companies) then raise exception 'case no perm reads nothing failed'; end if;
end $$;
reset role;

do $$ begin raise notice 'rls_shipping_companies: ok'; end $$;
rollback;
