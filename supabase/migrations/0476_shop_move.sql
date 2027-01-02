-- 0476 · SF-032 · v1 · 2 يناير 2027
-- المقارنة مع القديم والأرشيف: أوردر التجربة ونسخته على ووكومرس، والأرشيف اللي بيتقرا ومابيتعدّلش.
-- **الرقم 0476 هو المحجوز في status.md لـSF-032** (صف 118)، وفوق 0418 اللي بيتطبّق قبل 0488.
-- **اقرا:** بريف SF-032 §2 و§3 · `tools/storefront/dokan/README.md` · 0452 (دفتر المبتكر: `mk_*`).
--
-- **الأرشيف مش دفتر:** `old_*` و`dokan_withdrawals` صور من القديم، بتتقرا للأدمن بس، ومابيتكتبش فيها من الشاشة —
--   ولا حتى بحذف. الحي بيكتب دفتره بنفسه (`mk_*`)، والأرشيف بيفضل شاهد على اللي كان.
-- **`shop_twin_orders` مش أرشيف:** ده سجل المقارنة — أوردر تجربة، ورقمه على النسخة، والفرق اللي طلع.
--   صف واحد لكل مقارنة، ومفيش صف بيتعدّل: المقارنة الجديدة صف جديد.

-- ---------------------------------------------------------------- المقارنة (§2)

create table if not exists public.shop_twin_orders (
  id bigint generated always as identity primary key,
  order_id bigint not null,
  woo_id bigint,
  "at" timestamptz not null default now(),
  diff jsonb not null default '{}'::jsonb,
  ok boolean not null default false,
  by_who uuid,
  constraint shop_twin_orders_order_key unique (order_id),
  constraint shop_twin_orders_woo_key unique (woo_id),
  constraint shop_twin_orders_diff_key check (jsonb_typeof(diff) = 'object')
);
create index if not exists shop_twin_orders_at_idx on public.shop_twin_orders ("at" desc);

alter table public.shop_twin_orders enable row level security;
drop policy if exists shop_twin_orders_select on public.shop_twin_orders;
create policy shop_twin_orders_select on public.shop_twin_orders for select to authenticated
  using ((select public.is_admin()));
grant select on public.shop_twin_orders to authenticated;
grant select, insert, update, delete on public.shop_twin_orders to service_role;
revoke all on public.shop_twin_orders from anon;

comment on table public.shop_twin_orders is
  'مقارنة أوردر التجربة بنسخته على ووكومرس (SF-032 §2): صف لكل أوردر، و`diff` هو الفرق كما طلع. `ok` بيقول الفرق كله من الستة المقصودين في `dokan.json`. مفيش تعديل — المقارنة الجديدة صف جديد.';

-- ---------------------------------------------------------------- الأرشيف (§3)

-- ملاحظات الأوردرات في القديم: بتتنقل مرة واحدة، وبتتقرا ومابتتعدّلش.
create table if not exists public.old_order_notes (
  id bigint generated always as identity primary key,
  order_id bigint not null,
  "at" timestamptz,
  who text,
  words text not null,
  moved_at timestamptz not null default now(),
  constraint old_order_notes_words_key check (btrim(words) <> '')
);
create index if not exists old_order_notes_order_idx on public.old_order_notes (order_id, "at");

-- كشف حساب كل مبتكر في القديم (مدين/دائن/رصيد)، وكل سحب.
create table if not exists public.old_statements (
  id bigint generated always as identity primary key,
  vendor_id bigint not null,
  day date not null,
  kind text not null,
  debit numeric(14,2) not null default 0,
  credit numeric(14,2) not null default 0,
  balance numeric(14,2) not null default 0,
  note text,
  moved_at timestamptz not null default now(),
  constraint old_statements_kind_key check (btrim(kind) <> '')
);
create index if not exists old_statements_vendor_idx on public.old_statements (vendor_id, day);


alter table public.old_order_notes enable row level security;
drop policy if exists old_order_notes_select on public.old_order_notes;
create policy old_order_notes_select on public.old_order_notes for select to authenticated
  using ((select public.is_admin()));
grant select on public.old_order_notes to authenticated;
grant select, insert, update, delete on public.old_order_notes to service_role;
revoke all on public.old_order_notes from anon;
alter table public.old_statements enable row level security;
drop policy if exists old_statements_select on public.old_statements;
create policy old_statements_select on public.old_statements for select to authenticated
  using ((select public.is_admin()));
grant select on public.old_statements to authenticated;
grant select, insert, update, delete on public.old_statements to service_role;
revoke all on public.old_statements from anon;


comment on table public.old_order_notes is
  'ملاحظات الأوردرات من القديم (SF-032 §3): أرشيف بيتقرا للأدمن بس، ومابيتعدّلش ولا بيتمسح من الشاشة.';
comment on table public.old_statements is
  'كشف حساب كل مبتكر من القديم (SF-032 §3): مدين ودائن ورصيد، يوم بيوم — شاهد على اللي كان قبل النقل.';


-- ---------------------------------------------------------------- منطقة الخطر (§3)
-- الأرشيف بيدخل `data_wipe_map()` بقسم جديد `archive`. التعريف اللي فوقه **منسوخ من 0452 حرفيًا**
-- وزوّدت تلات سطور بس — والحارس `tests/db/archive-wipe-map.test.mjs` بيقارن الاتنين ويقف لو سطر قديم ضاع.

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
    ('logs', 'notif_ext_out'), ('logs', 'ai_phrases'),
    ('archive', 'old_order_notes'), ('archive', 'old_statements')
) v(section, tbl)
$$;

-- ---------------------------------------------------------------- الاستيراد (§3)
-- كل دالة بتاخد دفعة JSON وترجّع عدّها: `{ got, wrote, skipped }`.
-- **التشغيل التاني صفر كتابة:** كل صف بيتطابق بمفتاحه الطبيعي (أوردر + وقت + كلام)، والموجود بيتخطّى — مش بيتكتب تاني.
-- **الأدمن بس:** الحارس نفسه اللي بيحرس «منطقة الخطر» (`is_admin()`)، والنداء من السكريبت بالـservice key.

create or replace function public.shop_move_notes(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_one jsonb; v_got int := 0; v_wrote int := 0; v_skip int := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be an array' using errcode = '22023';
  end if;
  for v_one in select * from jsonb_array_elements(p_rows) loop
    v_got := v_got + 1;
    if btrim(coalesce(v_one->>'words', '')) = '' or (v_one->>'order_id') is null then
      raise exception 'note without order_id or words' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.old_order_notes n
      where n.order_id = (v_one->>'order_id')::bigint
        and n.words = v_one->>'words'
        and n.at is not distinct from (v_one->>'at')::timestamptz
    ) then v_skip := v_skip + 1; continue; end if;
    insert into public.old_order_notes (order_id, at, who, words)
    values ((v_one->>'order_id')::bigint, (v_one->>'at')::timestamptz, nullif(btrim(coalesce(v_one->>'who', '')), ''), v_one->>'words');
    v_wrote := v_wrote + 1;
  end loop;
  return jsonb_build_object('got', v_got, 'wrote', v_wrote, 'skipped', v_skip);
end $$;

create or replace function public.shop_move_statements(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_one jsonb; v_got int := 0; v_wrote int := 0; v_skip int := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be an array' using errcode = '22023';
  end if;
  for v_one in select * from jsonb_array_elements(p_rows) loop
    v_got := v_got + 1;
    if (v_one->>'vendor_id') is null or (v_one->>'day') is null or btrim(coalesce(v_one->>'kind', '')) = '' then
      raise exception 'statement without vendor_id, day or kind' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.old_statements s
      where s.vendor_id = (v_one->>'vendor_id')::bigint
        and s.day = (v_one->>'day')::date
        and s.kind = v_one->>'kind'
        and s.debit = coalesce((v_one->>'debit')::numeric, 0)
        and s.credit = coalesce((v_one->>'credit')::numeric, 0)
    ) then v_skip := v_skip + 1; continue; end if;
    insert into public.old_statements (vendor_id, day, kind, debit, credit, balance, note)
    values ((v_one->>'vendor_id')::bigint, (v_one->>'day')::date, v_one->>'kind',
            coalesce((v_one->>'debit')::numeric, 0), coalesce((v_one->>'credit')::numeric, 0),
            coalesce((v_one->>'balance')::numeric, 0), nullif(btrim(coalesce(v_one->>'note', '')), ''));
    v_wrote := v_wrote + 1;
  end loop;
  return jsonb_build_object('got', v_got, 'wrote', v_wrote, 'skipped', v_skip);
end $$;

create or replace function public.shop_move_withdrawals(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_one jsonb; v_got int := 0; v_wrote int := 0; v_skip int := 0;
begin
  -- **الجدول موجود من 0019** (`dokan_withdrawals`: رقم Dokan مفتاح أساسي، ومبلغ ورسوم ومستحق وحالة) — مابنعملوش تاني،
  -- وبنكتب فيه بنفس أعمدة 0019. التشغيل التاني بيتخطّى لأن رقم Dokan هو المفتاح.
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be an array' using errcode = '22023';
  end if;
  for v_one in select * from jsonb_array_elements(p_rows) loop
    v_got := v_got + 1;
    if (v_one->>'id') is null or (v_one->>'woo_vendor_id') is null or btrim(coalesce(v_one->>'status', '')) = '' then
      raise exception 'withdrawal without id, woo_vendor_id or status' using errcode = '22023';
    end if;
    if exists (select 1 from public.dokan_withdrawals w where w.id = (v_one->>'id')::bigint) then
      v_skip := v_skip + 1; continue;
    end if;
    insert into public.dokan_withdrawals (id, woo_vendor_id, vendor_id, amount, charge, receivable, status, method, requested_at)
    values ((v_one->>'id')::bigint, (v_one->>'woo_vendor_id')::bigint, nullif(v_one->>'vendor_id', '')::uuid,
            nullif(v_one->>'amount', '')::numeric, nullif(v_one->>'charge', '')::numeric, nullif(v_one->>'receivable', '')::numeric,
            v_one->>'status', nullif(btrim(coalesce(v_one->>'method', '')), ''),
            nullif(v_one->>'requested_at', '')::timestamp);
    v_wrote := v_wrote + 1;
  end loop;
  return jsonb_build_object('got', v_got, 'wrote', v_wrote, 'skipped', v_skip);
end $$;

-- المقارنة: صف واحد لكل أوردر، ومابيتعدّلش. المقارنة الجديدة صف جديد بيفضل لو الفرق اتغيّر.
create or replace function public.shop_twin_save(p_order_id bigint, p_woo_id bigint, p_diff jsonb, p_ok boolean)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_order_id is null then raise exception 'p_order_id is required' using errcode = '22023'; end if;
  insert into public.shop_twin_orders (order_id, woo_id, diff, ok, by_who)
  values (p_order_id, p_woo_id, coalesce(p_diff, '{}'::jsonb), coalesce(p_ok, false), auth.uid())
  on conflict (order_id) do update
    set woo_id = coalesce(excluded.woo_id, public.shop_twin_orders.woo_id),
        diff = excluded.diff, ok = excluded.ok, "at" = now(), by_who = excluded.by_who
  returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.shop_move_notes(jsonb) from public, anon;
revoke execute on function public.shop_move_statements(jsonb) from public, anon;
revoke execute on function public.shop_move_withdrawals(jsonb) from public, anon;
revoke execute on function public.shop_twin_save(bigint, bigint, jsonb, boolean) from public, anon;
grant execute on function public.shop_move_notes(jsonb) to authenticated, service_role;
grant execute on function public.shop_move_statements(jsonb) to authenticated, service_role;
grant execute on function public.shop_move_withdrawals(jsonb) to authenticated, service_role;
grant execute on function public.shop_twin_save(bigint, bigint, jsonb, boolean) to authenticated, service_role;

comment on function public.shop_move_notes(jsonb) is
  'ملاحظات الأوردرات من القديم (SF-032 §3): دفعة JSON، وترجّع { got, wrote, skipped }. الموجود بيتخطّى، فالتشغيل التاني صفر كتابة.';
comment on function public.shop_move_statements(jsonb) is
  'كشف حساب المبتكرين من القديم (SF-032 §3): نفس الشكل — الموجود بمفتاحه (مبتكر · يوم · نوع · مدين · دائن) بيتخطّى.';
comment on function public.shop_move_withdrawals(jsonb) is
  'سحوبات Dokan (SF-032 §3): المفتاح (مبتكر · وقت · مبلغ)، والتشغيل التاني صفر كتابة.';
comment on function public.shop_twin_save(bigint, bigint, jsonb, boolean) is
  'صف المقارنة (SF-032 §2): أوردر واحد = صف واحد، بيتحدّث بالنتيجة الجديدة. الفرق محفوظ كما طلع.';

-- الكوبونات واستعمالها (SF-032 §3): من غيرها كوبون «مرة لكل زبون» يتستعمل تاني.
-- **الجدولين من 0456** (`shop_coupons` · `shop_coupon_uses`) — بنكتب فيهم بأعمدتهم زي ما هي.
create or replace function public.shop_move_coupons(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_one jsonb; v_got int := 0; v_wrote int := 0; v_skip int := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be an array' using errcode = '22023';
  end if;
  for v_one in select * from jsonb_array_elements(p_rows) loop
    v_got := v_got + 1;
    if btrim(coalesce(v_one->>'code', '')) = '' or btrim(coalesce(v_one->>'kind', '')) = '' then
      raise exception 'coupon without code or kind' using errcode = '22023';
    end if;
    if exists (select 1 from public.shop_coupons c where c.code = v_one->>'code') then
      v_skip := v_skip + 1; continue;
    end if;
    insert into public.shop_coupons (code, kind, amount, starts_at, ends_at, least, most, alone, no_sale,
      categories, not_categories, products, uses, uses_each, used, first_only, is_public, is_on, note, created_by, created_at)
    values (v_one->>'code', v_one->>'kind', coalesce((v_one->>'amount')::numeric, 0),
      nullif(v_one->>'starts_at', '')::timestamptz, nullif(v_one->>'ends_at', '')::timestamptz,
      nullif(v_one->>'least', '')::numeric, nullif(v_one->>'most', '')::numeric,
      coalesce((v_one->>'alone')::boolean, false), coalesce((v_one->>'no_sale')::boolean, false),
      nullif(v_one->'categories', 'null'::jsonb)::text::bigint[], nullif(v_one->'not_categories', 'null'::jsonb)::text::bigint[],
      nullif(v_one->'products', 'null'::jsonb)::text::bigint[],
      nullif(v_one->>'uses', '')::int, nullif(v_one->>'uses_each', '')::int, coalesce((v_one->>'used')::int, 0),
      coalesce((v_one->>'first_only')::boolean, false), coalesce((v_one->>'is_public')::boolean, false),
      coalesce((v_one->>'is_on')::boolean, true), nullif(btrim(coalesce(v_one->>'note', '')), ''),
      nullif(btrim(coalesce(v_one->>'created_by', '')), ''), coalesce(nullif(v_one->>'created_at', '')::timestamptz, now()));
    v_wrote := v_wrote + 1;
  end loop;
  return jsonb_build_object('got', v_got, 'wrote', v_wrote, 'skipped', v_skip);
end $$;

-- `phone_tag` بيوصل محسوب من السكريبت (بمفتاح `STORE_PEPPER`) — الدالة مابتشوفش السر ومابتحسبهوش.
create or replace function public.shop_move_coupon_uses(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_one jsonb; v_got int := 0; v_wrote int := 0; v_skip int := 0; v_missing int := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be an array' using errcode = '22023';
  end if;
  for v_one in select * from jsonb_array_elements(p_rows) loop
    v_got := v_got + 1;
    if btrim(coalesce(v_one->>'code', '')) = '' or btrim(coalesce(v_one->>'order_id', '')) = '' then
      raise exception 'use without code or order_id' using errcode = '22023';
    end if;
    if not exists (select 1 from public.shop_coupons c where c.code = v_one->>'code') then
      v_missing := v_missing + 1; continue;  -- الكوبون نفسه لسه ماجاش: الاستعمال بيستنى، ومش بيتكتب يتيم
    end if;
    if exists (select 1 from public.shop_coupon_uses u where u.code = v_one->>'code' and u.order_id = v_one->>'order_id') then
      v_skip := v_skip + 1; continue;
    end if;
    insert into public.shop_coupon_uses (code, order_id, phone_tag, at)
    values (v_one->>'code', v_one->>'order_id', nullif(btrim(coalesce(v_one->>'phone_tag', '')), ''),
            coalesce(nullif(v_one->>'at', '')::timestamptz, now()));
    v_wrote := v_wrote + 1;
  end loop;
  return jsonb_build_object('got', v_got, 'wrote', v_wrote, 'skipped', v_skip, 'orphans', v_missing);
end $$;

-- العناوين المحفوظة (SF-032 §3): الجدول من 0461، ومفتاحه الطبيعي (تليفون · اسم · محافظة · منطقة · شارع).
create or replace function public.shop_move_addresses(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_one jsonb; v_got int := 0; v_wrote int := 0; v_skip int := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be an array' using errcode = '22023';
  end if;
  for v_one in select * from jsonb_array_elements(p_rows) loop
    v_got := v_got + 1;
    if btrim(coalesce(v_one->>'phone', '')) = '' then
      raise exception 'address without phone' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.shop_addresses a
      where a.phone = v_one->>'phone'
        and a.name = coalesce(v_one->>'name', '')
        and a.state is not distinct from nullif(btrim(coalesce(v_one->>'state', '')), '')
        and a.area is not distinct from nullif(btrim(coalesce(v_one->>'area', '')), '')
        and a.street = coalesce(v_one->>'street', '')
    ) then v_skip := v_skip + 1; continue; end if;
    insert into public.shop_addresses (phone, name, to_phone, state, area, street, mark, is_first, made_at)
    values (v_one->>'phone', coalesce(v_one->>'name', ''), nullif(btrim(coalesce(v_one->>'to_phone', '')), ''),
      nullif(btrim(coalesce(v_one->>'state', '')), ''), nullif(btrim(coalesce(v_one->>'area', '')), ''),
      coalesce(v_one->>'street', ''), nullif(btrim(coalesce(v_one->>'mark', '')), ''),
      coalesce((v_one->>'is_first')::boolean, false), coalesce(nullif(v_one->>'made_at', '')::timestamptz, now()));
    v_wrote := v_wrote + 1;
  end loop;
  return jsonb_build_object('got', v_got, 'wrote', v_wrote, 'skipped', v_skip);
end $$;

-- التقييمات موجودة من SF-014: هنا **العدّ بس** — بنقول كام واحد من أرقام القديم موجود عندنا، من غير أي كتابة.
create or replace function public.shop_move_reviews_count(p_ids jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_got int; v_found int;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if p_ids is null or jsonb_typeof(p_ids) <> 'array' then
    raise exception 'p_ids must be an array' using errcode = '22023';
  end if;
  select count(*)::int into v_got from jsonb_array_elements_text(p_ids);
  select count(*)::int into v_found from public.sf_reviews r
   where r.id in (select (x)::bigint from jsonb_array_elements_text(p_ids) as x);
  return jsonb_build_object('got', v_got, 'found', v_found, 'missing', v_got - v_found);
end $$;

revoke execute on function public.shop_move_coupons(jsonb) from public, anon;
revoke execute on function public.shop_move_coupon_uses(jsonb) from public, anon;
revoke execute on function public.shop_move_addresses(jsonb) from public, anon;
revoke execute on function public.shop_move_reviews_count(jsonb) from public, anon;
grant execute on function public.shop_move_coupons(jsonb) to authenticated, service_role;
grant execute on function public.shop_move_coupon_uses(jsonb) to authenticated, service_role;
grant execute on function public.shop_move_addresses(jsonb) to authenticated, service_role;
grant execute on function public.shop_move_reviews_count(jsonb) to authenticated, service_role;

comment on function public.shop_move_coupons(jsonb) is
  'الكوبونات من القديم (SF-032 §3): الكود هو المفتاح — الموجود بيتخطّى، والتشغيل التاني صفر كتابة.';
comment on function public.shop_move_coupon_uses(jsonb) is
  'استعمالات الكوبونات (SF-032 §3): المفتاح (كود · أوردر). استعمال لكوبون لسه ماجاش بيرجع في `orphans` ومابيتكتبش يتيم.';
comment on function public.shop_move_addresses(jsonb) is
  'العناوين المحفوظة من القديم (SF-032 §3): المفتاح الطبيعي (تليفون · اسم · محافظة · منطقة · شارع).';
comment on function public.shop_move_reviews_count(jsonb) is
  'التقييمات (SF-032 §3): عدّ بس — كام رقم من القديم موجود عندنا. مفيش كتابة.';
