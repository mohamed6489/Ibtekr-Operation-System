-- Tests for 0246_maker_exec (Safwat 13 Dec — docs/superpowers/plans/2026-12-13-maker-exec.md): a maker's work in hand (his «قيد التنفيذ»
-- products: the orders they are in and their pieces — live orders only), his own limits written by vendor_exec_limits_set only (the
-- admin or vendors.edit = F), maker_exec / maker_exec_events read by vendors.view and written by the server only, settings_public's
-- `exec`, the wipe map. One transaction, rolled back; NOTICE 'rls_maker_exec: ok' only if every case passed. Live-safe: made-up members,
-- a made-up maker and orders (99_246_…).

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000246a01', 'mx-edit.dev@ibtekr.local', '0100246a01'),
  ('00000000-0000-4000-8000-000000246a02', 'mx-view.dev@ibtekr.local', '0100246a02'),
  ('00000000-0000-4000-8000-000000246a03', 'mx-none.dev@ibtekr.local', '0100246a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000246a01', 'متابعة حدود التنفيذ', 'mx-edit.dev@ibtekr.local', '0100246a01', 'vendors_followup', 'active', '{"vendors.view":"F","vendors.edit":"F"}'),
  ('00000000-0000-4000-8000-000000246a02', 'مشاهد حدود التنفيذ', 'mx-view.dev@ibtekr.local', '0100246a02', 'viewer', 'active', '{"vendors.view":"F","vendors.edit":"N"}'),
  ('00000000-0000-4000-8000-000000246a03', 'من غير المبتكرين', 'mx-none.dev@ibtekr.local', '0100246a03', 'viewer', 'active', '{"vendors.view":"N"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-0000002460a1', 'مبتكر حدود 0246');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, total, placed_at) values
  (99246001, '99246001', 'عميل أ', '01000246001', 'جاري التنفيذ', 'processing', 500, '2026-11-01T09:00:00Z'),
  (99246002, '99246002', 'عميل ب', '01000246002', 'جاري التنفيذ', 'processing', 500, '2026-11-02T09:00:00Z'),
  (99246003, '99246003', 'عميل قديم', '01000246003', 'جاري التنفيذ', 'processing', 500, '2026-01-02T09:00:00Z'); -- before LIVE_FROM
insert into public.order_items (id, order_id, name, qty, total, vendor_id, status) values
  (99246101, 99246001, 'منتج 1', 2, 100, '00000000-0000-4000-8000-0000002460a1', 'قيد التنفيذ'),
  (99246102, 99246001, 'منتج 2', 3, 100, '00000000-0000-4000-8000-0000002460a1', 'قيد التنفيذ'),
  (99246103, 99246002, 'منتج 3', 1, 100, '00000000-0000-4000-8000-0000002460a1', 'قيد التنفيذ'),
  (99246104, 99246002, 'منتج مؤكد', 4, 100, '00000000-0000-4000-8000-0000002460a1', 'مؤكد'),        -- not in hand yet
  (99246105, 99246003, 'منتج قديم', 9, 100, '00000000-0000-4000-8000-0000002460a1', 'قيد التنفيذ'); -- an imported old order
insert into public.order_items (id, order_id, name, qty, total, vendor_id, status, removed) values
  (99246106, 99246002, 'منتج اتشال', 5, 100, '00000000-0000-4000-8000-0000002460a1', 'قيد التنفيذ', true);

-- the server
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$ declare r record; begin
  select * into r from public.maker_exec_counts('00000000-0000-4000-8000-0000002460a1');
  if r.orders <> 2 or r.pieces <> 6 then raise exception 'case the work in hand: 2 orders, 6 pieces (got % / %) failed', r.orders, r.pieces; end if;
  insert into public.maker_exec (vendor_id, paused_at, product_ids, orders, pieces) values ('00000000-0000-4000-8000-0000002460a1', now(), '{11,12}', 2, 6);
  insert into public.maker_exec_events (vendor_id, kind, orders, pieces, o_max, p_max, products) values ('00000000-0000-4000-8000-0000002460a1', 'paused', 2, 6, 2, 8, 2);
  begin
    insert into public.maker_exec_events (vendor_id, kind) values ('00000000-0000-4000-8000-0000002460a1', 'other');
    raise exception 'case an unknown event kind: expected a refusal';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- the makers' follow-up (vendors.edit = F): his limits, reads the state, never writes it
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000246a01","role":"authenticated"}';
do $$ declare n int; begin
  perform public.vendor_exec_limits_set('00000000-0000-4000-8000-0000002460a1', 5, 10);
  if (select exec_orders_max || '/' || exec_pieces_max from public.vendors where id = '00000000-0000-4000-8000-0000002460a1') <> '5/10' then raise exception 'case the limits saved failed'; end if;
  perform public.vendor_exec_limits_set('00000000-0000-4000-8000-0000002460a1', null, 12);
  if (select exec_orders_max from public.vendors where id = '00000000-0000-4000-8000-0000002460a1') is not null then raise exception 'case null = back to the default failed'; end if;
  begin
    perform public.vendor_exec_limits_set('00000000-0000-4000-8000-0000002460a1', 0, 8);
    raise exception 'case a limit of 0: expected a refusal';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.vendor_exec_limits_set('00000000-0000-4000-8000-0000002460a1', 8, 1000);
    raise exception 'case a limit over 999: expected a refusal';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.vendors set exec_orders_max = 3 where id = '00000000-0000-4000-8000-0000002460a1';
    raise exception 'case a direct write of the limit: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.maker_exec where vendor_id = '00000000-0000-4000-8000-0000002460a1';
  if n <> 1 then raise exception 'case the state read by vendors.view failed'; end if;
  select count(*) into n from public.maker_exec_events where vendor_id = '00000000-0000-4000-8000-0000002460a1';
  if n <> 1 then raise exception 'case the events read by vendors.view failed'; end if;
  begin
    update public.maker_exec set paused_at = null where vendor_id = '00000000-0000-4000-8000-0000002460a1';
    raise exception 'case a member writes the state: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.maker_exec_events (vendor_id, kind) values ('00000000-0000-4000-8000-0000002460a1', 'near');
    raise exception 'case a member writes an event: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.maker_exec_counts('00000000-0000-4000-8000-0000002460a1')) <> 1 then raise exception 'case the counts for vendors.view failed'; end if;
  if (select count(*) from public.activity_log where action = 'vendor.exec' and entity_id = '00000000-0000-4000-8000-0000002460a1') <> 2 then raise exception 'case vendor.exec logged twice failed'; end if;
end $$;

-- vendors.edit = N: no limits
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000246a02","role":"authenticated"}';
do $$ begin
  begin
    perform public.vendor_exec_limits_set('00000000-0000-4000-8000-0000002460a1', 5, 5);
    raise exception 'case vendors.edit = N sets the limits: expected a refusal';
  exception when insufficient_privilege then null;
  end;
end $$;

-- vendors.view = N: no counts, no state
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000246a03","role":"authenticated"}';
do $$ begin
  begin
    perform * from public.maker_exec_counts(null);
    raise exception 'case vendors.view = N reads the counts: expected a refusal';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from public.maker_exec) <> 0 then raise exception 'case vendors.view = N reads the state failed'; end if;
end $$;
reset role;

-- settings_public: the switch and the numbers only
insert into public.settings (section, data) values ('makers', '{"exec":{"on":true,"orders":8,"pieces":8,"warn":2,"back":2,"x":"<b>"}}')
  on conflict (section) do update set data = public.settings.data || excluded.data;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000246a02","role":"authenticated"}';
do $$ declare e jsonb := public.settings_public() -> 'makers' -> 'exec'; begin
  if e is null or (e ->> 'on')::boolean is not true or (e ->> 'orders')::int <> 8 or (e ->> 'back')::int <> 2 or e ? 'x' then
    raise exception 'case settings_public exec (on, numbers, nothing else) failed (%)', e;
  end if;
end $$;
reset role;

do $$ begin
  if (select count(*) from public.data_wipe_map() where section = 'vendors' and tbl in ('maker_exec', 'maker_exec_events')) <> 2 then raise exception 'case data_wipe_map has the two tables failed'; end if;
  if exists (select 1 from public.notif_sections) and (select count(*) from public.notif_rules where element = 'makers' and type = 'exec') <> 4 then
    raise exception 'case the four rules «حدود التنفيذ» failed';
  end if;
  raise notice 'rls_maker_exec: ok';
end $$;

rollback;
