-- 0459 · SF-035 · v1 · 3c62fdc94e49 · 31 ديسمبر 2026
-- السيستم يعرف أوردر الموقع الجديد: كمية السطر من الشاشة، والأعمدة اللي الشاشات بتقراها، والمنصة `system`.
-- بريف SF-035 §4. القاعدة صفر: أوردر ووكومرس مابيتغيّرش فيه ولا سلوك.

-- كمية سطر في أوردر المتجر: `qty_set` و`total_set`، وإجمالي الأوردر، والمخزون و`taken` بالفرق، وتنبيه للمبتكر
create or replace function public.shop_line_qty(p_item bigint, p_qty int) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_line record;
  v_old int;
  v_new numeric;
  v_old_total numeric;
  v_diff int;
  v_owner text;
  v_ids bigint[];
  v_left int;
  v_taken jsonb;
  v_idx int;
begin
  if p_qty is null or p_qty < 1 or p_qty > 50 then
    raise exception 'shop: a quantity between 1 and 50' using errcode = '22023';
  end if;
  select i.id, i.order_id, i.product_id, i.qty, i.qty_set, i.total, i.unit_price, i.discount, i.removed
    into v_line from public.order_items i where i.id = p_item for update;
  if v_line.id is null or v_line.removed then
    raise exception 'shop: no such line' using errcode = '22023';
  end if;
  v_old := coalesce(v_line.qty_set, v_line.qty);
  v_old_total := coalesce((select total_set from public.order_items where id = p_item), v_line.total);
  v_new := coalesce(v_line.unit_price, v_line.total) * p_qty - coalesce(v_line.discount, 0);
  v_diff := p_qty - v_old;
  update public.order_items set qty_set = p_qty, total_set = v_new, updated_at = now() where id = p_item;
  update public.orders set total = greatest(total + (v_new - v_old_total), 0), updated_at = now()
   where id = v_line.order_id;
  if v_diff <> 0 then
    select 'p:' || least(pr.id, coalesce((pr.translation_ids->>'ar')::bigint, pr.id),
                         coalesce((pr.translation_ids->>'en')::bigint, pr.id)) into v_owner
      from public.products pr where pr.id = v_line.product_id;
    select coalesce(array_agg(pr.id order by pr.id), '{}') into v_ids
      from public.products pr
     where pr.id = substring(v_owner from 3)::bigint
        or (pr.translation_ids->>'ar')::bigint = substring(v_owner from 3)::bigint
        or (pr.translation_ids->>'en')::bigint = substring(v_owner from 3)::bigint;
    perform 1 from public.products pr where pr.id = any (v_ids) order by pr.id for update;
    select min(coalesce(pr.stock_quantity, 0)) into v_left from public.products pr
     where pr.id = any (v_ids) and coalesce(pr.manage_stock, false);
    if v_left is not null and v_diff > 0 and v_left < v_diff then
      raise exception 'shop: not enough stock for the new quantity' using errcode = '23514';
    end if;
    update public.products set stock_quantity = greatest(coalesce(stock_quantity, 0) - v_diff, 0),
           stock_status = case when coalesce(stock_quantity, 0) - v_diff <= 0 then 'outofstock' else stock_status end,
           updated_at = now()
     where id = any (v_ids) and coalesce(manage_stock, false);
    select taken into v_taken from public.shop_orders where order_id = v_line.order_id for update;
    if v_taken is not null then
      select t.ord - 1 into v_idx from jsonb_array_elements(v_taken) with ordinality as t(elem, ord)
       where t.elem->>'item' = v_owner limit 1;
      if v_idx is not null then
        v_taken := jsonb_set(v_taken, array[v_idx::text],
          (v_taken->v_idx) || jsonb_build_object('qty', coalesce((v_taken->v_idx->>'qty')::int, 0) + v_diff));
        update public.shop_orders set taken = v_taken where order_id = v_line.order_id;
      end if;
    end if;
  end if;
  perform public.shop_alert('store', 'نصيب المبتكر في IB-' || v_line.order_id || ' محتاج مراجعة',
    'كمية السطر ' || p_item || ' بقت ' || p_qty || '، والنصيب لازم يتظبط', 'orders', v_line.order_id::text);
  return jsonb_build_object('item', p_item, 'qty', p_qty, 'total', v_new, 'diff', v_diff);
end;
$$;

comment on function public.shop_line_qty(bigint, int) is
  'كمية سطر في أوردر المتجر: الكمية والإجمالي والمخزون وtaken بالفرق، وتنبيه إن نصيب المبتكر محتاج مراجعة.';

revoke execute on function public.shop_line_qty(bigint, int) from public, anon, authenticated;
grant execute on function public.shop_line_qty(bigint, int) to service_role;

-- شيل سطر من أوردر المتجر: السطر بيتشال، والإجمالي بينقص بتمنه بعد الخصم، والمخزون بيرجع،
-- ونصيب السطر في الدفتر بيبقى صفر، والفرعي اللي فضل فاضي بيتلغي.
create or replace function public.shop_lines_off(p_order bigint, p_items bigint[]) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_origin text;
  v_line record;
  v_total numeric;
  v_sum numeric := 0;
  v_subs bigint[] := '{}';
  v_day date := (now() at time zone 'Africa/Cairo')::date;
  v_book bigint;
  v_out jsonb := '[]'::jsonb;
  v_left int;
begin
  select o.origin into v_origin from public.orders o where o.id = p_order for update;
  if v_origin is distinct from 'store' then
    raise exception 'shop: not a store order' using errcode = '22023';
  end if;
  for v_line in
    select i.id, i.sub_order_id, coalesce(i.total_set, i.total) as total, coalesce(i.qty_set, i.qty) as qty,
           i.product_id
      from public.order_items i
     where i.order_id = p_order and i.id = any (coalesce(p_items, '{}'::bigint[])) and not i.removed
     for update
  loop
    update public.order_items set removed = true, dropped_at = now(), updated_at = now() where id = v_line.id;
    v_sum := v_sum + coalesce(v_line.total, 0);
    if v_line.sub_order_id is not null and not (v_line.sub_order_id = any (v_subs)) then
      v_subs := v_subs || v_line.sub_order_id;
    end if;
    v_out := v_out || jsonb_build_object('item', v_line.id, 'total', v_line.total, 'qty', v_line.qty);
  end loop;
  if v_out = '[]'::jsonb then return jsonb_build_object('removed', v_out); end if;
  update public.orders set total = greatest(total - v_sum, 0), updated_at = now() where id = p_order;
  update public.sub_orders s set total = greatest(coalesce(s.total, 0) - coalesce((
           select sum(coalesce(i.total_set, i.total)) from public.order_items i
            where i.sub_order_id = s.id and i.id = any (coalesce(p_items, '{}'::bigint[]))), 0), 0)
   where s.id = any (v_subs);
  perform public.shop_stock_back(p_order, p_items, true);
  select coalesce((select max(s.shop_no) from public.sub_orders s where s.order_id = p_order), p_order)
    into v_book;
  for v_line in select elem from jsonb_array_elements(v_out) elem loop
    begin
      perform public.mk_refund(v_book, nextval('public.shop_line_no'), v_day,
        jsonb_build_array(jsonb_build_object('part', v_line.elem->>'item', 'amount', (v_line.elem->>'total')::numeric)));
    exception when others then
      perform public.shop_alert('store', 'نصيب أوردر IB-' || p_order || ' محتاج مراجعة', sqlerrm, 'orders', p_order::text);
    end;
  end loop;
  for v_line in
    select s.id, s.shop_no from public.sub_orders s
     where s.id = any (v_subs)
       and not exists (select 1 from public.order_items i where i.sub_order_id = s.id and not i.removed)
  loop
    update public.sub_orders set woo_status = 'cancelled', alone = true where id = v_line.id;
    perform public.mk_status(v_line.shop_no, 'cancelled', v_day);
  end loop;
  return jsonb_build_object('removed', v_out, 'total', (select total from public.orders where id = p_order));
end;
$$;

comment on function public.shop_lines_off(bigint, bigint[]) is
  'شيل سطور من أوردر متجر: removed وdropped_at، والإجماليات بتنقص، والمخزون يرجع، ونصيب السطر صفر في الدفتر.';

revoke execute on function public.shop_lines_off(bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.shop_lines_off(bigint, bigint[]) to service_role;

-- maker_collect_due: أوردر المتجر مالوش داعي عند Dokan
create or replace function public.maker_collect_due(p_limit integer default 5)
returns table (move_id bigint, vendor_id uuid, woo_vendor_id bigint, order_id bigint, amount numeric, sub_id bigint, placed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.vendor_id, v.woo_vendor_id, m.order_id, m.amount,
         coalesce((select s.woo_order_id from public.sub_orders s
                    where s.order_id = m.order_id and s.vendor_id = m.vendor_id
                    order by s.woo_order_id desc limit 1), o.id),
         o.placed_at
    from public.acc_vendor_moves m
    join public.orders o on o.id = m.order_id
    join public.vendors v on v.id = m.vendor_id
   where m.kind = 'تحصيل المبتكر' and m.voided_at is null and m.settled_by is null and m.direction = 'withdraw'
     and o.status = 'مكتمل' and o.deleted_at is null and v.woo_vendor_id is not null and o.origin = 'woo'
   order by m.id
   limit greatest(1, least(coalesce(p_limit, 5), 20))
$$;
revoke execute on function public.maker_collect_due(integer) from public, anon;
grant execute on function public.maker_collect_due(integer) to authenticated, service_role;

-- المنصة `system`: يوم النقل. البيع بمبتكرين زي `woo`، ومفيش Dokan
create or replace function public.store_cfg() returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (select coalesce((select data from public.settings where section = 'store'), '{}'::jsonb) as d),
  p as (select case when d ->> 'platform' in ('woo', 'shopify', 'easyorders', 'system')
                    then d ->> 'platform' else 'woo' end as platform, d from r),
  k as (select platform, d, platform = 'woo' and coalesce(d ->> 'dokan', 'true') <> 'false' as dokan from p)
  select jsonb_build_object(
    'platform', platform,
    'dokan', dokan,
    'mode', case when platform = 'system'
                 then case when coalesce(d ->> 'mode', '') = 'single' then 'single' else 'marketplace' end
                 when dokan and coalesce(d ->> 'mode', '') <> 'single' then 'marketplace' else 'single' end,
    'margin', case when jsonb_typeof(d -> 'margin') = 'number' and (d ->> 'margin')::numeric between 0 and 500
                   then round((d ->> 'margin')::numeric, 2) else 30 end)
  from k
$$;

revoke execute on function public.store_cfg() from public, anon;
grant execute on function public.store_cfg() to authenticated, service_role;

-- الأعمدة الجديدة اللي الشاشات بتقراها: العضو بيقرا، والكتابة زي ما هي
grant select (origin) on public.orders to authenticated;
grant select (answers, variation_id) on public.order_items to authenticated;
grant select (shop_no) on public.sub_orders to authenticated;

-- orders_v من آخر تعريف (0329) + origin في الآخر: الشاشة تعرف أوردر المتجر من أوردر ووكومرس
create or replace view public.orders_v with (security_invoker = true) as
 SELECT o.id, o.number, o.customer_name, coalesce(ph.phone, o.customer_phone_masked) AS customer_phone, o.customer_city, o.customer_address,
    o.payment_method, o.payment_title, o.status, o.woo_status, o.confirm, o.confirm_at, o.confirm_note, o.deposit, o.total, o.currency,
    o.note, o.customer_note, o.placed_at, o.woo_updated_at, o.cancel, o.ret, o.synced_at, o.created_at, o.updated_at, o.customer_state,
    o.bosta_tracking, o.bosta_state, o.bosta_delivery, o.bosta_cod, o.bosta_cod_error, o.bosta_district, o.archived_at, o.came_back,
    o.bosta_rate, o.bosta_rate_state, o.bosta_rate_trend, o.bosta_rate_at, o.sold_on, o.origin
   FROM public.orders o
   LEFT JOIN public.order_phones ph ON ph.order_id = o.id
  WHERE o.deleted_at IS NULL;

-- orders_screen من آخر تعريف (0329): السطور بقت فيها answers وvariation_id، والفرعي فيه shop_no
create or replace function public.orders_screen(p_from timestamptz default null, p_old boolean default false, p_ids bigint[] default null)
returns json
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with ord as materialized (
    select x.* from (
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at, v.sold_on
         from public.orders_v v
        where p_ids is null and v.placed_at >= p_from
        order by v.placed_at desc, v.id desc
        limit 5000)
      union all
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at, v.sold_on
         from public.orders_v v
        where p_ids is null and coalesce(p_old, false) and v.placed_at < p_from and v.archived_at is not null
        order by v.placed_at desc, v.id desc
        limit 5000)
      union all
      (select v.id, v.customer_name, v.customer_phone, v.customer_state, v.customer_city, v.customer_address, v.payment_method,
              v.payment_title, v.status, v.woo_status, v.confirm, v.confirm_at, v.deposit, v.total, v.note, v.customer_note, v.placed_at,
              v.cancel, v.ret, v.bosta_tracking, v.bosta_state, v.bosta_delivery, v.bosta_cod, v.bosta_cod_error, v.bosta_district,
              v.archived_at, v.came_back, v.bosta_rate, v.bosta_rate_state, v.bosta_rate_trend, v.bosta_rate_at, v.sold_on
         from public.orders_v v
        where p_ids is not null and v.id = any (p_ids)
        limit 500)
    ) x
  ), it as materialized (
    select i.id, i.order_id, i.sub_order_id, i.product_id, i.sku, i.name, i.qty, i.total, i.vendor_id, i.status, i.expected_at, i.comment,
           i.ready_at, i.waybill, i.pulled, i.ret, i.store, i.removed, i.commission_rate, i.commission_fee, i.special, i.special_total,
           i.note_files, i.answers, i.variation_id
      from public.order_items i
     where i.order_id in (select o.id from ord o)
  ), su as (
    select s.id, s.order_id, s.vendor_id, s.woo_order_id, s.woo_status, s.shop_no
      from public.sub_orders s
     where s.order_id in (select o.id from ord o)
  ), cu as (
    select r.id, r.status_custom
      from public.orders r
     where r.id in (select o.id from ord o) and r.status_custom is not null
  ), pr as (
    select p.sku, p.image_url, p.permalink, p.lang
      from public.products p
     where p.sku in (select distinct i.sku from it i where not i.removed and i.sku is not null)
  ), ld as (
    select l.product_id, l.days
      from public.product_lead_days l
     where l.product_id in (select distinct i.product_id from it i where i.product_id is not null)
  ), sh as (
    select s.order_id, round(sum(coalesce(s.amount, 0))::numeric, 2) as amount
      from public.order_shipments s
     where s.payer = 'customer' and s.order_id in (select o.id from ord o)
     group by s.order_id
  )
  select json_build_object(
    'orders',   coalesce((select json_agg(o order by o.placed_at desc, o.id desc) from ord o), '[]'::json),
    'items',    coalesce((select json_agg(i order by i.id) from it i), '[]'::json),
    'subs',     coalesce((select json_agg(s order by s.id) from su s), '[]'::json),
    'customs',  coalesce((select json_agg(c order by c.id) from cu c), '[]'::json),
    'products', coalesce((select json_agg(p) from pr p), '[]'::json),
    'leads',    coalesce((select json_agg(l) from ld l), '[]'::json),
    'ships',    coalesce((select json_agg(h order by h.order_id) from sh h), '[]'::json),
    'vendors',  coalesce((select json_agg(json_build_object('id', v.id, 'name', v.name, 'lead_days', v.lead_days) order by v.id)
                            from public.vendors v
                           where p_ids is null
                              or v.id in (select i.vendor_id from it i where i.vendor_id is not null
                                          union select s.vendor_id from su s where s.vendor_id is not null)), '[]'::json),
    'statuses', case when p_ids is null then coalesce((select json_agg(json_build_object('system_status', m.system_status,
                                                        'woo_status', m.woo_status,
                                                        'direction', m.direction, 'sort', m.sort, 'base', m.base) order by m.sort)
                                                        from public.status_map m), '[]'::json) end,
    'states',   case when p_ids is null then coalesce((select json_agg(json_build_object('code', w.code, 'name', w.name) order by w.code)
                                                        from public.woo_states w), '[]'::json) end,
    'archived', case when p_ids is null then (select count(*) from public.orders_v a where a.archived_at is not null) end
  );
$$;

-- ---------------------------------------------------------------- حجز المخزن: طابور المتجر

-- الـ trigger بيكتب `hub_next` أول ما الأوردر يتعمل ('pull') أو يتلغي ('release')، وده بينادي woo-sync فورًا
create or replace function public.shop_hub_poke() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_secret text;
begin
  if new.hub_next is null or new.hub_next = old.hub_next then return null; end if;
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return null; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sync_secret';
  if v_secret is null or v_secret = '' then return null; end if;
  perform net.http_post(
    url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Sync-Secret', v_secret),
    body := '{"action":"store_hub"}'::jsonb,
    timeout_milliseconds := 60000);
  return null;
exception when others then return null; -- نداء ما اتعملش عمره ما يبقى غلطة في الكتابة اللي سبّبته
end;
$$;

comment on function public.shop_hub_poke() is
  'لما `shop_orders.hub_next` تتكتب، woo-sync بيتنادى على طول عشان ينفّذ السحب أو الإرجاع من المخزن.';

revoke execute on function public.shop_hub_poke() from public, anon, authenticated;

drop trigger if exists shop_hub_poke on public.shop_orders;
create trigger shop_hub_poke
  after update of hub_next on public.shop_orders
  for each row execute function public.shop_hub_poke();

-- مهمة المخزون الموجودة: نفس الجدولة، ونداءين — stock_push بشرطه القديم، وstore_hub لو فيه أوردر مستني
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') or not exists (select 1 from pg_extension where extname = 'pg_net')
     or not exists (select 1 from pg_namespace where nspname = 'vault') then
    raise notice '0459: pg_cron / pg_net / Vault not here — the stock cron keeps its old shape';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'woo-sync-stock') then perform cron.unschedule('woo-sync-stock'); end if;
  perform cron.schedule('woo-sync-stock', '*/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"stock_push"}'::jsonb,
      timeout_milliseconds := 120000)
    where exists (select 1 from public.product_stock_due() d
                   where d.push_error is null or d.tried_at is null or d.tried_at < now() - interval '1 hour')
  $cron$);
  perform cron.schedule('woo-sync-hub', '*/5 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"store_hub"}'::jsonb,
      timeout_milliseconds := 120000)
    where exists (select 1 from public.shop_orders s where s.hub_next is not null)
  $cron$);
end $$;
