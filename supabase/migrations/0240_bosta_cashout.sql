-- The shipping plan task 6 (Safwat 7 Dec, decision 13; his answers 12 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md):
-- Bosta pays every Wednesday. The amount = the net of the Bosta shipments delivered from the Wednesday before through the Tuesday (the
-- moves task 5 wrote in «حساب بوسطة», a correction by hand included — a voided one left out); «حولت» = one transfer from «حساب بوسطة» to
-- the account the member picks («حساب البنك» by default) for the amount he types (the computed one by default), once a week. The
-- alert (notify: «الحسابات › تحويل بوسطة») is at 10 AM on the Wednesday and every day at 6 PM until «حولت» is recorded.
-- Re-runnable. data_wipe_map: 0238's (the live one) + bosta_cashouts in «accounts».

create table if not exists public.bosta_cashouts (
  week date primary key check (extract(isodow from week) = 3),
  amount numeric(12,2) not null check (amount > 0 and amount <= 1000000000),
  expected numeric(12,2) not null default 0,
  account text not null check (account in ('حساب البنك', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن')),
  move_id bigint references public.acc_account_moves (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.bosta_cashouts enable row level security;
drop policy if exists bosta_cashouts_read on public.bosta_cashouts;
create policy bosta_cashouts_read on public.bosta_cashouts for select to authenticated
  using (coalesce(public.has_perm('accounts.view'), 'N') <> 'N');
grant select on public.bosta_cashouts to authenticated;
grant all on public.bosta_cashouts to service_role;

-- the Wednesday a day belongs to (the day itself when it is one, else the last one before it)
create or replace function public.bosta_cashout_week(p_day date) returns date
language sql immutable set search_path = public as $$ select p_day - ((extract(isodow from p_day)::int - 3 + 7) % 7) $$;
revoke execute on function public.bosta_cashout_week(date) from public, anon;
grant execute on function public.bosta_cashout_week(date) to authenticated, service_role;

-- a week's numbers: the shipments delivered Wednesday–Tuesday before it, their net, and the transfer if it is recorded (server + accounts.view)
create or replace function public.bosta_cashout_info(p_week date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_from date; v_to date; v_amount numeric; v_n int; c public.bosta_cashouts%rowtype;
begin
  -- fail closed: the server (notify, the service_role key) or a member who sees the accounts; anything else (no token, no member) is refused
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or coalesce(public.has_perm('accounts.view'), 'N') = 'N') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_week is null or extract(isodow from p_week) <> 3 then raise exception 'invalid: week' using errcode = '22023'; end if;
  v_from := p_week - 7; v_to := p_week - 1;
  select coalesce(sum(case when m.direction = 'deposit' then m.amount else -m.amount end), 0), count(*) into v_amount, v_n
    from public.order_tracking_money t join public.acc_account_moves m on m.id = t.move_id
   where t.company = 'bosta' and m.voided_at is null and m.on_date between v_from and v_to;
  select * into c from public.bosta_cashouts where week = p_week;
  return jsonb_build_object('week', p_week, 'from', v_from, 'to', v_to, 'amount', v_amount, 'shipments', v_n,
    'recorded', case when c.week is null then null else jsonb_build_object('amount', c.amount, 'account', c.account, 'at', c.created_at) end);
end $$;
revoke execute on function public.bosta_cashout_info(date) from public, anon;
grant execute on function public.bosta_cashout_info(date) to authenticated, service_role;

-- «حولت»: one transfer «حساب بوسطة» → the account (0143 makes the other side), once a week; accounts.add = F
create or replace function public.bosta_cashout_set(p_week date, p_amount numeric, p_account text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_amt numeric := round(coalesce(p_amount, 0), 2); v_info jsonb; v_move bigint;
begin
  if coalesce(public.has_perm('accounts.add'), 'N') <> 'F' then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_week is null or extract(isodow from p_week) <> 3 or p_week > (now() at time zone 'Africa/Cairo')::date then
    raise exception 'invalid: week' using errcode = '22023';
  end if;
  if v_amt <= 0 or v_amt > 1000000000 then raise exception 'invalid: amount' using errcode = '22023'; end if;
  if p_account is null or p_account not in ('حساب البنك', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن') then
    raise exception 'invalid: account' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('bosta_cashout:' || p_week::text));
  if exists (select 1 from public.bosta_cashouts where week = p_week) then raise exception 'invalid: recorded' using errcode = '23505'; end if;
  v_info := public.bosta_cashout_info(p_week);
  insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, created_by, dup_ok)
  values ('حساب بوسطة', (now() at time zone 'Africa/Cairo')::date, 'withdraw', v_amt,
    'تحويل بوسطة — شحنات ' || (p_week - 7)::text || ' لحد ' || (p_week - 1)::text, 'account', p_account, auth.uid(), true)
  returning id into v_move;
  insert into public.bosta_cashouts (week, amount, expected, account, move_id, created_by)
  values (p_week, v_amt, coalesce((v_info->>'amount')::numeric, 0), p_account, v_move, auth.uid());
  perform public.log_activity('accounts.bosta.cashout', 'account', p_week::text, null, jsonb_build_object('move', v_move));
  return jsonb_build_object('week', p_week, 'move', v_move);
end $$;
revoke execute on function public.bosta_cashout_set(date, numeric, text) from public, anon;
grant execute on function public.bosta_cashout_set(date, numeric, text) to authenticated, service_role;

-- the live signal: a recorded transfer refreshes the accounts on every open page
do $$
begin
  if exists (select 1 from pg_proc where proname = 'live_changed') then
    drop trigger if exists bosta_cashouts_live on public.bosta_cashouts;
    create trigger bosta_cashouts_live after insert or update or delete on public.bosta_cashouts for each statement execute function public.live_changed('accounts');
  end if;
end $$;

-- the alert's rule: «الحسابات › تحويل بوسطة» for the accounts team and the admin, in the bell only (Safwat: the channels are his)
do $$
declare m uuid; s uuid;
begin
  if not exists (select 1 from public.notif_sections) then return; end if;
  if exists (select 1 from public.notif_rules where element = 'accounts' and type = 'bosta' and state = 'cashout') then return; end if;
  select id into m from public.notif_sections where parent_id is null and name = 'الحسابات' order by sort limit 1;
  if m is null then return; end if;
  select id into s from public.notif_sections where parent_id = m and name = 'تحويل بوسطة';
  if s is null then
    insert into public.notif_sections (parent_id, name, sort)
      values (m, 'تحويل بوسطة', coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m), 0)) returning id into s;
  end if;
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, channels, active, instant, audience, sort, created_by)
  values (s, 'بوسطة حولت', 'accounts', 'bosta', 'cashout', '10:00', '24h', 'until_read', 6,
    array(select r from unnest(array['admin', 'accounts']) r where exists (select 1 from public.roles x where x.id = r)), '{bell}', true, true, 'all', 0, null);
end $$;

-- data_wipe_map: 0238's (the live one) + bosta_cashouts in «accounts» (before the account moves it points at)
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('orders', 'order_tracking'), ('orders', 'order_tracking_events'), ('orders', 'order_tracking_money'), ('accounts', 'bosta_cashouts'),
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
