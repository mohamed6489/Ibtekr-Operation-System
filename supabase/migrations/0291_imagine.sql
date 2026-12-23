-- 0291: «تخيّل مع ابتكر» — المرحلة 1 (السيرفر). صفوت 23 ديسمبر: «نضيفوا للسيستم الرئيسي، ونضيف الإعدادات في القايمة الرئيسية باسم تخيّل،
-- ويبقى لينك بيفتحلي صفحة فرعية من السيستم للمستخدم … بأقل تكاليف ممكنة»؛ docs/superpowers/plans/2026-12-23-imagine.md.
-- (The number may move when this branch meets the maker portal's 0287–0289.)
-- * imagine_looks: a ready-made room the team uploads — the picture (the private bucket «imagine»), the room type, styles, colours, and
--   1–5 pieces from the site (product id + a dot on the picture, in %). The team reads it (imagine_can_edit) and writes through the RPCs
--   only; the public page never reads it directly — the Edge Function `imagine` (service_role) hands it published looks with the
--   products' public fields only.
-- * The settings row «imagine»: on (the public page — off by default), the lists (rooms / styles / colors / budgets), the editors
--   ({ "<role id>": [levels] } — the ai_agents.access / portal.approvers shape; none = «designer» at manager + employee) and the AI tool
--   ({ tool, model } from the tools the system already has — nothing is linked here). imagine_settings_set = an editor, minus the editors
--   (imagine_editors_set = the admin).
-- * imagine_stats: anonymous counters (day × kind × key) — never a person. imagine_rate: the public page's request limit by a salted
--   hash of the caller (the server's), per hour; a day's rows at most. Both written by the server only.
-- * activity_log imagine.* with ids and the action only.
-- Re-runnable. Depends on 0001 (has_perm / is_admin), 0002 (settings / activity_log), 0007 (products), 0096 (profiles.level),
-- 0111 (caller_aal_ok), 0081 (extra_roles).

-- ---------------------------------------------------------------- the defaults (one place: the page and the function read them here)
create or replace function public.imagine_defaults() returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'on', false,
    'rooms', jsonb_build_array(
      jsonb_build_object('v', 'living', 'ar', 'غرفة معيشة', 'en', 'Living room'),
      jsonb_build_object('v', 'bedroom', 'ar', 'غرفة نوم', 'en', 'Bedroom'),
      jsonb_build_object('v', 'dining', 'ar', 'سفرة', 'en', 'Dining'),
      jsonb_build_object('v', 'outdoor', 'ar', 'خارجي وجنينة', 'en', 'Outdoor & garden'),
      jsonb_build_object('v', 'kids', 'ar', 'أطفال', 'en', 'Kids'),
      jsonb_build_object('v', 'entry', 'ar', 'مدخل', 'en', 'Entryway')),
    'styles', jsonb_build_array(
      jsonb_build_object('v', 'boho', 'ar', 'بوهيمي', 'en', 'Boho'),
      jsonb_build_object('v', 'natural', 'ar', 'طبيعي / بامبو', 'en', 'Natural / bamboo'),
      jsonb_build_object('v', 'modern', 'ar', 'حديث', 'en', 'Modern'),
      jsonb_build_object('v', 'minimal', 'ar', 'بسيط', 'en', 'Minimal'),
      jsonb_build_object('v', 'rustic', 'ar', 'ريفي', 'en', 'Rustic'),
      jsonb_build_object('v', 'heritage', 'ar', 'مصري تراثي', 'en', 'Egyptian heritage'),
      jsonb_build_object('v', 'classic', 'ar', 'كلاسيكي', 'en', 'Classic')),
    'colors', jsonb_build_array(
      jsonb_build_object('v', 'light', 'ar', 'محايدة فاتحة', 'en', 'Light neutrals', 'sw', jsonb_build_array('#F3EBDD', '#D9CBB3', '#B9A88C')),
      jsonb_build_object('v', 'warm', 'ar', 'دافي وترابي', 'en', 'Warm & earthy', 'sw', jsonb_build_array('#D7A574', '#A86B43', '#6E4A30')),
      jsonb_build_object('v', 'calm', 'ar', 'هادي ومنعش', 'en', 'Calm & fresh', 'sw', jsonb_build_array('#D3E2DA', '#8FB3A5', '#4F7F72')),
      jsonb_build_object('v', 'bright', 'ar', 'زاهي وحيوي', 'en', 'Bright & lively', 'sw', jsonb_build_array('#F1C24B', '#D9683A', '#2E7FA8')),
      jsonb_build_object('v', 'mono', 'ar', 'أحادي اللون', 'en', 'Monochrome', 'sw', jsonb_build_array('#EDEDED', '#8E8E8E', '#2B2B2B'))),
    'budgets', jsonb_build_array(
      jsonb_build_object('v', 'value', 'ar', 'اقتصادي', 'en', 'Value', 'min', 0, 'max', 40000),
      jsonb_build_object('v', 'mid', 'ar', 'متوسط', 'en', 'Mid', 'min', 40000, 'max', 80000),
      jsonb_build_object('v', 'premium', 'ar', 'فاخر', 'en', 'Premium', 'min', 80000, 'max', null)),
    'editors', jsonb_build_object('designer', jsonb_build_array('manager', 'employee')),
    'ai', jsonb_build_object('tool', null, 'model', null))
$$;

-- the settings in force: the row over the defaults, key by key
create or replace function public.imagine_cfg() returns jsonb
language sql stable security definer set search_path = public as $$
  select public.imagine_defaults() || coalesce((select s.data from public.settings s where s.section = 'imagine' and jsonb_typeof(s.data) = 'object'), '{}'::jsonb)
$$;

-- ---------------------------------------------------------------- who edits
-- the admin, or (an active member past 2FA) his main role at his level / an extra role at «موظف» in the editors
create or replace function public.imagine_can_edit() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.caller_aal_ok() and exists (
    select 1 from public.profiles p cross join lateral (select public.imagine_cfg() -> 'editors' as acc) x
     where p.id = auth.uid() and p.status = 'active' and jsonb_typeof(x.acc) = 'object'
       and (coalesce((x.acc -> p.role_id) ? coalesce(p.level, 'employee'), false)
         or exists (select 1 from unnest(coalesce(p.extra_roles, '{}'::text[])) e(rid)
                      join public.roles r on r.id = e.rid and not coalesce(r.hidden, false) and r.id <> 'admin'
                     where coalesce((x.acc -> e.rid) ? 'employee', false)))))
$$;

-- ---------------------------------------------------------------- the lists' shape
-- kind rooms / styles / colors / budgets: 1–30 items, each { v: [a-z0-9_-]{1,30} unique, ar 1–40, en ≤ 40, no <> };
-- colors may carry sw (1–4 #RRGGBB); budgets carry min (0 … 10M) and max (> min, or null = «فيما فوق» for the last one only)
create or replace function public.imagine_list_ok(p_kind text, p_list jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb; i int := 0; n int; seen text[] := '{}'; v text;
begin
  if p_kind not in ('rooms', 'styles', 'colors', 'budgets') or jsonb_typeof(p_list) <> 'array' then return false; end if;
  n := jsonb_array_length(p_list);
  if n < 1 or n > 30 then return false; end if;
  for x in select e from jsonb_array_elements(p_list) e loop
    i := i + 1;
    if jsonb_typeof(x) <> 'object' then return false; end if;
    v := x ->> 'v';
    if v is null or v !~ '^[a-z0-9_-]{1,30}$' or v = any(seen) then return false; end if;
    seen := seen || v;
    if coalesce(btrim(x ->> 'ar'), '') = '' or char_length(x ->> 'ar') > 40 or (x ->> 'ar') ~ '[<>]' then return false; end if;
    if char_length(coalesce(x ->> 'en', '')) > 40 or coalesce(x ->> 'en', '') ~ '[<>]' then return false; end if;
    if p_kind = 'colors' and x ? 'sw' and (jsonb_typeof(x -> 'sw') <> 'array' or jsonb_array_length(x -> 'sw') not between 1 and 4
        or exists (select 1 from jsonb_array_elements(x -> 'sw') c where jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^#[0-9A-Fa-f]{6}$')) then
      return false;
    end if;
    if p_kind = 'budgets' then
      if jsonb_typeof(x -> 'min') <> 'number' or (x ->> 'min')::numeric < 0 or (x ->> 'min')::numeric > 10000000 then return false; end if;
      if coalesce(jsonb_typeof(x -> 'max'), 'null') = 'null' then
        if i <> n then return false; end if; -- «فيما فوق» is the last one only
      elsif jsonb_typeof(x -> 'max') <> 'number' or (x ->> 'max')::numeric <= (x ->> 'min')::numeric or (x ->> 'max')::numeric > 10000000 then
        return false;
      end if;
    end if;
  end loop;
  return true;
end
$$;

-- ---------------------------------------------------------------- the looks
create table if not exists public.imagine_looks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  title_en text,
  descr text,
  room text,
  styles text[] not null default '{}',
  colors text[] not null default '{}',
  image_path text,
  items jsonb not null default '[]'::jsonb,
  status text not null default 'draft',
  sort integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.imagine_looks drop constraint if exists imagine_looks_status_check;
alter table public.imagine_looks add constraint imagine_looks_status_check check (status in ('draft', 'pub'));
alter table public.imagine_looks drop constraint if exists imagine_looks_title_check;
alter table public.imagine_looks add constraint imagine_looks_title_check
  check (char_length(btrim(title)) between 1 and 80 and title !~ '[<>]' and (title_en is null or (char_length(title_en) <= 80 and title_en !~ '[<>]'))
     and (descr is null or (char_length(descr) <= 600 and descr !~ '[<>]')));
alter table public.imagine_looks drop constraint if exists imagine_looks_image_check;
alter table public.imagine_looks add constraint imagine_looks_image_check check (image_path is null or image_path ~ '^looks/[A-Za-z0-9_.-]{1,120}$');
alter table public.imagine_looks drop constraint if exists imagine_looks_items_check;
alter table public.imagine_looks add constraint imagine_looks_items_check check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 5);
alter table public.imagine_looks drop constraint if exists imagine_looks_pub_check;
alter table public.imagine_looks add constraint imagine_looks_pub_check
  check (status <> 'pub' or (image_path is not null and room is not null and jsonb_array_length(items) >= 1));
create index if not exists imagine_looks_pub_idx on public.imagine_looks (room, sort) where status = 'pub';

alter table public.imagine_looks enable row level security;
drop policy if exists imagine_looks_select on public.imagine_looks;
create policy imagine_looks_select on public.imagine_looks for select to authenticated using ((select public.imagine_can_edit()));
-- rule 4: the editors read; the RPCs write; the server reads it for the public page
revoke all on public.imagine_looks from anon, authenticated;
grant select on public.imagine_looks to authenticated;
grant all on public.imagine_looks to service_role;

-- save (insert when p.id is null): the shape checked against the lists in force; p_seen = the updated_at the page read (null for a new
-- one) — another editor's save in between = 40001 «stale»
create or replace function public.imagine_look_save(p jsonb, p_seen timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  cfg jsonb := public.imagine_cfg(); v_id uuid; v_row public.imagine_looks; v_items jsonb := '[]'::jsonb; it jsonb;
  v_styles text[]; v_colors text[]; v_room text; v_status text; v_img text; v_ids bigint[] := '{}'; pid bigint; x numeric; y numeric;
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  v_status := coalesce(p ->> 'status', 'draft');
  if v_status not in ('draft', 'pub') then raise exception 'invalid: status' using errcode = '22023'; end if;
  v_room := nullif(btrim(coalesce(p ->> 'room', '')), '');
  if v_room is not null and not exists (select 1 from jsonb_array_elements(cfg -> 'rooms') r where r ->> 'v' = v_room) then
    raise exception 'invalid: room' using errcode = '22023'; end if;
  if p ? 'styles' and jsonb_typeof(p -> 'styles') <> 'array' then raise exception 'invalid: styles' using errcode = '22023'; end if;
  if p ? 'colors' and jsonb_typeof(p -> 'colors') <> 'array' then raise exception 'invalid: colors' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct s #>> '{}'), '{}') into v_styles from jsonb_array_elements(coalesce(p -> 'styles', '[]')) s;
  select coalesce(array_agg(distinct c #>> '{}'), '{}') into v_colors from jsonb_array_elements(coalesce(p -> 'colors', '[]')) c;
  if exists (select 1 from unnest(v_styles) s where not exists (select 1 from jsonb_array_elements(cfg -> 'styles') o where o ->> 'v' = s)) then
    raise exception 'invalid: styles' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_colors) c where not exists (select 1 from jsonb_array_elements(cfg -> 'colors') o where o ->> 'v' = c)) then
    raise exception 'invalid: colors' using errcode = '22023'; end if;
  v_img := nullif(p ->> 'image_path', '');
  if v_img is not null and v_img !~ '^looks/[A-Za-z0-9_.-]{1,120}$' then raise exception 'invalid: image' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(p -> 'items', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'items', '[]')) > 5 then
    raise exception 'invalid: items' using errcode = '22023'; end if;
  for it in select e from jsonb_array_elements(coalesce(p -> 'items', '[]')) e loop
    if jsonb_typeof(it) <> 'object' or jsonb_typeof(it -> 'id') <> 'number' then raise exception 'invalid: items' using errcode = '22023'; end if;
    pid := (it ->> 'id')::numeric::bigint;
    if pid::numeric <> (it ->> 'id')::numeric or pid = any(v_ids) or not exists (select 1 from public.products pr where pr.id = pid) then
      raise exception 'invalid: items' using errcode = '22023'; end if;
    x := case when jsonb_typeof(it -> 'x') = 'number' then (it ->> 'x')::numeric end;
    y := case when jsonb_typeof(it -> 'y') = 'number' then (it ->> 'y')::numeric end;
    if (x is null) <> (y is null) or x < 0 or x > 100 or y < 0 or y > 100 then raise exception 'invalid: dot' using errcode = '22023'; end if;
    v_ids := v_ids || pid;
    v_items := v_items || jsonb_build_array(jsonb_build_object('id', pid, 'x', round(x, 1), 'y', round(y, 1)));
  end loop;
  if v_status = 'pub' and (v_img is null or v_room is null or jsonb_array_length(v_items) = 0) then
    raise exception 'invalid: incomplete' using errcode = '22023'; end if;
  v_id := case when coalesce(p ->> 'id', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'id')::uuid end;
  if v_id is null then
    insert into public.imagine_looks (title, title_en, descr, room, styles, colors, image_path, items, status, sort, created_by)
    values (btrim(coalesce(p ->> 'title', '')), nullif(btrim(coalesce(p ->> 'title_en', '')), ''), nullif(btrim(coalesce(p ->> 'descr', '')), ''),
            v_room, v_styles, v_colors, v_img, v_items, v_status,
            coalesce((select max(sort) + 1 from public.imagine_looks), 0), auth.uid())
    returning * into v_row;
  else
    select * into v_row from public.imagine_looks where id = v_id for update;
    if not found then raise exception 'look not found' using errcode = 'P0002'; end if;
    if p_seen is not null and v_row.updated_at is distinct from p_seen then raise exception 'stale' using errcode = '40001'; end if;
    update public.imagine_looks set title = btrim(coalesce(p ->> 'title', '')), title_en = nullif(btrim(coalesce(p ->> 'title_en', '')), ''),
           descr = nullif(btrim(coalesce(p ->> 'descr', '')), ''), room = v_room, styles = v_styles, colors = v_colors, image_path = v_img,
           items = v_items, status = v_status, updated_at = clock_timestamp()
     where id = v_id returning * into v_row;
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.look.save', 'imagine_looks', v_row.id::text, jsonb_build_object('status', v_row.status, 'items', jsonb_array_length(v_row.items)));
  return to_jsonb(v_row);
end
$$;

-- delete: the row goes; returns the picture's path so the page removes the file (the storage policy below)
create or replace function public.imagine_look_delete(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_img text;
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.imagine_looks where id = p_id returning image_path into v_img;
  if not found then raise exception 'look not found' using errcode = 'P0002'; end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.look.delete', 'imagine_looks', p_id::text, null);
  return jsonb_build_object('id', p_id, 'image_path', v_img);
end
$$;

-- the order: the ids as the page shows them (unknown ones ignored)
create or replace function public.imagine_look_order(p_ids uuid[]) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.imagine_looks l set sort = o.i - 1
    from unnest(coalesce(p_ids, '{}')) with ordinality o(id, i) where l.id = o.id and l.sort is distinct from o.i - 1;
  get diagnostics n = row_count;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.look.order', 'imagine_looks', null, jsonb_build_object('moved', n));
  return n;
end
$$;

-- ---------------------------------------------------------------- the settings
-- the page's view: the settings in force, the defaults, and whether this member edits / is the admin
create or replace function public.imagine_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.imagine_can_edit() then
    public.imagine_cfg() || jsonb_build_object('defaults', public.imagine_defaults(), 'can_edit', true, 'is_admin', public.is_admin(),
      'editors_custom', exists (select 1 from public.settings s where s.section = 'imagine' and jsonb_typeof(s.data -> 'editors') = 'object'))
  end
$$;

-- an editor writes on / the lists / name / ai (the keys present; null = back to the default); never the editors
create or replace function public.imagine_settings_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k text; v_put jsonb := '{}'::jsonb; v_drop text[] := '{}';
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('on', 'rooms', 'styles', 'colors', 'budgets', 'ai') then raise exception 'invalid: %', k using errcode = '22023'; end if;
    if jsonb_typeof(p -> k) = 'null' then v_drop := v_drop || k; continue; end if;
    if k = 'on' and jsonb_typeof(p -> k) <> 'boolean' then raise exception 'invalid: on' using errcode = '22023'; end if;
    if k in ('rooms', 'styles', 'colors', 'budgets') and not public.imagine_list_ok(k, p -> k) then raise exception 'invalid: %', k using errcode = '22023'; end if;
    if k = 'ai' and (jsonb_typeof(p -> k) <> 'object'
        or coalesce(p -> k ->> 'tool', '') !~ '^[a-z0-9_-]{0,30}$' or char_length(coalesce(p -> k ->> 'model', '')) > 80 or coalesce(p -> k ->> 'model', '') ~ '[<>]'
        or exists (select 1 from jsonb_object_keys(p -> k) a where a not in ('tool', 'model'))) then
      raise exception 'invalid: ai' using errcode = '22023'; end if;
    v_put := v_put || jsonb_build_object(k, p -> k);
  end loop;
  insert into public.settings (section, data, updated_at, updated_by) values ('imagine', v_put, now(), auth.uid())
  on conflict (section) do update set data = (coalesce(public.settings.data, '{}'::jsonb) - v_drop) || v_put, updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.settings', 'settings', 'imagine', jsonb_build_object('keys', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_object_keys(p) x)));
  return public.imagine_settings();
end
$$;

-- the admin: who edits ({ "<role id>": [levels] }; {} = the admin only; null = back to the default)
create or replace function public.imagine_editors_set(p_access jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_out jsonb := '{}'::jsonb; v_lv jsonb; k text; v jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_access is not null then
    if jsonb_typeof(p_access) <> 'object' then raise exception 'invalid: access' using errcode = '22023'; end if;
    for k, v in select e.key, e.value from jsonb_each(p_access) e loop
      if not exists (select 1 from public.roles r where r.id = k and not coalesce(r.hidden, false) and r.id <> 'admin') then
        raise exception 'invalid: role' using errcode = '22023'; end if;
      if jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) x
                                                where jsonb_typeof(x) <> 'string' or (x #>> '{}') not in ('manager', 'employee', 'viewer')) then
        raise exception 'invalid: level' using errcode = '22023'; end if;
      select jsonb_agg(l order by array_position(array['manager', 'employee', 'viewer'], l)) into v_lv
        from (select distinct x #>> '{}' as l from jsonb_array_elements(v) x) q;
      if v_lv is not null then v_out := v_out || jsonb_build_object(k, v_lv); end if;
    end loop;
  end if;
  insert into public.settings (section, data, updated_at, updated_by)
    values ('imagine', case when p_access is null then '{}'::jsonb else jsonb_build_object('editors', v_out) end, now(), auth.uid())
  on conflict (section) do update
    set data = case when p_access is null then coalesce(public.settings.data, '{}'::jsonb) - 'editors'
                    else coalesce(public.settings.data, '{}'::jsonb) || jsonb_build_object('editors', v_out) end,
        updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.editors', 'settings', 'imagine', jsonb_build_object('default', p_access is null,
            'roles', case when p_access is null then null else (select coalesce(jsonb_agg(r order by r), '[]'::jsonb) from jsonb_object_keys(v_out) r) end));
  return public.imagine_cfg() -> 'editors';
end
$$;

-- the public page's config (the server only): off = { on: false }; on = the lists without the editors / ai
create or replace function public.imagine_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when coalesce((public.imagine_cfg() ->> 'on')::boolean, false)
    then jsonb_build_object('on', true) || (public.imagine_cfg() - 'editors' - 'ai' - 'on')
    else jsonb_build_object('on', false) end
$$;

-- ---------------------------------------------------------------- the counters and the request limit
create table if not exists public.imagine_stats (
  day date not null,
  kind text not null,
  key text not null default '',
  n integer not null default 0,
  primary key (day, kind, key)
);
alter table public.imagine_stats drop constraint if exists imagine_stats_kind_check;
alter table public.imagine_stats add constraint imagine_stats_kind_check
  check (kind in ('open', 'room', 'style', 'color', 'budget', 'look', 'product') and key ~ '^[a-z0-9_-]{0,40}$');
alter table public.imagine_stats enable row level security;
drop policy if exists imagine_stats_select on public.imagine_stats;
create policy imagine_stats_select on public.imagine_stats for select to authenticated using ((select public.imagine_can_edit()));
revoke all on public.imagine_stats from anon, authenticated;
grant select on public.imagine_stats to authenticated;
grant all on public.imagine_stats to service_role;

create table if not exists public.imagine_rate (
  tag text not null,
  hour timestamptz not null,
  n integer not null default 0,
  primary key (tag, hour)
);
alter table public.imagine_rate drop constraint if exists imagine_rate_tag_check;
alter table public.imagine_rate add constraint imagine_rate_tag_check check (tag ~ '^[0-9a-f]{64}$');
alter table public.imagine_rate enable row level security; -- no policy: the server only
revoke all on public.imagine_rate from anon, authenticated;
grant all on public.imagine_rate to service_role;

-- one request from a caller (the salted hash the function makes): true while under p_max this hour; the day-old rows go now and then
-- + a backstop for the whole page (the all-zero tag): p_all requests an hour from everyone together (security review: a spoofed caller
-- cannot run past it)
create or replace function public.imagine_rate_take(p_tag text, p_max integer default 300, p_all integer default 20000) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_hour timestamptz := date_trunc('hour', now()); v_n int; v_all int; v_zero text := repeat('0', 64);
begin
  if p_tag is null or p_tag !~ '^[0-9a-f]{64}$' or p_tag = v_zero then return false; end if;
  -- the page's budget spent = no new rows at all (security review: callers cannot fill the table past the cap)
  if coalesce((select r.n from public.imagine_rate r where r.tag = v_zero and r.hour = v_hour), 0) >= greatest(1, coalesce(p_all, 20000)) then return false; end if;
  -- the caller's own count first: one caller spends at most p_max of the page's budget (security review)
  insert into public.imagine_rate (tag, hour, n) values (p_tag, v_hour, 1)
  on conflict (tag, hour) do update set n = public.imagine_rate.n + 1 returning n into v_n;
  if random() < 0.02 then delete from public.imagine_rate where hour < now() - interval '1 day'; end if;
  if v_n > greatest(1, coalesce(p_max, 300)) then return false; end if;
  insert into public.imagine_rate (tag, hour, n) values (v_zero, v_hour, 1)
  on conflict (tag, hour) do update set n = public.imagine_rate.n + 1 returning n into v_all;
  return v_all <= greatest(1, coalesce(p_all, 20000));
end
$$;

-- one anonymous count (Cairo's day); a bad kind / key counts nothing
create or replace function public.imagine_count(p_kind text, p_key text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_kind not in ('open', 'room', 'style', 'color', 'budget', 'look', 'product') or coalesce(p_key, '') !~ '^[a-z0-9_-]{0,40}$' then return false; end if;
  -- a look / a product counts only when it is a published look / a piece of one (security review: no made-up keys filling the table)
  if p_kind = 'look' and not exists (select 1 from public.imagine_looks l where l.status = 'pub' and replace(l.id::text, '-', '') = p_key) then return false; end if;
  if p_kind = 'product' and not exists (select 1 from public.imagine_looks l, jsonb_array_elements(l.items) it
                                          where l.status = 'pub' and (it ->> 'id') = p_key) then return false; end if;
  if p_kind in ('room', 'style', 'color', 'budget') and not exists (
       select 1 from jsonb_array_elements(public.imagine_cfg() -> (case p_kind when 'room' then 'rooms' when 'style' then 'styles' when 'color' then 'colors' else 'budgets' end)) o
        where o ->> 'v' = p_key) then return false; end if;
  insert into public.imagine_stats (day, kind, key, n) values ((now() at time zone 'Africa/Cairo')::date, p_kind, coalesce(p_key, ''), 1)
  on conflict (day, kind, key) do update set n = public.imagine_stats.n + 1;
  return true;
end
$$;

revoke execute on function public.imagine_defaults(), public.imagine_cfg(), public.imagine_can_edit(), public.imagine_list_ok(text, jsonb),
  public.imagine_look_save(jsonb, timestamptz), public.imagine_look_delete(uuid), public.imagine_look_order(uuid[]), public.imagine_settings(),
  public.imagine_settings_set(jsonb), public.imagine_editors_set(jsonb), public.imagine_public(), public.imagine_rate_take(text, integer, integer),
  public.imagine_count(text, text) from public, anon;
grant execute on function public.imagine_defaults(), public.imagine_can_edit(), public.imagine_list_ok(text, jsonb),
  public.imagine_look_save(jsonb, timestamptz), public.imagine_look_delete(uuid), public.imagine_look_order(uuid[]), public.imagine_settings(),
  public.imagine_settings_set(jsonb), public.imagine_editors_set(jsonb) to authenticated, service_role;
revoke execute on function public.imagine_cfg(), public.imagine_public(), public.imagine_rate_take(text, integer, integer), public.imagine_count(text, text) from authenticated;
grant execute on function public.imagine_cfg(), public.imagine_public(), public.imagine_rate_take(text, integer, integer), public.imagine_count(text, text) to service_role;

-- ---------------------------------------------------------------- the pictures
-- private, pictures only, 5 MB; the editors upload / replace / remove under looks/ and read; the public page gets signed links from the server
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
               values ('imagine', 'imagine', false, 5242880, '{image/png,image/jpeg,image/webp}')
               on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types$s$;
    execute $s$drop policy if exists imagine_files_select on storage.objects$s$;
    execute $s$create policy imagine_files_select on storage.objects for select to authenticated
               using (bucket_id = 'imagine' and (select public.imagine_can_edit()))$s$;
    execute $s$drop policy if exists imagine_files_insert on storage.objects$s$;
    execute $s$create policy imagine_files_insert on storage.objects for insert to authenticated
               with check (bucket_id = 'imagine' and (storage.foldername(name))[1] = 'looks' and (select public.imagine_can_edit()))$s$;
    execute $s$drop policy if exists imagine_files_update on storage.objects$s$;
    execute $s$create policy imagine_files_update on storage.objects for update to authenticated
               using (bucket_id = 'imagine' and (select public.imagine_can_edit()))
               with check (bucket_id = 'imagine' and (storage.foldername(name))[1] = 'looks' and (select public.imagine_can_edit()))$s$;
    execute $s$drop policy if exists imagine_files_delete on storage.objects$s$;
    execute $s$create policy imagine_files_delete on storage.objects for delete to authenticated
               using (bucket_id = 'imagine' and (select public.imagine_can_edit()))$s$;
  end if;
end $storage$;

-- ---------------------------------------------------------------- «امسح كل حاجة»: the looks with marketing, the counters with the logs, the bucket's files
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%imagine_looks%' then return; end if;
  d := replace(d, '(''marketing'', ''site_checks'')', '(''marketing'', ''site_checks''), (''marketing'', ''imagine_looks'')');
  d := replace(d, '(''logs'', ''login_failures'')', '(''logs'', ''login_failures''), (''logs'', ''imagine_stats''), (''logs'', ''imagine_rate'')');
  if d not like '%imagine_looks%' or d not like '%imagine_stats%' then raise exception '0291: data_wipe_map has no site_checks / login_failures to sit next to'; end if;
  execute d;
end $$;
do $$
declare d text;
begin
  select pg_get_functiondef('public.wipe_file_buckets()'::regprocedure) into d;
  if d is null or d like '%''imagine''%' then return; end if;
  d := replace(d, '''order-files''', '''order-files'', ''imagine''');
  if d not like '%''imagine''%' then raise exception '0291: wipe_file_buckets has no order-files to sit next to'; end if;
  execute d;
end $$;
