-- 0292: «تخيّل مع ابتكر» — الجزء التاني، زي البروتوتايب بالظبط (صفوت 23 ديسمبر — القرارات 13–19 في
-- docs/superpowers/plans/2026-12-23-imagine.md). Builds on 0291; re-runnable.
-- * The settings grow to the prototype's: the lighting list, a room picture per room (a product id), the budget slider (max / step / presets),
--   the questions (order / on / label), «البيع والتنويه» (look discount %, the site coupon's code, WhatsApp, the notice, what a sold-out piece
--   does, the feature's name), fashion («soon» / «hidden»), the weekly limit of customers' room pictures (0 = closed); and the studio's own
--   settings (decision 21): its rules (room sizes, clearances, pieces per section), its category mapping per room («ربط الكاتيجوريز» —
--   roles) and the colour palettes per style — none = the prototype's defaults in the page.
-- * A look grows to the prototype's: its lighting, the English description, the main piece, up to 10 pieces each with a quantity (1–9).
-- * The anonymous counters take the shopper's actions too (cart · whatsapp · share · save · swap · checkout · notify) — still never a person.
-- * imagine_room_take: the weekly limit of customers' room pictures (the server only), Cairo's ISO week.

-- ---------------------------------------------------------------- the defaults
create or replace function public.imagine_defaults() returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'on', false,
    'rooms', jsonb_build_array(
      jsonb_build_object('v', 'living', 'ar', 'غرفة معيشة', 'en', 'Living room', 'img', 173671),
      jsonb_build_object('v', 'bedroom', 'ar', 'غرفة نوم', 'en', 'Bedroom', 'img', 170390),
      jsonb_build_object('v', 'dining', 'ar', 'سفرة', 'en', 'Dining', 'img', 171370),
      jsonb_build_object('v', 'outdoor', 'ar', 'خارجي وجنينة', 'en', 'Outdoor & garden', 'img', 146932),
      jsonb_build_object('v', 'kids', 'ar', 'أطفال', 'en', 'Kids', 'img', 170457),
      jsonb_build_object('v', 'entry', 'ar', 'مدخل', 'en', 'Entryway', 'img', 179214)),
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
    'lights', jsonb_build_array(
      jsonb_build_object('v', 'macrame', 'ar', 'نجفة مكرمية', 'en', 'Macrame chandelier'),
      jsonb_build_object('v', 'wood', 'ar', 'إضاءة خشب', 'en', 'Wooden pendant'),
      jsonb_build_object('v', 'floor', 'ar', 'أباجورة أرضية', 'en', 'Floor lamp'),
      jsonb_build_object('v', 'wall', 'ar', 'أبليك حائط', 'en', 'Wall lights'),
      jsonb_build_object('v', 'natural', 'ar', 'إضاءة طبيعية', 'en', 'Natural light')),
    'budgets', jsonb_build_array(
      jsonb_build_object('v', 'value', 'ar', 'اقتصادي', 'en', 'Value', 'min', 0, 'max', 40000),
      jsonb_build_object('v', 'mid', 'ar', 'متوسط', 'en', 'Mid', 'min', 40000, 'max', 80000),
      jsonb_build_object('v', 'premium', 'ar', 'فاخر', 'en', 'Premium', 'min', 80000, 'max', null)),
    'range', jsonb_build_object('max', 150000, 'step', 1000),
    'questions', jsonb_build_array(
      jsonb_build_object('id', 'room', 'on', true),
      jsonb_build_object('id', 'colors', 'on', true),
      jsonb_build_object('id', 'styles', 'on', true),
      jsonb_build_object('id', 'light', 'on', true),
      jsonb_build_object('id', 'budget', 'on', true)),
    'sell', jsonb_build_object(
      'discount', 5, 'single', 0, 'tiers', jsonb_build_array(jsonb_build_object('to', 12, 'pieces', 2, 'pct', 5), jsonb_build_object('to', 20, 'pieces', 6, 'pct', 7),
        jsonb_build_object('to', 30, 'pieces', 9, 'pct', 10), jsonb_build_object('to', null, 'pieces', 12, 'pct', 12)), 'coupon', null, 'whatsapp', '201040353675', 'oos', 'alt',
      'name', jsonb_build_object('ar', 'تخيّل مع ابتكر', 'en', 'Imagine with Ibtekr'),
      'disclaimer', jsonb_build_object(
        'ar', 'هذه الصورة مولّدة بالذكاء الاصطناعي وقد لا تعكس بدقة مقاس المنتج أو لونه أو تفاصيل شغله اليدوي. ارجع لصفحة المنتج للتفاصيل الدقيقة.',
        'en', 'This image is AI-generated and may not exactly reflect a product’s size, colour or handmade details. Check the product page for accurate details.')),
    'fashion', 'soon',
    'room_week', 0,
    'editors', jsonb_build_object('designer', jsonb_build_array('manager', 'employee')),
    'ai', jsonb_build_object('tool', null, 'model', null))
$$;

-- ---------------------------------------------------------------- the whole-look discount's four tiers (decision 16)
create or replace function public.imagine_tiers_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb; i int := 0; prev_to numeric := 0; prev_n int := 1;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) <> 4 then return false; end if;
  for x in select e from jsonb_array_elements(p) e loop
    i := i + 1;
    if jsonb_typeof(x) <> 'object' or exists (select 1 from jsonb_object_keys(x) k where k not in ('to', 'pieces', 'pct')) then return false; end if;
    if jsonb_typeof(x -> 'pct') <> 'number' or (x ->> 'pct')::numeric not between 0 and 50 then return false; end if;
    if jsonb_typeof(x -> 'pieces') <> 'number' or (x ->> 'pieces')::numeric <> trunc((x ->> 'pieces')::numeric)
       or (x ->> 'pieces')::int not between 2 and 40 or (x ->> 'pieces')::int <= prev_n then return false; end if;
    prev_n := (x ->> 'pieces')::int;
    if i < 4 then
      if jsonb_typeof(x -> 'to') <> 'number' or (x ->> 'to')::numeric <= prev_to or (x ->> 'to')::numeric > 500 then return false; end if;
      prev_to := (x ->> 'to')::numeric;
    elsif coalesce(jsonb_typeof(x -> 'to'), 'null') <> 'null' then return false; end if;
  end loop;
  return true;
end
$$;

-- ---------------------------------------------------------------- the lists' shape (+ lights; a room may carry img = a product id)
create or replace function public.imagine_list_ok(p_kind text, p_list jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb; i int := 0; n int; seen text[] := '{}'; v text;
begin
  if p_kind not in ('rooms', 'styles', 'colors', 'lights', 'budgets') or jsonb_typeof(p_list) <> 'array' then return false; end if;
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
    if p_kind = 'rooms' and x ? 'img' and coalesce(jsonb_typeof(x -> 'img'), 'null') <> 'null'
       and (jsonb_typeof(x -> 'img') <> 'number' or (x ->> 'img')::numeric <> trunc((x ->> 'img')::numeric) or (x ->> 'img')::numeric <= 0) then
      return false;
    end if;
    if p_kind = 'colors' and x ? 'sw' and (jsonb_typeof(x -> 'sw') <> 'array' or jsonb_array_length(x -> 'sw') not between 1 and 4
        or exists (select 1 from jsonb_array_elements(x -> 'sw') c where jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^#[0-9A-Fa-f]{6}$')) then
      return false;
    end if;
    if p_kind = 'budgets' then
      if jsonb_typeof(x -> 'min') <> 'number' or (x ->> 'min')::numeric < 0 or (x ->> 'min')::numeric > 10000000 then return false; end if;
      if coalesce(jsonb_typeof(x -> 'max'), 'null') = 'null' then
        if i <> n then return false; end if;
      elsif jsonb_typeof(x -> 'max') <> 'number' or (x ->> 'max')::numeric <= (x ->> 'min')::numeric or (x ->> 'max')::numeric > 10000000 then
        return false;
      end if;
    end if;
  end loop;
  return true;
end
$$;

-- one studio role (a slot of a room — the prototype's R()): k, sec, 1–40 site category ids, and its optional flags
create or replace function public.imagine_role_ok(x jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(x) = 'object'
     and coalesce(x ->> 'k', '') ~ '^[a-z0-9_-]{1,30}$'
     and coalesce(x ->> 'sec', '') in ('furniture', 'rugs', 'cushions', 'lighting', 'decor')
     and jsonb_typeof(x -> 'cats') = 'array' and jsonb_array_length(x -> 'cats') between 1 and 40
     and not exists (select 1 from jsonb_array_elements(x -> 'cats') c where jsonb_typeof(c) <> 'number' or (c #>> '{}')::numeric <= 0 or (c #>> '{}')::numeric <> trunc((c #>> '{}')::numeric))
     and (not x ? 'ex' or (jsonb_typeof(x -> 'ex') = 'string' and (x ->> 'ex') ~ '^[A-Za-z|]{1,60}$'))
     and (not x ? 'qty' or (jsonb_typeof(x -> 'qty') = 'number' and (x ->> 'qty')::numeric between 1 and 4))
     and not exists (select 1 from jsonb_each(x) e where e.key in ('main', 'ceil', 'bed') and jsonb_typeof(e.value) not in ('number', 'boolean'))
     and not exists (select 1 from jsonb_object_keys(x) k where k not in ('k', 'sec', 'cats', 'main', 'ex', 'qty', 'ceil', 'bed'))
$$;

-- the other settings' shape: range · questions · sell · fashion · room_week · rules · roles · pals
create or replace function public.imagine_setting_ok(p_key text, p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb; seen text[] := '{}'; r text; t text;
  txt constant text := '[<>]';
begin
  if p_key = 'range' then
    return jsonb_typeof(p) = 'object' and jsonb_typeof(p -> 'max') = 'number' and (p ->> 'max')::numeric between 1000 and 10000000
       and jsonb_typeof(p -> 'step') = 'number' and (p ->> 'step')::numeric between 1 and (p ->> 'max')::numeric
       and not exists (select 1 from jsonb_object_keys(p) k where k not in ('max', 'step'));
  elsif p_key = 'questions' then
    if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 10 then return false; end if;
    for x in select e from jsonb_array_elements(p) e loop
      if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'id', '') not in ('room', 'colors', 'styles', 'light', 'budget') or (x ->> 'id') = any(seen)
         or jsonb_typeof(x -> 'on') <> 'boolean'
         or exists (select 1 from jsonb_object_keys(x) k where k not in ('id', 'on', 'label')) then return false; end if;
      if x ? 'label' and coalesce(jsonb_typeof(x -> 'label'), 'null') <> 'null' and (jsonb_typeof(x -> 'label') <> 'object'
          or char_length(coalesce(x -> 'label' ->> 'ar', '')) > 80 or coalesce(x -> 'label' ->> 'ar', '') ~ txt
          or char_length(coalesce(x -> 'label' ->> 'en', '')) > 80 or coalesce(x -> 'label' ->> 'en', '') ~ txt
          or exists (select 1 from jsonb_object_keys(x -> 'label') k where k not in ('ar', 'en'))) then return false; end if;
      seen := seen || (x ->> 'id');
    end loop;
    return 'room' = any(seen); -- the room is never dropped
  elsif p_key = 'sell' then
    if jsonb_typeof(p) <> 'object' or exists (select 1 from jsonb_object_keys(p) k where k not in ('discount', 'tiers', 'single', 'coupon', 'whatsapp', 'oos', 'name', 'disclaimer')) then
      return false; end if;
    if jsonb_typeof(p -> 'discount') <> 'number' or (p ->> 'discount')::numeric not between 0 and 50 then return false; end if;
    -- the whole-look discount in four tiers by the room's area and its number of pieces (decision 16 — صفوت): each
    -- { to: up to m² (the last null = «وأكبر»), pieces: from how many pieces (2–40), pct: 0–50 }, both growing tier after tier
    if p ? 'tiers' and not public.imagine_tiers_ok(p -> 'tiers') then return false; end if;
    -- a single piece bought alone: a fixed % or none (0) — صفوت's choice
    if p ? 'single' and (jsonb_typeof(p -> 'single') <> 'number' or (p ->> 'single')::numeric not between 0 and 50) then return false; end if;
    if coalesce(jsonb_typeof(p -> 'coupon'), 'null') <> 'null' and coalesce(p ->> 'coupon', '') !~ '^[A-Za-z0-9_-]{3,30}$' then return false; end if;
    if coalesce(p ->> 'whatsapp', '') !~ '^[0-9]{8,15}$' then return false; end if;
    if coalesce(p ->> 'oos', '') not in ('alt', 'hide', 'show') then return false; end if;
    foreach t in array array['name', 'disclaimer'] loop
      if jsonb_typeof(p -> t) <> 'object' or coalesce(btrim(p -> t ->> 'ar'), '') = ''
         or char_length(p -> t ->> 'ar') > (case t when 'name' then 60 else 400 end) or (p -> t ->> 'ar') ~ txt
         or char_length(coalesce(p -> t ->> 'en', '')) > (case t when 'name' then 60 else 400 end) or coalesce(p -> t ->> 'en', '') ~ txt
         or exists (select 1 from jsonb_object_keys(p -> t) k where k not in ('ar', 'en')) then return false; end if;
    end loop;
    return true;
  elsif p_key = 'fashion' then
    return jsonb_typeof(p) = 'string' and (p #>> '{}') in ('soon', 'hidden');
  elsif p_key = 'room_week' then
    return jsonb_typeof(p) = 'number' and (p #>> '{}')::numeric = trunc((p #>> '{}')::numeric) and (p #>> '{}')::numeric between 0 and 10000;
  elsif p_key = 'rules' then
    if jsonb_typeof(p) <> 'object' or exists (select 1 from jsonb_object_keys(p) k where k not in ('smallMax', 'medMax', 'clear', 'maxPct', 'chF', 'counts')) then return false; end if;
    foreach t in array array['smallMax', 'medMax', 'clear', 'maxPct', 'chF'] loop
      if jsonb_typeof(p -> t) <> 'number' or (p ->> t)::numeric <= 0 or (p ->> t)::numeric > 1000 then return false; end if;
    end loop;
    if (p ->> 'smallMax')::numeric >= (p ->> 'medMax')::numeric then return false; end if;
    if jsonb_typeof(p -> 'counts') <> 'object' then return false; end if;
    foreach t in array array['S', 'M', 'L'] loop
      if jsonb_typeof(p -> 'counts' -> t) <> 'object'
         or exists (select 1 from jsonb_each(p -> 'counts' -> t) e where e.key not in ('furniture', 'rugs', 'cushions', 'lighting', 'decor')
                      or jsonb_typeof(e.value) <> 'number' or (e.value #>> '{}')::numeric not between 0 and 4 or (e.value #>> '{}')::numeric <> trunc((e.value #>> '{}')::numeric)) then
        return false; end if;
    end loop;
    return not exists (select 1 from jsonb_object_keys(p -> 'counts') k where k not in ('S', 'M', 'L'));
  elsif p_key = 'roles' then
    if jsonb_typeof(p) <> 'object' then return false; end if;
    for r in select jsonb_object_keys(p) loop
      if r !~ '^[a-z0-9_-]{1,30}$' or jsonb_typeof(p -> r) <> 'object'
         or exists (select 1 from jsonb_object_keys(p -> r) k where k not in ('furn', 'rug', 'cush', 'light', 'decor')) then return false; end if;
      for x in select e from (select jsonb_array_elements(case when jsonb_typeof(p -> r -> g) = 'array' then p -> r -> g else jsonb_build_array(p -> r -> g) end) e
                               from unnest(array['furn', 'rug', 'cush', 'light', 'decor']) g where p -> r ? g) q loop
        if not public.imagine_role_ok(x) then return false; end if;
      end loop;
    end loop;
    return true;
  elsif p_key = 'pals' then
    if jsonb_typeof(p) <> 'object' then return false; end if;
    for r in select jsonb_object_keys(p) loop
      if r !~ '^[a-z0-9_-]{1,30}$' or jsonb_typeof(p -> r) <> 'array' or jsonb_array_length(p -> r) not between 1 and 12 then return false; end if;
      seen := '{}';
      for x in select e from jsonb_array_elements(p -> r) e loop
        if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'id', '') !~ '^[a-z0-9_-]{1,30}$' or (x ->> 'id') = any(seen)
           or coalesce(btrim(x ->> 'ar'), '') = '' or char_length(x ->> 'ar') > 40 or (x ->> 'ar') ~ txt
           or char_length(coalesce(x ->> 'en', '')) > 40 or coalesce(x ->> 'en', '') ~ txt
           or jsonb_typeof(x -> 'sw') <> 'array' or jsonb_array_length(x -> 'sw') not between 1 and 5
           or exists (select 1 from jsonb_array_elements(x -> 'sw') c where jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^#[0-9A-Fa-f]{6}$')
           or jsonb_typeof(x -> 'tags') <> 'array' or jsonb_array_length(x -> 'tags') > 20
           or exists (select 1 from jsonb_array_elements(x -> 'tags') c where jsonb_typeof(c) <> 'string' or char_length(c #>> '{}') not between 1 and 40 or (c #>> '{}') ~ txt)
           or exists (select 1 from jsonb_object_keys(x) k where k not in ('id', 'ar', 'en', 'sw', 'tags')) then return false; end if;
        seen := seen || (x ->> 'id');
      end loop;
    end loop;
    return true;
  end if;
  return false;
end
$$;

-- ---------------------------------------------------------------- the looks: lighting, English description, main piece, 10 pieces with quantity
alter table public.imagine_looks add column if not exists descr_en text;
alter table public.imagine_looks add column if not exists light text;
alter table public.imagine_looks add column if not exists hero bigint;
alter table public.imagine_looks drop constraint if exists imagine_looks_title_check;
alter table public.imagine_looks add constraint imagine_looks_title_check
  check (char_length(btrim(title)) between 1 and 80 and title !~ '[<>]' and (title_en is null or (char_length(title_en) <= 80 and title_en !~ '[<>]'))
     and (descr is null or (char_length(descr) <= 600 and descr !~ '[<>]')) and (descr_en is null or (char_length(descr_en) <= 600 and descr_en !~ '[<>]'))
     and (light is null or light ~ '^[a-z0-9_-]{1,30}$'));
alter table public.imagine_looks drop constraint if exists imagine_looks_items_check;
alter table public.imagine_looks add constraint imagine_looks_items_check check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 10);
-- «مخفي» (the prototype's hidden): a finished look taken off the page — the public page reads «pub» only
alter table public.imagine_looks drop constraint if exists imagine_looks_status_check;
alter table public.imagine_looks add constraint imagine_looks_status_check check (status in ('draft', 'pub', 'hidden'));

create or replace function public.imagine_look_save(p jsonb, p_seen timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  cfg jsonb := public.imagine_cfg(); v_id uuid; v_row public.imagine_looks; v_items jsonb := '[]'::jsonb; it jsonb;
  v_styles text[]; v_colors text[]; v_room text; v_light text; v_status text; v_img text; v_ids bigint[] := '{}'; pid bigint; x numeric; y numeric;
  v_qty int; v_hero bigint;
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  v_status := coalesce(p ->> 'status', 'draft');
  if v_status not in ('draft', 'pub', 'hidden') then raise exception 'invalid: status' using errcode = '22023'; end if;
  v_room := nullif(btrim(coalesce(p ->> 'room', '')), '');
  if v_room is not null and not exists (select 1 from jsonb_array_elements(cfg -> 'rooms') r where r ->> 'v' = v_room) then
    raise exception 'invalid: room' using errcode = '22023'; end if;
  v_light := nullif(btrim(coalesce(p ->> 'light', '')), '');
  if v_light is not null and not exists (select 1 from jsonb_array_elements(cfg -> 'lights') r where r ->> 'v' = v_light) then
    raise exception 'invalid: light' using errcode = '22023'; end if;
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
  if jsonb_typeof(coalesce(p -> 'items', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'items', '[]')) > 10 then
    raise exception 'invalid: items' using errcode = '22023'; end if;
  for it in select e from jsonb_array_elements(coalesce(p -> 'items', '[]')) e loop
    if jsonb_typeof(it) <> 'object' or jsonb_typeof(it -> 'id') <> 'number' then raise exception 'invalid: items' using errcode = '22023'; end if;
    pid := (it ->> 'id')::numeric::bigint;
    if pid::numeric <> (it ->> 'id')::numeric or pid = any(v_ids) or not exists (select 1 from public.products pr where pr.id = pid) then
      raise exception 'invalid: items' using errcode = '22023'; end if;
    x := case when jsonb_typeof(it -> 'x') = 'number' then (it ->> 'x')::numeric end;
    y := case when jsonb_typeof(it -> 'y') = 'number' then (it ->> 'y')::numeric end;
    if (x is null) <> (y is null) or x < 0 or x > 100 or y < 0 or y > 100 then raise exception 'invalid: dot' using errcode = '22023'; end if;
    if it ? 'qty' and coalesce(jsonb_typeof(it -> 'qty'), 'null') <> 'null' then
      if jsonb_typeof(it -> 'qty') <> 'number' or (it ->> 'qty')::numeric <> trunc((it ->> 'qty')::numeric) or (it ->> 'qty')::numeric not between 1 and 9 then
        raise exception 'invalid: qty' using errcode = '22023'; end if;
      v_qty := (it ->> 'qty')::int;
    else v_qty := 1; end if;
    v_ids := v_ids || pid;
    v_items := v_items || jsonb_build_array(jsonb_build_object('id', pid, 'qty', v_qty, 'x', round(x, 1), 'y', round(y, 1)));
  end loop;
  v_hero := case when jsonb_typeof(p -> 'hero') = 'number' then (p ->> 'hero')::numeric::bigint end;
  if v_hero is not null and not v_hero = any(v_ids) then raise exception 'invalid: hero' using errcode = '22023'; end if;
  if v_hero is null and array_length(v_ids, 1) > 0 then v_hero := v_ids[1]; end if;
  if v_status = 'pub' and (v_img is null or v_room is null or jsonb_array_length(v_items) = 0) then
    raise exception 'invalid: incomplete' using errcode = '22023'; end if;
  v_id := case when coalesce(p ->> 'id', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'id')::uuid end;
  if v_id is null then
    insert into public.imagine_looks (title, title_en, descr, descr_en, room, light, styles, colors, image_path, items, hero, status, sort, created_by)
    values (btrim(coalesce(p ->> 'title', '')), nullif(btrim(coalesce(p ->> 'title_en', '')), ''), nullif(btrim(coalesce(p ->> 'descr', '')), ''),
            nullif(btrim(coalesce(p ->> 'descr_en', '')), ''), v_room, v_light, v_styles, v_colors, v_img, v_items, v_hero, v_status,
            coalesce((select max(sort) + 1 from public.imagine_looks), 0), auth.uid())
    returning * into v_row;
  else
    select * into v_row from public.imagine_looks where id = v_id for update;
    if not found then raise exception 'look not found' using errcode = 'P0002'; end if;
    if p_seen is not null and v_row.updated_at is distinct from p_seen then raise exception 'stale' using errcode = '40001'; end if;
    update public.imagine_looks set title = btrim(coalesce(p ->> 'title', '')), title_en = nullif(btrim(coalesce(p ->> 'title_en', '')), ''),
           descr = nullif(btrim(coalesce(p ->> 'descr', '')), ''), descr_en = nullif(btrim(coalesce(p ->> 'descr_en', '')), ''),
           room = v_room, light = v_light, styles = v_styles, colors = v_colors, image_path = v_img,
           items = v_items, hero = v_hero, status = v_status, updated_at = clock_timestamp()
     where id = v_id returning * into v_row;
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.look.save', 'imagine_looks', v_row.id::text, jsonb_build_object('status', v_row.status, 'items', jsonb_array_length(v_row.items)));
  return to_jsonb(v_row);
end
$$;

-- ---------------------------------------------------------------- the settings: the new keys
create or replace function public.imagine_settings_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k text; v_put jsonb := '{}'::jsonb; v_drop text[] := '{}';
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('on', 'rooms', 'styles', 'colors', 'lights', 'budgets', 'ai', 'range', 'questions', 'sell', 'fashion', 'room_week', 'rules', 'roles', 'pals') then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
    -- «sell» dropped back to the default changes the discount too: the admin's (security review)
    if jsonb_typeof(p -> k) = 'null' then
      if k = 'sell' and not public.is_admin() then raise exception 'invalid: discount' using errcode = '42501'; end if;
      v_drop := v_drop || k; continue; end if;
    if k = 'on' and jsonb_typeof(p -> k) <> 'boolean' then raise exception 'invalid: on' using errcode = '22023'; end if;
    if k in ('rooms', 'styles', 'colors', 'lights', 'budgets') and not public.imagine_list_ok(k, p -> k) then raise exception 'invalid: %', k using errcode = '22023'; end if;
    if k in ('range', 'questions', 'sell', 'fashion', 'room_week', 'rules', 'roles', 'pals') and not public.imagine_setting_ok(k, p -> k) then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
    if k = 'ai' and (jsonb_typeof(p -> k) <> 'object'
        or coalesce(p -> k ->> 'tool', '') !~ '^[a-z0-9_-]{0,30}$' or char_length(coalesce(p -> k ->> 'model', '')) > 80 or coalesce(p -> k ->> 'model', '') ~ '[<>]'
        or exists (select 1 from jsonb_object_keys(p -> k) a where a not in ('tool', 'model'))) then
      raise exception 'invalid: ai' using errcode = '22023'; end if;
    -- the whole-look discount is money (security review): only the admin changes it; the site coupon's name is the server's (woo-sync)
    if k = 'sell' then
      if ((p -> 'sell' ->> 'discount')::numeric is distinct from (public.imagine_cfg() -> 'sell' ->> 'discount')::numeric
          or coalesce(p -> 'sell' -> 'tiers', 'null'::jsonb) is distinct from coalesce(public.imagine_cfg() -> 'sell' -> 'tiers', 'null'::jsonb)
          or coalesce((p -> 'sell' ->> 'single')::numeric, 0) is distinct from coalesce((public.imagine_cfg() -> 'sell' ->> 'single')::numeric, 0))
         and not public.is_admin() then raise exception 'invalid: discount' using errcode = '42501'; end if;
      v_put := v_put || jsonb_build_object('sell', (p -> 'sell') - 'coupon'
        || jsonb_build_object('coupon', coalesce(public.imagine_cfg() -> 'sell' -> 'coupon', 'null'::jsonb)));
      continue;
    end if;
    v_put := v_put || jsonb_build_object(k, p -> k);
  end loop;
  insert into public.settings (section, data, updated_at, updated_by) values ('imagine', v_put, now(), auth.uid())
  on conflict (section) do update set data = (coalesce(public.settings.data, '{}'::jsonb) - v_drop) || v_put, updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.settings', 'settings', 'imagine', jsonb_build_object('keys', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_object_keys(p) x)));
  return public.imagine_settings();
end
$$;

-- the public page's config: the lists, questions, sell, fashion; whether customers' room pictures are open (never the number)
create or replace function public.imagine_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when coalesce((c ->> 'on')::boolean, false)
    then jsonb_build_object('on', true, 'room_open', coalesce((c ->> 'room_week')::int, 0) > 0)
         || (c - 'editors' - 'ai' - 'on' - 'room_week')
    else jsonb_build_object('on', false) end
  from (select public.imagine_cfg() as c) x
$$;

-- ---------------------------------------------------------------- the counters: the shopper's actions too
alter table public.imagine_stats drop constraint if exists imagine_stats_kind_check;
alter table public.imagine_stats add constraint imagine_stats_kind_check
  check (kind in ('open', 'room', 'style', 'color', 'light', 'budget', 'look', 'product', 'cart', 'wa', 'share', 'save', 'swap', 'checkout', 'notify', 'studio')
         and key ~ '^[a-z0-9_-]{0,40}$');
create or replace function public.imagine_count(p_kind text, p_key text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_kind not in ('open', 'room', 'style', 'color', 'light', 'budget', 'look', 'product', 'cart', 'wa', 'share', 'save', 'swap', 'checkout', 'notify', 'studio')
     or coalesce(p_key, '') !~ '^[a-z0-9_-]{0,40}$' then return false; end if;
  if p_kind in ('look', 'cart', 'wa', 'share', 'save', 'checkout') and coalesce(p_key, '') <> ''
     and not exists (select 1 from public.imagine_looks l where l.status = 'pub' and replace(l.id::text, '-', '') = p_key) then return false; end if;
  if p_kind = 'look' and coalesce(p_key, '') = '' then return false; end if;
  -- a product counts only when it is a piece of a published look (0291's security review); a swap names any product on sale
  if p_kind = 'product' and not exists (select 1 from public.imagine_looks l, jsonb_array_elements(l.items) it
                                          where l.status = 'pub' and (it ->> 'id') = p_key) then return false; end if;
  if p_kind = 'swap' and not exists (select 1 from public.products pr where pr.id::text = p_key and pr.status = 'publish' and pr.trashed_at is null) then
    return false; end if;
  if p_kind in ('notify', 'studio') and coalesce(p_key, '') <> '' then return false; end if;
  if p_kind in ('room', 'style', 'color', 'light', 'budget') and not exists (
       select 1 from jsonb_array_elements(public.imagine_cfg() -> (case p_kind when 'room' then 'rooms' when 'style' then 'styles'
                                                                      when 'color' then 'colors' when 'light' then 'lights' else 'budgets' end)) o
        where o ->> 'v' = p_key) then return false; end if;
  insert into public.imagine_stats (day, kind, key, n) values ((now() at time zone 'Africa/Cairo')::date, p_kind, coalesce(p_key, ''), 1)
  on conflict (day, kind, key) do update set n = public.imagine_stats.n + 1;
  return true;
end
$$;

-- ---------------------------------------------------------------- customers' room pictures: the weekly limit (the server only)
create table if not exists public.imagine_room_week (
  week date primary key,
  n integer not null default 0 check (n >= 0)
);
alter table public.imagine_room_week enable row level security;
revoke all on public.imagine_room_week from anon, authenticated;
grant select on public.imagine_room_week to authenticated;
grant all on public.imagine_room_week to service_role;
drop policy if exists imagine_room_week_select on public.imagine_room_week;
create policy imagine_room_week_select on public.imagine_room_week for select to authenticated using ((select public.imagine_can_edit()));

-- take one picture from this week's limit (Cairo's ISO week, Monday); false = the limit is reached or closed (0); p_back = give one back
create or replace function public.imagine_room_take(p_back boolean default false) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_week date := date_trunc('week', (now() at time zone 'Africa/Cairo'))::date; v_max int := coalesce((public.imagine_cfg() ->> 'room_week')::int, 0); v_n int;
begin
  if p_back then
    update public.imagine_room_week set n = greatest(0, n - 1) where week = v_week;
    return true;
  end if;
  if v_max <= 0 then return false; end if;
  insert into public.imagine_room_week (week, n) values (v_week, 0) on conflict (week) do nothing;
  select n into v_n from public.imagine_room_week where week = v_week for update;
  if v_n >= v_max then return false; end if;
  update public.imagine_room_week set n = n + 1 where week = v_week;
  return true;
end
$$;

revoke execute on function public.imagine_setting_ok(text, jsonb), public.imagine_role_ok(jsonb), public.imagine_tiers_ok(jsonb), public.imagine_room_take(boolean) from public, anon;
grant execute on function public.imagine_setting_ok(text, jsonb), public.imagine_role_ok(jsonb), public.imagine_tiers_ok(jsonb) to authenticated, service_role;
revoke execute on function public.imagine_room_take(boolean) from authenticated;
grant execute on function public.imagine_room_take(boolean) to service_role;

-- ---------------------------------------------------------------- «امسح كل حاجة»: the weekly counter with the logs
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%imagine_room_week%' then return; end if;
  d := replace(d, '(''logs'', ''imagine_stats'')', '(''logs'', ''imagine_stats''), (''logs'', ''imagine_room_week'')');
  if d not like '%imagine_room_week%' then raise exception '0292: data_wipe_map has no imagine_stats to sit next to'; end if;
  execute d;
end $$;

-- decision 16: woo-sync writes the coupon's name alone (never the whole row back — a team save in between is kept)
create or replace function public.imagine_sell_coupon_set(p_on boolean) returns void
language sql volatile security definer set search_path = public as $$
  insert into public.settings (section, data, updated_at) values ('imagine',
    jsonb_build_object('sell', (public.imagine_defaults() -> 'sell') || jsonb_build_object('coupon', case when p_on then to_jsonb('takhayal'::text) else 'null'::jsonb end)), now())
  on conflict (section) do update set data = jsonb_set(
    case when jsonb_typeof(public.settings.data) = 'object' then public.settings.data else '{}'::jsonb end, '{sell}',
    (case when jsonb_typeof(public.settings.data -> 'sell') = 'object' then public.settings.data -> 'sell' else public.imagine_defaults() -> 'sell' end)
      || jsonb_build_object('coupon', case when p_on then to_jsonb('takhayal'::text) else 'null'::jsonb end)),
    updated_at = now();
$$;
revoke execute on function public.imagine_sell_coupon_set(boolean) from public, anon, authenticated;
grant execute on function public.imagine_sell_coupon_set(boolean) to service_role;
