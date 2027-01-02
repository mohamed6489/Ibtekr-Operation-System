-- 0439_returns_reasons: «التشغيل الذكي» بيقرا سبب المرتجع وسبب الإلغاء من السجل اللي السيستم بيكتبه أصلًا — `returns`
-- (0007 / 0018) — قبل ما يرد (Safwat 1 Jan: «مساعد التشغيل لما يتسأل يقرا الأسباب دي الأول ويجاوب بيها»؛
-- docs/superpowers/plans/2027-01-01-ops-return-reasons.md).
--
-- Decision 1 — the ledger, not the order's jsonb: `orders.cancel` / `orders.ret` / `order_items.ret` hold the latest value only
--   (the screens read them through IBOrders.reasonOf), while `returns` holds one row per recorded event — its kind, its reason, its
--   note, its date — and a reason filled in a later write gets its row too (the trigger's own condition). One source, one answer.
-- Decision 2 — the four kinds never mix: order_cancel (a cancellation's reason) · order_refund (a return's) · item_to_stock /
--   item_to_vendor (a line's own return). A line that went back with its order's reason (decision 15: the sub-order form takes
--   the order's reason and hides the field) carries the same text — `sameAsOrder` says so, and it is not a second cause.
-- Decision 3 — a case with nothing written says so: an order that closed as «ملغي» / «استرجاع» in the period with no matching
--   returns row is counted in `withoutReason` and listed by its number — never a reason that is not in the system.
-- Decision 4 — the day: coalesce(on_date, (at at time zone 'Africa/Cairo')::date) — the date on the form, else the day it was
--   written; the period filters on that day, and the closed-without-reason list on the status change's own day
--   (sales_orders_base.changed_on — 0193 / 0244, the day the sales count an order with).
-- Decision 5 — one call, two questions: p_order null = the period (counts by kind and by reason, the most frequent first, and
--   what is missing); p_order = one order's recorded reasons, order level and its lines.
-- Read only: no table, no column, no policy, no write. Security definer behind the member's own permission (orders.view — the one
--   `returns`' own policy asks), so the assistant reads exactly what the member may read and nothing more.
-- The cost: `returns` by order_id and sales_orders_base over the period — one call per message, nothing stored (the light rule).

create or replace function public.returns_reasons(p_from date, p_to date, p_order bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_labels jsonb := '{"order_cancel": "سبب الإلغاء", "order_refund": "سبب الاسترجاع", "item_to_stock": "سبب مرتجع للمخزن", "item_to_vendor": "سبب مرتجع للمبتكر"}'::jsonb;
  v_out jsonb;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' then
    raise exception 'orders.view is needed' using errcode = '42501';
  end if;
  if p_order is null and (p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700) then
    raise exception 'the range is from <= to, at most ten years' using errcode = '22023';
  end if;

  -- one order: what is written for it, order level and lines
  if p_order is not null then
    with o as (
      select x.id, x.number::text as number, x.status, x.total, (x.placed_at at time zone 'Africa/Cairo')::date as placed_on
      from public.orders x where x.id = p_order and x.deleted_at is null
    ), r as (
      select rt.id, rt.kind, rt.item_id, btrim(rt.reason) as reason,
             nullif(btrim(coalesce(rt.note, '')), '') as note,
             coalesce(rt.on_date, (rt.at at time zone 'Africa/Cairo')::date) as day
      from public.returns rt where rt.order_id = p_order
    ), orr as (
      select r.reason from r where r.item_id is null and r.kind = 'order_refund' order by r.id desc limit 1
    )
    select jsonb_build_object(
      'found', true,
      'order', jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'total', o.total, 'placed', o.placed_on),
      'recorded', exists (select 1 from r),
      'cancel', (select jsonb_build_object('label', v_labels -> 'order_cancel', 'reason', r.reason, 'note', r.note, 'date', r.day)
                 from r where r.kind = 'order_cancel' and r.item_id is null order by r.id desc limit 1),
      'refund', (select jsonb_build_object('label', v_labels -> 'order_refund', 'reason', r.reason, 'note', r.note, 'date', r.day)
                 from r where r.kind = 'order_refund' and r.item_id is null order by r.id desc limit 1),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
                    'item', r.item_id, 'name', i.name, 'status', i.status, 'kind', r.kind, 'label', v_labels -> r.kind,
                    'reason', r.reason, 'note', r.note, 'date', r.day,
                    'sameAsOrder', coalesce(r.reason, '') <> '' and r.reason = coalesce((select orr.reason from orr), ''))
                  order by r.id)
                from r left join public.order_items i on i.id = r.item_id where r.item_id is not null), '[]'::jsonb),
      'missing', coalesce((select jsonb_agg(v.m) from (values
                    (case when o.status = 'ملغي' and not exists (select 1 from r where r.kind = 'order_cancel' and r.item_id is null) then 'سبب الإلغاء' end),
                    (case when o.status = 'استرجاع' and not exists (select 1 from r where r.kind = 'order_refund' and r.item_id is null) then 'سبب الاسترجاع' end)
                  ) v(m) where v.m is not null), '[]'::jsonb),
      'note', case when not exists (select 1 from r) then 'مفيش سبب مسجّل للأوردر ده' end
    ) into v_out
    from o;
    return coalesce(v_out, jsonb_build_object('found', false, 'order', p_order, 'note', 'مفيش أوردر بالرقم ده'));
  end if;

  -- the period: what was written, by kind and by reason, and what closed with nothing
  with rr as (
    select rt.id, rt.order_id, rt.item_id, rt.kind, btrim(rt.reason) as reason,
           coalesce(rt.on_date, (rt.at at time zone 'Africa/Cairo')::date) as day
    from public.returns rt join public.orders ro on ro.id = rt.order_id and ro.deleted_at is null -- a deleted order's reason is not counted
    where coalesce(rt.on_date, (rt.at at time zone 'Africa/Cairo')::date) between p_from and p_to
      and coalesce(btrim(rt.reason), '') <> ''
  ), closed as (
    select b.id, b.status, b.changed_on, o.number::text as number
    from public.sales_orders_base() b
    join public.orders o on o.id = b.id
    where b.status in ('ملغي', 'استرجاع') and b.changed_on between p_from and p_to and o.deleted_at is null
  ), gone as (
    select c.id, c.status, c.changed_on, c.number
    from closed c
    where not exists (
      select 1 from public.returns rt
      where rt.order_id = c.id and rt.item_id is null
        and rt.kind = case c.status when 'ملغي' then 'order_cancel' else 'order_refund' end)
  ), byr as (
    select rr.kind, rr.reason, count(*) as n, count(distinct rr.order_id) as orders from rr group by rr.kind, rr.reason
  ), rec as (
    select rr.id, rr.kind, rr.reason, rr.day, o.number::text as number
    from rr join public.orders o on o.id = rr.order_id
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'basis', 'السبب من سجل المرتجعات والإلغاءات — بيتكتب لما حالة الأوردر أو السطر بتتغيّر بسبب. اليوم = تاريخ الفورم، وإلا يوم الكتابة. سبب الإلغاء وسبب الاسترجاع ومرتجع السطر تلات حاجات منفصلة مابتخلطش. اللي اتقفل من غير سبب بيتعدّ لوحده.',
    'totals', jsonb_build_object(
      'cancel', (select count(*) from rr where rr.kind = 'order_cancel'),
      'refund', (select count(*) from rr where rr.kind = 'order_refund'),
      'itemToStock', (select count(*) from rr where rr.kind = 'item_to_stock'),
      'itemToVendor', (select count(*) from rr where rr.kind = 'item_to_vendor'),
      'ordersClosed', (select count(*) from closed),
      'withoutReason', (select count(*) from gone)),
    'cancel', jsonb_build_object(
      'count', (select count(*) from rr where rr.kind = 'order_cancel'),
      'byReason', coalesce((select jsonb_agg(jsonb_build_object('reason', b.reason, 'count', b.n, 'orders', b.orders) order by b.n desc, b.reason)
                            from byr b where b.kind = 'order_cancel'), '[]'::jsonb),
      'withoutReason', (select count(*) from gone where gone.status = 'ملغي'),
      'missingSample', coalesce((select jsonb_agg(s.number order by s.changed_on desc)
                                 from (select number, changed_on from gone where status = 'ملغي' order by changed_on desc limit 10) s), '[]'::jsonb)),
    'refund', jsonb_build_object(
      'count', (select count(*) from rr where rr.kind = 'order_refund'),
      'byReason', coalesce((select jsonb_agg(jsonb_build_object('reason', b.reason, 'count', b.n, 'orders', b.orders) order by b.n desc, b.reason)
                            from byr b where b.kind = 'order_refund'), '[]'::jsonb),
      'withoutReason', (select count(*) from gone where gone.status = 'استرجاع'),
      'missingSample', coalesce((select jsonb_agg(s.number order by s.changed_on desc)
                                 from (select number, changed_on from gone where status = 'استرجاع' order by changed_on desc limit 10) s), '[]'::jsonb)),
    'items', jsonb_build_object(
      'count', (select count(*) from rr where rr.kind in ('item_to_stock', 'item_to_vendor')),
      'byReason', coalesce((select jsonb_agg(jsonb_build_object('kind', b.kind, 'reason', b.reason, 'count', b.n, 'orders', b.orders) order by b.n desc, b.reason)
                            from byr b where b.kind in ('item_to_stock', 'item_to_vendor')), '[]'::jsonb)),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('order', s.number, 'kind', s.kind, 'label', v_labels -> s.kind, 'reason', s.reason, 'date', s.day)
                                         order by s.day desc, s.id desc)
                        from (select * from rec order by day desc, id desc limit 15) s), '[]'::jsonb)
  ) into v_out;
  return v_out;
end
$$;
revoke execute on function public.returns_reasons(date, date, bigint) from public, anon;
grant execute on function public.returns_reasons(date, date, bigint) to authenticated, service_role;

-- ---------------------------------------------------------------- the kinds a registry row may carry
-- AM-004 v3 (`0437_ai_sees_pnl`) is already on `main` and re-adds this same check; this file runs after it. Claude 2 Jan (v4 #3):
-- the list here is the whole list, the same one in both places and the same one `0437` carries — orders · vendors · customers ·
-- tickets · tasks · expenses · sales · inventory · hr · messages · pnl · review · plan · returns · buyers. Nothing is taken away from
-- any row: this package only adds `returns`, and the `stock` row below keeps everything it already has (v4 #2).

alter table public.ai_agents drop constraint if exists ai_agents_sees_check;
alter table public.ai_agents add constraint ai_agents_sees_check
  check (sees <@ array['orders','vendors','customers','tickets','tasks','expenses','sales','inventory','hr','messages','pnl','review','plan','returns','buyers']::text[]);

-- ---------------------------------------------------------------- the writer: the same list

create or replace function public.ai_agent_save(p jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id text; v_cur public.ai_agents; v_new boolean; v_name text; v_icon text; v_perm text; v_sees text[]; v_role text; v_about text; v_intro text; v_instr text;
  v_s jsonb := '[]'::jsonb; x jsonb; t text;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid: body' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_object_keys(p) k where k not in ('id', 'name', 'icon', 'perm', 'sees', 'role', 'about', 'intro', 'instructions', 'suggestions')) then raise exception 'invalid: key' using errcode = '22023'; end if;
  v_id := nullif(btrim(coalesce(p ->> 'id', '')), '');
  v_new := v_id is null;
  if not v_new then
    select * into v_cur from public.ai_agents where id = v_id;
    if not found then raise exception 'agent not found' using errcode = 'P0002'; end if;
  end if;
  v_name := btrim(coalesce(p ->> 'name', v_cur.name, ''));
  if char_length(v_name) < 2 or char_length(v_name) > 40 or v_name ~ '[<>]' then raise exception 'invalid: name' using errcode = '22023'; end if;
  v_icon := coalesce(nullif(btrim(coalesce(p ->> 'icon', '')), ''), v_cur.icon, 'sparkle');
  if v_icon !~ '^[A-Za-z]{2,20}$' then raise exception 'invalid: icon' using errcode = '22023'; end if;
  if not v_new and v_cur.builtin then v_perm := v_cur.perm; v_sees := v_cur.sees;
  else
    v_perm := coalesce(nullif(p ->> 'perm', ''), v_cur.perm);
    if v_perm is null or v_perm not in ('marketing.view', 'inventory.view', 'cs.view', 'vendors.view', 'accounts.view', 'hr.view', 'orders.view', 'products.view', 'tickets.view', 'reports.view') then raise exception 'invalid: perm' using errcode = '22023'; end if;
    if p ? 'sees' then
      if jsonb_typeof(p -> 'sees') <> 'array' then raise exception 'invalid: sees' using errcode = '22023'; end if;
      select coalesce(array_agg(distinct v), '{}') into v_sees from jsonb_array_elements_text(p -> 'sees') v;
      if not (v_sees <@ array['orders','vendors','customers','tickets','tasks','expenses','sales','inventory','hr','messages','pnl','review','plan','returns','buyers']::text[]) then raise exception 'invalid: sees' using errcode = '22023'; end if;
    else v_sees := coalesce(v_cur.sees, '{}'); end if;
  end if;
  v_role := case when p ? 'role' then nullif(btrim(coalesce(p ->> 'role', '')), '') else v_cur.role end;
  if v_role is not null and (char_length(v_role) < 2 or char_length(v_role) > 60 or v_role ~ '[<>]') then raise exception 'invalid: role' using errcode = '22023'; end if;
  v_about := btrim(coalesce(p ->> 'about', v_cur.about, ''));
  if char_length(v_about) > 300 or v_about ~ '[<>]' then raise exception 'invalid: about' using errcode = '22023'; end if;
  v_intro := btrim(coalesce(p ->> 'intro', v_cur.intro, ''));
  if char_length(v_intro) > 600 or v_intro ~ '[<>]' then raise exception 'invalid: intro' using errcode = '22023'; end if;
  v_instr := btrim(coalesce(p ->> 'instructions', v_cur.instructions, ''));
  if char_length(v_instr) > 4000 or v_instr ~ '[<>]' then raise exception 'invalid: instructions' using errcode = '22023'; end if;
  if p ? 'suggestions' then
    if jsonb_typeof(p -> 'suggestions') <> 'array' or jsonb_array_length(p -> 'suggestions') > 8 then raise exception 'invalid: suggestions' using errcode = '22023'; end if;
    for x in select * from jsonb_array_elements(p -> 'suggestions') loop
      t := btrim(coalesce(x #>> '{}', ''));
      if jsonb_typeof(x) <> 'string' or t = '' or char_length(t) > 80 or t ~ '[<>]' then raise exception 'invalid: suggestions' using errcode = '22023'; end if;
      v_s := v_s || to_jsonb(t);
    end loop;
  else v_s := coalesce(v_cur.suggestions, '[]'::jsonb); end if;
  if v_new then
    if (select count(*) from public.ai_agents where not builtin and archived_at is null) >= 30 then raise exception 'invalid: count' using errcode = '22023'; end if;
    v_id := 'c_' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
    insert into public.ai_agents (id, name, icon, perm, sees, role, about, intro, instructions, suggestions, builtin, sort)
      values (v_id, v_name, v_icon, v_perm, v_sees, v_role, v_about, v_intro, v_instr, v_s, false, coalesce((select max(sort) from public.ai_agents), 0) + 10);
  else
    update public.ai_agents set name = v_name, icon = v_icon, perm = v_perm, sees = v_sees, role = v_role, about = v_about, intro = v_intro,
      instructions = v_instr, suggestions = v_s, updated_at = now() where id = v_id;
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), case when v_new then 'ai.agent.add' else 'ai.agent.save' end, 'ai_agents', v_id, jsonb_build_object('keys', (select jsonb_agg(k order by k) from jsonb_object_keys(p) k where k <> 'id')));
  return v_id;
end
$$;
revoke execute on function public.ai_agent_save(jsonb) from public, anon;
grant execute on function public.ai_agent_save(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- the operations assistant reads them

update public.ai_agents
   set sees = (select array_agg(distinct x) from unnest(sees || array['returns']::text[]) x),
       about = 'الأوردرات والشحن والمتأخر والمخزن والتجميع والمرتجعات وأسبابها وشغل فريق العمليات — ورفع المنتجات',
       updated_at = now()
 where id = 'stock' and builtin;

-- ---------------------------------------------------------------- the rule it answers by (0125's list, seeded once)

insert into public.ai_agent_kb_defaults (key, kind, section, title, body, agents, sort) values
('stock.reasons', 'rules', 'المرتجعات والإلغاءات', 'سبب المرتجع وسبب الإلغاء من السجل', $k$قبل ما تجاوب عن مرتجع أو إلغاء، اقرا السبب المسجّل في بياناتك (سجل الأسباب اللي بيتكتب لما الحالة بتتغيّر بسبب) — ماتخمّنش سبب من نفسك.
- حالة واحدة: هات سببها المسجّل زي ما هو — «ملغي» سببها «سبب الإلغاء»، و«استرجاع» سببها «سبب الاسترجاع»، والسطر اللي رجع له سبب السطر.
- التلاتة منفصلين: سبب الإلغاء وسبب الاسترجاع ومرتجع السطر ماتخلطهمش في إجابة واحدة، وماتنسبش سبب إلغاء لمرتجع.
- أكتر من واحد: عدّهم وقول الأكثر تكرارًا بعدده، وبعده اللي بعده — من الأكثر للأقل.
- السطر اللي رجع بسبب الأوردر نفسه (sameAsOrder) مش سبب تاني: قول «بسبب الأوردر» وماتعدّهوش مرتين.
- مفيش سبب مسجّل: قول «مفيش سبب مسجّل» واسم الحالة ورقم الأوردر، واقترح إن الفريق يسجّله من الأوردر. عمرك ما تقول «غالبًا» ولا تخترع سبب.
- الأسباب بتتسجّل للمرتجع والملغي بس — المكتمل وقيد الشحن مالهمش سبب بطبيعتهم، فماتسألش عليهم ولا تعتبر النقص مشكلة.
- «أخرى: …» نص حر كتبه الفريق — انقله زي ما هو.
- مكان السبب في الشاشة: الأوردر نفسه (سجل الأوردر)، وفي التقارير «أوردرات ملغية».$k$, '{stock}', 20)
on conflict (key) do update set kind = excluded.kind, section = excluded.section, title = excluded.title, body = excluded.body, agents = excluded.agents, sort = excluded.sort;

insert into public.ai_agent_kb (kind, section, title, body, agents, sort, def_key)
select d.kind, d.section, d.title, d.body, d.agents, 1000 + d.sort, d.key from public.ai_agent_kb_defaults d
where d.key = 'stock.reasons' and not d.seeded and not exists (select 1 from public.ai_agent_kb k where k.def_key = d.key);
update public.ai_agent_kb_defaults set seeded = true where key = 'stock.reasons' and not seeded;

-- ---------------------------------------------------------------- the count by status and by carrier
-- «عندنا كام أوردر قيد الشحن؟» · «إيه حالة الأوردرات؟» · «كام أوردر مع بوستا؟» (Safwat 1 Jan): the live count of every order by its
-- own status, and of the open shipments by the company carrying them. No period: the question is «النهاردة»، والعدّ بالفترة هو اللي
-- قراية الأوردرات بترد عليه أصلًا. `orders_v` بتستثني المحذوف، والعدّ بيستثنيه برضه؛ والسفينة المفتوحة = `order_tracking`
-- `finished_at is null` (0236 — صف لكل أوردر، وشركة الشحن من `shipping_companies` 0238/0253).
-- «مرتجع» في المبيعات = أوردر «ملغي» رجعت شحنته (came_back — 0244)؛ العدّ بيعدّه لوحده عشان الرقمين مايتخانقوش قدام صفوت.
-- Read only: no table, no column, no policy. Security definer behind orders.view (نفس شرط قراءة الأوردرات).

create or replace function public.orders_counts()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_out jsonb;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' then
    raise exception 'orders.view is needed' using errcode = '42501';
  end if;
  with o as (
    select x.id, x.status, nullif(btrim(coalesce(x.status_custom, '')), '') as custom, coalesce(x.came_back, false) as back
    from public.orders x where x.deleted_at is null
  ), tr as ( -- an order split over more than one parcel is one order with its carrier (order_tracking_part), so orders are counted, not rows
    select t.company, coalesce(t.stage, '—') as stage, count(distinct t.order_id) as n
    from public.order_tracking t
    join public.orders x on x.id = t.order_id and x.deleted_at is null
    where t.finished_at is null
    group by t.company, coalesce(t.stage, '—')
  ), carrier as (
    select tr.company as id, coalesce(c.name, tr.company) as name,
           (select count(distinct t.order_id) from public.order_tracking t join public.orders x on x.id = t.order_id and x.deleted_at is null
             where t.finished_at is null and t.company is not distinct from tr.company) as orders,
           jsonb_object_agg(tr.stage, tr.n) as stages
    from tr left join public.shipping_companies c on c.id = tr.company
    group by tr.company, c.name
  )
  select jsonb_build_object(
    'at', to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI'),
    'total', (select count(*) from o),
    'byStatus', coalesce((select jsonb_object_agg(q.s, q.n) from (select o.status as s, count(*) as n from o group by o.status) q), '{}'::jsonb),
    'open', (select count(*) from o where o.status not in ('مكتمل', 'ملغي', 'استرجاع', 'فشل')),
    'closed', (select count(*) from o where o.status in ('مكتمل', 'ملغي', 'استرجاع', 'فشل')),
    'byCustom', coalesce((select jsonb_object_agg(q.custom, q.n) from (select o.custom, count(*) as n from o where o.custom is not null group by o.custom) q), '{}'::jsonb),
    'returned', (select count(*) from o where o.status = 'ملغي' and o.back),
    'carriers', coalesce((select jsonb_agg(jsonb_build_object('company', carrier.id, 'name', carrier.name, 'orders', carrier.orders, 'stages', carrier.stages)
                                          order by carrier.orders desc, carrier.id) from carrier), '[]'::jsonb),
    'withCarrier', (select count(distinct t.order_id) from public.order_tracking t join public.orders x on x.id = t.order_id and x.deleted_at is null where t.finished_at is null),
    'inTransitWithoutCarrier', (select count(*) from o where o.status = 'قيد الشحن'
                                 and not exists (select 1 from public.order_tracking t where t.order_id = o.id and t.finished_at is null)),
    'note', 'الأعداد لحظية على كل الأوردرات مش على فترة. «مرتجع» في المبيعات = أوردر «ملغي» رجعت شحنته، وبيتعدّ لوحده. والأوردر اللي «قيد الشحن» من غير شركة شحن مسجّلة ليه رقم لوحده.'
  ) into v_out;
  return v_out;
end
$$;
revoke execute on function public.orders_counts() from public, anon;
grant execute on function public.orders_counts() to authenticated, service_role;

-- ---------------------------------------------------------------- the rule it counts by

insert into public.ai_agent_kb_defaults (key, kind, section, title, body, agents, sort) values
('stock.counts', 'rules', 'الأوردرات', 'العدّ بالحالة وشركة الشحن من الأرقام اللحظية', $k$أي سؤال «كام أوردر في …» أو «إيه حالة الأوردرات» بيتجاوب من الأعداد اللحظية (live) اللي معاك في بياناتك — كل الأوردرات مش فترة، ووقتها مكتوب في at. ماتعدّش من صفوف الفترة وماتقدّرش.
- الحالات اللي تسألها: قيد الانتظار · جاري التنفيذ · جاهز للشحن · قيد الشحن · معلّق (دي المفتوحة) · مكتمل · ملغي · استرجاع · فشل.
- «كام مع بوستا؟» (أو أي شركة): من carriers — عدد الأوردرات المفتوحة معاها، وتقسيم المراحل اللي عندها. الشركة اللي مش في القايمة = صفر معاها.
- «قيد الشحن» من غير شركة مسجّلة رقم لوحده (inTransitWithoutCarrier) — قوله كملاحظة، مش كخطأ في العدّ.
- «مرتجع» في المبيعات غير «ملغي»: أوردر «ملغي» رجعت شحنته بيتعدّ في returned، وقوله لو سأل عن الفرق.
- الأرقام دي لحظية: لو السؤال عن فترة، عدّ من صفوف الفترة اللي معاك وقول إنه عدّ الفترة مش لحظة.$k$, '{stock}', 25)
on conflict (key) do update set kind = excluded.kind, section = excluded.section, title = excluded.title, body = excluded.body, agents = excluded.agents, sort = excluded.sort;

insert into public.ai_agent_kb (kind, section, title, body, agents, sort, def_key)
select d.kind, d.section, d.title, d.body, d.agents, 1000 + d.sort, d.key from public.ai_agent_kb_defaults d
where d.key = 'stock.counts' and not d.seeded and not exists (select 1 from public.ai_agent_kb k where k.def_key = d.key);
update public.ai_agent_kb_defaults set seeded = true where key = 'stock.counts' and not seeded;

-- ---------------------------------------------------------------- the rule every report follows (Safwat 1 Jan)
-- «أي تقرير يطلع شيت — جدول بفلاتر، مش نص في الشات. ولازم صفوت يقدر يشاركه أو ينزّله (CSV/Excel)»: the page already has the
-- report («تفاصيل» تحت الرد) with the tables, «مشاركة» و«تنزيل Excel» (28-app.js: aiReport / aiExcel على قرايات get_data) —
-- the rule tells every assistant to answer short in the chat and leave the table to that report, and to read the data in the same
-- turn so the report is full. A team-wide item (agents '{}' = every assistant).

insert into public.ai_agent_kb_defaults (key, kind, section, title, body, agents, sort) values
('team.sheet', 'rules', 'الفريق كله', 'أي تقرير = شيت (جدول + تنزيل/مشاركة)', $k$أي تقرير بيطلّعه أي مساعد = شيت، مش كلام في الشات.
- الشات: ٢–٣ سطور — الخلاصة، والرقم المهم، والفلاتر اللي استخدمتها (الفترة · الحالة · الشركة · المبتكر). مفيش جدول طويل في الشات.
- التفاصيل في «تفاصيل» تحت الرد: جداول بأعمدة واضحة وصفوف، وفوقها العضو «ينزّل Excel» أو «يشارك». قول له إن الجدول هناك.
- عشان الشيت يطلع مليان: أي سؤال تقرير بيتقرا بـ get_data في نفس الدور (مش من الذاكرة ولا من رد قديم)، وكل قايمة أو عدّ لازم يبقى ليها صفوف — مش رقم واحد بس.
- العدّ بالحالة أو بشركة الشحن: الرقم في سطر، وكل حالة وكل شركة في الشيت.
- البيانات ناقصة أو مرفوضة: قول كده في سطر، وماتعرضش جدول فاضي على إنه صفر.$k$, '{}', 15)
on conflict (key) do update set kind = excluded.kind, section = excluded.section, title = excluded.title, body = excluded.body, agents = excluded.agents, sort = excluded.sort;

insert into public.ai_agent_kb (kind, section, title, body, agents, sort, def_key)
select d.kind, d.section, d.title, d.body, d.agents, 1000 + d.sort, d.key from public.ai_agent_kb_defaults d
where d.key = 'team.sheet' and not d.seeded and not exists (select 1 from public.ai_agent_kb k where k.def_key = d.key);
update public.ai_agent_kb_defaults set seeded = true where key = 'team.sheet' and not seeded;
