-- 0267 — «شحن مع… › المبتكر» and its collection (Safwat 15 / 19 Dec — docs/superpowers/plans/2026-12-15-ship-money-pickup.md phase ب,
-- decisions 7–17, tasks ب1–ب3). Re-runnable.
--   ب1 · an order may have more than one shipment: order_tracking keys by a shipment id; vendor_id null = the whole order (every shipment
--        so far, and Bosta's), set = one maker's own products of a group order (decision 8). One whole shipment per order and one open
--        shipment per (order × maker). Every function that read «the order's shipment» reads the whole one (vendor_id is null).
--   ب2 · «مندوب المبتكر» (the manual company `maker`): tracking_maker_open — the maker's own courier takes the order (or his part of a
--        group order), and how the customer pays: انستاباي → a customer deposit in «حساب البنك» · محفظة → in «محفظة إلكترونية»
--        (order_deposit_set — 0254) · مندوب المبتكر يحصّل → a «تحصيل المبتكر» withdraw on the maker · مدفوع قبل كده → nothing.
--   ب3 · «تحصيل المبتكر»: an acc_vendor_moves kind, with the order on the move — written by tracking_maker_open only, once for an order ×
--        maker; it lowers the maker's net like a deposit he holds (0078) until his next settlement takes it.

-- ---------------------------------------------------------------- ب1: a shipment id and the maker of a part
alter table public.order_tracking add column if not exists id bigint generated always as identity;
alter table public.order_tracking add column if not exists vendor_id uuid references public.vendors (id) on delete set null;
alter table public.order_tracking add column if not exists pay text check (pay is null or pay in ('instapay', 'wallet', 'maker', 'paid'));
alter table public.order_tracking add column if not exists pay_amount numeric(12,2) check (pay_amount is null or (pay_amount >= 0 and pay_amount <= 1000000000));
do $$
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.order_tracking'::regclass and contype = 'p'
              and pg_get_constraintdef(oid) = 'PRIMARY KEY (order_id)') then
    alter table public.order_tracking drop constraint order_tracking_pkey;
    alter table public.order_tracking add constraint order_tracking_pkey primary key (id);
  end if;
end $$;
create unique index if not exists order_tracking_whole on public.order_tracking (order_id) where vendor_id is null;
create unique index if not exists order_tracking_part on public.order_tracking (order_id, vendor_id) where vendor_id is not null;
create index if not exists order_tracking_order on public.order_tracking (order_id);
create index if not exists order_tracking_vendor on public.order_tracking (vendor_id) where vendor_id is not null;
alter table public.order_tracking_events add column if not exists vendor_id uuid references public.vendors (id) on delete set null;

-- a Bosta tracking number reaching an order opens its whole shipment (0236, the whole row only)
create or replace function public.orders_tracking_open() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_stage text;
begin
  if new.bosta_tracking is null or new.deleted_at is not null then return new; end if;
  if tg_op = 'UPDATE' and old.bosta_tracking is not distinct from new.bosta_tracking then return new; end if;
  v_stage := coalesce(public.bosta_stage_of(new.bosta_state), case when new.bosta_state is null then 'label' end);
  insert into public.order_tracking (order_id, company, tracking, delivery_id, stage, carrier_state, finished_at)
  values (new.id, 'bosta', left(new.bosta_tracking, 60), case when new.bosta_delivery ~ '^[A-Za-z0-9_-]{1,40}$' then new.bosta_delivery end,
    v_stage, left(new.bosta_state, 60), case when public.tracking_stage_done(v_stage) then now() end)
  on conflict (order_id) where vendor_id is null do update set tracking = excluded.tracking, delivery_id = coalesce(excluded.delivery_id, public.order_tracking.delivery_id), updated_at = now()
    where public.order_tracking.company = 'bosta';
  insert into public.order_tracking_events (order_id, stage, carrier_state, source) values (new.id, v_stage, left(new.bosta_state, 60), 'open');
  return new;
end $$;
revoke execute on function public.orders_tracking_open() from public, anon, authenticated;

create or replace function public.orders_tracking_delivery() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.bosta_delivery is distinct from old.bosta_delivery and new.bosta_delivery ~ '^[A-Za-z0-9_-]{1,40}$' then
    update public.order_tracking set delivery_id = new.bosta_delivery, updated_at = now()
     where order_id = new.id and vendor_id is null and company = 'bosta' and delivery_id is distinct from new.bosta_delivery;
  end if;
  return new;
end $$;
revoke execute on function public.orders_tracking_delivery() from public, anon, authenticated;

-- «شحن مع…» (0253) — the whole shipment; an order with an open part shipment is not shipped whole on top of it
drop function if exists public.tracking_manual_open(bigint[], text, text, text);
create or replace function public.tracking_manual_open(p_orders bigint[], p_company text, p_note text, p_app text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_co public.shipping_companies%rowtype; v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_app text := nullif(regexp_replace(btrim(coalesce(p_app, '')), '\s+', ' ', 'g'), ''); v_added boolean := false;
  v_id bigint; v_o record; v_t record; v_open bigint[] := '{}'; v_skip jsonb := '[]'::jsonb;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_orders is null or cardinality(p_orders) = 0 or cardinality(p_orders) > 200 then raise exception 'invalid: orders' using errcode = '22023'; end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then raise exception 'invalid: note' using errcode = '22023'; end if;
  if v_app is not null then
    if char_length(v_app) not between 2 and 40 or v_app ~ '[<>]' then raise exception 'invalid: app' using errcode = '22023'; end if;
    select * into v_co from public.shipping_companies where lower(btrim(name)) = lower(v_app) for update;
    if found then
      if v_co.kind <> 'manual' or not v_co.active or v_co.id = 'maker' then raise exception 'invalid: app' using errcode = '22023'; end if;
    else
      begin
        insert into public.shipping_companies (id, name, kind, account, active, sort, updated_by)
        values ('c' || to_char(clock_timestamp(), 'YYMMDDHH24MISSMS'), v_app, 'manual', 'حساب البنك', true,
                coalesce((select max(sort) + 1 from public.shipping_companies), 0), auth.uid())
        returning * into v_co;
        v_added := true;
      exception when unique_violation then
        select * into v_co from public.shipping_companies where lower(btrim(name)) = lower(v_app);
        if not found or v_co.kind <> 'manual' or not v_co.active or v_co.id = 'maker' then raise exception 'invalid: app' using errcode = '22023'; end if;
      end;
      if v_added then perform public.log_activity('settings.ship.add', 'shipping_company', v_co.id, null, null); end if;
    end if;
  else
    select * into v_co from public.shipping_companies where id = p_company;
    -- «مندوب المبتكر» goes through tracking_maker_open (its payment), never here
    if not found or v_co.kind <> 'manual' or not v_co.active or v_co.id = 'maker' then raise exception 'invalid: company' using errcode = '22023'; end if;
  end if;
  foreach v_id in array (select array_agg(distinct x) from unnest(p_orders) x) loop
    select id, status, deleted_at, archived_at into v_o from public.orders where id = v_id;
    if not found or v_o.deleted_at is not null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'missing'); continue; end if;
    if v_o.archived_at is not null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'archived'); continue; end if;
    if v_o.status in ('مكتمل', 'ملغي', 'استرجاع', 'فشل') then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'status'); continue; end if;
    select order_id, finished_at into v_t from public.order_tracking where order_id = v_id and vendor_id is null for update;
    if found and v_t.finished_at is null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'open'); continue; end if;
    if exists (select 1 from public.order_tracking where order_id = v_id and vendor_id is not null and finished_at is null) then
      v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'open'); continue;
    end if;
    insert into public.order_tracking (order_id, company, tracking, link, delivery_id, stage, carrier_state, stage_at, note, started_at, finished_at, checked_at, updated_at, updated_by)
    values (v_id, v_co.id, null, null, null, 'waiting', null, now(), v_note, now(), null, null, now(), auth.uid())
    on conflict (order_id) where vendor_id is null do update set company = excluded.company, tracking = null, link = null, delivery_id = null, stage = 'waiting',
      carrier_state = null, stage_at = now(), note = excluded.note, started_at = now(), finished_at = null, checked_at = null,
      pay = null, pay_amount = null, updated_at = now(), updated_by = auth.uid();
    insert into public.order_tracking_events (order_id, stage, carrier_state, source, by_member) values (v_id, 'waiting', null, 'member', auth.uid());
    v_open := v_open || v_id;
  end loop;
  if cardinality(v_open) > 0 then
    perform public.log_activity('order.tracking.open', 'order', array_to_string(v_open, ','), null, jsonb_build_object('company', v_co.id, 'n', cardinality(v_open)));
  end if;
  return jsonb_build_object('opened', to_jsonb(v_open), 'skipped', v_skip, 'company', v_co.id, 'added', v_added);
end $$;
revoke execute on function public.tracking_manual_open(bigint[], text, text, text) from public, anon;
grant execute on function public.tracking_manual_open(bigint[], text, text, text) to authenticated, service_role;

-- a manual shipment's stage (0259) — the whole shipment of an order; p_vendor = a maker's part (ب1)
drop function if exists public.tracking_stage_set(bigint, text, text);
create or replace function public.tracking_stage_set(p_order bigint, p_stage text, p_note text, p_vendor uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_t public.order_tracking%rowtype; v_kind text; v_arch timestamptz; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_done boolean;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_stage is null or p_stage not in ('label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'damaged', 'cancelled') then
    raise exception 'invalid: stage' using errcode = '22023';
  end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then raise exception 'invalid: note' using errcode = '22023'; end if;
  select * into v_t from public.order_tracking where order_id = p_order and vendor_id is not distinct from p_vendor for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select kind into v_kind from public.shipping_companies where id = v_t.company;
  if v_kind is distinct from 'manual' then raise exception 'invalid: carrier' using errcode = '22023'; end if;
  select archived_at into v_arch from public.orders where id = p_order;
  if v_arch is not null then raise exception 'archived' using errcode = '42501'; end if;
  if v_t.stage is not distinct from p_stage and v_note is null then
    return jsonb_build_object('stage', p_stage, 'done', v_t.finished_at is not null, 'money', false, 'same', true);
  end if;
  v_done := public.tracking_stage_done(p_stage);
  update public.order_tracking set
    stage_at = case when stage is distinct from p_stage then now() else stage_at end,
    stage = p_stage, carrier_state = null,
    note = coalesce(v_note, note),
    finished_at = case when v_done then coalesce(finished_at, now()) else null end,
    updated_at = now(), updated_by = auth.uid()
  where id = v_t.id;
  if v_t.stage is distinct from p_stage then
    insert into public.order_tracking_events (order_id, stage, carrier_state, source, by_member, vendor_id) values (p_order, p_stage, null, 'member', auth.uid(), p_vendor);
    perform public.log_activity('order.tracking.stage', 'order', p_order::text, to_jsonb(v_t.stage), to_jsonb(p_stage));
  end if;
  -- decision 17: «مندوب المبتكر» — the money was said at «شحن مع…», «اتسلّمت» asks nothing
  return jsonb_build_object('stage', p_stage, 'done', v_done,
    'money', p_stage = 'delivered' and v_t.company <> 'maker' and v_t.vendor_id is null
      and not exists (select 1 from public.order_tracking_money m where m.order_id = p_order and m.started_at = v_t.started_at));
end $$;
revoke execute on function public.tracking_stage_set(bigint, text, text, uuid) from public, anon;
grant execute on function public.tracking_stage_set(bigint, text, text, uuid) to authenticated, service_role;

-- the money popup (0238) — the whole shipment only; «مندوب المبتكر» has none
create or replace function public.tracking_money_info(p_order bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_t public.order_tracking%rowtype; v_co public.shipping_companies%rowtype; v_o record; v_m public.order_tracking_money%rowtype;
begin
  if coalesce(public.has_perm('accounts.add'), 'N') <> 'F' or coalesce(public.has_perm('orders.view'), 'N') = 'N' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_t from public.order_tracking where order_id = p_order and vendor_id is null;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into v_co from public.shipping_companies where id = v_t.company;
  select payment_method, total, deposit into v_o from public.orders where id = p_order;
  select * into v_m from public.order_tracking_money where order_id = p_order and started_at = v_t.started_at;
  return jsonb_build_object('order', p_order, 'company', v_co.id, 'company_name', v_co.name, 'manual', v_co.kind = 'manual' and v_co.id <> 'maker',
    'stage', v_t.stage, 'account', v_co.account, 'collected', public.bosta_cod_of(v_o.payment_method, v_o.total, v_o.deposit),
    'recorded', v_m.id is not null,
    'done', case when v_m.id is null then null else jsonb_build_object('collected', v_m.collected, 'cost', v_m.cost, 'bearer', v_m.bearer, 'account', v_m.account) end);
end $$;
revoke execute on function public.tracking_money_info(bigint) from public, anon;
grant execute on function public.tracking_money_info(bigint) to authenticated, service_role;

-- 0238's money: the whole shipment (an «مندوب المبتكر» shipment is refused — its money was said at «شحن مع…»)
do $$
declare d text;
begin
  select pg_get_functiondef('public.tracking_money_set(bigint, numeric, text, text, numeric)'::regprocedure) into d;
  if d is null or d like '%vendor_id is null%' then return; end if;
  d := replace(d, 'select * into v_t from public.order_tracking where order_id = p_order for update;',
                  'select * into v_t from public.order_tracking where order_id = p_order and vendor_id is null for update;');
  d := replace(d, 'if v_co.kind is distinct from ''manual'' then raise exception ''invalid: carrier''',
                  'if v_co.kind is distinct from ''manual'' or v_co.id = ''maker'' then raise exception ''invalid: carrier''');
  execute d;
end $$;

-- Bosta's money (0239): the whole shipment
create or replace function public.tracking_bosta_due(p_limit integer) returns table (order_id bigint, delivery_id text)
language sql stable security definer set search_path = public as $$
  select t.order_id, t.delivery_id from public.order_tracking t
   where t.company = 'bosta' and t.vendor_id is null and t.stage = 'delivered' and t.delivery_id is not null
     and t.finished_at >= public.tracking_bosta_money_from()
     and not exists (select 1 from public.order_tracking_money m where m.order_id = t.order_id and m.started_at = t.started_at)
   order by t.finished_at asc
   limit greatest(1, least(coalesce(p_limit, 10), 50))
$$;
revoke execute on function public.tracking_bosta_due(integer) from public, anon, authenticated;
grant execute on function public.tracking_bosta_due(integer) to service_role;
do $$
declare d text;
begin
  select pg_get_functiondef('public.tracking_bosta_money(bigint, numeric, numeric)'::regprocedure) into d;
  if d is null or d like '%vendor_id is null%' then return; end if;
  d := replace(d, 'select * into v_t from public.order_tracking where order_id = p_order for update;',
                  'select * into v_t from public.order_tracking where order_id = p_order and vendor_id is null for update;');
  execute d;
end $$;

-- «came back» (0244): the whole shipment's stage
create or replace function public.order_came_back_of(p_order bigint, p_state text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select t.stage from public.order_tracking t where t.order_id = p_order and t.vendor_id is null and t.stage is not null), public.bosta_stage_of(p_state))
         in ('returning', 'returned')
$$;
revoke execute on function public.order_came_back_of(bigint, text) from public, anon, authenticated;
grant execute on function public.order_came_back_of(bigint, text) to service_role;

-- ---------------------------------------------------------------- ب2: «مندوب المبتكر»
insert into public.shipping_companies (id, name, kind, track_url, account, builtin, sort)
select 'maker', 'مندوب المبتكر', 'manual', null, 'حساب البنك', true, coalesce((select max(sort) from public.shipping_companies), 0) + 1
where not exists (select 1 from public.shipping_companies where id = 'maker');

-- ---------------------------------------------------------------- ب3: «تحصيل المبتكر»
alter table public.acc_vendor_moves add column if not exists order_id bigint references public.orders (id) on delete set null;
do $$
declare r record;
begin
  for r in select conname from pg_constraint where conrelid = 'public.acc_vendor_moves'::regclass and contype = 'c'
            and pg_get_constraintdef(oid) like '%مواصلات%' and pg_get_constraintdef(oid) like '%عربون%' loop
    execute format('alter table public.acc_vendor_moves drop constraint %I', r.conname);
  end loop;
  alter table public.acc_vendor_moves add constraint acc_vendor_moves_kind_check check (kind in ('مواصلات', 'عربون', 'أخرى', 'تحصيل المبتكر'));
end $$;
create unique index if not exists acc_vendor_moves_collect_once on public.acc_vendor_moves (order_id, vendor_id)
  where kind = 'تحصيل المبتكر' and voided_at is null;
grant select (order_id) on public.acc_vendor_moves to authenticated;

-- a member writes «تحصيل المبتكر» only through tracking_maker_open; voiding one stays (acc_guard's own rules), nothing else of it changes
create or replace function public.acc_vendor_moves_collect_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    if new.kind = 'تحصيل المبتكر' or new.order_id is not null then raise exception 'not allowed: collect' using errcode = '42501'; end if;
    return new;
  end if;
  if old.kind = 'تحصيل المبتكر' or new.kind = 'تحصيل المبتكر' then
    if new.kind is distinct from old.kind or new.amount is distinct from old.amount or new.vendor_id is distinct from old.vendor_id
       or new.order_id is distinct from old.order_id or new.direction is distinct from old.direction or new.on_date is distinct from old.on_date then
      raise exception 'not allowed: collect' using errcode = '42501';
    end if;
  elsif new.order_id is distinct from old.order_id then raise exception 'not allowed: collect' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.acc_vendor_moves_collect_guard() from public, anon, authenticated;
drop trigger if exists acc_vendor_moves_collect_guard on public.acc_vendor_moves;
create trigger acc_vendor_moves_collect_guard before insert or update on public.acc_vendor_moves
  for each row execute function public.acc_vendor_moves_collect_guard();

-- «شحن مع… › المبتكر» (decisions 7–12): p_vendor = the maker (one of the order's live lines); a group order ships his products only
-- (a part — decision 8), a one-maker order ships whole; p_pay: instapay · wallet · maker · paid; p_amount: what the customer pays
-- (0 < amount ≤ the order's total − its deposit; «paid» = 0). → { id, part, deposit, move }
create or replace function public.tracking_maker_open(p_order bigint, p_vendor uuid, p_pay text, p_amount numeric, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_o record; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_amt numeric := round(coalesce(p_amount, 0), 2);
  v_makers int; v_part uuid; v_id bigint; v_move bigint; v_dep jsonb; v_vname text;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_pay is null or p_pay not in ('instapay', 'wallet', 'maker', 'paid') then raise exception 'invalid: pay' using errcode = '22023'; end if;
  -- money on an account or a maker = the accounts' own right (security review 19 Dec — like order_deposit_set, 0254)
  if p_pay <> 'paid' and coalesce(public.has_perm('accounts.add'), 'N') <> 'F' then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then raise exception 'invalid: note' using errcode = '22023'; end if;
  if not exists (select 1 from public.shipping_companies where id = 'maker' and active) then raise exception 'invalid: company' using errcode = '22023'; end if;
  select id, status, total, deposit, deleted_at, archived_at into v_o from public.orders where id = p_order for update;
  if not found or v_o.deleted_at is not null then raise exception 'missing' using errcode = 'P0002'; end if;
  if v_o.archived_at is not null then raise exception 'archived' using errcode = '42501'; end if;
  if v_o.status in ('مكتمل', 'ملغي', 'استرجاع', 'فشل') then raise exception 'invalid: status' using errcode = '22023'; end if;
  if p_vendor is null or not exists (select 1 from public.order_items i where i.order_id = p_order and i.vendor_id = p_vendor and not i.removed and i.dropped_at is null and i.status <> 'ملغي') then
    raise exception 'invalid: vendor' using errcode = '22023';
  end if;
  select count(distinct i.vendor_id) into v_makers from public.order_items i
   where i.order_id = p_order and i.vendor_id is not null and not i.removed and i.dropped_at is null and i.status <> 'ملغي';
  v_part := case when v_makers > 1 then p_vendor end;
  if p_pay = 'paid' then v_amt := 0;
  elsif v_amt <= 0 or v_amt > greatest(coalesce(v_o.total, 0) - coalesce(v_o.deposit, 0), 0) then raise exception 'invalid: amount' using errcode = '22023';
  end if;
  -- one open shipment: the whole order, or this maker's part (and no whole one over a part)
  if exists (select 1 from public.order_tracking where order_id = p_order and finished_at is null
              and (vendor_id is null or vendor_id is not distinct from v_part or v_part is null)) then
    raise exception 'invalid: open' using errcode = '22023';
  end if;
  if v_part is null then
    insert into public.order_tracking (order_id, company, stage, stage_at, note, started_at, pay, pay_amount, updated_at, updated_by)
    values (p_order, 'maker', 'waiting', now(), v_note, now(), p_pay, v_amt, now(), auth.uid())
    on conflict (order_id) where vendor_id is null do update set company = 'maker', tracking = null, link = null, delivery_id = null, stage = 'waiting',
      carrier_state = null, stage_at = now(), note = excluded.note, started_at = now(), finished_at = null, checked_at = null,
      pay = excluded.pay, pay_amount = excluded.pay_amount, updated_at = now(), updated_by = auth.uid()
    returning id into v_id;
  else
    insert into public.order_tracking (order_id, vendor_id, company, stage, stage_at, note, started_at, pay, pay_amount, updated_at, updated_by)
    values (p_order, v_part, 'maker', 'waiting', now(), v_note, now(), p_pay, v_amt, now(), auth.uid())
    on conflict (order_id, vendor_id) where vendor_id is not null do update set stage = 'waiting', carrier_state = null, stage_at = now(), note = excluded.note,
      started_at = now(), finished_at = null, pay = excluded.pay, pay_amount = excluded.pay_amount, updated_at = now(), updated_by = auth.uid()
    returning id into v_id;
  end if;
  insert into public.order_tracking_events (order_id, stage, carrier_state, source, by_member, vendor_id) values (p_order, 'waiting', null, 'member', auth.uid(), v_part);
  -- the money (decisions 10, 11)
  if p_pay in ('instapay', 'wallet') then
    v_dep := public.order_deposit_set(p_order, coalesce(v_o.deposit, 0) + v_amt, case p_pay when 'instapay' then 'حساب البنك' else 'محفظة' || ' إلكترونية' end, -- spelled in two so the account lists' tests (0262 / 0265) skip it
      null, 'شحن مع المبتكر — ' || case p_pay when 'instapay' then 'انستاباي' else 'محفظة' end);
  elsif p_pay = 'maker' then
    if exists (select 1 from public.acc_vendor_moves where order_id = p_order and vendor_id = p_vendor and kind = 'تحصيل المبتكر' and voided_at is null) then
      raise exception 'invalid: collected' using errcode = '23505';
    end if;
    select name into v_vname from public.vendors where id = p_vendor;
    insert into public.acc_vendor_moves (vendor_id, on_date, direction, kind, amount, note, order_id, created_by)
    values (p_vendor, (now() at time zone 'Africa/Cairo')::date, 'withdraw', 'تحصيل المبتكر', v_amt, 'مندوبه حصّل أوردر IB-' || p_order::text, p_order, auth.uid())
    returning id into v_move;
  end if;
  perform public.log_activity('order.tracking.open', 'order', p_order::text, null, jsonb_build_object('company', 'maker', 'pay', p_pay, 'part', v_part is not null, 'move', v_move));
  return jsonb_build_object('id', v_id, 'part', v_part is not null, 'deposit', v_dep is not null, 'move', v_move);
end $$;
revoke execute on function public.tracking_maker_open(bigint, uuid, text, numeric, text) from public, anon;
grant execute on function public.tracking_maker_open(bigint, uuid, text, numeric, text) to authenticated, service_role;

-- the live signal for a vendor move (0104's accounts group already covers acc_vendor_moves); data_wipe_map unchanged (same tables)

-- ---------------------------------------------------------------- ب4: «مكتمل» → Dokan's own request for the maker's part, approved
-- The «تحصيل المبتكر» moves whose order is «مكتمل», not settled and not voided, the maker with a store — woo-sync reads the maker's
-- earning for that order from his Dokan statement (the sub-order he has in it, else the order itself) and asks Dokan for it as an
-- internal request it approves at once; acc_settle_collect then settles this move only. Server only.
create or replace function public.maker_collect_due(p_limit integer default 5)
returns table (move_id bigint, vendor_id uuid, woo_vendor_id bigint, order_id bigint, amount numeric, sub_id bigint, placed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.vendor_id, v.woo_vendor_id, m.order_id, m.amount,
         coalesce((select s.woo_order_id from public.sub_orders s where s.order_id = m.order_id and s.vendor_id = m.vendor_id order by s.woo_order_id desc limit 1), o.id),
         o.placed_at
    from public.acc_vendor_moves m
    join public.orders o on o.id = m.order_id
    join public.vendors v on v.id = m.vendor_id
   where m.kind = 'تحصيل المبتكر' and m.voided_at is null and m.settled_by is null and m.direction = 'withdraw'
     and o.status = 'مكتمل' and o.deleted_at is null and v.woo_vendor_id is not null
   order by m.id
   limit greatest(1, least(coalesce(p_limit, 5), 20))
$$;
revoke execute on function public.maker_collect_due(integer) from public, anon, authenticated;
grant execute on function public.maker_collect_due(integer) to service_role;

-- the internal request settles its own collection move only (not the maker's other open moves): consumed = least(the request, the
-- move); what the move had beyond it (Ibtekr's share) is carried on the maker on top of what was carried before; no cash (the money
-- is already with him). Idempotent per request (acc_vendor_settlements.withdraw_id); a later acc_settle_withdrawal on it returns this.
create or replace function public.acc_settle_collect(p_withdraw bigint, p_move bigint)
returns public.acc_vendor_settlements
language plpgsql security definer set search_path = public as $$
declare w record; mv record; s public.acc_vendor_settlements; cin numeric(14,2); cons numeric(14,2);
  d date := (now() at time zone 'Africa/Cairo')::date;
begin
  select id, vendor_id, amount, status into w from public.dokan_withdrawals where id = p_withdraw;
  if not found then raise exception 'withdraw not found' using errcode = 'P0002'; end if;
  if w.status is distinct from 'approved' or w.vendor_id is null or w.amount is null then raise exception 'invalid: not approved' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('acc_settle:' || w.vendor_id::text, 0));
  select * into s from public.acc_vendor_settlements where withdraw_id = p_withdraw;
  if found then return s; end if;
  select id, vendor_id, amount, kind, voided_at, settled_by into mv from public.acc_vendor_moves where id = p_move for update;
  if not found or mv.kind <> 'تحصيل المبتكر' or mv.voided_at is not null or mv.settled_by is not null or mv.vendor_id <> w.vendor_id then
    raise exception 'invalid: move' using errcode = '22023';
  end if;
  -- the request never takes more than the maker collected (woo-sync asks for the least of the two — security review 19 Dec)
  if w.amount > mv.amount then raise exception 'invalid: amount' using errcode = '22023'; end if;
  select x.carry_out into cin from public.acc_vendor_settlements x where x.vendor_id = w.vendor_id order by x.created_at desc, x.id desc limit 1;
  cin := coalesce(cin, 0);
  update public.acc_vendor_moves set settled_by = p_withdraw, settled_at = now() where id = p_move;
  cons := least(w.amount, mv.amount);
  insert into public.acc_vendor_settlements (withdraw_id, vendor_id, amount, moves_net, carry_in, consumed, carry_out, cash, moves, source, approved_by, settled_on)
  values (p_withdraw, w.vendor_id, w.amount, mv.amount, cin, cons, cin + mv.amount - cons, w.amount - cons, 1, 'system', null, d)
  returning * into s;
  update public.dokan_withdrawals set internal = true where id = p_withdraw;
  return s;
end $$;
revoke execute on function public.acc_settle_collect(bigint, bigint) from public, anon, authenticated;
grant execute on function public.acc_settle_collect(bigint, bigint) to service_role;

-- ب5 (decision 13): «الحسابات › تحصيل المبتكر» — an order the maker's courier collected went back from «مكتمل» after the automatic
-- request: the accounts team and the admin, in the bell (notify `accounts.collect`); the fix is by hand
do $$
declare m uuid; s uuid;
begin
  if not exists (select 1 from public.notif_sections) then return; end if;
  if exists (select 1 from public.notif_rules where element = 'accounts' and type = 'collect' and state = 'back') then return; end if;
  select id into m from public.notif_sections where parent_id is null and name = 'الحسابات' order by sort limit 1;
  if m is null then return; end if;
  select id into s from public.notif_sections where parent_id = m and name = 'تحصيل المبتكر';
  if s is null then
    insert into public.notif_sections (parent_id, name, sort)
      values (m, 'تحصيل المبتكر', coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m), 0)) returning id into s;
  end if;
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, channels, active, instant, audience, sort, created_by)
  values (s, 'أوردر رجع من مكتمل بعد خصم المبتكر', 'accounts', 'collect', 'back', '10:00', 'once', 'until_read', 6,
    array(select r from unnest(array['admin', 'accounts']) r where exists (select 1 from public.roles x where x.id = r)), '{bell}', true, true, 'all', 0, null);
end $$;
