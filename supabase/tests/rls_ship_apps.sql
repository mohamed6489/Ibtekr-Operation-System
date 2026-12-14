-- Tests for 0253 (the shipping plan decision 22 — Safwat 14 Dec): «شحن مع…» has أوبر · إن درايف · مندوب ابتكر seeded as manual companies,
-- and «تطبيق آخر» (p_app) uses the manual company with that name (any case) or adds it — orders.status = F only, a name taken by
-- Bosta or by an off company is refused, the old 3-argument call still works. One transaction, rolled back; NOTICE
-- 'rls_ship_apps: ok' only if every case passed. Live-safe: made-up members, orders far from the site's and made-up app names.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000253a01', 'app-ops.dev@ibtekr.local', '0100253a01'),
  ('00000000-0000-4000-8000-000000253a02', 'app-view.dev@ibtekr.local', '0100253a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000253a01', 'عمليات تطبيقات', 'app-ops.dev@ibtekr.local', '0100253a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F"}'),
  ('00000000-0000-4000-8000-000000253a02', 'مشاهد تطبيقات', 'app-view.dev@ibtekr.local', '0100253a02', 'viewer', 'active', '{"orders.view":"F","orders.status":"N"}');
insert into public.shipping_companies (id, name, kind, account, active) values ('t253off', 'تطبيق موقوف 253', 'manual', 'حساب البنك', false);
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (925301, '925301', 'عميل أوبر', '01000253001', 'جاري التنفيذ', 'processing', 'cod', 900, 0, now()),
  (925302, '925302', 'عميل تطبيق', '01000253002', 'جاري التنفيذ', 'processing', 'cod', 500, 0, now()),
  (925303, '925303', 'عميل تاني', '01000253003', 'جاري التنفيذ', 'processing', 'cod', 300, 0, now());

do $$ begin
  if (select count(*) from public.shipping_companies where id in ('uber', 'indrive', 'own_courier') and kind = 'manual' and active and not builtin) <> 3 then
    raise exception 'case the three seeded companies failed'; end if;
  if (select name from public.shipping_companies where id = 'own_courier') <> 'مندوب ابتكر' then raise exception 'case our courier''s name failed'; end if;
end $$;

set local role authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000253a02","role":"authenticated"}';
do $$ begin
  begin perform public.tracking_manual_open(array[925301]::bigint[], null, null, 'Bolt 253'); raise exception 'case viewer adds an app failed';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000253a01","role":"authenticated"}';
do $$
declare j jsonb; v_id text;
begin
  -- the seeded Uber, the old 3-argument way
  j := public.tracking_manual_open(array[925301]::bigint[], 'uber', 'مع سواق أوبر');
  if j->'opened' <> '[925301]'::jsonb or j->>'company' <> 'uber' or (j->>'added')::boolean then raise exception 'case uber failed: %', j; end if;
  -- «تطبيق آخر»: a new app is added once
  j := public.tracking_manual_open(array[925302]::bigint[], null, null, '  Bolt   253 ');
  if not (j->>'added')::boolean or j->'opened' <> '[925302]'::jsonb then raise exception 'case a new app failed: %', j; end if;
  v_id := j->>'company';
  if (select name || '|' || kind || '|' || account || '|' || active::text from public.shipping_companies where id = v_id) <> 'Bolt 253|manual|حساب البنك|true' then
    raise exception 'case the added row failed'; end if;
  if (select company from public.order_tracking where order_id = 925302) <> v_id then raise exception 'case the shipment''s company failed'; end if;
  -- the same name in another case reuses it
  j := public.tracking_manual_open(array[925303]::bigint[], null, null, 'bolt 253');
  if (j->>'added')::boolean or j->>'company' <> v_id then raise exception 'case the same app reused failed: %', j; end if;
  if (select count(*) from public.shipping_companies where lower(name) = 'bolt 253') <> 1 then raise exception 'case one row failed'; end if;
  -- refused: Bosta's name, an off company's name, a bad name
  begin perform public.tracking_manual_open(array[925301]::bigint[], null, null, 'بوسطة'); raise exception 'case Bosta''s name failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_manual_open(array[925301]::bigint[], null, null, 'تطبيق موقوف 253'); raise exception 'case an off company''s name failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_manual_open(array[925301]::bigint[], null, null, 'x'); raise exception 'case a short name failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_manual_open(array[925301]::bigint[], null, null, '<b>ok</b>'); raise exception 'case a name with < > failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.tracking_manual_open(array[925301]::bigint[], null, null, null); raise exception 'case no company no app failed';
  exception when invalid_parameter_value then null; end;
end $$;

reset role;
do $$ begin
  if (select count(*) from public.activity_log where action = 'settings.ship.add' and entity_id in (select id from public.shipping_companies where lower(name) = 'bolt 253')) <> 1 then
    raise exception 'case the add is logged once failed'; end if;
end $$;

do $$ begin raise notice 'rls_ship_apps: ok'; end $$;
rollback;
