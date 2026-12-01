-- 0179 — the alerts on Safwat's second drawing, and an alert's own icon (Safwat 29 Nov; docs/superpowers/plans/2026-11-29-alerts-reports.md
-- decisions 1 and 2):
--   * «أعضاء الفريق › تحديث» = the attendance only, and «طلبات الفريق» = «النوع» (a new request of each kind: leave · advance · rest ·
--     special · ot) and «تحديث» (… «طلبات متأخرة» · «طلبات جديدة» · «موافقة» · «رفض»). The rules saved on the first drawing move to the
--     new ids — an id the catalogue no longer has reads nothing:
--       tickets.type.<new|late>                         → tickets.update.<new|late>
--       tickets.<leave|advance|rest|special|ot>.new     → tickets.kind.<kind>
--       tickets.<any kind>.late, tickets.<customer|vendor>.new → tickets.update.<late|new>   (a problem is no kind of «النوع»)
--       team.update.req_<kind>                          → tickets.kind.<kind>
--     their «sub» (the old kind sub-pick) goes, and a rule's extra elements (conds) move the same way. The alerts of a moved part take
--     its new kind first, so the tidy trigger (0164) keeps them in the bell.
--   * notif_rules.icon — the alert's own icon in the bell («اقدر اغير الايقونة» → «أيقونة التنبيه نفسه»), a kit icon's name; null = as
--     before (who it is about, else its element's icon). notif_rule_save keeps it (a key left out keeps the saved one).
-- Re-runnable (notif_rules_move moves nothing the second time).

-- the moved id (= IBNotifCatalog.moved — the saved smart actions take the same ids in the page)
create or replace function public.notif_rule_moved(e text, t text, s text) returns text[]
language sql immutable set search_path = public as $$
  select case
    when e = 'tickets' and t = 'type' then array['tickets', 'update', s]
    when e = 'tickets' and t in ('leave', 'advance', 'rest', 'special', 'ot') and s = 'new' then array['tickets', 'kind', t]
    when e = 'tickets' and t in ('customer', 'vendor', 'leave', 'advance', 'rest', 'special', 'ot') then array['tickets', 'update', s]
    when e = 'team' and t = 'update' and s in ('req_leave', 'req_advance', 'req_rest', 'req_special', 'req_ot') then array['tickets', 'kind', substr(s, 5)]
    else array[e, t, s] end
$$;
revoke execute on function public.notif_rule_moved(text, text, text) from public, anon;
grant execute on function public.notif_rule_moved(text, text, text) to authenticated, service_role;

-- every saved rule (and its extra elements) on the moved ids — the alerts of a moved part take its new kind first. → the rules moved
create or replace function public.notif_rules_move() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record; v text[]; c jsonb; o bigint; v_conds jsonb; v_c text[]; n int := 0;
begin
  for r in select id, element, type, state, conds from public.notif_rules loop
    v := public.notif_rule_moved(r.element, r.type, r.state);
    v_conds := '[]'::jsonb;
    for c, o in select x, k from jsonb_array_elements(case when jsonb_typeof(r.conds) = 'array' then r.conds else '[]'::jsonb end) with ordinality as y(x, k) loop
      v_c := public.notif_rule_moved(c ->> 'element', c ->> 'type', c ->> 'state');
      if v_c is distinct from array[c ->> 'element', c ->> 'type', c ->> 'state'] then
        -- the part's alerts (entity ids «x<n>|…», n from 1) take the new kind before the rule changes
        update public.alerts set kind = 'rule:' || v_c[1] || '.' || v_c[2]
          where rule_id = r.id and entity_id like 'x' || o || '|%' and kind = 'rule:' || (c ->> 'element') || '.' || (c ->> 'type');
        c := c || jsonb_build_object('element', v_c[1], 'type', v_c[2], 'state', v_c[3], 'sub', null);
      end if;
      v_conds := v_conds || jsonb_build_array(c);
    end loop;
    if v is distinct from array[r.element, r.type, r.state] or v_conds is distinct from coalesce(r.conds, '[]'::jsonb) then
      if v is distinct from array[r.element, r.type, r.state] then
        update public.alerts set kind = 'rule:' || v[1] || '.' || v[2]
          where rule_id = r.id and coalesce(entity_id, '') !~ '^x[0-9]\|' and kind = 'rule:' || r.element || '.' || r.type;
      end if;
      update public.notif_rules set element = v[1], type = v[2], state = v[3],
        sub = case when v[1] = 'tickets' then null else sub end, conds = v_conds
        where id = r.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.notif_rules_move() from public, anon, authenticated;
grant execute on function public.notif_rules_move() to service_role;

select public.notif_rules_move();

-- the alert's own icon
alter table public.notif_rules add column if not exists icon text;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_icon check (icon is null or icon ~ '^[a-zA-Z][a-zA-Z0-9]{1,23}$');
exception when duplicate_object then null; end $$;

create or replace function public.notif_rule_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_roles text[] := array(select jsonb_array_elements_text(coalesce(p -> 'roles', '[]'::jsonb)));
  v_channels text[] := array(select jsonb_array_elements_text(coalesce(p -> 'channels', '["bell"]'::jsonb)));
  v_days int[] := array(select (jsonb_array_elements_text(coalesce(p -> 'days', '[]'::jsonb)))::int);
  v_conds jsonb := case when jsonb_typeof(p -> 'conds') = 'array' then p -> 'conds' else '[]'::jsonb end;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_id is null then
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), coalesce((select max(sort) + 1 from public.notif_rules where section_id = (p ->> 'section_id')::uuid), 0))
    returning id into v_id;
  else
    update public.notif_rules set section_id = (p ->> 'section_id')::uuid, name = btrim(p ->> 'name'), element = p ->> 'element', type = p ->> 'type', state = p ->> 'state',
      sub = nullif(p ->> 'sub', ''), param = (p ->> 'param')::numeric, at = coalesce(p ->> 'at', at), repeat = coalesce(p ->> 'repeat', repeat), days = v_days,
      show = coalesce(p ->> 'show', show), hours = coalesce((p ->> 'hours')::int, hours), roles = v_roles, channels = v_channels,
      template = nullif(btrim(coalesce(p ->> 'template', '')), ''), active = coalesce((p ->> 'active')::boolean, active),
      mode = coalesce(p ->> 'mode', mode), conds = case when p ? 'conds' then v_conds else conds end,
      level = case when p ? 'level' then nullif(p ->> 'level', '') else level end,
      icon = case when p ? 'icon' then nullif(p ->> 'icon', '') else icon end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;
