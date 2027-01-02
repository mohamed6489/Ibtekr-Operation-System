-- 0452 — SF-007 · v1 · 3c62fdc94e49 · 29 ديسمبر 2026 — دفتر المبتكرين: حركة بتتضاف وعمرها ما بتتعدّل، والرصيد مجموعها.
-- بريف SF-007 v1. كل الكتابة من الدوال السبعة: الجداول `select` بس، والاستثناء الوحيد `service_role` في `site_rates`.
-- الأرقام (أيام الانتظار · أقل سحب · الحالات المستحقة · الدفع عند الاستلام · الشحن لمين) من `settings` قسم `maker_book`،
-- ومفيش رقم افتراضي في الكود: ناقص أي مفتاح = `settings` ومفيش كتابة.
-- Re-runnable: `if not exists` · `create or replace` · `on conflict do nothing` · القيود والفهارس والسياسات محروسة.

-- ---------------------------------------------------------------- الجداول

-- أوردر مبتكر: الأوردر الفرعي، أو الأوردر نفسه لو من مبتكر واحد. الإعدادات بتتختم عليه يوم ما اتعمل.
create table if not exists public.mk_orders (
  order_id bigint primary key,
  main_id bigint not null,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  day date not null,
  due_day date not null,
  counts boolean not null default true,
  status text not null default 'new',
  status_day date,
  created_at timestamptz not null default now()
);

-- سطر من الأوردر: نصيبه من الأوردر، ونصيب كل طرف، والنسبة ومصدرها والقسم — كلها بتتختم مرة.
create table if not exists public.mk_shares (
  order_id bigint not null references public.mk_orders (order_id) on delete restrict,
  part text not null,
  total numeric not null,
  ibtekr numeric not null,
  maker numeric not null,
  rate numeric,
  flat numeric,
  rate_from text,
  category_id bigint,
  created_at timestamptz not null default now(),
  primary key (order_id, part),
  constraint mk_shares_part check (part ~ '^[0-9]+$' or part in ('shipping', 'fee')),
  constraint mk_shares_adds_up check (ibtekr + maker = total),
  constraint mk_shares_rate_from check (rate_from is null or rate_from in ('product', 'vendor', 'global')),
  constraint mk_shares_rate_on_a_line check ((part ~ '^[0-9]+$') = (rate_from is not null))
);

-- سطر راجع: نصيب كل طرف منه، بنفس قاعدة السطر اللي رجع.
create table if not exists public.mk_refunds (
  refund_id bigint not null,
  part text not null,
  order_id bigint not null references public.mk_orders (order_id) on delete restrict,
  day date not null,
  amount numeric not null,
  ibtekr numeric not null,
  maker numeric not null,
  created_at timestamptz not null default now(),
  primary key (refund_id, part),
  constraint mk_refunds_part check (part ~ '^[0-9]+$' or part in ('shipping', 'fee')),
  constraint mk_refunds_adds_up check (ibtekr + maker = amount)
);

-- طلب سحب: واحد مستني لكل مبتكر، واللي اتقرر مايتقررش تاني.
create table if not exists public.mk_withdraws (
  id bigint generated always as identity primary key,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  amount numeric not null check (amount > 0),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'refused')),
  asked_day date not null,
  decided_day date,
  created_at timestamptz not null default now()
);

-- الحركة: الحاجة الوحيدة اللي بتتضاف. مفيش صفر، ومفيش تعديل بعد كده.
create table if not exists public.mk_moves (
  id bigint generated always as identity primary key,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  kind text not null check (kind in ('share', 'refund', 'withdraw', 'opening')),
  ref text not null,
  order_id bigint references public.mk_orders (order_id) on delete restrict,
  amount numeric not null check (amount <> 0),
  day date not null,
  due_day date not null,
  why text,
  created_at timestamptz not null default now()
);

-- نسبة الموقع العامة من يوم كذا: إعداد، مش دفتر — وعشان كده `service_role` هو اللي بيضيف فيه.
create table if not exists public.site_rates (
  since date primary key,
  rate numeric,
  flat numeric,
  set_by text,
  created_at timestamptz not null default now()
);

create unique index if not exists mk_withdraws_one_waiting on public.mk_withdraws (vendor_id) where status = 'waiting';
create unique index if not exists mk_moves_once on public.mk_moves (kind, ref) where kind in ('withdraw', 'opening');
create index if not exists mk_moves_balance on public.mk_moves (vendor_id, day, due_day);
create index if not exists mk_moves_order on public.mk_moves (order_id, kind, ref);
create index if not exists mk_refunds_order on public.mk_refunds (order_id, part);

-- ---------------------------------------------------------------- الاعدادات

-- إعدادات الدفتر: كل المفاتيح الخمسة موجودة ولا مفيش إعدادات خالص.
create or replace function public.mk_rules() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when d ? 'wait_days' and d ? 'least' and d ? 'due' and d ? 'cod_excluded' and d ? 'shipping_to' then d end
    from (select s.data as d from public.settings s where s.section = 'maker_book') x
$$;
revoke execute on function public.mk_rules() from public, anon, authenticated;
grant execute on function public.mk_rules() to service_role;

-- ---------------------------------------------------------------- الحركة = الفرق

-- المفروض لكل سطر، ناقص اللي اتكتب قبل كده، والفرق لو مش صفر بيتضاف حركة. نفس الحدث مرتين مابيعملش حاجة لوحده.
create or replace function public.mk_settle(p_order bigint, p_day date, p_why text) returns int
language plpgsql security definer set search_path = public as $$
declare
  o record;
  r jsonb;
  due boolean;
  gone boolean;
  n int := 0;
  x record;
  want numeric;
  diff numeric;
begin
  select * into o from public.mk_orders where order_id = p_order;
  if o.order_id is null then return 0; end if;
  r := public.mk_rules();
  due := coalesce(o.counts, false) and coalesce((r->'due') ? o.status, false)
         and o.status not in ('refunded', 'cancelled', 'failed');
  gone := o.status in ('refunded', 'cancelled', 'failed');
  for x in
    select s.part, s.maker,
           coalesce((select sum(m.amount) from public.mk_moves m
                      where m.order_id = s.order_id and m.kind = 'share' and m.ref = s.part), 0) as written
      from public.mk_shares s where s.order_id = p_order order by s.part
  loop
    want := case when due then x.maker else 0 end;
    diff := want - x.written;
    if diff <> 0 then
      insert into public.mk_moves (vendor_id, kind, ref, order_id, amount, day, due_day, why)
      values (o.vendor_id, 'share', x.part, p_order, diff, p_day, o.due_day, p_why);
      n := n + 1;
    end if;
  end loop;
  for x in
    select f.refund_id, f.part, f.maker,
           coalesce((select sum(m.amount) from public.mk_moves m
                      where m.order_id = f.order_id and m.kind = 'refund'
                        and m.ref = f.refund_id::text || ':' || f.part), 0) as written
      from public.mk_refunds f where f.order_id = p_order order by f.refund_id, f.part
  loop
    want := case when coalesce(o.counts, false) and not gone then -x.maker else 0 end;
    diff := want - x.written;
    if diff <> 0 then
      insert into public.mk_moves (vendor_id, kind, ref, order_id, amount, day, due_day, why)
      values (o.vendor_id, 'refund', x.refund_id::text || ':' || x.part, p_order, diff, p_day, p_day, p_why);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.mk_settle(bigint, date, text) from public, anon, authenticated;
grant execute on function public.mk_settle(bigint, date, text) to service_role;

-- ---------------------------------------------------------------- الدوال السبعة

-- أوردر من الموقع: الأوردر وسطوره، مرة واحدة. اللي جه تاني = `kept`، ومفيش حاجة بتتغيّر.
create or replace function public.mk_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb := public.mk_rules();
  d date;
  m bigint;
  cnt boolean;
  o jsonb;
  pt jsonb;
  v uuid;
  oid bigint;
  w int := 0;
  k int := 0;
begin
  if r is null then return jsonb_build_object('error', 'settings'); end if;
  d := (p->>'day')::date;
  if d is null then raise exception 'mk_book: an order with no day' using errcode = '22023'; end if;
  if jsonb_typeof(p->'orders') is distinct from 'array' then
    raise exception 'mk_book: an order with no orders' using errcode = '22023';
  end if;
  m := (p->>'main')::bigint;
  cnt := not (coalesce((p->>'cash')::boolean, false) and coalesce((r->>'cod_excluded')::boolean, false));
  for o in select x from jsonb_array_elements(p->'orders') x loop
    oid := (o->>'id')::bigint;
    v := (o->>'vendor')::uuid;
    if oid is null or v is null then raise exception 'mk_book: an order without an id or a maker' using errcode = '22023'; end if;
    insert into public.mk_orders (order_id, main_id, vendor_id, day, due_day, counts, status)
    values (oid, m, v, d, d + (r->>'wait_days')::int, cnt, 'new')
    on conflict (order_id) do nothing;
    if not found then
      if (select o2.vendor_id from public.mk_orders o2 where o2.order_id = oid) <> v then
        raise exception 'mk_book: order % is another maker''s', oid using errcode = '23505';
      end if;
    end if;
    for pt in select x from jsonb_array_elements(coalesce(o->'parts', '[]'::jsonb)) x loop
      insert into public.mk_shares (order_id, part, total, ibtekr, maker, rate, flat, rate_from, category_id)
      values (oid, pt->>'part', (pt->>'total')::numeric, (pt->>'ibtekr')::numeric, (pt->>'maker')::numeric,
              nullif(pt->>'rate', '')::numeric, nullif(pt->>'flat', '')::numeric, nullif(pt->>'from', ''),
              nullif(pt->>'category', '')::bigint)
      on conflict (order_id, part) do nothing;
      if found then w := w + 1; else k := k + 1; end if;
    end loop;
    perform public.mk_settle(oid, d, (select o3.status from public.mk_orders o3 where o3.order_id = oid));
  end loop;
  return jsonb_build_object('written', w, 'kept', k);
end $$;
revoke execute on function public.mk_order(jsonb) from public, anon, authenticated;
grant execute on function public.mk_order(jsonb) to service_role;

-- حالة جديدة للأوردر: بتتختم، والحركة بتحصل على الفرق بس. عدد الحركات اللي اتضافت، أو `null` لأوردر مش في الدفتر.
create or replace function public.mk_status(p_order bigint, p_status text, p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare
  o record;
  st text;
begin
  st := lower(regexp_replace(coalesce(p_status, ''), '^wc-', ''));
  if st = '' or p_day is null then
    raise exception 'mk_book: a status needs a name and a day' using errcode = '22023';
  end if;
  select * into o from public.mk_orders where order_id = p_order for update;
  if o.order_id is null then return null; end if;
  if o.status is distinct from st then
    update public.mk_orders set status = st, status_day = p_day where order_id = p_order;
  end if;
  return public.mk_settle(p_order, p_day, st);
end $$;
revoke execute on function public.mk_status(bigint, text, date) from public, anon, authenticated;
grant execute on function public.mk_status(bigint, text, date) to service_role;

-- مرتجع: نصيب كل طرف منه بنسبة سطره، ومجموع مرتجعات السطر عمره ما يعدّيه.
create or replace function public.mk_refund(p_order bigint, p_refund bigint, p_day date, p_lines jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o record;
  l jsonb;
  s record;
  left_ numeric;
  amt numeric;
  ib numeric;
  w int := 0;
  k int := 0;
begin
  if p_day is null then raise exception 'mk_book: a refund with no day' using errcode = '22023'; end if;
  select * into o from public.mk_orders where order_id = p_order for update;
  if o.order_id is null then return null; end if;
  for l in select x from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x loop
    amt := coalesce((l->>'amount')::numeric, 0);
    if amt = 0 then continue; end if;
    select * into s from public.mk_shares where order_id = p_order and part = l->>'part';
    if s.part is null then
      raise exception 'mk_book: no line % in order %', l->>'part', p_order using errcode = '23503';
    end if;
    select s.total - coalesce(sum(f.amount), 0) into left_
      from public.mk_refunds f where f.order_id = p_order and f.part = s.part;
    if amt > left_ then
      raise exception 'mk_book: more than the line % of order %', s.part, p_order using errcode = '23514';
    end if;
    ib := round(s.ibtekr * amt / s.total);
    insert into public.mk_refunds (refund_id, part, order_id, day, amount, ibtekr, maker)
    values (p_refund, s.part, p_order, p_day, amt, ib, amt - ib)
    on conflict (refund_id, part) do nothing;
    if found then w := w + 1; else k := k + 1; end if;
  end loop;
  perform public.mk_settle(p_order, p_day, 'refund');
  return jsonb_build_object('written', w, 'kept', k);
end $$;
revoke execute on function public.mk_refund(bigint, bigint, date, jsonb) from public, anon, authenticated;
grant execute on function public.mk_refund(bigint, bigint, date, jsonb) to service_role;

-- الرصيد: مجموع الحركات اللي يومها ويوم استحقاقها لحد اليوم ده، فماضي بيفضل زي ما كان.
create or replace function public.mk_balance(p_vendor uuid, p_day date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(m.amount), 0) from public.mk_moves m
   where m.vendor_id = p_vendor and m.day <= p_day and m.due_day <= p_day
$$;
revoke execute on function public.mk_balance(uuid, date) from public, anon, authenticated;
grant execute on function public.mk_balance(uuid, date) to service_role;

/**
 * طلب سحب: الرصيد بيتحسب تاني، والطلب بيسجّل الحساب اللي الفلوس هتخرج منه.
 * @param p_account الحساب (إجباري للصرف، وبيتساب فاضي للتحصيل).
 * @param p_kind `payout` (افتراضي) أو `collect`.
 */
create or replace function public.mk_withdraw_ask(p_vendor uuid, p_amount numeric, p_day date, p_account text default null, p_kind text default 'payout') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb := public.mk_rules();
  n bigint;
begin
  if r is null then return jsonb_build_object('answer', 'settings'); end if;
  if p_day is null then raise exception 'mk_book: a request with no day' using errcode = '22023'; end if;
  if coalesce(p_kind, 'payout') not in ('payout', 'collect') then return jsonb_build_object('answer', 'kind'); end if;
  -- صرف من غير حساب مابيتسجّلش أصلاً: صف `waiting` مش قابل للموافقة بيسدّ على المبتكر كل طلب تاني
  if coalesce(p_kind, 'payout') = 'payout' and p_account is null then return jsonb_build_object('answer', 'account'); end if;
  perform pg_advisory_xact_lock(hashtext('mk_withdraw:' || p_vendor::text));
  if p_amount is null or p_amount < (r->>'least')::numeric then return jsonb_build_object('answer', 'least'); end if;
  if exists (select 1 from public.mk_withdraws w where w.vendor_id = p_vendor and w.status = 'waiting') then
    return jsonb_build_object('answer', 'already');
  end if;
  if p_amount > public.mk_balance(p_vendor, p_day) then return jsonb_build_object('answer', 'balance'); end if;
  insert into public.mk_withdraws (vendor_id, amount, status, asked_day, account, kind)
  values (p_vendor, p_amount, 'waiting', p_day, p_account, coalesce(p_kind, 'payout')) returning id into n;
  return jsonb_build_object('answer', 'waiting', 'id', n);
end $$;
revoke execute on function public.mk_withdraw_ask(uuid, numeric, date, text, text) from public, anon, authenticated;
grant execute on function public.mk_withdraw_ask(uuid, numeric, date, text, text) to service_role;

/**
 * قرار السحب: صرف من غير حساب مابيتوافقش (`account`)، والموافقة بتكتب حركة الكاش اللي خرجت من الحساب
 * في نفس المعاملة — مفيش موافقة من غير حركة. التحصيل مالوش حركة هنا (`acc_settle_collect` بتعمله).
 * @returns `approved` · `refused` · `decided` · `balance` · `account`
 */
create or replace function public.mk_withdraw_decide(p_id bigint, p_ok boolean, p_day date) returns text
language plpgsql security definer set search_path = public as $$
declare
  w record;
begin
  if p_day is null then raise exception 'mk_book: a decision with no day' using errcode = '22023'; end if;
  select * into w from public.mk_withdraws where id = p_id for update;
  if w.id is null then return null; end if;
  if w.status <> 'waiting' then return 'decided'; end if;
  if not coalesce(p_ok, false) then
    update public.mk_withdraws set status = 'refused', decided_day = p_day where id = p_id;
    return 'refused';
  end if;
  if w.kind = 'payout' and w.account is null then return 'account'; end if;
  if w.amount > public.mk_balance(w.vendor_id, p_day) then return 'balance'; end if;
  update public.mk_withdraws set status = 'approved', decided_day = p_day where id = p_id;
  insert into public.mk_moves (vendor_id, kind, ref, amount, day, due_day, why)
  values (w.vendor_id, 'withdraw', p_id::text, -w.amount, p_day, p_day, 'withdraw');
  if w.kind = 'payout' then
    insert into public.acc_account_moves (account, on_date, direction, amount, note, beneficiary_kind, beneficiary, vendor_id, withdraw_id)
    values (w.account, p_day, 'withdraw', w.amount, 'سحب مبتكر', 'vendor', w.vendor_id::text, w.vendor_id, p_id);
  end if;
  return 'approved';
end $$;
revoke execute on function public.mk_withdraw_decide(bigint, boolean, date) from public, anon, authenticated;
grant execute on function public.mk_withdraw_decide(bigint, boolean, date) to service_role;

-- رصيد البداية: اللي Dokan كان له، مرة واحدة، فوق الصفر أو تحته.
create or replace function public.mk_opening(p_vendor uuid, p_amount numeric, p_day date) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_day is null or p_amount is null then
    raise exception 'mk_book: an opening needs an amount and a day' using errcode = '22023';
  end if;
  insert into public.mk_moves (vendor_id, kind, ref, amount, day, due_day, why)
  values (p_vendor, 'opening', p_vendor::text, p_amount, p_day, p_day, 'opening')
  on conflict do nothing;
  if found then return 'written'; end if;
  return 'already';
end $$;
revoke execute on function public.mk_opening(uuid, numeric, date) from public, anon, authenticated;
grant execute on function public.mk_opening(uuid, numeric, date) to service_role;

-- ---------------------------------------------------------------- الحقوق

alter table public.mk_orders enable row level security;
alter table public.mk_shares enable row level security;
alter table public.mk_refunds enable row level security;
alter table public.mk_withdraws enable row level security;
alter table public.mk_moves enable row level security;
alter table public.site_rates enable row level security;

do $$ declare t text; begin
  foreach t in array array['mk_orders', 'mk_withdraws', 'mk_moves'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_select') then
      execute format($p$create policy %I on public.%I for select to authenticated using (
        (select public.has_perm('accounts.view')) <> 'N')$p$, t || '_select', t);
    end if;
  end loop;
  foreach t in array array['mk_shares', 'mk_refunds', 'site_rates'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_select') then
      execute format($p$create policy %I on public.%I for select to authenticated using (
        (select public.has_perm('accounts.view')) <> 'N'
        and (select public.has_perm('sensitive.commission')) = 'F')$p$, t || '_select', t);
    end if;
  end loop;
end $$;

revoke all on public.mk_orders, public.mk_shares, public.mk_refunds, public.mk_withdraws, public.mk_moves, public.site_rates
  from anon, authenticated, service_role;
grant select on public.mk_orders, public.mk_shares, public.mk_refunds, public.mk_withdraws, public.mk_moves
  to authenticated, service_role;
grant select on public.site_rates to authenticated;
grant select, insert on public.site_rates to service_role;

-- ---------------------------------------------------------------- اللي مسح الحسابات بيمسح الدفتر، ومايمسحش نسبة الموقع

create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'),
    ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'),
    ('orders', 'bosta_pickups'), ('orders', 'order_shipments'), ('orders', 'order_tracking'), ('orders', 'order_tracking_events'),
    ('orders', 'order_tracking_money'), ('accounts', 'bosta_cashouts'), ('vendors', 'vendors'), ('vendors', 'vendor_rates'),
    ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'),
    ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('vendors', 'maker_exec'), ('vendors', 'maker_exec_events'), ('products', 'products'), ('products', 'woo_categories'),
    ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'),
    ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'),
    ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'),
    ('accounts', 'acc_bad_debts'), ('accounts', 'acc_subscriptions'), ('accounts', 'mk_moves'), ('accounts', 'mk_refunds'),
    ('accounts', 'mk_shares'), ('accounts', 'mk_withdraws'), ('accounts', 'mk_orders'), ('inventory', 'inv_lots'),
    ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'),
    ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'), ('cs', 'cs_customers'), ('cs', 'cs_contacts'),
    ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'),
    ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'),
    ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'), ('cs', 'ar_approvals'), ('cs', 'ar_learned'), ('cs', 'ar_runs'),
    ('cs', 'ar_states'), ('tickets', 'tickets'), ('tickets', 'ticket_events'), ('marketing', 'mkt_campaigns'),
    ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'),
    ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'),
    ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'),
    ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'), ('hr', 'hr_attendance'), ('hr', 'hr_overtime'),
    ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'),
    ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'),
    ('hr', 'hr_ot_adjust'), ('hr', 'hr_payroll_edits'), ('hr', 'hr_tasks'), ('logs', 'activity_log'), ('logs', 'alerts'),
    ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'),
    ('logs', 'login_failures'), ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state'),
    ('logs', 'notif_ext_out'), ('logs', 'ai_phrases')
  ) v(section, tbl)
$$;
