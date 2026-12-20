-- Tests for 0275 (Safwat 20 Dec — IB-184405): a manual company's shipment follows its order — «قيد الشحن» / a line «تم الشحن للعميل»
-- = out, «مكتمل» = delivered (finished), «ملغي» = returning when it went out with the courier, else cancelled; Bosta's shipments never;
-- each move an event with source «order»; the collect cron scheduled. Depends on 0001 … 0275. One transaction, rolled back; NOTICE
-- 'rls_ship_order_link: ok' only if every case passed. Live-safe: made-up rows far from the site's.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000275a01', 'link-ops.dev@ibtekr.local', '0100275a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000275a01', 'عمليات ربط', 'link-ops.dev@ibtekr.local', '0100275a01', 'ops', 'active', '{"orders.view":"F","orders.status":"F","orders.edit":"F","accounts.add":"F","accounts.view":"F"}');
insert into public.vendors (id, name) values ('00000000-0000-4000-8000-000000275b01', 'مبتكر ربط 275'), ('00000000-0000-4000-8000-000000275b02', 'مبتكر تاني 275');
insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at) values
  (927501, '927501', 'عميل مكتمل', '01000275001', 'جاهز للشحن', 'processing', 'cod', 1000, 0, now()),
  (927502, '927502', 'عميل ملغي قبل', '01000275002', 'جاري التنفيذ', 'processing', 'cod', 900, 0, now()),
  (927503, '927503', 'عميل ملغي بعد', '01000275003', 'جاري التنفيذ', 'processing', 'cod', 800, 0, now()),
  (927504, '927504', 'عميل بوسطة', '01000275004', 'جاري التنفيذ', 'processing', 'cod', 700, 0, now()),
  (927505, '927505', 'عميل جماعي', '01000275005', 'جاري التنفيذ', 'processing', 'cod', 1500, 0, now());
insert into public.order_items (id, order_id, name, qty, total, vendor_id, status) values
  (92750101, 927501, 'كنبة', 1, 1000, '00000000-0000-4000-8000-000000275b01', 'جاهز للشحن من المبتكر للعميل'),
  (92750201, 927502, 'ترابيزة', 1, 900, '00000000-0000-4000-8000-000000275b01', 'مؤكد'),
  (92750301, 927503, 'لمبة', 1, 800, '00000000-0000-4000-8000-000000275b01', 'مؤكد'),
  (92750401, 927504, 'مراية', 1, 700, '00000000-0000-4000-8000-000000275b01', 'مؤكد'),
  (92750501, 927505, 'كرسي', 1, 1000, '00000000-0000-4000-8000-000000275b01', 'مؤكد'),
  (92750502, 927505, 'مخدة', 1, 500, '00000000-0000-4000-8000-000000275b02', 'مؤكد');
insert into public.order_tracking (order_id, company, stage, started_at) values (927504, 'bosta', 'waiting', now());

do $$ begin
  if public.tracking_stage_by_order('waiting', 'قيد الشحن') <> 'out' or public.tracking_stage_by_order('transit', 'قيد الشحن') is not null
     or public.tracking_stage_by_order('out', 'مكتمل') <> 'delivered' or public.tracking_stage_by_order('delivered', 'مكتمل') is not null
     or public.tracking_stage_by_order('out', 'ملغي') <> 'returning' or public.tracking_stage_by_order('waiting', 'ملغي') <> 'cancelled'
     or public.tracking_stage_by_order('waiting', null, 'تم الشحن للعميل') <> 'out' or public.tracking_stage_by_order('waiting', 'جاهز للشحن') is not null then
    raise exception 'case the mapping failed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000275a01","role":"authenticated"}';
do $$
declare t record; n int;
begin
  -- IB-184405's flow: «مندوب المبتكر» opened at «جاهز للشحن» → waiting
  perform public.tracking_maker_open(927501, '00000000-0000-4000-8000-000000275b01', 'maker', 1000);
  if (select stage from public.order_tracking where order_id = 927501) <> 'waiting' then raise exception 'case opened waiting failed'; end if;
  -- the order «قيد الشحن» → out, an event from the order
  update public.orders set status = 'قيد الشحن' where id = 927501;
  select * into t from public.order_tracking where order_id = 927501;
  if t.stage <> 'out' or t.finished_at is not null then raise exception 'case shipping → out failed: %', t.stage; end if;
  if not exists (select 1 from public.order_tracking_events where order_id = 927501 and stage = 'out' and source = 'order') then raise exception 'case out event failed'; end if;
  -- the line «تم الشحن للعميل» after: no second move (already out)
  update public.order_items set status = 'تم الشحن للعميل' where id = 92750101;
  select count(*) into n from public.order_tracking_events where order_id = 927501 and source = 'order';
  if n <> 1 then raise exception 'case line after out moved again (%)', n; end if;
  -- «مكتمل» → delivered and finished
  update public.orders set status = 'مكتمل' where id = 927501;
  select * into t from public.order_tracking where order_id = 927501;
  if t.stage <> 'delivered' or t.finished_at is null then raise exception 'case complete → delivered failed: %', t.stage; end if;

  -- cancelled before the courier took it → cancelled, finished
  perform public.tracking_maker_open(927502, '00000000-0000-4000-8000-000000275b01', 'paid', 0);
  update public.orders set status = 'ملغي' where id = 927502;
  select * into t from public.order_tracking where order_id = 927502;
  if t.stage <> 'cancelled' or t.finished_at is null then raise exception 'case cancel before failed: %', t.stage; end if;

  -- a line shipped to the customer first → out; then cancelled → returning, still open
  perform public.tracking_maker_open(927503, '00000000-0000-4000-8000-000000275b01', 'paid', 0);
  update public.order_items set status = 'تم الشحن للعميل' where id = 92750301;
  if (select stage from public.order_tracking where order_id = 927503) <> 'out' then raise exception 'case line → out failed'; end if;
  update public.orders set status = 'ملغي' where id = 927503;
  select * into t from public.order_tracking where order_id = 927503;
  if t.stage <> 'returning' or t.finished_at is not null then raise exception 'case cancel after failed: %', t.stage; end if;

  -- Bosta's shipment: never moved by the order
  update public.orders set status = 'قيد الشحن' where id = 927504;
  if (select stage from public.order_tracking where order_id = 927504) <> 'waiting' then raise exception 'case bosta untouched failed'; end if;

  -- a group order: the big maker's part moves with his line, the other maker's part stays
  perform public.tracking_maker_open(927505, '00000000-0000-4000-8000-000000275b01', 'paid', 0);
  perform public.tracking_maker_open(927505, '00000000-0000-4000-8000-000000275b02', 'paid', 0);
  update public.order_items set status = 'تم الشحن للعميل' where id = 92750501;
  if (select stage from public.order_tracking where order_id = 927505 and vendor_id = '00000000-0000-4000-8000-000000275b01') <> 'out'
     or (select stage from public.order_tracking where order_id = 927505 and vendor_id = '00000000-0000-4000-8000-000000275b02') <> 'waiting' then
    raise exception 'case group part failed'; end if;

  -- a member cannot call the follower or take the collection lease directly
  begin perform public.tracking_follow_order(927505, 'مكتمل', null, null); raise exception 'case member calls follower failed';
  exception when insufficient_privilege then null; end;
  begin perform public.maker_collect_claim(180); raise exception 'case member claims failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ declare n int; v jsonb; begin
  -- the collection lease: the first claim takes it, a second one in the window does not; an old one is taken again
  v := public.maker_collect_claim(180);
  if v is null or v->>'running_at' is null then raise exception 'case claim failed'; end if;
  if public.maker_collect_claim(180) is not null then raise exception 'case second claim failed'; end if;
  update public.sync_state set value = jsonb_set(value, '{running_at}', to_jsonb('2020-01-01T00:00:00.000Z'::text)) where key = 'maker_collect';
  if public.maker_collect_claim(180) is null then raise exception 'case stale claim failed'; end if;
  if to_regclass('cron.job') is not null and to_regnamespace('net') is not null and to_regclass('vault.decrypted_secrets') is not null then
    execute 'select count(*) from cron.job where jobname = ''woo-sync-collect''' into n;
    if n <> 1 then raise exception 'case the collect cron failed'; end if;
  end if;
  raise notice 'rls_ship_order_link: ok';
end $$;

rollback;
