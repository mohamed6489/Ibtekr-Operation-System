-- 0441_buyers_sheet: «شيت العملاء المشترين» — مين اشترى، بأي عربون، وإمتى، وبكام — للمساعد (Safwat 1 Jan:
-- «حضّر لي شيت بالعملاء اللي اشتروا مني قبل كده» · «العملاء اللي دفعوا بعربون» · «اللي اشتروا بدون عربون»؛
-- docs/superpowers/plans/2027-01-01-customers-buyers-sheet.md).
--
-- Decision 1 — the order is the row, not the customer: the sheet he asked for is «اسم · تواصل · رقم الأوردر · المبلغ · تاريخ
--   الشراء»، فالصف أوردر واحد لعميل واحد. صف العميل (الاسم وإجمالي شرائه) موجود في «العملاء» (cs_customers_list) —
--   وده مش بديله، ده تفصيله.
-- Decision 2 — «بعربون / بدون عربون» من حالة التأكيد اللي الشاشة بتقراها: «مؤكد بعربون» = deposit، «مؤكد بدون عربون» =
--   nodeposit، وأي حالة تانية (غير مؤكد / في انتظار الرد) = unconfirmed — مابتتحسبش عربون ولا بدون، وبتتعدّ لوحدها في الملخص.
--   نفس تعريف 0199 (cs_customers_more) — مصدر واحد للحالتين.
-- Decision 3 — «اشترى قبل كده» عدّ مش تاريخ: عميل عنده أوردر واحد في السيستم = أول شراء، وأكتر من واحد = اشترى قبل كده.
--   مش مربوط بفترة الشيت، فالسؤال ده ليه إجابة واحدة مهما اختار الفترة (ordersAll / firstOrder في كل صف).
-- Decision 4 — الأوردر الملغي والفاشل مش شراء: مابيدخلوش الشيت ولا العدّ (زي شاشة العملاء). المرتجع شراء — العميل دفع واستلم.
-- Decision 5 — الخصوصية: التليفون كامل للي عنده sensitive.customer_phone = F (نفس قاعدة orders_v)، وغيره مقنّع بـ mask_phone؛
--   والشيت كله ورا cs.view + orders.view (صلاحيات شاشة العملاء والأوردرات). واللي بيتبعت للمخ الخارجي بيتشال منه التليفون في
--   السيرفر (buyersModel) — رقم العميل مابيخرجش من السيستم أبدًا؛ والباقي بيتقري بموافقة على السؤال، زي «العملاء».
-- Read only: no table, no column, no policy, no write. Security definer behind the member's own two permissions.
-- The cost: مشية واحدة على orders في الفترة (orders_placed_at_idx) + تجميع على orders_norm_phone_idx للعميل الواحد.

create or replace function public.customers_buyers(
  p_from date default null, p_to date default null,
  p_confirm text default 'all', p_customer text default 'all',
  p_q text default null, p_limit int default 500)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_from date := coalesce(p_from, date '2000-01-01');
  v_to date := coalesce(p_to, v_today);
  v_full boolean := coalesce(public.has_perm('sensitive.customer_phone'), 'N') = 'F';
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_digits text := nullif(regexp_replace(coalesce(p_q, ''), '\D', '', 'g'), '');
  v_limit int := least(greatest(coalesce(p_limit, 500), 1), 5000);
begin
  if coalesce(public.has_perm('cs.view'), 'N') = 'N' then
    raise exception 'cs.view is needed' using errcode = '42501';
  end if;
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' then
    raise exception 'orders.view is needed' using errcode = '42501';
  end if;
  if p_confirm is null or p_confirm not in ('all', 'deposit', 'nodeposit') then
    raise exception 'invalid: confirm' using errcode = '22023';
  end if;
  if p_customer is null or p_customer not in ('all', 'first', 'repeat') then
    raise exception 'invalid: customer' using errcode = '22023';
  end if;
  if v_to < v_from or v_to - v_from > 14600 then
    raise exception 'invalid: range (from <= to, at most forty years)' using errcode = '22023';
  end if;

  return (
  with dg as (
    -- نفس norm_phone (0034) مكتوبة هنا مرة واحدة: الدالة مش بتتـinline، ونداءها لكل صف بيضاعف وقت القراية.
    -- التطابق مع 0034 مقصود: نفس الحروف العربية والفارسية بتتحوّل، ونفس الصفر اللي بيتزوّد للرقم العشري.
    select x.id, x.number, btrim(coalesce(x.customer_name, '')) as raw_name, x.total, x.deposit, x.confirm, x.status,
           (x.placed_at at time zone 'Africa/Cairo')::date as day,
           regexp_replace(translate(coalesce(x.customer_phone, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '\D', '', 'g') as d
    from public.orders x
    where x.deleted_at is null and x.status not in ('ملغي', 'فشل')
  ), base as (
    select dg.id, dg.number::text as number, dg.raw_name, dg.total, dg.deposit, dg.confirm, dg.status, dg.day,
           case when dg.d = '' then '' when char_length(dg.d) = 10 and left(dg.d, 1) = '1' then '0' || dg.d else dg.d end as phone
    from dg
  ), per as (
    -- كل عميل مرة واحدة: أول شراء ليه، وعدد أوردراته وإجماليها — من أول يوم في السيستم، مش من فترة الشيت
    select b.phone, min(b.day) as first_day, count(*) as orders_all, coalesce(sum(b.total), 0) as total_all
    from base b where b.phone <> '' group by b.phone
  ), o as (
    select b.* from base b where b.day between v_from and v_to
  ), nm as (
    -- اسم العميل من شاشة العملاء لما يكون مربوط بالرقم (وإلا اسم الأوردر)
    select c.phone, min(c.name) as name from public.cs_customers c
    where c.merged_into is null and c.phone is not null group by c.phone
  ), j as (
    select o.id, o.number, coalesce(nm.name, nullif(o.raw_name, ''), 'عميل') as name, o.phone, o.total, o.deposit, o.confirm, o.status, o.day,
           coalesce(per.first_day, o.day) as first_day,
           coalesce(per.orders_all, 1) as orders_all, coalesce(per.total_all, o.total) as total_all,
           case when o.confirm = 'مؤكد بعربون' then 'deposit'
                when o.confirm = 'مؤكد بدون عربون' then 'nodeposit'
                else 'unconfirmed' end as paid
    from o left join per on per.phone = o.phone left join nm on nm.phone = o.phone
  ), kept as (
    select * from j
    where (p_confirm = 'all' or j.paid = p_confirm)
      and (p_customer = 'all'
        or (p_customer = 'first' and j.orders_all <= 1)
        or (p_customer = 'repeat' and j.orders_all > 1))
      and (v_q is null or j.number ilike '%' || v_q || '%' or j.name ilike '%' || v_q || '%'
        or (v_full and v_digits is not null and j.phone like '%' || v_digits || '%'))
  )
  select jsonb_build_object(
    'period', jsonb_build_object('from', v_from, 'to', v_to),
    'filters', jsonb_build_object('confirm', p_confirm, 'customer', p_customer, 'q', v_q),
    'summary', (select jsonb_build_object(
        'orders', count(*),
        'buyers', count(distinct k.phone),
        'total', coalesce(sum(k.total), 0),
        'withDeposit', count(*) filter (where k.paid = 'deposit'),
        'withDepositTotal', coalesce(sum(k.total) filter (where k.paid = 'deposit'), 0),
        'withoutDeposit', count(*) filter (where k.paid = 'nodeposit'),
        'withoutDepositTotal', coalesce(sum(k.total) filter (where k.paid = 'nodeposit'), 0),
        'unconfirmed', count(*) filter (where k.paid = 'unconfirmed'),
        'firstBuyers', count(distinct k.phone) filter (where k.orders_all <= 1),
        'repeatBuyers', count(distinct k.phone) filter (where k.orders_all > 1),
        'firstDay', min(k.day), 'lastDay', max(k.day)) from kept k),
    'shown', (select count(*) from (select 1 from kept k limit v_limit) s),
    'limit', v_limit,
    'more', (select count(*) from kept) > v_limit,
    'phoneShown', case when v_full then 'full' else 'masked' end,
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'phone', case when v_full then s.phone else public.mask_phone(s.phone) end,
        'order', s.number,
        'total', s.total,
        'deposit', s.deposit,
        'date', s.day,
        'confirm', s.confirm,
        'paid', s.paid,
        'status', s.status,
        'firstOrder', s.first_day,
        'ordersAll', s.orders_all,
        'totalAll', s.total_all,
        'buyer', case when s.orders_all > 1 then 'repeat' else 'first' end) order by s.day desc, s.id desc)
      from (select * from kept k order by k.day desc, k.id desc limit v_limit) s), '[]'::jsonb),
    'basis', 'الشراء = أوردر مش ملغي ومش فاشل. الصف أوردر واحد. «بعربون» = حالة التأكيد «مؤكد بعربون»، و«بدون عربون» = «مؤكد بدون عربون»، وأي حالة تانية «مش مؤكد» ومابتتحسبش في الاتنين. «اشترى قبل كده» = عنده أكتر من أوردر في السيستم (مش مربوط بالفترة). التليفون كامل للي عنده صلاحية أرقام العملاء، وغيره مقنّع.'));
end $$;
revoke execute on function public.customers_buyers(date, date, text, text, text, int) from public, anon;
grant execute on function public.customers_buyers(date, date, text, text, text, int) to authenticated, service_role;

-- ---------------------------------------------------------------- the kinds a registry row may carry
-- The list is the superset of 0120's nine, this file's `buyers`, AM-010's `returns` (0438), AM-004's `pnl` / `review` (0437),
-- the assistants' delivery package's `plan` (0440) and `messages` — Claude's own list (answer-AM-012-v1, note 4), copied as it is on
-- purpose: the packages are delivered apart and any of them may land first. If another one lands AFTER this file, its own list must
-- take `buyers` with it — otherwise this line's cs row breaks its `add constraint` (loud: the migration stops, nothing half-written).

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

-- ---------------------------------------------------------------- the customer-service assistant reads it

update public.ai_agents
   set sees = (select array_agg(distinct x) from unnest(sees || array['buyers']::text[]) x),
       about = 'العملاء وأوردراتهم وشيت المشترين (بعربون / بدون) والطلبات المفتوحة — وبيكتبلك الردود',
       updated_at = now()
 where id = 'cs' and builtin;

-- ---------------------------------------------------------------- the rule it answers by (0125's list, seeded once)

insert into public.ai_agent_kb_defaults (key, kind, section, title, body, agents, sort) values
('cs.buyers', 'rules', 'العملاء والمشتريات', 'شيت العملاء المشترين — بعربون / بدون عربون', $k$لما يتطلب شيت عملاء أو قايمة مشترين، اقرا «شيت المشترين» (kind: buyers) الأول — ماتبنيش القايمة من ذاكرتك ولا من أرقام الأوردرات اللي شفتها قبل كده.
- الفلاتر اللي بتتمرر مع القراية: الفترة (from / to) · confirm: all | deposit (دفعوا بعربون) | nodeposit (اشتروا بدون عربون) · customer: all | first (أول شراء) | repeat (اشتروا قبل كده).
- الصف أوردر واحد: اسم العميل · التواصل · رقم الأوردر · المبلغ · التاريخ · نوع الدفع · نوع العميل. قول الصفوف اللي في الشيت — والشيت نفسه بيتعرض للمستخدم كامل بفلتر وتنزيل، فمتعدّش كل صف في الكلام.
- «بعربون» و«بدون عربون» حالتين مختلفتين: «مؤكد بعربون» و«مؤكد بدون عربون». اللي لسه «غير مؤكد» أو «في انتظار الرد» مش داخل في الاتنين — قوله لوحده لو موجود (unconfirmed).
- «اشترى قبل كده» = عنده أكتر من أوردر في السيستم (ordersAll أكبر من ١). «أول شراء» = أوردر واحد بس. مابتتغيرش مع فترة الشيت.
- الملغي والفاشل مش شراء ومش في الشيت أصلًا.
- التليفون: بيوصل مقنّع لو المستخدم مش من حقه يشوف أرقام العملاء — قول «الأرقام مقنّعة لصلاحيتك» وماتحاولش تجمّعها من مكان تاني. عميل من غير رقم مسجّل: قول «مفيش رقم مسجّل»، ماتخترعش رقم.
- الخصوصية: تليفونات العملاء مابتوصلكش أصلًا، وبيانات عميل ماتتكتبش في رد لعميل تاني — الشيت لصاحب الصلاحية بس.
- لو الشيت اتقصّ (more = true) قول «الشيت فيه أول N من M — ضيّق الفترة أو الفلتر» وماتقولش إنه كامل.$k$, '{cs}', 30)
on conflict (key) do update set kind = excluded.kind, section = excluded.section, title = excluded.title, body = excluded.body, agents = excluded.agents, sort = excluded.sort;

insert into public.ai_agent_kb (kind, section, title, body, agents, sort, def_key)
select d.kind, d.section, d.title, d.body, d.agents, 1000 + d.sort, d.key from public.ai_agent_kb_defaults d
where d.key = 'cs.buyers' and not d.seeded and not exists (select 1 from public.ai_agent_kb k where k.def_key = d.key);
update public.ai_agent_kb_defaults set seeded = true where key = 'cs.buyers' and not seeded;
