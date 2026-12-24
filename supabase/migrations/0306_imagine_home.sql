-- 0306: «تخيّل» — the pictures' real size, the home page the team arranges, and the page's fixed link on the site
-- (docs/superpowers/plans/2026-12-23-imagine.md decisions 24, 27, 28 — صفوت 24 ديسمبر).
--   * the bucket «imagine» takes a file of 20 MB: the AI tool's picture is a PNG of 6–8 MB and 0291's 5 MB refused it after it was paid
--     for (EntityTooLarge — three pictures lost on 24 Dec); the panel swaps it for two light copies right after (looks/<uuid>-l / -s);
--   * the editors also upload under home/ — the home page's own pictures (hero, rooms, banners);
--   * settings «imagine».home = what the team changed of the first page (the defaults live in app/js/pages/imagine/home.js — HOME0):
--     the sections' order and which are hidden, each section's Arabic / English words, pictures and buttons, and up to 6 banners;
--   * settings «imagine».site = { on, ar, en } — the page's own address on the store (a link on ibtekr.club only): the admin's, because
--     the old address sends every visitor to it once it is on.
--   * settings «imagine».shop_ai = { tool: openai | gemini, model } — the tool that makes a visitor's own picture (decision 33: his photo
--     goes to a tool that answers inside the call and keeps nothing; the team's `ai` is never used for a visitor), shop_each = pictures one
--     visitor may ask for in an hour, and room_week (0294): what the public may spend — the three are the admin's only;
--   * settings «imagine».buttons (decision 34) = the two buttons on the store's product pages: their words and look, where they stand, and
--     which categories and products carry them (the rest = BUTTONS0 in _shared/imagine.js);
--   * imagine_settings() also says room_used: how many of this week's shoppers' pictures are taken (the panel's «الصور والتكلفة»).
-- Re-runnable.

-- ---------------------------------------------------------------- the bucket
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$update storage.buckets set file_size_limit = 20971520 where id = 'imagine'$s$;
    execute $s$drop policy if exists imagine_files_insert on storage.objects$s$;
    execute $s$create policy imagine_files_insert on storage.objects for insert to authenticated
               with check (bucket_id = 'imagine' and (storage.foldername(name))[1] in ('looks', 'home') and (select public.imagine_can_edit()))$s$;
    execute $s$drop policy if exists imagine_files_update on storage.objects$s$;
    execute $s$create policy imagine_files_update on storage.objects for update to authenticated
               using (bucket_id = 'imagine' and (select public.imagine_can_edit()))
               with check (bucket_id = 'imagine' and (storage.foldername(name))[1] in ('looks', 'home') and (select public.imagine_can_edit()))$s$;
  end if;
end
$$;

-- ---------------------------------------------------------------- the shapes
-- a text in two languages: { ar?, en? } of at most p_max characters, no angle brackets
create or replace function public.imagine_text_ok(p jsonb, p_max int) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p) = 'object'
     and not exists (select 1 from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
                      where e.key not in ('ar', 'en') or jsonb_typeof(e.value) <> 'string'
                         or char_length(e.value #>> '{}') > p_max or (e.value #>> '{}') ~ '[<>]'), false)
$$;
-- a picture: a design's (look:<uuid>) or a file of the bucket the team uploaded
create or replace function public.imagine_pic_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p) = 'string' and (p #>> '{}') ~ '^(look:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(looks|home)/[A-Za-z0-9_-]{1,100}\.(webp|jpg|png))$', false)
$$;
-- where a button goes: the studio, the designs, a room, a design, or a page of the store itself
create or replace function public.imagine_target_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p) = 'string' and ((p #>> '{}') in ('studio:room', 'studio:piece', 'designs')
      or (p #>> '{}') ~ '^room:[a-z0-9_-]{1,30}$'
      or (p #>> '{}') ~ '^look:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or (p #>> '{}') ~ '^https://(www\.)?ibtekr\.club(/[A-Za-z0-9%/_.~-]{0,250})?$'), false)
$$;
-- a button of the hero: its words, whether it shows, where it goes
create or replace function public.imagine_button_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p) = 'object'
     and not exists (select 1 from jsonb_object_keys(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) k where k not in ('on', 'text', 'to'))
     and (not p ? 'on' or jsonb_typeof(p -> 'on') = 'boolean')
     and (not p ? 'text' or public.imagine_text_ok(p -> 'text', 40))
     and (not p ? 'to' or public.imagine_target_ok(p -> 'to')), false)
$$;

create or replace function public.imagine_home_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb; s jsonb; k text; seen text[] := '{}'; bans text[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'object' or pg_column_size(p) > 40000
     or exists (select 1 from jsonb_object_keys(p) q where q not in ('order', 'off', 'hero', 'tiers', 'how', 'rooms', 'designs', 'banners')) then return false; end if;
  -- the banners first: the order names them
  if p ? 'banners' then
    if jsonb_typeof(p -> 'banners') <> 'array' or jsonb_array_length(p -> 'banners') > 6 then return false; end if;
    for x in select e from jsonb_array_elements(p -> 'banners') e loop
      if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'id', '') !~ '^[a-z0-9]{1,12}$' or (x ->> 'id') = any(bans)
         or exists (select 1 from jsonb_object_keys(x) q where q not in ('id', 'title', 'text', 'cta', 'to', 'img', 'tone'))
         or not public.imagine_text_ok(x -> 'title', 80) or coalesce(btrim(x -> 'title' ->> 'ar'), '') = ''
         or (x ? 'text' and not public.imagine_text_ok(x -> 'text', 300))
         or (x ? 'cta' and not public.imagine_text_ok(x -> 'cta', 40))
         or (x ? 'to' and not public.imagine_target_ok(x -> 'to'))
         or (x ? 'img' and coalesce(jsonb_typeof(x -> 'img'), 'null') <> 'null' and not public.imagine_pic_ok(x -> 'img'))
         or coalesce(x ->> 'tone', 'green') not in ('green', 'beige', 'gold') then return false; end if;
      bans := bans || (x ->> 'id');
    end loop;
  end if;
  -- the order and the hidden ones: a section, or one of the banners, each once
  foreach k in array array['order', 'off'] loop
    continue when not p ? k;
    if jsonb_typeof(p -> k) <> 'array' or jsonb_array_length(p -> k) > 20 then return false; end if;
    seen := '{}';
    for x in select e from jsonb_array_elements(p -> k) e loop
      if jsonb_typeof(x) <> 'string' or (x #>> '{}') = any(seen)
         or not ((x #>> '{}') in ('hero', 'tiers', 'how', 'rooms', 'designs')
                 or ((x #>> '{}') ~ '^banner:[a-z0-9]{1,12}$' and substr(x #>> '{}', 8) = any(bans))) then return false; end if;
      seen := seen || (x #>> '{}');
    end loop;
  end loop;
  if p ? 'hero' then
    s := p -> 'hero';
    if jsonb_typeof(s) <> 'object' or exists (select 1 from jsonb_object_keys(s) q where q not in ('eyebrow', 'title', 'title2', 'lead', 'img', 'card', 'cta1', 'cta2'))
       or (s ? 'eyebrow' and not public.imagine_text_ok(s -> 'eyebrow', 60)) or (s ? 'title' and not public.imagine_text_ok(s -> 'title', 60))
       or (s ? 'title2' and not public.imagine_text_ok(s -> 'title2', 100)) or (s ? 'lead' and not public.imagine_text_ok(s -> 'lead', 400))
       or (s ? 'img' and not public.imagine_pic_ok(s -> 'img')) or (s ? 'card' and jsonb_typeof(s -> 'card') <> 'boolean')
       or (s ? 'cta1' and not public.imagine_button_ok(s -> 'cta1')) or (s ? 'cta2' and not public.imagine_button_ok(s -> 'cta2')) then return false; end if;
  end if;
  if p ? 'tiers' then
    s := p -> 'tiers';
    if jsonb_typeof(s) <> 'object' or exists (select 1 from jsonb_object_keys(s) q where q <> 'title')
       or (s ? 'title' and not public.imagine_text_ok(s -> 'title', 80)) then return false; end if;
  end if;
  if p ? 'how' then
    s := p -> 'how';
    if jsonb_typeof(s) <> 'object' or exists (select 1 from jsonb_object_keys(s) q where q <> 'steps')
       or jsonb_typeof(s -> 'steps') <> 'array' or jsonb_array_length(s -> 'steps') <> 3 then return false; end if;
    for x in select e from jsonb_array_elements(s -> 'steps') e loop
      if jsonb_typeof(x) <> 'object' or exists (select 1 from jsonb_object_keys(x) q where q not in ('title', 'text'))
         or (x ? 'title' and not public.imagine_text_ok(x -> 'title', 60)) or (x ? 'text' and not public.imagine_text_ok(x -> 'text', 140)) then return false; end if;
    end loop;
  end if;
  if p ? 'rooms' then
    s := p -> 'rooms';
    if jsonb_typeof(s) <> 'object' or exists (select 1 from jsonb_object_keys(s) q where q not in ('title', 'sub', 'items'))
       or (s ? 'title' and not public.imagine_text_ok(s -> 'title', 80)) or (s ? 'sub' and not public.imagine_text_ok(s -> 'sub', 200)) then return false; end if;
    if s ? 'items' then
      if jsonb_typeof(s -> 'items') <> 'array' or jsonb_array_length(s -> 'items') > 30 then return false; end if;
      seen := '{}';
      for x in select e from jsonb_array_elements(s -> 'items') e loop
        if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'v', '') !~ '^[a-z0-9_-]{1,30}$' or (x ->> 'v') = any(seen)
           or exists (select 1 from jsonb_object_keys(x) q where q not in ('v', 'on', 'name', 'img'))
           or (x ? 'on' and jsonb_typeof(x -> 'on') <> 'boolean') or (x ? 'name' and not public.imagine_text_ok(x -> 'name', 40))
           or (x ? 'img' and not public.imagine_pic_ok(x -> 'img')) then return false; end if;
        seen := seen || (x ->> 'v');
      end loop;
    end if;
  end if;
  if p ? 'designs' then
    s := p -> 'designs';
    if jsonb_typeof(s) <> 'object' or exists (select 1 from jsonb_object_keys(s) q where q not in ('title', 'sub', 'first'))
       or (s ? 'title' and not public.imagine_text_ok(s -> 'title', 80)) or (s ? 'sub' and not public.imagine_text_ok(s -> 'sub', 200)) then return false; end if;
    if s ? 'first' then
      if jsonb_typeof(s -> 'first') <> 'array' or jsonb_array_length(s -> 'first') > 12 then return false; end if;
      seen := '{}';
      for x in select e from jsonb_array_elements(s -> 'first') e loop
        if jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or (x #>> '{}') = any(seen) then return false; end if;
        seen := seen || (x #>> '{}');
      end loop;
    end if;
  end if;
  return true;
end
$$;

-- the page's address on the store: ar (needed to turn it on) and en, plain links of ibtekr.club — no query and no #
create or replace function public.imagine_site_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p) = 'object'
     and not exists (select 1 from jsonb_object_keys(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) k where k not in ('on', 'ar', 'en'))
     and jsonb_typeof(p -> 'on') = 'boolean'
     and coalesce(p ->> 'ar', '') ~ '^(https://(www\.)?ibtekr\.club/[A-Za-z0-9%/_.~-]{1,250})?$'
     and coalesce(p ->> 'en', '') ~ '^(https://(www\.)?ibtekr\.club/[A-Za-z0-9%/_.~-]{1,250})?$'
     and (not (p ->> 'on')::boolean or coalesce(p ->> 'ar', '') <> ''), false)
$$;

-- the buttons on the product pages (decision 34): the words and look of the two, where they stand, a line under them, and who carries what —
-- by category, by product, and `all` for every other piece of the home: both · room · piece · none
create or replace function public.imagine_buttons_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare k text; b jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or pg_column_size(p) > 60000
     or exists (select 1 from jsonb_object_keys(p) q where q not in ('on', 'place', 'layout', 'shape', 'size', 'room', 'piece', 'note', 'all', 'cats', 'products')) then return false; end if;
  if (p ? 'on' and jsonb_typeof(p -> 'on') <> 'boolean')
     or (p ? 'place' and (jsonb_typeof(p -> 'place') <> 'string' or (p ->> 'place') not in ('after', 'before', 'price', 'gallery')))
     or (p ? 'layout' and (jsonb_typeof(p -> 'layout') <> 'string' or (p ->> 'layout') not in ('stack', 'row')))
     or (p ? 'shape' and (jsonb_typeof(p -> 'shape') <> 'string' or (p ->> 'shape') not in ('soft', 'round', 'square')))
     or (p ? 'size' and (jsonb_typeof(p -> 'size') <> 'string' or (p ->> 'size') not in ('m', 'l')))
     or (p ? 'all' and (jsonb_typeof(p -> 'all') <> 'string' or (p ->> 'all') not in ('both', 'room', 'piece', 'none')))
     or (p ? 'note' and not public.imagine_text_ok(p -> 'note', 100)) then return false; end if;
  foreach k in array array['room', 'piece'] loop
    continue when not p ? k;
    b := p -> k;
    if jsonb_typeof(b) <> 'object' or exists (select 1 from jsonb_object_keys(b) q where q not in ('text', 'look', 'icon'))
       or (b ? 'text' and not public.imagine_text_ok(b -> 'text', 40))
       or (b ? 'look' and (jsonb_typeof(b -> 'look') <> 'string' or (b ->> 'look') not in ('gold', 'green', 'dark', 'line', 'soft')))
       or (b ? 'icon' and jsonb_typeof(b -> 'icon') <> 'boolean') then return false; end if;
  end loop;
  foreach k in array array['cats', 'products'] loop
    continue when not p ? k;
    if jsonb_typeof(p -> k) <> 'object' or (select count(*) from jsonb_object_keys(p -> k)) > (case k when 'cats' then 400 else 1000 end)
       or exists (select 1 from jsonb_each(p -> k) e where e.key !~ '^[1-9][0-9]{0,11}$' or jsonb_typeof(e.value) <> 'string'
                                                        or (e.value #>> '{}') not in ('both', 'room', 'piece', 'none')) then return false; end if;
  end loop;
  return true;
end
$$;

-- ---------------------------------------------------------------- the settings: home, site, seeded, the buttons and the shoppers' tool (the rest is 0294's as it was)
create or replace function public.imagine_settings_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k text; v_put jsonb := '{}'::jsonb; v_drop text[] := '{}';
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('on', 'rooms', 'styles', 'colors', 'lights', 'budgets', 'ai', 'range', 'questions', 'sell', 'fashion', 'room_week', 'rules', 'roles', 'pals', 'home', 'site', 'seeded',
                 'buttons', 'shop_ai', 'shop_each') then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
    -- the page's address moves every visitor (decision 27), and what visitors' own pictures may cost is money the public spends
    -- (decision 33): the admin's, dropped back to the default too
    if k in ('site', 'shop_ai', 'shop_each', 'room_week') and not public.is_admin() then raise exception 'invalid: %', k using errcode = '42501'; end if;
    -- «sell» dropped back to the default changes the discount too: the admin's (security review)
    if jsonb_typeof(p -> k) = 'null' then
      if k = 'sell' and not public.is_admin() then raise exception 'invalid: discount' using errcode = '42501'; end if;
      v_drop := v_drop || k; continue; end if;
    if k = 'on' and jsonb_typeof(p -> k) <> 'boolean' then raise exception 'invalid: on' using errcode = '22023'; end if;
    if k in ('rooms', 'styles', 'colors', 'lights', 'budgets') and not public.imagine_list_ok(k, p -> k) then raise exception 'invalid: %', k using errcode = '22023'; end if;
    if k in ('range', 'questions', 'sell', 'fashion', 'room_week', 'rules', 'roles', 'pals') and not public.imagine_setting_ok(k, p -> k) then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
    if k = 'home' and not public.imagine_home_ok(p -> k) then raise exception 'invalid: home' using errcode = '22023'; end if;
    if k = 'site' and not public.imagine_site_ok(p -> k) then raise exception 'invalid: site' using errcode = '22023'; end if;
    if k = 'buttons' and not public.imagine_buttons_ok(p -> k) then raise exception 'invalid: buttons' using errcode = '22023'; end if;
    -- the shoppers' tool: one that takes a photo in the call itself and answers in it — never a tool that keeps the photo as a link
    if k = 'shop_ai' and not coalesce(jsonb_typeof(p -> k) = 'object' and (p -> k ->> 'tool') in ('openai', 'gemini')
        and jsonb_typeof(p -> k -> 'model') = 'string' and (p -> k ->> 'model') ~ '^[A-Za-z0-9._/-]{1,80}$'
        and not exists (select 1 from jsonb_object_keys(case when jsonb_typeof(p -> k) = 'object' then p -> k else '{}'::jsonb end) a where a not in ('tool', 'model')), false) then
      raise exception 'invalid: shop_ai' using errcode = '22023'; end if;
    if k = 'shop_each' and not coalesce(jsonb_typeof(p -> k) = 'number' and (p ->> k)::numeric = trunc((p ->> k)::numeric) and (p ->> k)::numeric between 1 and 20, false) then
      raise exception 'invalid: shop_each' using errcode = '22023'; end if;
    -- the ready designs the team took once (their keys in seed.js — decision 24): one it deleted is not offered again
    if k = 'seeded' and not coalesce(jsonb_typeof(p -> k) = 'array' and jsonb_array_length(case when jsonb_typeof(p -> k) = 'array' then p -> k else '[]'::jsonb end) <= 200
        and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p -> k) = 'array' then p -> k else '[]'::jsonb end) e
                        where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[a-z0-9-]{1,40}$'), false) then
      raise exception 'invalid: seeded' using errcode = '22023'; end if;
    if k = 'ai' and (jsonb_typeof(p -> k) <> 'object'
        or coalesce(p -> k ->> 'tool', '') !~ '^[a-z0-9_-]{0,30}$' or char_length(coalesce(p -> k ->> 'model', '')) > 80 or coalesce(p -> k ->> 'model', '') ~ '[<>]'
        or exists (select 1 from jsonb_object_keys(p -> k) a where a not in ('tool', 'model'))) then
      raise exception 'invalid: ai' using errcode = '22023'; end if;
    -- the whole-look discount is money (security review): only the admin changes it; the site coupon's name is the server's (woo-sync)
    if k = 'sell' then
      if ((p -> 'sell' ->> 'discount')::numeric is distinct from (public.imagine_cfg() -> 'sell' ->> 'discount')::numeric
          or coalesce(p -> 'sell' -> 'tiers', 'null'::jsonb) is distinct from coalesce(public.imagine_cfg() -> 'sell' -> 'tiers', 'null'::jsonb))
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

-- what the panel reads: as 0291, and how many of this week's shoppers' pictures are taken (the week begins on Monday, as imagine_room_take counts)
create or replace function public.imagine_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.imagine_can_edit() then
    public.imagine_cfg() || jsonb_build_object('defaults', public.imagine_defaults(), 'can_edit', true, 'is_admin', public.is_admin(),
      'room_used', coalesce((select w.n from public.imagine_room_week w where w.week = date_trunc('week', (now() at time zone 'Africa/Cairo'))::date), 0),
      'editors_custom', exists (select 1 from public.settings s where s.section = 'imagine' and jsonb_typeof(s.data -> 'editors') = 'object'))
  end
$$;
revoke execute on function public.imagine_settings() from public, anon;
grant execute on function public.imagine_settings() to authenticated, service_role;

-- the public page's config: as 0294, and `stamp` — when a look or the settings last changed — so the Edge Function's short memory of the
-- catalogue is dropped the moment the team saves something (the page is behind the site's banners: the same answer is asked many times).
-- room_open = a visitor's picture can be made now: a tool for shoppers, a weekly number, and some of this week's number left (decision 33 —
-- a page that offers a picture nobody can make is worse than one that does not). The buttons travel to the function only (it answers the
-- store's pages with them and takes them out of the page's config)
create or replace function public.imagine_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when coalesce((c ->> 'on')::boolean, false)
    then jsonb_build_object('on', true,
           'room_open', coalesce(c -> 'shop_ai' ->> 'tool', '') in ('openai', 'gemini')
                    and coalesce((c ->> 'room_week')::int, 0) > coalesce((select w.n from public.imagine_room_week w
                                                                            where w.week = date_trunc('week', (now() at time zone 'Africa/Cairo'))::date), 0),
           -- the shape the shoppers' tool draws wide in: the page cuts the photo to it, so «قبل» lies exactly over «بعد»
           'photo_shape', case when c -> 'shop_ai' ->> 'tool' = 'openai' then '3:2' else '4:3' end,
           'stamp', (select coalesce(floor(extract(epoch from max(u)) * 1000)::bigint, 0) from (
                      select max(l.updated_at) as u from public.imagine_looks l union all
                      select s.updated_at from public.settings s where s.section = 'imagine') t),
           'looks_n', (select count(*) from public.imagine_looks l where l.status = 'pub'))
         || (c - 'editors' - 'ai' - 'on' - 'room_week' - 'seeded' - 'shop_ai' - 'shop_each')
    else jsonb_build_object('on', false) end
  from (select public.imagine_cfg() as c) x
$$;

-- ---------------------------------------------------------------- the counters: the popups' (decision 31 — 0294's list and four more)
-- studio = «ابني أوضتك» opened · try = «جرّب القطعة في أوضتك» opened (its key: the product's page it was opened on, or nothing) · made = a
-- picture came out · cart_room / cart_piece = what each popup put in the cart
alter table public.imagine_stats drop constraint if exists imagine_stats_kind_check;
alter table public.imagine_stats add constraint imagine_stats_kind_check
  check (kind in ('open', 'room', 'style', 'color', 'light', 'budget', 'look', 'product', 'cart', 'wa', 'share', 'save', 'swap', 'checkout', 'notify', 'studio',
                  'try', 'made', 'cart_room', 'cart_piece')
         and key ~ '^[a-z0-9_-]{0,40}$');
create or replace function public.imagine_count(p_kind text, p_key text default '') returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_kind not in ('open', 'room', 'style', 'color', 'light', 'budget', 'look', 'product', 'cart', 'wa', 'share', 'save', 'swap', 'checkout', 'notify', 'studio',
                    'try', 'made', 'cart_room', 'cart_piece')
     or coalesce(p_key, '') !~ '^[a-z0-9_-]{0,40}$' then return false; end if;
  if p_kind in ('look', 'cart', 'wa', 'share', 'save', 'checkout') and coalesce(p_key, '') <> ''
     and not exists (select 1 from public.imagine_looks l where l.status = 'pub' and replace(l.id::text, '-', '') = p_key) then return false; end if;
  if p_kind = 'look' and coalesce(p_key, '') = '' then return false; end if;
  -- a product counts only when it is a piece of a published look (0291's security review); a swap and a try name any product on sale
  if p_kind = 'product' and not exists (select 1 from public.imagine_looks l, jsonb_array_elements(l.items) it
                                          where l.status = 'pub' and (it ->> 'id') = p_key) then return false; end if;
  if (p_kind = 'swap' or (p_kind = 'try' and coalesce(p_key, '') <> ''))
     and not exists (select 1 from public.products pr where pr.id::text = p_key and pr.status = 'publish' and pr.trashed_at is null) then
    return false; end if;
  if p_kind in ('notify', 'studio', 'made', 'cart_room', 'cart_piece') and coalesce(p_key, '') <> '' then return false; end if;
  if p_kind in ('room', 'style', 'color', 'light', 'budget') and not exists (
       select 1 from jsonb_array_elements(public.imagine_cfg() -> (case p_kind when 'room' then 'rooms' when 'style' then 'styles'
                                                                      when 'color' then 'colors' when 'light' then 'lights' else 'budgets' end)) o
        where o ->> 'v' = p_key) then return false; end if;
  insert into public.imagine_stats (day, kind, key, n) values ((now() at time zone 'Africa/Cairo')::date, p_kind, coalesce(p_key, ''), 1)
  on conflict (day, kind, key) do update set n = public.imagine_stats.n + 1;
  return true;
end
$$;
revoke execute on function public.imagine_count(text, text) from public, anon, authenticated;
grant execute on function public.imagine_count(text, text) to service_role;

revoke execute on function public.imagine_text_ok(jsonb, int), public.imagine_pic_ok(jsonb), public.imagine_target_ok(jsonb), public.imagine_button_ok(jsonb),
  public.imagine_home_ok(jsonb), public.imagine_site_ok(jsonb), public.imagine_buttons_ok(jsonb) from public, anon;
grant execute on function public.imagine_text_ok(jsonb, int), public.imagine_pic_ok(jsonb), public.imagine_target_ok(jsonb), public.imagine_button_ok(jsonb),
  public.imagine_home_ok(jsonb), public.imagine_site_ok(jsonb), public.imagine_buttons_ok(jsonb) to authenticated, service_role;
revoke execute on function public.imagine_settings_set(jsonb) from public, anon;
grant execute on function public.imagine_settings_set(jsonb) to authenticated, service_role;
revoke execute on function public.imagine_public() from public, anon, authenticated;
grant execute on function public.imagine_public() to service_role;

-- ---------------------------------------------------------------- one piece of the ready designs (decision 29)
-- «صالة بوهو دافية» was drafted with product 133025, whose Arabic copy is not published: the Arabic store's cart takes it and drops it on
-- the next page. The drafts nobody has touched yet (no picture) get the piece the ready designs have now (157850 — beige macramé, 100×100).
update public.imagine_looks l
   set items = (select jsonb_agg(case when x ->> 'id' = '133025' then x || '{"id": 157850}'::jsonb else x end order by n) from jsonb_array_elements(l.items) with ordinality t(x, n)),
       hero = case when l.hero = 133025 then 157850 else l.hero end
 where l.status = 'draft' and l.image_path is null and l.items @> '[{"id": 133025}]'::jsonb and not l.items @> '[{"id": 157850}]'::jsonb;
