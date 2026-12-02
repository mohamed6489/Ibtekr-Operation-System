-- Tests for 0207 (Safwat 2 Dec — «تحصيل بوسطة ماتحدثش» on old orders Bosta delivered): a shipment Bosta finished is never marked due
-- when the deposit / total / payment method changes; an open one still is; bosta_state_done() reads Bosta's words in any letter case.
-- Depends on 0001 … 0207. One transaction, rolled back; NOTICE 'rls_bosta_done: ok' only if every case passed.

begin;

insert into public.orders (id, number, customer_name, customer_phone, status, woo_status, payment_method, total, deposit, placed_at, bosta_delivery, bosta_cod) values
  (920701, '920701', 'عميل اتسلّم', '01000207001', 'مكتمل', 'completed', 'cod', 1200, 0, now(), 'dlv920701', 1200),
  (920702, '920702', 'عميل لسه بيتشحن', '01000207002', 'جاري التنفيذ', 'processing', 'cod', 900, 0, now(), 'dlv920702', 900);
-- on insert the delivery and its state come from the site's order (the plugin's meta — 0144 orders_bosta_set); set after, as the sync does
update public.orders set bosta_delivery = 'dlv920701', bosta_cod = 1200, bosta_state = 'Delivered' where id = 920701;
update public.orders set bosta_delivery = 'dlv920702', bosta_cod = 900, bosta_state = 'Pickup requested' where id = 920702;

do $$ begin
  if not public.bosta_state_done('Delivered') or not public.bosta_state_done(' RETURNED TO BUSINESS ') or not public.bosta_state_done('lost') then
    raise exception 'case the finished words failed'; end if;
  if public.bosta_state_done('Pickup requested') or public.bosta_state_done('Out for delivery') or public.bosta_state_done(null) then
    raise exception 'case an open shipment is not finished failed'; end if;
  -- a deposit on both: the delivered one is left, the open one is due
  update public.orders set deposit = 300 where id in (920701, 920702);
  if (select bosta_cod_due from public.orders where id = 920701) then raise exception 'case a delivered shipment is never due failed'; end if;
  if not (select bosta_cod_due from public.orders where id = 920702) then raise exception 'case an open shipment is due failed'; end if;
  raise notice 'rls_bosta_done: ok';
end $$;

rollback;
