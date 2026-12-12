-- The shipping plan task 5 (Safwat 7 Dec, decision 12 — docs/superpowers/plans/2026-12-07-shipping-tracking.md; his answers 12 Dec:
-- «إيداع بالصافي بس» and «من النهارده وجاي»): a Bosta shipment that is delivered = its net in «حساب بوسطة» — Bosta's own collection
-- (`cod`) minus Bosta's own fees for that shipment (`shipmentFees`, both read by woo-sync from GET deliveries/business/{id} — the shape
-- was read with bosta_probe first). One account move (a deposit of the net; a withdraw when the fees are more than the collection — a
-- prepaid order), no expense row; a returned / lost / cancelled shipment is never counted; recorded once a shipment (the same row in
-- order_tracking_money as a manual one, task 4); only shipments delivered from 12 Dec 2026 (Cairo) on. A correction is by hand from the
-- accounts page like any move. Server only (service_role); nothing about the customer is read or written.

-- the day the Bosta money starts (Safwat: «من النهارده وجاي») — the shipments delivered before it are left alone
create or replace function public.tracking_bosta_money_from() returns timestamptz
language sql immutable set search_path = public as $$ select timestamptz '2026-12-12 00:00:00 Africa/Cairo' $$;
revoke execute on function public.tracking_bosta_money_from() from public, anon;
grant execute on function public.tracking_bosta_money_from() to authenticated, service_role;

-- the delivered Bosta shipments whose money is not recorded yet (the oldest first) — what woo-sync reads from Bosta next
create or replace function public.tracking_bosta_due(p_limit integer) returns table (order_id bigint, delivery_id text)
language sql stable security definer set search_path = public as $$
  select t.order_id, t.delivery_id from public.order_tracking t
   where t.company = 'bosta' and t.stage = 'delivered' and t.delivery_id is not null
     and t.finished_at >= public.tracking_bosta_money_from()
     and not exists (select 1 from public.order_tracking_money m where m.order_id = t.order_id and m.started_at = t.started_at)
   order by t.finished_at asc
   limit greatest(1, least(coalesce(p_limit, 10), 50))
$$;
revoke execute on function public.tracking_bosta_due(integer) from public, anon, authenticated;
grant execute on function public.tracking_bosta_due(integer) to service_role;

-- record one delivered Bosta shipment's net (Bosta's numbers): { recorded, move, net } or { skipped: <why> }
create or replace function public.tracking_bosta_money(p_order bigint, p_cod numeric, p_fees numeric) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_t public.order_tracking%rowtype; v_cod numeric := round(coalesce(p_cod, -1), 2); v_fees numeric := round(coalesce(p_fees, -1), 2);
  v_net numeric; v_move bigint; v_id bigint; v_day date;
begin
  if v_cod < 0 or v_cod > 1000000000 then raise exception 'invalid: cod' using errcode = '22023'; end if;
  if v_fees < 0 or v_fees > 1000000 then raise exception 'invalid: fees' using errcode = '22023'; end if;
  select * into v_t from public.order_tracking where order_id = p_order for update;
  if not found then return jsonb_build_object('skipped', 'missing'); end if;
  if v_t.company is distinct from 'bosta' then return jsonb_build_object('skipped', 'carrier'); end if;
  if v_t.stage is distinct from 'delivered' then return jsonb_build_object('skipped', 'stage'); end if;
  if v_t.finished_at is null or v_t.finished_at < public.tracking_bosta_money_from() then return jsonb_build_object('skipped', 'before'); end if;
  if exists (select 1 from public.order_tracking_money where order_id = p_order and started_at = v_t.started_at) then
    return jsonb_build_object('skipped', 'recorded');
  end if;
  v_net := v_cod - v_fees;
  v_day := (v_t.finished_at at time zone 'Africa/Cairo')::date;
  if v_net <> 0 then
    insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
    values ('حساب بوسطة', v_day, case when v_net > 0 then 'deposit' else 'withdraw' end, abs(v_net),
      'صافي شحنة أوردر IB-' || p_order::text || ' — تحصيل ' || v_cod::text || ' − مصاريف بوسطة ' || v_fees::text, 'other', 'بوسطة', null, true)
    returning id into v_move;
  end if;
  insert into public.order_tracking_money (order_id, started_at, company, collected, cost, bearer, account, move_id, expense_id, created_by)
  values (p_order, v_t.started_at, 'bosta', v_cod, v_fees, 'ibtekr', 'حساب بوسطة', v_move, null, null)
  returning id into v_id;
  insert into public.activity_log (action, entity, entity_id, new_value)
  values ('order.tracking.money', 'order', p_order::text, jsonb_build_object('source', 'bosta', 'move', v_move));
  return jsonb_build_object('recorded', v_id, 'move', v_move, 'net', v_net);
end $$;
revoke execute on function public.tracking_bosta_money(bigint, numeric, numeric) from public, anon, authenticated;
grant execute on function public.tracking_bosta_money(bigint, numeric, numeric) to service_role;

-- the 30-minute pull also runs while a delivered shipment still waits for its money (0236's cron ran only while a row was open)
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') or not exists (select 1 from pg_extension where extname = 'pg_net') then return; end if;
  if exists (select 1 from cron.job where jobname = 'woo-sync-bosta-track') then perform cron.unschedule('woo-sync-bosta-track'); end if;
  perform cron.schedule('woo-sync-bosta-track', '7,37 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"bosta_track"}'::jsonb,
      timeout_milliseconds := 120000
    )
    where exists (select 1 from public.order_tracking t where t.company = 'bosta' and t.finished_at is null)
       or exists (select 1 from public.tracking_bosta_due(1))
  $cron$);
end $$;
