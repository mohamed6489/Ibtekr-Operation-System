-- 0209 — Safwat 2 Dec on the subscriptions table («بدل آخر دفعة خليها إجمالي الدفعات و بالدولار … السعر يبقى في عمود لوحده و بالدولار …
-- في حالة تغيير الباقة أو السعر … يتم تطبيق ده على الجديد فقط … نوع الاشتراك في عمود لوحده … و عمود الملاحظة يبقى لملحوظات أنا هكتبها»;
-- his answers: dollars and pounds both · the total of every payment · from the next renewal · the plan its own column · the kinds a list
-- in «القوائم والحالات» · the old notes split once · the yearly cost in both):
--   · each payment keeps what it was paid for — acc_expenses.sub_usd (its price in dollars) and sub_plan (its plan); the pounds stay
--     acc_expenses.amount (what left the account), so the expenses and the accounts are as they were;
--   · the subscription's terms now — acc_subscriptions.price_usd / plan / kind: what the next renewal is (a change never rewrites a
--     payment made), written by acc_subs_set with the state (accounts.add F);
--   · settings_public() hands every member the kinds' list (`subKinds` of the «lists» row — the admin's, else the page's defaults).
-- Then («حط بقية الاشتراكات اللي مش موجودة حتى اللي مكتوب عليه expire» — his sheet's other ten; his answers: in the subscriptions table,
-- he gives their dates later · «مدى الحياة» a cycle the page can make · the earlier payments × the price count in the total · capcut and
-- n8n stay as they are):
--   · a subscription may have no payment here: its row carries its shown name (`name`), its renewal day (`ends`) and its note (`note`
--     — the member's own, for every subscription from now on; the old payments' sub_note is read when it is null);
--   · `prior_usd`: the dollars paid before the system (his sheet's «Payment cycles» − the payments recorded here, × the price);
--   · the cycle 'life' («مدى الحياة»): no renewal, no alert, out of the yearly cost (acc_sub_cycle_ok takes it).
alter table public.acc_expenses add column if not exists sub_usd numeric(12, 2);
alter table public.acc_expenses add column if not exists sub_plan text;
alter table public.acc_expenses drop constraint if exists acc_expenses_sub_usd_check;
alter table public.acc_expenses add constraint acc_expenses_sub_usd_check check (sub_usd is null or (sub_usd >= 0 and sub_usd <= 1000000));
alter table public.acc_expenses drop constraint if exists acc_expenses_sub_plan_check;
alter table public.acc_expenses add constraint acc_expenses_sub_plan_check check (sub_plan is null or (char_length(sub_plan) between 1 and 80 and sub_plan !~ '[<>]'));

alter table public.acc_subscriptions add column if not exists price_usd numeric(12, 2);
alter table public.acc_subscriptions add column if not exists plan text;
alter table public.acc_subscriptions add column if not exists kind text;
alter table public.acc_subscriptions add column if not exists name text;
alter table public.acc_subscriptions add column if not exists ends date;
alter table public.acc_subscriptions add column if not exists prior_usd numeric(12, 2);
alter table public.acc_subscriptions add column if not exists note text;
alter table public.acc_subscriptions drop constraint if exists acc_subscriptions_terms_check;
alter table public.acc_subscriptions add constraint acc_subscriptions_terms_check check (
  (price_usd is null or (price_usd >= 0 and price_usd <= 1000000))
  and (plan is null or (char_length(plan) between 1 and 80 and plan !~ '[<>]'))
  and (kind is null or (char_length(kind) between 1 and 40 and kind !~ '[<>]'))
  and (name is null or (lower(btrim(name)) = name_key and char_length(name) <= 80))
  and (prior_usd is null or (prior_usd >= 0 and prior_usd <= 10000000))
  and (note is null or char_length(note) <= 500));

-- the cycle 'life' («مدى الحياة») besides N + a unit (0206)
create or replace function public.acc_sub_cycle_ok(p text)
returns boolean language sql immutable set search_path = public as $$
  select p is null or p in ('month', 'quarter', 'year', 'life') or (
    p ~ '^[1-9][0-9]{0,3}[dwmy]$' and (left(p, -1))::int <= case right(p, 1) when 'd' then 1095 when 'w' then 156 when 'm' then 36 else 10 end)
$$;
revoke execute on function public.acc_sub_cycle_ok(text) from public, anon;
grant execute on function public.acc_sub_cycle_ok(text) to authenticated, service_role;

-- acc_subs_set as 0206, with the terms: p_patch may carry price_usd / prior_usd (a number, or null to clear), plan / kind / note (text,
-- '' or null to clear) and ends (a day, or null); a new row keeps the name as it was written (its shown name)
create or replace function public.acc_subs_set(p_names text[], p_patch jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Africa/Cairo')::date; v_status text; v_until date; v_cycle text; v_has_cycle boolean;
  v_del boolean; v_n integer := 0; k text; k0 text; v_usd numeric; v_plan text; v_kind text; v_prior numeric; v_ends date; v_note text;
begin
  if (select public.has_perm('accounts.add')) <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_names is null or cardinality(p_names) = 0 or cardinality(p_names) > 200 then raise exception 'invalid: names' using errcode = '22023'; end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'invalid: patch' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_object_keys(p_patch) x where x not in ('status', 'hold_until', 'cycle', 'deleted', 'price_usd', 'plan', 'kind', 'prior_usd', 'ends', 'note')) then raise exception 'invalid: patch' using errcode = '22023'; end if;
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
  -- 0209: the price in dollars of the next renewal (null clears it), the plan and the kind (null or '' clears them)
  if p_patch ? 'price_usd' and p_patch->'price_usd' <> 'null'::jsonb then
    if jsonb_typeof(p_patch->'price_usd') <> 'number' then raise exception 'invalid: price_usd' using errcode = '22023'; end if;
    v_usd := round((p_patch->>'price_usd')::numeric, 2);
    if v_usd < 0 or v_usd > 1000000 then raise exception 'invalid: price_usd' using errcode = '22023'; end if;
  end if;
  v_plan := nullif(btrim(coalesce(p_patch->>'plan', '')), '');
  if v_plan is not null and (char_length(v_plan) > 80 or v_plan ~ '[<>]') then raise exception 'invalid: plan' using errcode = '22023'; end if;
  v_kind := nullif(btrim(coalesce(p_patch->>'kind', '')), '');
  if v_kind is not null and (char_length(v_kind) > 40 or v_kind ~ '[<>]') then raise exception 'invalid: kind' using errcode = '22023'; end if;
  if p_patch ? 'prior_usd' and p_patch->'prior_usd' <> 'null'::jsonb then
    if jsonb_typeof(p_patch->'prior_usd') <> 'number' then raise exception 'invalid: prior_usd' using errcode = '22023'; end if;
    v_prior := round((p_patch->>'prior_usd')::numeric, 2);
    if v_prior < 0 or v_prior > 10000000 then raise exception 'invalid: prior_usd' using errcode = '22023'; end if;
  end if;
  if p_patch ? 'ends' and p_patch->'ends' <> 'null'::jsonb then
    if coalesce(p_patch->>'ends', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'invalid: ends' using errcode = '22023'; end if;
    begin v_ends := (p_patch->>'ends')::date; exception when others then raise exception 'invalid: ends' using errcode = '22023'; end;
    if v_ends is null or v_ends < date '2000-01-01' or v_ends > v_today + interval '20 years' then raise exception 'invalid: ends' using errcode = '22023'; end if;
  end if;
  v_note := nullif(btrim(coalesce(p_patch->>'note', '')), '');
  if v_note is not null and char_length(v_note) > 500 then raise exception 'invalid: note' using errcode = '22023'; end if;
  foreach k in array p_names loop
    k0 := regexp_replace(btrim(coalesce(k, '')), '\s+', ' ', 'g'); k := lower(btrim(coalesce(k, '')));
    if char_length(k) not between 1 and 80 then raise exception 'invalid: names' using errcode = '22023'; end if;
    insert into public.acc_subscriptions as s (name_key, name, status, hold_until, cycle, deleted_at, price_usd, plan, kind, prior_usd, ends, note, updated_by, updated_at)
    values (k, case when lower(k0) = k then left(k0, 80) end, coalesce(v_status, 'active'), case when v_status = 'hold' then v_until end, case when v_has_cycle then v_cycle end,
      case when v_del then now() end, v_usd, v_plan, v_kind, v_prior, v_ends, v_note, auth.uid(), now())
    on conflict (name_key) do update set
      status = coalesce(v_status, s.status),
      hold_until = case when v_status is null then s.hold_until when v_status = 'hold' then v_until else null end,
      cycle = case when v_has_cycle then v_cycle else s.cycle end,
      deleted_at = case when v_del is null then s.deleted_at when v_del then coalesce(s.deleted_at, now()) else null end,
      price_usd = case when p_patch ? 'price_usd' then v_usd else s.price_usd end,
      plan = case when p_patch ? 'plan' then v_plan else s.plan end,
      kind = case when p_patch ? 'kind' then v_kind else s.kind end,
      prior_usd = case when p_patch ? 'prior_usd' then v_prior else s.prior_usd end,
      ends = case when p_patch ? 'ends' then v_ends else s.ends end,
      note = case when p_patch ? 'note' then v_note else s.note end,
      name = coalesce(s.name, case when lower(k0) = k then left(k0, 80) end),
      updated_by = auth.uid(), updated_at = now();
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.acc_subs_set(text[], jsonb) from public, anon;
grant execute on function public.acc_subs_set(text[], jsonb) to authenticated, service_role;

-- acc_subs_rename as 0203, the shown name following the new one
create or replace function public.acc_subs_rename(p_from text, p_to text)
returns boolean language plpgsql security definer set search_path = public as $$
declare f text := lower(btrim(coalesce(p_from, ''))); t text := lower(btrim(coalesce(p_to, ''))); t0 text := left(regexp_replace(btrim(coalesce(p_to, '')), '\s+', ' ', 'g'), 80);
begin
  if (select public.has_perm('accounts.add')) <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(f) not between 1 and 80 or char_length(t) not between 1 and 80 then raise exception 'invalid: names' using errcode = '22023'; end if;
  if f = t then update public.acc_subscriptions set name = case when lower(t0) = t then t0 else name end where name_key = f; return false; end if;
  if not exists (select 1 from public.acc_subscriptions where name_key = f) then return false; end if;
  if exists (select 1 from public.acc_subscriptions where name_key = t) then delete from public.acc_subscriptions where name_key = f; return false; end if;
  update public.acc_subscriptions set name_key = t, name = case when lower(t0) = t then t0 end, updated_by = auth.uid(), updated_at = now() where name_key = f;
  return true;
end $$;
revoke execute on function public.acc_subs_rename(text, text) from public, anon;
grant execute on function public.acc_subs_rename(text, text) to authenticated, service_role;

-- settings_public as 0174, with the subscriptions' kinds (`subKinds`)
create or replace function public.settings_public() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_general jsonb; v_security jsonb; v_notif jsonb; v_lists jsonb; v_makers jsonb; v_rules jsonb; v_ai jsonb; v_img jsonb;
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id = v_uid and p.status = 'active') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select data into v_general from public.settings where section = 'general';
  select data into v_security from public.settings where section = 'security';
  select data into v_notif from public.settings where section = 'notif';
  select data into v_lists from public.settings where section = 'lists';
  select data into v_makers from public.settings where section = 'makers';
  select data into v_rules from public.settings where section = 'ai_rules';
  select data -> 'providers' into v_ai from public.settings where section = 'ai';
  v_img := case when jsonb_typeof(v_ai -> 'image') = 'object' then v_ai -> 'image' else '{}'::jsonb end;
  return jsonb_build_object(
    -- 0127: the store's platform and how the business sells (effective values — store_cfg)
    'store', public.store_cfg(),
    'makers', jsonb_build_object('delay', coalesce(v_makers -> 'delay', '{}'::jsonb))
              || case when jsonb_typeof(v_makers -> 'fake' -> 'tiers') = 'array' then jsonb_build_object('fake', jsonb_build_object('tiers', v_makers -> 'fake' -> 'tiers')) else '{}'::jsonb end,
    'aiTemplates', coalesce((select jsonb_object_agg(t.key, (select coalesce(jsonb_agg(jsonb_build_object('id', left(x ->> 'id', 40), 'name', left(coalesce(x ->> 'name', ''), 60),
                       'prompt', left(coalesce(x ->> 'prompt', ''), 1200))), '[]'::jsonb)
                     from jsonb_array_elements(case when jsonb_typeof(t.value) = 'array' then t.value else '[]'::jsonb end) x
                    where jsonb_typeof(x) = 'object' and coalesce(x ->> 'id', '') <> ''))
                  from jsonb_each(case when jsonb_typeof(v_rules -> 'sections') = 'object' then v_rules -> 'sections' else '{}'::jsonb end) t
                 where t.key in ('img', 'vid', 'txt')), '{}'::jsonb),
    'ai', jsonb_build_object('image', jsonb_build_object(
      'default', case when v_img ->> 'default' in ('magnific', 'openai', 'gemini') then v_img ->> 'default' else 'magnific' end,
      'tools', (select jsonb_object_agg(t, case when v_img -> 'tools' ->> t in ('magnific', 'openai', 'gemini') then v_img -> 'tools' ->> t
                                               when v_img ->> 'default' in ('magnific', 'openai', 'gemini') then v_img ->> 'default' else 'magnific' end)
                  from unnest(array['studio', 'campaign', 'tool']) t))),
    'brand', coalesce((select data from public.settings where section = 'brand'), '{}'::jsonb),
    'quick', coalesce((select data from public.settings where section = 'quick'), '{}'::jsonb),
    'lists', jsonb_strip_nulls(jsonb_build_object('cancel', v_lists -> 'cancel', 'returns', v_lists -> 'returns',
                 'stop', v_lists -> 'stop', 'shipping', v_lists -> 'shipping', 'labels', v_lists -> 'labels',
                 'expenseKinds', v_lists -> 'expenseKinds', 'statusAdded', v_lists -> 'statusAdded', 'statusOrder', v_lists -> 'statusOrder',
                 'csTags', v_lists -> 'csTags', 'invRemove', v_lists -> 'invRemove', 'materials', v_lists -> 'materials', 'groups', v_lists -> 'groups',
                 'subKinds', v_lists -> 'subKinds')),
    'general', jsonb_strip_nulls(jsonb_build_object('company', v_general ->> 'company', 'site', v_general ->> 'site', 'tz', v_general ->> 'tz',
                 'week', v_general ->> 'week', 'compact', v_general -> 'compact', 'thumbs', v_general -> 'thumbs',
                 'rememberFilters', v_general -> 'rememberFilters', 'hidePhones', v_general -> 'hidePhones',
                 'clock', case when v_general ->> 'clock' in ('12', '24') then v_general ->> 'clock' end,
                 'dateFmt', case when v_general ->> 'dateFmt' in ('dmy', 'ymd') then v_general ->> 'dateFmt' end)),
    'security', jsonb_strip_nulls(jsonb_build_object('force2fa', v_security -> 'force2fa', 'idle', v_security -> 'idle',
                 'idleDesktop', v_security ->> 'idleDesktop', 'idleMobile', v_security ->> 'idleMobile', 'pwMin', v_security ->> 'pwMin')),
    'notif', jsonb_strip_nulls(jsonb_build_object('alertRoles', coalesce(v_notif -> 'alertRoles', '{}'::jsonb),
                 'alertLevels', coalesce(v_notif -> 'alertLevels', '{}'::jsonb),
                 'myOverride', coalesce(v_notif -> 'alertOverrides' -> v_uid::text, '{}'::jsonb),
                 'whatsappTemplate', v_notif ->> 'whatsappTemplate')));
end
$$;

revoke execute on function public.settings_public() from public, anon;
grant execute on function public.settings_public() to authenticated, service_role;
