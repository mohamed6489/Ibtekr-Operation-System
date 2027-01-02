-- SF-042 · 0471 — حسابات المبتكرين من الدفتر: `dokan_balances` و`dokan_withdrawals` بقوا **مرآة** لـ`mk_*`
-- على منصة `system`. الشاشة والبوابة مابيتغيّروش: بيقروا نفس الجدولين زي ما هم.
-- **الرقم 0471 مش `0412`:** 0412 فاضي على الشجرة، والبريف قال 0471.
-- **اقرا:** بريف SF-042 §2 · 0019 (`dokan_balances`/`dokan_withdrawals`) · 0452 (`mk_*`) · 0459 (قراية المنصة).

/**
 * منصة المتجر من الإعدادات — نفس قراية 0459: `system` وإلا `woo`.
 * @returns `'system'` أو `'woo'`.
 */
create or replace function public.mk_platform() returns text
language sql stable set search_path = public as $$
  select case when coalesce((select s.data ->> 'platform' from public.settings s where s.section = 'store'), 'woo') = 'system'
              then 'system' else 'woo' end;
$$;

/**
 * يوم القاهرة — الرصيد بيتحسب بيومه، مش بساعة السيرفر (C7).
 * @returns تاريخ اليوم في القاهرة.
 */
create or replace function public.mk_cairo_day() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$;

/**
 * أرقام مبتكر واحد للجدولين: الرصيد من `mk_balance`، والمكسب والمبيعات والأوردرات من `mk_shares`.
 * @returns `{ balance, earning, sales, orders }` — الأرقام بتاعة يوم `p_day`.
 */
create or replace function public.mk_mirror_figures(p_vendor uuid, p_day date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'balance', public.mk_balance(p_vendor, p_day),
    'earning', coalesce((select sum(s.maker) from public.mk_shares s
                          join public.mk_orders o on o.order_id = s.order_id
                         where o.vendor_id = p_vendor), 0),
    'sales', coalesce((select sum(s.total) from public.mk_shares s
                        join public.mk_orders o on o.order_id = s.order_id
                       where o.vendor_id = p_vendor), 0),
    'orders', coalesce((select count(distinct s.order_id) from public.mk_shares s
                         join public.mk_orders o on o.order_id = s.order_id
                        where o.vendor_id = p_vendor), 0));
$$;

/**
 * مبتكر واحد في الجدولين: بيكتب بس اللي اتغيّر. الصف اللي زي ما هو مابيتلمسش (ولا `synced_at` بيتحرك)،
 * عشان المرآة تتشغّل كل ما حركة تتضاف من غير ما تكتب ألف صف من غير سبب.
 * @returns عدد الصفوف اللي اتكتبت (0 لو مفيش فرق).
 */
create or replace function public.mk_mirror_one(p_vendor uuid, p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_woo bigint;
  v_fig jsonb;
  v_old public.dokan_balances;
  v_w int := 0;
  r record;
  v_status text;
begin
  select v.woo_vendor_id into v_woo from public.vendors v where v.id = p_vendor;
  if v_woo is null then return 0; end if;
  v_fig := public.mk_mirror_figures(p_vendor, p_day);
  select * into v_old from public.dokan_balances b where b.vendor_id = p_vendor;
  if v_old.vendor_id is null
     or v_old.balance is distinct from (v_fig ->> 'balance')::numeric
     or v_old.earning is distinct from (v_fig ->> 'earning')::numeric
     or v_old.sales is distinct from (v_fig ->> 'sales')::numeric
     or v_old.orders is distinct from (v_fig ->> 'orders')::int then
    insert into public.dokan_balances (vendor_id, woo_vendor_id, balance, earning, sales, orders, synced_at)
    values (p_vendor, v_woo, (v_fig ->> 'balance')::numeric, (v_fig ->> 'earning')::numeric,
      (v_fig ->> 'sales')::numeric, (v_fig ->> 'orders')::int, now())
    on conflict (vendor_id) do update set woo_vendor_id = excluded.woo_vendor_id, balance = excluded.balance,
      earning = excluded.earning, sales = excluded.sales, orders = excluded.orders, synced_at = excluded.synced_at;
    v_w := v_w + 1;
  end if;
  -- السحب: أرقامنا من 10,000,000 عشان ماتركبش على طلبات Dokan القديمة اللي في نفس الجدول
  for r in select * from public.mk_withdraws w where w.vendor_id = p_vendor order by w.id loop
    v_status := case r.status when 'waiting' then 'pending' when 'approved' then 'approved' else 'rejected' end;
    if exists (select 1 from public.dokan_withdrawals d where d.id = 10000000 + r.id
                and d.status = v_status and d.amount = r.amount) then continue; end if;
    insert into public.dokan_withdrawals (id, woo_vendor_id, vendor_id, amount, charge, receivable, status,
      method, requested_at, synced_at)
    values (10000000 + r.id, v_woo, p_vendor, r.amount, 0, r.amount, v_status, null, r.created_at, now())
    on conflict (id) do update set amount = excluded.amount, receivable = excluded.receivable,
      status = excluded.status, vendor_id = excluded.vendor_id, synced_at = excluded.synced_at;
    v_w := v_w + 1;
  end loop;
  return v_w;
end $$;

/**
 * المرآة: المبتكرين اللي اتغيّروا (أو الكل) من الدفتر للجدولين. **مابتعملش حاجة لو المنصة مش `system`** —
 * على `woo` الجدولين بتوع Dokan، والمرآة كانت هتدوس عليهم.
 * @returns عدد الصفوف اللي اتكتبت.
 */
create or replace function public.mk_mirror(p_vendors uuid[] default null, p_day date default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  -- `p_day` للاختبار: المرآة «النهارده» في الشغل، وبتتقاس على يوم الحالة في 42.2
  v_day date := coalesce(p_day, public.mk_cairo_day());
  v_w int := 0;
  r record;
begin
  if public.mk_platform() <> 'system' then return 0; end if;
  for r in select v.id from public.vendors v
            where v.woo_vendor_id is not null
              and (p_vendors is null or v.id = any (p_vendors))
            order by v.id loop
    v_w := v_w + public.mk_mirror_one(r.id, v_day);
  end loop;
  return v_w;
end $$;


/**
 * كشف الحساب من الدفتر، بنفس شكل صفوف Dokan: `{date, type, title, debit, credit, balance, ref}`، وأول صف
 * «رصيد افتتاحي» = الرصيد قبل `p_from` (نفس قاعدة `statementRows`). المدين = اللي دخل للمبتكر، والدائن = اللي خرج.
 * @returns مصفوفة JSON بترتيب اليوم.
 */
create or replace function public.mk_statement(p_vendor uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_bal numeric := public.mk_balance(p_vendor, p_from - 1);
  v_rows jsonb := jsonb_build_array(jsonb_build_object('date', p_from, 'type', 'opening_balance',
    'title', 'Opening Balance', 'debit', 0, 'credit', 0, 'balance', v_bal, 'ref', null));
  r record;
  v_debit numeric;
  v_credit numeric;
begin
  for r in select m.* from public.mk_moves m
            where m.vendor_id = p_vendor and m.day between p_from and p_to
            order by m.day, m.id loop
    v_debit := greatest(r.amount, 0);
    v_credit := greatest(-r.amount, 0);
    v_bal := v_bal + r.amount;
    v_rows := v_rows || jsonb_build_object('date', r.day,
      'type', case r.kind when 'withdraw' then 'dokan_withdraw' when 'refund' then 'dokan_refund'
                          when 'opening' then 'opening_balance' else 'dokan_orders' end,
      'title', case r.kind when 'withdraw' then 'Withdraw #' || r.ref when 'refund' then 'Refund #' || r.ref
                           else 'Order ' || coalesce(r.ref, '') end,
      'debit', v_debit, 'credit', v_credit, 'balance', v_bal, 'ref', r.ref);
  end loop;
  return v_rows;
end $$;


/**
 * فكّ قفل تشغيلة التحصيل: `maker_collect_claim` بياخد الليس، وده بيحطّه. `sync_state` مش من جداول الدفتر،
 * بس الليس بتاعته — والدالة دي بتخلي التحصيل على `system` يقفلها زي ما woo-sync بيعمل.
 * @returns عدد الصفوف اللي اتغيّرت (0 لو مفيش ليس).
 */
create or replace function public.mk_collect_release() returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  update public.sync_state set value = value - 'running_at', updated_at = now()
   where key = 'maker_collect' and value ? 'running_at';
  get diagnostics v = row_count;
  return v;
end $$;

/**
 * الـtrigger: أي حركة أو سحب جديد بيحرّك مرآة صاحبه بس — مش الدفتر كله.
 * @returns trigger.
 */
create or replace function public.mk_mirror_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.mk_mirror(array[coalesce(new.vendor_id, old.vendor_id)]);
  return null;
end $$;

drop trigger if exists mk_moves_mirror on public.mk_moves;
create trigger mk_moves_mirror after insert on public.mk_moves
for each row execute function public.mk_mirror_touch();

drop trigger if exists mk_withdraws_mirror on public.mk_withdraws;
create trigger mk_withdraws_mirror after insert or update of status on public.mk_withdraws
for each row execute function public.mk_mirror_touch();

revoke execute on function public.mk_platform() from public, anon, authenticated;
revoke execute on function public.mk_cairo_day() from public, anon, authenticated;
revoke execute on function public.mk_mirror_figures(uuid, date) from public, anon, authenticated;
revoke execute on function public.mk_mirror_one(uuid, date) from public, anon, authenticated;
revoke execute on function public.mk_mirror(uuid[], date) from public, anon, authenticated;
grant execute on function public.mk_mirror(uuid[], date) to service_role;
grant execute on function public.mk_mirror_one(uuid, date) to service_role;
grant execute on function public.mk_mirror_figures(uuid, date) to service_role;
grant execute on function public.mk_platform() to service_role;
grant execute on function public.mk_cairo_day() to service_role;
revoke execute on function public.mk_collect_release() from public, anon, authenticated;
grant execute on function public.mk_collect_release() to service_role;
revoke execute on function public.mk_mirror_touch() from public, anon, authenticated;
revoke execute on function public.mk_statement(uuid, date, date) from public, anon, authenticated;
grant execute on function public.mk_statement(uuid, date, date) to service_role;

-- ---------------------------------------------------------------- السحب: الحساب اللي الفلوس بتخرج منه (0143)
-- طلب الصرف بيسجّل الحساب اللي الفلوس بتخرج منه؛ التحصيل (`collect`) مالوش حساب لأنه مش صرف لحساب برّه.
-- `kind` هو اللي بيفرّق الاتنين — مش مين اللي نادى الدالة.
alter table public.mk_withdraws add column if not exists account text
  check (account is null or account in ('حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية'));
alter table public.mk_withdraws add column if not exists kind text not null default 'payout'
  check (kind in ('payout', 'collect'));
