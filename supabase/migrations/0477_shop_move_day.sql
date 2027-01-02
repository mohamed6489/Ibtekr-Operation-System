-- 0477 · SF-043 · v1 · 2 يناير 2027
-- يوم النقل: سجل الخطوات، تبديل المنصة، أرقام جديدة للكتالوج، وتفريغ دفتر المبتكرين **قبل** الفتح بس.
-- **الرقم 0477 محجوز في `status.md` صف 119.** وفوق 0476 (أدوات النقل) و0431/0491.
--
-- **السجل append-only:** كل نداء بيكتب صف، ومفيش تحديث ولا مسح — «الخطوة نجحت» حقيقة اتقالت في وقتها،
--   ومابيتغيّرش بعد كده. القراية للأدمن.
-- **`shop_move_ledger_reset()` قفل مف:** بيشتغل بس والموقع **مش مفتوح** (`shop_mode.live = false`) والمنصة لسه
--   على `woo`. بعد الفتح بيرفض — لأن مسح دفتر فيه أوردرات حقيقية مش «رجوع»، ده فقد بيانات.

create table if not exists public.shop_move_log (
  id bigint generated always as identity primary key,
  step int not null,
  at timestamptz not null default now(),
  result text not null,
  note text,
  by_who uuid,
  constraint shop_move_log_step_key check (step between 1 and 20),
  constraint shop_move_log_result_key check (result in ('ok', 'failed', 'skipped'))
);
create index if not exists shop_move_log_step_idx on public.shop_move_log (step, at desc);

alter table public.shop_move_log enable row level security;
drop policy if exists shop_move_log_select on public.shop_move_log;
create policy shop_move_log_select on public.shop_move_log for select to authenticated
  using ((select public.is_admin()));
grant select on public.shop_move_log to authenticated;
grant select, insert on public.shop_move_log to service_role;
revoke all on public.shop_move_log from anon;
-- **مفيش grant للتحديث ولا للمسح** — ولا للأدمن: السجل بيتكتب ومابيتغيّرش.

comment on table public.shop_move_log is
  'سجل يوم النقل (SF-043 §3): صف لكل خطوة في وقتها، append-only — مفيش تحديث ولا مسح، والقراية للأدمن.';

/** كتابة خطوة في السجل. `service_role` بس: السكريبت هو اللي بيسجّل، مش الشاشة. */
create or replace function public.shop_move_step(p_step int, p_result text, p_note text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if p_step is null or p_step < 1 or p_step > 20 then
    raise exception 'step must be 1..20' using errcode = '22023';
  end if;
  if coalesce(p_result, '') not in ('ok', 'failed', 'skipped') then
    raise exception 'result must be ok, failed or skipped' using errcode = '22023';
  end if;
  insert into public.shop_move_log (step, result, note, by_who) values (p_step, p_result, p_note, auth.uid()) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.shop_move_step(int, text, text) from public, anon, authenticated;
grant execute on function public.shop_move_step(int, text, text) to service_role;

/** آخر نتيجة لكل خطوة — اللي `run.mjs` بيقرا منه قبل ما يبدأ اللي بعدها. */
create or replace function public.shop_move_done(p_step int)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('result', l.result, 'at', l.at, 'note', l.note)
       from public.shop_move_log l where l.step = p_step order by l.at desc, l.id desc limit 1),
    '{}'::jsonb)
$$;
revoke execute on function public.shop_move_done(int) from public, anon;
grant execute on function public.shop_move_done(int) to authenticated, service_role;

/** تبديل المنصة: `woo` ↔ `system`. بيرجّع `{ from, to }`، وبيرفض نفس القيمة. */
create or replace function public.shop_move_platform(p_to text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_from text;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  if coalesce(p_to, '') not in ('woo', 'system') then
    raise exception 'platform must be woo or system' using errcode = '22023';
  end if;
  select coalesce(data->>'platform', 'woo') into v_from from public.settings where section = 'store';
  v_from := coalesce(v_from, 'woo');
  if v_from = p_to then
    raise exception 'the platform is already %', p_to using errcode = '22023';
  end if;
  insert into public.settings (section, data) values ('store', jsonb_build_object('platform', p_to))
  on conflict (section) do update set data = public.settings.data || jsonb_build_object('platform', p_to);
  return jsonb_build_object('from', v_from, 'to', p_to);
end $$;
revoke execute on function public.shop_move_platform(text) from public, anon;
grant execute on function public.shop_move_platform(text) to authenticated, service_role;

/** أرقام الكتالوج والصفحات: تبدأ من آخر رقم + 1000، عشان أرقام الحي ماتتصادمش مع أرقام التجربة. */
create or replace function public.shop_move_numbers()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cat bigint; v_page bigint; v_max_cat bigint; v_max_page bigint;
begin
  if not (select public.is_admin()) then
    raise exception 'no permission: admin' using errcode = '42501';
  end if;
  select coalesce(max(id), 0) into v_max_cat from public.sf_terms;
  select coalesce(max(id), 0) into v_max_page from public.shop_docs;
  v_cat := greatest(v_max_cat, 100000000) + 1000;
  v_page := greatest(v_max_page, 1000) + 1000;
  perform setval('public.shop_catalog_no_seq', v_cat, false);
  perform setval('public.shop_page_no_seq', v_page, false);
  return jsonb_build_object('catalog', v_cat, 'page', v_page);
end $$;
revoke execute on function public.shop_move_numbers() from public, anon;
grant execute on function public.shop_move_numbers() to authenticated, service_role;

/**
 * قفل مف: تفريغ دفتر المبتكرين قبل الفتح.
 * **بيشتغل بس والموقع مش مفتوح** (`shop_mode.live = false`) **والمنصة لسه `woo`**.
 * بعد الفتح بيرفض — مسح دفتر فيه أوردرات حقيقية مش رجوع.
 */
create or replace function public.shop_move_ledger_reset()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_live boolean; v_platform text; n_orders int; n_moves int;
begin
  select coalesce((select live from public.shop_mode where one), false) into v_live;
  select coalesce(data->>'platform', 'woo') into v_platform from public.settings where section = 'store';
  v_platform := coalesce(v_platform, 'woo');
  if v_live or v_platform = 'system' then
    raise exception 'the ledger is live — reset is for the trial only (live=%, platform=%)', v_live, v_platform using errcode = '42501';
  end if;
  select count(*)::int into n_orders from public.mk_orders;
  select count(*)::int into n_moves from public.mk_moves;
  delete from public.mk_refunds;
  delete from public.mk_shares;
  delete from public.mk_moves;
  delete from public.mk_withdraws;
  delete from public.mk_orders;
  return jsonb_build_object('orders', n_orders, 'moves', n_moves);
end $$;
revoke execute on function public.shop_move_ledger_reset() from public, anon, authenticated;
grant execute on function public.shop_move_ledger_reset() to service_role;

comment on function public.shop_move_ledger_reset() is
  'تفريغ دفتر المبتكرين قبل الفتح (SF-043 خطوة 4): بيرفض لو الموقع مفتوح أو المنصة system. اللي بيتشال: mk_orders · mk_shares · mk_moves · mk_refunds · mk_withdraws.';
