-- 0205 — Safwat 2 Dec («ممكن تزود الحاجات دي عشان تبقى مرنة أكتر وأقدر أحدد المدة اللي أنا عايزها», on the «دورة التجديد» popup):
-- a subscription's renewal cycle is any count of days / weeks / months / years, not three words only. The value is N + a unit letter —
-- '1m' monthly · '3m' · '6m' · '1y' yearly · '45d' · '2w' · '2y' — up to 1095 days / 156 weeks / 36 months / 10 years (IBSubs.UNITS in
-- app/js/pages/subs-state.js); the first words (month / quarter / year — 0203) are still accepted, nothing stored is rewritten.
create or replace function public.acc_sub_cycle_ok(p text)
returns boolean language sql immutable set search_path = public as $$
  select p is null or p in ('month', 'quarter', 'year') or (
    p ~ '^[1-9][0-9]{0,3}[dwmy]$' and (left(p, -1))::int <= case right(p, 1) when 'd' then 1095 when 'w' then 156 when 'm' then 36 else 10 end)
$$;
revoke execute on function public.acc_sub_cycle_ok(text) from public, anon;
grant execute on function public.acc_sub_cycle_ok(text) to authenticated, service_role;

alter table public.acc_subscriptions drop constraint if exists acc_subscriptions_cycle_check;
alter table public.acc_subscriptions add constraint acc_subscriptions_cycle_check check (public.acc_sub_cycle_ok(cycle));

-- acc_subs_set as 0203, with the cycle checked by acc_sub_cycle_ok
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
  if v_has_cycle and not public.acc_sub_cycle_ok(v_cycle) then raise exception 'invalid: cycle' using errcode = '22023'; end if;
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
