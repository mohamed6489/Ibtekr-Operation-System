-- 0238 — the manual shipment and its money (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 4, decisions 10, 11).
--   * «شحن مع…» (an order's ⋮ or the selection): a company of «شركات الشحن» that is «يدوي» and on (Uber · our courier · …) + an optional
--     note → the order's shipment opens at «مستني المندوب» (tracking_manual_open). An order with an open shipment (Bosta's or another)
--     is left as it is; one whose shipment finished starts a new one. A done / cancelled / returned / failed or archived order: no.
--   * its stage moves from the tab by a member (tracking_stage_set) — a manual company only (Bosta's stage comes from Bosta, task 1).
--   * «اتسلّمت للعميل» → the money popup (tracking_money_set): the cost · who paid it (ابتكر / العميل) · the account (the company's by
--     default) · the collection (the order's: bosta_cod_of — cash on delivery only; editable). The collection = a deposit in the account;
--     ابتكر paid = an expense «شحن» on the same account too (0143 links it as one move). Once a shipment, on the delivered stage only.
--   * «شحن» is a base expense kind (its shown name changes from «القوائم والحالات» — IBSettings STATUS_KINDS.expense).
--   * Who: the stage = orders.status = F (decision 10); the money = accounts.add = F (it writes the ledgers).
-- Needs 0236 (order_tracking) and 0237 (shipping_companies). Re-runnable. data_wipe_map from 0236's (the live one) + the money table.

-- «شحن»: a base expense kind (0093 + one)
create or replace function public.acc_expense_kind_ok(p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_kind in ('المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات', 'شحن')
    or coalesce((select jsonb_typeof(data -> 'expenseKinds') = 'array' and (data -> 'expenseKinds') ? p_kind
                 from public.settings where section = 'lists'), false)
$$;
revoke execute on function public.acc_expense_kind_ok(text) from public, anon;
grant execute on function public.acc_expense_kind_ok(text) to authenticated, service_role;

-- a shipment's money, once (the shipment = the order + when it started)
create table if not exists public.order_tracking_money (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  started_at timestamptz not null,
  company text not null references public.shipping_companies (id) on update cascade on delete restrict,
  collected numeric(12,2) not null default 0 check (collected >= 0 and collected <= 1000000000),
  cost numeric(12,2) not null default 0 check (cost >= 0 and cost <= 1000000),
  bearer text not null check (bearer in ('ibtekr', 'customer')),
  account text not null check (account in ('حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن')),
  move_id bigint references public.acc_account_moves (id) on delete set null,
  expense_id bigint references public.acc_expenses (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (order_id, started_at)
);
create index if not exists order_tracking_money_move on public.order_tracking_money (move_id);
create index if not exists order_tracking_money_expense on public.order_tracking_money (expense_id);
alter table public.order_tracking_money enable row level security;
drop policy if exists order_tracking_money_read on public.order_tracking_money;
create policy order_tracking_money_read on public.order_tracking_money for select to authenticated
  using (public.has_perm('orders.view') <> 'N' or public.has_perm('accounts.view') <> 'N');
grant select on public.order_tracking_money to authenticated;
grant all on public.order_tracking_money to service_role;

create or replace function public.tracking_cairo_today() returns date language sql stable set search_path = public as $$
  select (now() at time zone 'Africa/Cairo')::date
$$;
revoke execute on function public.tracking_cairo_today() from public, anon;
grant execute on function public.tracking_cairo_today() to authenticated, service_role;

-- «شحن مع…»: p_orders up to 200, p_company a manual company that is on, p_note ≤ 300 (no < >).
-- → { opened: [ids], skipped: [{ id, why: missing | status | archived | open }] }
create or replace function public.tracking_manual_open(p_orders bigint[], p_company text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_co public.shipping_companies%rowtype; v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id bigint; v_o record; v_t record; v_open bigint[] := '{}'; v_skip jsonb := '[]'::jsonb;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_orders is null or cardinality(p_orders) = 0 or cardinality(p_orders) > 200 then raise exception 'invalid: orders' using errcode = '22023'; end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then raise exception 'invalid: note' using errcode = '22023'; end if;
  select * into v_co from public.shipping_companies where id = p_company;
  if not found or v_co.kind <> 'manual' or not v_co.active then raise exception 'invalid: company' using errcode = '22023'; end if;
  foreach v_id in array (select array_agg(distinct x) from unnest(p_orders) x) loop
    select id, status, deleted_at, archived_at into v_o from public.orders where id = v_id;
    if not found or v_o.deleted_at is not null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'missing'); continue; end if;
    if v_o.archived_at is not null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'archived'); continue; end if;
    if v_o.status in ('مكتمل', 'ملغي', 'استرجاع', 'فشل') then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'status'); continue; end if;
    select order_id, finished_at into v_t from public.order_tracking where order_id = v_id for update;
    if found and v_t.finished_at is null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'open'); continue; end if;
    insert into public.order_tracking (order_id, company, tracking, link, delivery_id, stage, carrier_state, stage_at, note, started_at, finished_at, checked_at, updated_at, updated_by)
    values (v_id, v_co.id, null, null, null, 'waiting', null, now(), v_note, now(), null, null, now(), auth.uid())
    on conflict (order_id) do update set company = excluded.company, tracking = null, link = null, delivery_id = null, stage = 'waiting',
      carrier_state = null, stage_at = now(), note = excluded.note, started_at = now(), finished_at = null, checked_at = null,
      updated_at = now(), updated_by = auth.uid();
    insert into public.order_tracking_events (order_id, stage, carrier_state, source, by_member) values (v_id, 'waiting', null, 'member', auth.uid());
    v_open := v_open || v_id;
  end loop;
  if cardinality(v_open) > 0 then
    perform public.log_activity('order.tracking.open', 'order', array_to_string(v_open, ','), null, jsonb_build_object('company', v_co.id, 'n', cardinality(v_open)));
  end if;
  return jsonb_build_object('opened', to_jsonb(v_open), 'skipped', v_skip);
end $$;
revoke execute on function public.tracking_manual_open(bigint[], text, text) from public, anon;
grant execute on function public.tracking_manual_open(bigint[], text, text) to authenticated, service_role;

-- a manual shipment's stage, by a member (decision 10). → { stage, done, money: true when it is delivered and its money waits }
create or replace function public.tracking_stage_set(p_order bigint, p_stage text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_t public.order_tracking%rowtype; v_kind text; v_arch timestamptz; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_done boolean;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_stage is null or p_stage not in ('label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'cancelled') then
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

-- the money popup's starting values: the collection (cash on delivery only), the company and its account, recorded or not
create or replace function public.tracking_money_info(p_order bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_t public.order_tracking%rowtype; v_co public.shipping_companies%rowtype; v_o record; v_m public.order_tracking_money%rowtype;
begin
  if coalesce(public.has_perm('accounts.add'), 'N') <> 'F' or coalesce(public.has_perm('orders.view'), 'N') = 'N' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_t from public.order_tracking where order_id = p_order;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into v_co from public.shipping_companies where id = v_t.company;
  select payment_method, total, deposit into v_o from public.orders where id = p_order;
  select * into v_m from public.order_tracking_money where order_id = p_order and started_at = v_t.started_at;
  return jsonb_build_object('order', p_order, 'company', v_co.id, 'company_name', v_co.name, 'manual', v_co.kind = 'manual',
    'stage', v_t.stage, 'account', v_co.account, 'collected', public.bosta_cod_of(v_o.payment_method, v_o.total, v_o.deposit),
    'recorded', v_m.id is not null,
    'done', case when v_m.id is null then null else jsonb_build_object('collected', v_m.collected, 'cost', v_m.cost, 'bearer', v_m.bearer, 'account', v_m.account) end);
end $$;
revoke execute on function public.tracking_money_info(bigint) from public, anon;
grant execute on function public.tracking_money_info(bigint) to authenticated, service_role;

-- the money of a delivered manual shipment (decision 11), once: the collection a deposit, «ابتكر» paid = an expense «شحن» too
create or replace function public.tracking_money_set(p_order bigint, p_cost numeric, p_bearer text, p_account text, p_collected numeric) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_t public.order_tracking%rowtype; v_co public.shipping_companies%rowtype; v_day date := public.tracking_cairo_today();
  v_cost numeric := round(coalesce(p_cost, 0), 2); v_coll numeric := round(coalesce(p_collected, 0), 2);
  v_move bigint; v_exp bigint; v_label text := 'IB-' || p_order::text; v_id bigint;
begin
  if coalesce(public.has_perm('accounts.add'), 'N') <> 'F' or coalesce(public.has_perm('orders.view'), 'N') = 'N' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_bearer is null or p_bearer not in ('ibtekr', 'customer') then raise exception 'invalid: bearer' using errcode = '22023'; end if;
  if p_account is null or p_account not in ('حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن') then raise exception 'invalid: account' using errcode = '22023'; end if;
  if v_cost < 0 or v_cost > 1000000 then raise exception 'invalid: cost' using errcode = '22023'; end if;
  if v_coll < 0 or v_coll > 1000000000 then raise exception 'invalid: collected' using errcode = '22023'; end if;
  if p_bearer = 'ibtekr' and v_cost <= 0 then raise exception 'invalid: cost' using errcode = '22023'; end if;
  select * into v_t from public.order_tracking where order_id = p_order for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into v_co from public.shipping_companies where id = v_t.company;
  if v_co.kind is distinct from 'manual' then raise exception 'invalid: carrier' using errcode = '22023'; end if;
  if v_t.stage is distinct from 'delivered' then raise exception 'invalid: stage' using errcode = '22023'; end if;
  if exists (select 1 from public.order_tracking_money where order_id = p_order and started_at = v_t.started_at) then
    raise exception 'invalid: recorded' using errcode = '23505';
  end if;
  if v_coll > 0 then
    insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
    values (p_account, v_day, 'deposit', v_coll, 'تحصيل أوردر ' || v_label || ' — ' || v_co.name, 'other', left(v_co.name, 80), auth.uid(), true)
    returning id into v_move;
  end if;
  if p_bearer = 'ibtekr' then
    insert into public.acc_expenses (on_date, direction, category, beneficiary, beneficiary_other, amount, details, account, created_by, dup_ok)
    values (v_day, 'withdraw', 'شحن', left(v_co.name, 80), true, v_cost, 'شحن أوردر ' || v_label, p_account, auth.uid(), true)
    returning id into v_exp;
  end if;
  insert into public.order_tracking_money (order_id, started_at, company, collected, cost, bearer, account, move_id, expense_id, created_by)
  values (p_order, v_t.started_at, v_co.id, v_coll, v_cost, p_bearer, p_account, v_move, v_exp, auth.uid())
  returning id into v_id;
  perform public.log_activity('order.tracking.money', 'order', p_order::text, null, jsonb_build_object('bearer', p_bearer, 'move', v_move, 'expense', v_exp));
  return jsonb_build_object('id', v_id, 'move', v_move, 'expense', v_exp);
end $$;
revoke execute on function public.tracking_money_set(bigint, numeric, text, text, numeric) from public, anon;
grant execute on function public.tracking_money_set(bigint, numeric, text, text, numeric) to authenticated, service_role;

-- the live signal: the money row refreshes the order on every open page (the orders group, like order_tracking — 0236)
do $$
begin
  if to_regprocedure('public.live_orders()') is null then return; end if;
  drop trigger if exists order_tracking_money_live_ins on public.order_tracking_money;
  create trigger order_tracking_money_live_ins after insert on public.order_tracking_money referencing new table as live_rows for each statement execute function public.live_orders('order_id');
end $$;

-- «منطقة الخطر»: the money table with the orders (0236 + one)
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('orders', 'order_tracking'), ('orders', 'order_tracking_events'), ('orders', 'order_tracking_money'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'), ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'), ('accounts', 'acc_bad_debts'), ('accounts', 'acc_subscriptions'),
    ('inventory', 'inv_lots'), ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'), ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'),
    ('cs', 'cs_customers'), ('cs', 'cs_contacts'), ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'), ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'), ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'),
    ('cs', 'ar_approvals'), ('cs', 'ar_learned'), ('cs', 'ar_runs'), ('cs', 'ar_states'),
    ('tickets', 'tickets'), ('tickets', 'ticket_events'),
    ('marketing', 'mkt_campaigns'), ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'), ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'), ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'), ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'),
    ('hr', 'hr_attendance'), ('hr', 'hr_overtime'), ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'), ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'), ('hr', 'hr_ot_adjust'), ('hr', 'hr_payroll_edits'), ('hr', 'hr_tasks'),
    ('logs', 'activity_log'), ('logs', 'alerts'), ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'), ('logs', 'login_failures'),
    ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state'),
    ('logs', 'notif_ext_out')
  ) v(section, tbl)
$$;
