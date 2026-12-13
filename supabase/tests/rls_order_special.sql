-- Tests for 0245_order_special (Safwat 12 Dec — docs/superpowers/plans/2026-12-12-special-requests.md): «طلبات خاصة» on an order line
-- (size, colour, price, pictures) and pictures on the maker's note — written by the two functions only, by a member who may change the
-- line (orders.view + orders.status = F), never on an archived order; a picture must be a file of that line; the price is the line's
-- value in the sales by status. Depends on 0001 … 0245. One transaction, rolled back; NOTICE 'rls_order_special: ok' only if every
-- case passed. Live-safe: made-up orders (99_245_…) in 2005, made-up members.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000245a01', 'sp-ops.dev@ibtekr.local', '0100245a01'),
  ('00000000-0000-4000-8000-000000245a02', 'sp-view.dev@ibtekr.local', '0100245a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000245a01', 'عمليات الطلب الخاص', 'sp-ops.dev@ibtekr.local', '0100245a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F","accounts.view":"F","sensitive.commission":"F"}'),
  ('00000000-0000-4000-8000-000000245a02', 'مشاهد الطلب الخاص', 'sp-view.dev@ibtekr.local', '0100245a02', 'viewer', 'active', '{"orders.view":"F","orders.status":"N"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000002450a1', 'مبتكر طلب خاص 0245');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at, woo_updated_at) values
  (99245001, '99245001', 'عميل خاص', '01000245001', 'مكتمل', 'completed', 1000, '2005-04-01T09:00:00Z', '2005-04-05T09:00:00Z'),
  (99245002, '99245002', 'عميل أرشيف', '01000245002', 'مكتمل', 'completed', 500, '2005-04-02T09:00:00Z', '2005-04-06T09:00:00Z');
insert into public.order_items (id, order_id, name, qty, total, vendor_id, commission_rate, commission_fee, status) values
  (99245101, 99245001, 'منتج خاص', 1, 1000, '00000000-0000-4000-8000-0000002450a1', 20, 0, 'قيد التنفيذ'),
  (99245102, 99245002, 'منتج أرشيف', 1, 500, '00000000-0000-4000-8000-0000002450a1', 20, 0, 'قيد التنفيذ');
update public.orders set archived_at = now() where id = 99245002;
-- the files the member uploaded (the bucket's rows, when Storage is there)
do $$ begin
  if to_regclass('storage.objects') is not null then
    insert into storage.objects (bucket_id, name) values ('order-files', '99245001/99245101/a.jpg'), ('order-files', '99245001/99245101/b.png');
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000245a01","role":"authenticated"}';
do $$ declare r record; v jsonb; begin
  -- a special request: size, colour, a new price, one picture
  v := public.order_item_special_set(99245101, '{"size":"200×300","color":"Beige","price":"1250","files":["99245001/99245101/a.jpg"]}');
  if v ->> 'size' <> '200×300' or v ->> 'color' <> 'Beige' or (v ->> 'price')::numeric <> 1250 or jsonb_array_length(v -> 'files') <> 1 then
    raise exception 'case the special request saved failed (%)', v;
  end if;
  if (select special_total from public.order_items where id = 99245101) <> 1250 then raise exception 'case special_total = the price failed'; end if;
  -- the sales by status read the price
  select * into r from public.accounts_sales('2005-04-01', '2005-04-30') where is_total and grp = 'completed';
  if r.sales <> 1750 then raise exception 'case the sales read the special price — 1250 + the other order 500 (got %) failed', r.sales; end if;
  if (select ((e ->> 'sales')::numeric)::int from jsonb_array_elements(public.accounts_sales_orders('2005-04-01', '2005-04-30', 'completed')) e where e ->> 'number' = '99245001') <> 1250 then
    raise exception 'case the orders list reads the special price failed';
  end if;
  -- a picture that is not a file of this line is refused
  begin
    perform public.order_item_special_set(99245101, '{"files":["99245002/99245102/a.jpg"]}');
    raise exception 'case a file of another line: expected a refusal';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.order_item_special_set(99245101, '{"size":"<b>"}');
    raise exception 'case a size with <>: expected a refusal';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.order_item_special_set(99245101, '{"price":"-5"}');
    raise exception 'case a negative price: expected a refusal';
  exception when invalid_parameter_value then null;
  end;
  -- the note's pictures
  if cardinality(public.order_item_note_files_set(99245101, '["99245001/99245101/b.png","99245001/99245101/b.png"]')) <> 1 then
    raise exception 'case the note pictures (no repeat) failed';
  end if;
  -- an archived order: nothing changes
  begin
    perform public.order_item_special_set(99245102, '{"size":"S"}');
    raise exception 'case an archived order: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  -- all empty = no special request: the line's own value again
  v := public.order_item_special_set(99245101, '{}');
  if v <> 'null'::jsonb or (select special is not null or special_total is not null from public.order_items where id = 99245101) then
    raise exception 'case clearing the special request failed';
  end if;
  -- a member does not write the columns directly
  begin
    update public.order_items set special_total = 1 where id = 99245101;
    raise exception 'case a direct write of special_total: expected a refusal';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- a member without orders.status = F cannot
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000245a02","role":"authenticated"}';
do $$ begin
  begin
    perform public.order_item_special_set(99245101, '{"size":"S"}');
    raise exception 'case a viewer writes a special request: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.order_item_note_files_set(99245101, '[]');
    raise exception 'case a viewer sets the note pictures: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  -- but reads them
  perform special, special_total, note_files from public.order_items where id = 99245101;
end $$;
reset role;

do $$ begin raise notice 'rls_order_special: ok'; end $$;
rollback;
