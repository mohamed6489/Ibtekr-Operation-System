-- «تالفة» — a stage of its own (Safwat 14 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, decision 26: «خلي «تالف» مش زي
-- «ضاعت» كل حاجة لوحدها لان تالف ممكن ترجع للفيندور تاني»). Bosta's «Damaged» was «lost» (0236); now it is «damaged», a stage that ends
-- the shipment like lost. The stages' list grows to 12 here: the tracking row's check, Bosta's map, the finished stages, the manual stage.
-- The shipments Bosta already called damaged move to it (their events too).

alter table public.order_tracking drop constraint if exists order_tracking_stage_check;
alter table public.order_tracking add constraint order_tracking_stage_check
  check (stage is null or stage in ('label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'damaged', 'cancelled'));

-- a word not here gives null (the page shows the word itself, and the developer's check names it — task 8).
create or replace function public.bosta_stage_of(p text) returns text
language sql immutable set search_path = public as $$
  select case lower(btrim(coalesce(p, '')))
    when 'created' then 'label' when 'pending' then 'label' when 'new' then 'label'
    when 'pickup requested' then 'waiting' when 'route assigned' then 'waiting' when 'pickup in progress' then 'waiting'
    when 'picked up from business' then 'picked' when 'picked up' then 'picked'
    when 'received at warehouse' then 'transit' when 'in transit' then 'transit' when 'in transit between hubs' then 'transit' when 'at hub' then 'transit'
    when 'out for delivery' then 'out'
    when 'delivered' then 'delivered'
    when 'exception' then 'failed' when 'delivery failed' then 'failed' when 'on hold' then 'failed' when 'rescheduled' then 'failed' when 'awaiting your action' then 'failed'
    when 'returning to business' then 'returning' when 'out for return' then 'returning' when 'return in progress' then 'returning'
    when 'returned to business' then 'returned' when 'returned' then 'returned'
    when 'lost' then 'lost' when 'damaged' then 'damaged'
    when 'canceled' then 'cancelled' when 'cancelled' then 'cancelled' when 'terminated' then 'cancelled'
    else null end
$$;
revoke execute on function public.bosta_stage_of(text) from public, anon;
grant execute on function public.bosta_stage_of(text) to authenticated, service_role;

create or replace function public.tracking_stage_done(p text) returns boolean
language sql immutable set search_path = public as $$ select coalesce(p in ('delivered', 'returned', 'lost', 'damaged', 'cancelled'), false) $$;
revoke execute on function public.tracking_stage_done(text) from public, anon;
grant execute on function public.tracking_stage_done(text) to authenticated, service_role;

-- a manual shipment's stage by a member (0238) — «damaged» one of them
create or replace function public.tracking_stage_set(p_order bigint, p_stage text, p_note text) returns jsonb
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
  select * into v_t from public.order_tracking where order_id = p_order for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select kind into v_kind from public.shipping_companies where id = v_t.company;
  if v_kind is distinct from 'manual' then raise exception 'invalid: carrier' using errcode = '22023'; end if; -- Bosta's stage comes from Bosta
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
  where order_id = p_order;
  if v_t.stage is distinct from p_stage then
    insert into public.order_tracking_events (order_id, stage, carrier_state, source, by_member) values (p_order, p_stage, null, 'member', auth.uid());
    perform public.log_activity('order.tracking.stage', 'order', p_order::text, to_jsonb(v_t.stage), to_jsonb(p_stage));
  end if;
  return jsonb_build_object('stage', p_stage, 'done', v_done,
    'money', p_stage = 'delivered' and not exists (select 1 from public.order_tracking_money m where m.order_id = p_order and m.started_at = v_t.started_at));
end $$;
revoke execute on function public.tracking_stage_set(bigint, text, text) from public, anon;
grant execute on function public.tracking_stage_set(bigint, text, text) to authenticated, service_role;

-- Bosta's damaged shipments so far: their stage, and the steps of their history
update public.order_tracking set stage = 'damaged'
 where stage = 'lost' and lower(btrim(coalesce(carrier_state, ''))) = 'damaged';
update public.order_tracking_events set stage = 'damaged'
 where stage = 'lost' and lower(btrim(coalesce(carrier_state, ''))) = 'damaged';
