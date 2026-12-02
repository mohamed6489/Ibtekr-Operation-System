-- 0203 — Safwat 2 Dec («عايز اظبط صفحة الاشتراكات انه يبقي فيه اختيار متعدد و … bulk edit، وأقدر أوقف الاشتراك أو أحذفه من
-- الـ 3 نقط … أو أقول إنه هولد لمدة شهرين أو شهر أو سنة — أتحكم بشكل كامل في الاشتراكات»):
-- a subscription is still its payments (acc_expenses, category «الاشتراكات», grouped by sub_name — the latest one carries the renewal
-- date), and its own state now lives here, one row per subscription by its name (lower, trimmed):
--   · status 'active' (the default — no row at all is active), 'paused' («متوقف» — no renewal, no alert, out of the yearly cost),
--     'hold' («معلّق» until hold_until — no alert while held; the day it ends it is active again by itself)
--   · cycle: the renewal cycle «شهري / كل 3 شهور / سنوي» (null = read from the note, as before: «شهري» → month, else a year)
--   · deleted_at: «حذف» takes it off the subscriptions page; its payments stay in the expenses unless the member voids them too
-- Members read it with accounts.view; no direct write — acc_subs_set / acc_subs_rename with accounts.add F (the one who records the
-- subscriptions). The alerts (notify `accounts.subs` and the accountant's facts) skip a paused, held or deleted subscription.
create table if not exists public.acc_subscriptions (
  name_key text primary key check (name_key = lower(btrim(name_key)) and char_length(name_key) between 1 and 80),
  status text not null default 'active' check (status in ('active', 'paused', 'hold')),
  hold_until date,
  cycle text check (cycle is null or cycle in ('month', 'quarter', 'year')),
  deleted_at timestamptz,
  updated_by uuid references public.profiles on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint acc_subscriptions_hold check ((status = 'hold') = (hold_until is not null))
);

alter table public.acc_subscriptions enable row level security;
drop policy if exists acc_subscriptions_select on public.acc_subscriptions;
create policy acc_subscriptions_select on public.acc_subscriptions for select to authenticated
  using ((select public.has_perm('accounts.view')) <> 'N');
grant select on public.acc_subscriptions to authenticated;
grant all on public.acc_subscriptions to service_role;

-- p_patch: { status?: active | paused | hold, hold_until?: 'YYYY-MM-DD' (with hold: after today, within 3 years), cycle?: month |
-- quarter | year | null (= auto), deleted?: true | false } on each name of p_names (1–200 names, 1–80 letters each) → how many rows
create or replace function public.acc_subs_set(p_names text[], p_patch jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Africa/Cairo')::date; v_status text; v_until date; v_cycle text; v_has_cycle boolean;
  v_del boolean; v_n integer := 0; k text;
begin
  if (select public.has_perm('accounts.add')) <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_names is null or cardinality(p_names) = 0 or cardinality(p_names) > 200 then raise exception 'invalid: names' using errcode = '22023'; end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'invalid: patch' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_object_keys(p_patch) x where x not in ('status', 'hold_until', 'cycle', 'deleted')) then raise exception 'invalid: patch' using errcode = '22023'; end if;
  v_status := p_patch->>'status';
  if v_status is not null and v_status not in ('active', 'paused', 'hold') then raise exception 'invalid: status' using errcode = '22023'; end if;
  if v_status = 'hold' then
    begin v_until := (p_patch->>'hold_until')::date; exception when others then raise exception 'invalid: hold_until' using errcode = '22023'; end;
    if v_until is null or v_until <= v_today or v_until > v_today + interval '3 years' then raise exception 'invalid: hold_until' using errcode = '22023'; end if;
  elsif p_patch ? 'hold_until' then raise exception 'invalid: hold_until' using errcode = '22023';
  end if;
  v_has_cycle := p_patch ? 'cycle'; v_cycle := p_patch->>'cycle';
  if v_has_cycle and v_cycle is not null and v_cycle not in ('month', 'quarter', 'year') then raise exception 'invalid: cycle' using errcode = '22023'; end if;
  if p_patch ? 'deleted' and jsonb_typeof(p_patch->'deleted') <> 'boolean' then raise exception 'invalid: deleted' using errcode = '22023'; end if;
  v_del := (p_patch->>'deleted')::boolean;
  foreach k in array p_names loop
    k := lower(btrim(coalesce(k, '')));
    if char_length(k) not between 1 and 80 then raise exception 'invalid: names' using errcode = '22023'; end if;
    insert into public.acc_subscriptions as s (name_key, status, hold_until, cycle, deleted_at, updated_by, updated_at)
    values (k, coalesce(v_status, 'active'), case when v_status = 'hold' then v_until end, case when v_has_cycle then v_cycle end,
      case when v_del then now() end, auth.uid(), now())
    on conflict (name_key) do update set
      status = coalesce(v_status, s.status),
      hold_until = case when v_status is null then s.hold_until when v_status = 'hold' then v_until else null end,
      cycle = case when v_has_cycle then v_cycle else s.cycle end,
      deleted_at = case when v_del is null then s.deleted_at when v_del then coalesce(s.deleted_at, now()) else null end,
      updated_by = auth.uid(), updated_at = now();
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.acc_subs_set(text[], jsonb) from public, anon;
grant execute on function public.acc_subs_set(text[], jsonb) to authenticated, service_role;

-- a renamed subscription (its payments' sub_name changed from the page) keeps its state: the row moves to the new name; a row already
-- under the new name wins (nothing is merged)
create or replace function public.acc_subs_rename(p_from text, p_to text)
returns boolean language plpgsql security definer set search_path = public as $$
declare f text := lower(btrim(coalesce(p_from, ''))); t text := lower(btrim(coalesce(p_to, '')));
begin
  if (select public.has_perm('accounts.add')) <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(f) not between 1 and 80 or char_length(t) not between 1 and 80 then raise exception 'invalid: names' using errcode = '22023'; end if;
  if f = t or not exists (select 1 from public.acc_subscriptions where name_key = f) then return false; end if;
  if exists (select 1 from public.acc_subscriptions where name_key = t) then delete from public.acc_subscriptions where name_key = f; return false; end if;
  update public.acc_subscriptions set name_key = t, updated_by = auth.uid(), updated_at = now() where name_key = f;
  return true;
end $$;
revoke execute on function public.acc_subs_rename(text, text) from public, anon;
grant execute on function public.acc_subs_rename(text, text) to authenticated, service_role;

-- the accounts' data section takes it («امسح كل حاجة» / by section)
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'), ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'), ('accounts', 'acc_bad_debts'), ('accounts', 'acc_subscriptions'),
    ('inventory', 'inv_lots'), ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'), ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'),
    ('cs', 'cs_customers'), ('cs', 'cs_contacts'), ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'), ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'), ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'),
    ('tickets', 'tickets'), ('tickets', 'ticket_events'),
    ('marketing', 'mkt_campaigns'), ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'), ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'), ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'), ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'),
    ('hr', 'hr_attendance'), ('hr', 'hr_overtime'), ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'), ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'), ('hr', 'hr_ot_adjust'), ('hr', 'hr_payroll_edits'), ('hr', 'hr_tasks'),
    ('logs', 'activity_log'), ('logs', 'alerts'), ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'), ('logs', 'login_failures'),
    ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state')
  ) v(section, tbl)
$$;

-- the live signal (0104): a subscription's state is the accounts'
do $$
begin
  if to_regprocedure('public.live_changed()') is null then return; end if;
  drop trigger if exists acc_subscriptions_live on public.acc_subscriptions;
  create trigger acc_subscriptions_live after insert or update or delete on public.acc_subscriptions for each statement execute function public.live_changed('accounts');
end $$;
