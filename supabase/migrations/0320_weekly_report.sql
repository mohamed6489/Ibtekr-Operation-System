-- 0320 — التقرير الأسبوعي من عناصر التنبيهات (27 Dec 2026 — package report-01-weekly).
-- A rule in «تقرير» mode gets four things it did not have: the members it names («لكل عضو»), the scope of a role's report
-- («لكل دور»), its own WhatsApp template, and what it says on a week with nothing. No new table: the report IS a notif_rules row
-- (mode = 'report'), and its items are written where they already are — alerts.meta.items (0161/0162). Re-runnable.
--
-- Two engine faults ride with it, both in the rule's own bookkeeping and neither visible on an alert:
--   · a first run had a 20-minute window (`last_run ?? max(updated_at, now − 20 min)`), so a weekly report's first week was
--     twenty minutes — the engine now asks windowSince() for a report's repeat;
--   · every save wrote `last_run = null`, so renaming a weekly report re-sent its week — the guard below owns last_run now.

-- ---------------------------------------------------------------- 1. the four columns

alter table public.notif_rules add column if not exists users uuid[] not null default '{}';
alter table public.notif_rules add column if not exists scope text not null default 'own';
alter table public.notif_rules add column if not exists wa_tpl text;
alter table public.notif_rules add column if not exists empty text not null default 'line';

do $$ begin
  alter table public.notif_rules add constraint notif_rules_users check (cardinality(users) <= 100);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_scope check (scope in ('own', 'role'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_empty check (empty in ('line', 'silent'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_wa_tpl check (wa_tpl is null or wa_tpl ~ '^[a-z0-9_]{1,120}$');
exception when duplicate_object then null; end $$;
-- report-only: an alert rule (mode = 'single') cannot name members, a role scope or a template — the rules already saved are untouched
do $$ begin
  alter table public.notif_rules add constraint notif_rules_report_only check (
    mode = 'report' or (cardinality(users) = 0 and scope = 'own' and wa_tpl is null));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- 1b. a rule may name members INSTEAD of roles

-- 0157 made the roles mandatory (cardinality between 1 and 30); «لكل عضو» means a rule whose recipients are the people it names.
-- The inline check's generated name is notif_rules_roles_check — confirm it with \d public.notif_rules before merging.
-- 0213 / 0217 already allow a rule with no role (a maker's own alert, a customer's own): the bound stays 0..30 and the RECIPIENTS
-- check below says who must receive it — a live customer or maker rule must not make this migration abort.
alter table public.notif_rules drop constraint if exists notif_rules_roles_check;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_roles_check check (
    cardinality(roles) between 0 and 30);
exception when duplicate_object then null; end $$;
-- who receives it: a role, the makers, a customer's own alert, or the members it names («لكل عضو» — a report's named people)
alter table public.notif_rules drop constraint if exists notif_rules_recipients;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_recipients check (
    cardinality(roles) >= 1 or makers or element = 'customers' or cardinality(users) >= 1);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- 2. the guard: the named members, and who owns last_run

create or replace function public.notif_rules_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.notif_sections s where s.id = new.section_id and s.parent_id is not null) then
    raise exception 'invalid: section' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(new.roles) r where not exists (select 1 from public.roles x where x.id = r)) then
    raise exception 'invalid: roles' using errcode = '22023';
  end if;
  -- 0320: the named members must be real, active people (a report's «لكل عضو»)
  if exists (select 1 from unnest(new.users) u where not exists (
      select 1 from public.profiles pr where pr.id = u and pr.status = 'active')) then
    raise exception 'invalid: users' using errcode = '22023';
  end if;
  -- 0320: the window belongs to what the rule READS and WHEN it runs — not to its name, its recipients, its channels or its
  -- template. Every save used to write last_run = null (0162/0283), so renaming a weekly report re-sent its week; the trigger
  -- owns it from here on and the save leaves it alone.
  if tg_op = 'UPDATE' then
    new.last_run := case
      when new.element = old.element and new.type = old.type and new.state = old.state
       and new.sub is not distinct from old.sub and new.param is not distinct from old.param
       and new.mode = old.mode and new.repeat = old.repeat and new.days = old.days
       and new.at = old.at and new.conds = old.conds
      then old.last_run else null end;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists notif_rules_guard on public.notif_rules;
create trigger notif_rules_guard before insert or update of
  section_id, roles, users, name, element, type, state, sub, param, at, instant, repeat, days, show, hours,
  channels, template, active, mode, conds, audience, makers, maker_tpl, customer_tpl, customer_min,
  customer_tpl_low, customer_tiers, wa_number, scope, wa_tpl, empty
  on public.notif_rules for each row execute function public.notif_rules_guard();

-- ---------------------------------------------------------------- 3. the save: the four fields, and no last_run = null

create or replace function public.notif_rule_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_roles text[] := array(select jsonb_array_elements_text(coalesce(p -> 'roles', '[]'::jsonb)));
  v_channels text[] := array(select jsonb_array_elements_text(coalesce(p -> 'channels', '["bell"]'::jsonb)));
  v_days int[] := array(select (jsonb_array_elements_text(coalesce(p -> 'days', '[]'::jsonb)))::int);
  v_conds jsonb := case when jsonb_typeof(p -> 'conds') = 'array' then p -> 'conds' else '[]'::jsonb end;
  v_tiers jsonb := case when jsonb_typeof(p -> 'customer_tiers') = 'array' and jsonb_array_length(p -> 'customer_tiers') > 0 then p -> 'customer_tiers' else null end;
  v_wa text := nullif(btrim(coalesce(p ->> 'wa_number', '')), '');
  v_users uuid[] := array(select (jsonb_array_elements_text(coalesce(p -> 'users', '[]'::jsonb)))::uuid);
  v_scope text := coalesce(nullif(p ->> 'scope', ''), 'own');
  v_wa_tpl text := nullif(btrim(coalesce(p ->> 'wa_tpl', '')), '');
  v_empty text := coalesce(nullif(p ->> 'empty', ''), 'line');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  -- 0320: the four report-only fields never ride an alert rule
  if coalesce(p ->> 'mode', 'single') <> 'report' and (cardinality(v_users) > 0 or v_scope = 'role' or v_wa_tpl is not null) then
    raise exception 'invalid: report only' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, customer_tiers, wa_number, users, scope, wa_tpl, empty, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce(nullif(p ->> 'audience', ''), 'all'),
      coalesce((p ->> 'makers')::boolean, false), nullif(btrim(coalesce(p ->> 'maker_tpl', '')), ''), nullif(btrim(coalesce(p ->> 'customer_tpl', '')), ''),
      (nullif(p ->> 'customer_min', ''))::numeric, nullif(btrim(coalesce(p ->> 'customer_tpl_low', '')), ''), v_tiers, v_wa, v_users, v_scope, v_wa_tpl, v_empty,
      coalesce((select max(sort) + 1 from public.notif_rules where section_id = (p ->> 'section_id')::uuid), 0))
    returning id into v_id;
  else
    update public.notif_rules set section_id = (p ->> 'section_id')::uuid, name = btrim(p ->> 'name'), element = p ->> 'element', type = p ->> 'type', state = p ->> 'state',
      sub = nullif(p ->> 'sub', ''), param = (p ->> 'param')::numeric, at = coalesce(p ->> 'at', at),
      instant = case when p ? 'instant' then coalesce((p ->> 'instant')::boolean, false) else instant end,
      repeat = coalesce(p ->> 'repeat', repeat), days = v_days,
      show = coalesce(p ->> 'show', show), hours = coalesce((p ->> 'hours')::int, hours), roles = v_roles, channels = v_channels,
      template = nullif(btrim(coalesce(p ->> 'template', '')), ''), active = coalesce((p ->> 'active')::boolean, active),
      mode = coalesce(p ->> 'mode', mode), conds = case when p ? 'conds' then v_conds else conds end,
      level = case when p ? 'level' then nullif(p ->> 'level', '') else level end,
      icon = case when p ? 'icon' then nullif(p ->> 'icon', '') else icon end,
      icon_img = case when p ? 'icon_img' then nullif(p ->> 'icon_img', '') else icon_img end,
      audience = case when p ? 'audience' then coalesce(nullif(p ->> 'audience', ''), 'all') else audience end,
      makers = case when p ? 'makers' then coalesce((p ->> 'makers')::boolean, false) else makers end,
      maker_tpl = case when p ? 'maker_tpl' then nullif(btrim(coalesce(p ->> 'maker_tpl', '')), '') else maker_tpl end,
      customer_tpl = case when p ? 'customer_tpl' then nullif(btrim(coalesce(p ->> 'customer_tpl', '')), '') else customer_tpl end,
      customer_min = case when p ? 'customer_min' then (nullif(p ->> 'customer_min', ''))::numeric else customer_min end,
      customer_tpl_low = case when p ? 'customer_tpl_low' then nullif(btrim(coalesce(p ->> 'customer_tpl_low', '')), '') else customer_tpl_low end,
      customer_tiers = case when p ? 'customer_tiers' then v_tiers else customer_tiers end,
      wa_number = case when p ? 'wa_number' then v_wa else wa_number end,
      users = case when p ? 'users' then v_users else users end,
      scope = case when p ? 'scope' then v_scope else scope end,
      wa_tpl = case when p ? 'wa_tpl' then v_wa_tpl else wa_tpl end,
      empty = case when p ? 'empty' then v_empty else empty end
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;

-- ---------------------------------------------------------------- 4. one index for the previous report's read

-- brief §2.5: the message marks what was here last week («من الأسبوع اللي فات») and what came back («رجع») — read from the rule's
-- last two reports. The existing alerts_rule (rule_id, entity_id) does not serve that order.
create index if not exists alerts_rule_member on public.alerts (rule_id, user_id, at desc) where rule_id is not null;
