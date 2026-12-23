-- 0288 — «جاهز للشحن»: the maker says his piece is ready, the team says where it goes (Safwat 23 Dec, maker portal v2 decision 11 —
-- «المبتكر يقول بس جاهز للشحن واحنا نحدد للمخزن او للعميل … تضيفها في التنبيهات و التقارير وتعمل بيها تنبيه للعمليات و الشحن»;
-- docs/superpowers/plans/2026-12-23-maker-portal-v2.md):
--   1. a product status «جاهز للشحن» added the way the admin adds one (settings «lists».statusAdded.sub, right after «قيد التنفيذ» in
--      statusOrder when the admin keeps an order) — so it is an alert option and a report by itself (0278: dyn 'sub'), a choice in
--      the orders page, and status_added_ok accepts it on order_items. The portal writes it on the maker's own line only (portal
--      `line_status`); the team then moves it to «جاهز للشحن من المبتكر للعميل» / «للمخزن».
--   2. one alert rule for «العمليات والشحن» on it (makers › الأوردرات الفرعية › جاهز للشحن): instant, on the bell, until the line
--      leaves the status — next to the admin's other «الأوردرات الفرعية» rules, else under «المبتكرين».
-- Re-runnable: the status is added once, the rule once (an admin's own rule on the same state is left alone).

-- (1) the status
do $$
declare v jsonb; v_add jsonb; v_ord jsonb; i int;
begin
  insert into public.settings (section, data) values ('lists', '{}'::jsonb) on conflict (section) do nothing;
  select data into v from public.settings where section = 'lists';
  v_add := coalesce(v -> 'statusAdded', '{}'::jsonb);
  if not coalesce(jsonb_typeof(v_add -> 'sub') = 'array' and (v_add -> 'sub') ? 'جاهز للشحن', false) then
    v_add := jsonb_set(v_add, '{sub}', coalesce(case when jsonb_typeof(v_add -> 'sub') = 'array' then v_add -> 'sub' end, '[]'::jsonb) || '["جاهز للشحن"]'::jsonb);
    v := jsonb_set(v, '{statusAdded}', v_add);
  end if;
  -- the admin's order of the list (display only): right after «قيد التنفيذ», else at the end
  v_ord := v -> 'statusOrder' -> 'sub';
  if jsonb_typeof(v_ord) = 'array' and not v_ord ? 'جاهز للشحن' then
    select o.n into i from jsonb_array_elements_text(v_ord) with ordinality o(s, n) where o.s = 'قيد التنفيذ';
    v_ord := case when i is null then v_ord || '["جاهز للشحن"]'::jsonb
                  else (select jsonb_agg(x order by k) from (
                          select e.s as x, e.n * 2 as k from jsonb_array_elements_text(v_ord) with ordinality e(s, n)
                          union all select 'جاهز للشحن', i * 2 + 1) z) end;
    v := jsonb_set(v, '{statusOrder,sub}', v_ord);
  end if;
  update public.settings set data = v, updated_at = now() where section = 'lists' and data is distinct from v;
end $$;

-- (2) the alert rule for «العمليات والشحن»
do $$
declare m uuid; s uuid;
begin
  if not exists (select 1 from public.notif_sections) then return; end if;
  if exists (select 1 from public.notif_rules where element = 'makers' and type = 'subs' and state = 'جاهز للشحن') then return; end if;
  -- the sub-section: where the admin keeps the «الأوردرات الفرعية» rules, else «الأوردرات الفرعية» under «المبتكرين», else a new one
  select r.section_id into s from public.notif_rules r where r.element = 'makers' and r.type = 'subs' order by r.created_at, r.id limit 1;
  if s is null then
    select id into m from public.notif_sections where parent_id is null and name = 'المبتكرين';
    if m is null then
      insert into public.notif_sections (name, icon, sort)
        values ('المبتكرين', 'store', coalesce((select max(sort) + 1 from public.notif_sections where parent_id is null), 0)) returning id into m;
    end if;
    select id into s from public.notif_sections where parent_id = m and name = 'الأوردرات الفرعية';
    if s is null then
      insert into public.notif_sections (parent_id, name, sort)
        values (m, 'الأوردرات الفرعية', coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m), 0)) returning id into s;
    end if;
  end if;
  insert into public.notif_rules (section_id, name, element, type, state, param, at, repeat, show, hours, roles, channels, active,
    instant, audience, sort, created_by)
  values (s, 'المبتكر قال: جاهز للشحن', 'makers', 'subs', 'جاهز للشحن', null, '09:00', '24h', 'until_state', 0,
    array(select r from unnest(array['ops']) r where exists (select 1 from public.roles x where x.id = r)), '{bell}', true,
    true, 'all', coalesce((select max(sort) + 1 from public.notif_rules where section_id = s), 0), null);
end $$;
