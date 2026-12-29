-- 0326 — «البائع الذكي»: النسخة التانية (seller-words-0326-review.md §3 — 28 ديسمبر). The same row in settings «seller»; nothing new to
-- store. What changes is the write:
--   * the row's keys grow with the three the screen now saves: «greetings» (the greetings in turn, §5a), «offers» (every offer with its
--     own dates, §1-4) and «sections» (the four types' switches, §1-3). «welcome» and «offer» stay readable — an older row keeps working.
--   * «azure» must be a boolean and «azureVoice» one of the Arabic neural voices: the two checks of 0315 that the first version of this
--     function dropped (0315 is the LAST definition — `grep -ln 'seller_settings_set' | tail -1`, not 0311).
--   * the numbers inside «states» are checked before anything casts them: 1.5 for a gap is `22023`, not a conversion error.
--   * «حد تاني عدّل» (§9): `p_at` is the `updated_at` the page read. A different row means someone else saved first — the function
--     answers `IBSTL` and writes nothing, and the page says «حد تاني غيّر الكلام، اتحدّث قدامك».
--   * the old one-argument function is dropped: two functions with one name would leave PostgREST guessing.

drop function if exists public.seller_settings_set(jsonb);

create or replace function public.seller_settings_set(p jsonb, p_at timestamptz default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  k text; cur timestamptz; n integer;
begin
  if not public.imagine_can_edit() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or char_length(p::text) > 30000 or p::text ~ '[<>]' then
    raise exception 'invalid: input' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('on', 'greetings', 'offers', 'sections', 'welcome', 'offer', 'states', 'occasions',
                 'freeShip', 'imagine', 'voice', 'rate', 'pitch', 'azure', 'azureVoice') then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
  end loop;
  -- the shapes: booleans are booleans, lists are lists, and every date is a date before anything reads it
  if (p ? 'on' and jsonb_typeof(p -> 'on') <> 'boolean')
     or (p ? 'voice' and jsonb_typeof(p -> 'voice') <> 'boolean')
     or (p ? 'azure' and jsonb_typeof(p -> 'azure') <> 'boolean')
     or (p ? 'welcome' and jsonb_typeof(p -> 'welcome') <> 'object')
     or (p ? 'offer' and jsonb_typeof(p -> 'offer') <> 'object')
     or (p ? 'states' and jsonb_typeof(p -> 'states') <> 'object')
     or (p ? 'sections' and jsonb_typeof(p -> 'sections') <> 'object')
     or (p ? 'greetings' and (jsonb_typeof(p -> 'greetings') <> 'array' or jsonb_array_length(p -> 'greetings') > 6))
     or (p ? 'offers' and (jsonb_typeof(p -> 'offers') <> 'array' or jsonb_array_length(p -> 'offers') > 12))
     or (p ? 'occasions' and (jsonb_typeof(p -> 'occasions') <> 'array' or jsonb_array_length(p -> 'occasions') > 20))
     or (p ? 'freeShip' and jsonb_typeof(p -> 'freeShip') <> 'number')
     or (p ? 'rate' and jsonb_typeof(p -> 'rate') <> 'number')
     or (p ? 'pitch' and jsonb_typeof(p -> 'pitch') <> 'number')
     or (p ? 'azureVoice' and (jsonb_typeof(p -> 'azureVoice') <> 'string' or p ->> 'azureVoice' !~ '^ar-[A-Z]{2}-[A-Za-z]{2,20}Neural$'))
     or (p ? 'imagine' and (jsonb_typeof(p -> 'imagine') <> 'string' or (p ->> 'imagine' <> '' and p ->> 'imagine' !~ '^https://[^\s"]+$'))) then
    raise exception 'invalid: shape' using errcode = '22023'; end if;
  -- the four types' switches (§1-3): each one a boolean, and nothing else
  if p ? 'sections' then
    for k in select jsonb_object_keys(p -> 'sections') loop
      if k not in ('greetings', 'offers', 'occasions', 'states')
         or jsonb_typeof(p -> 'sections' -> k) <> 'object'
         or jsonb_typeof(p -> 'sections' -> k -> 'on') is distinct from 'boolean' then
        raise exception 'invalid: sections.%', k using errcode = '22023'; end if;
    end loop;
  end if;
  -- the greetings in turn (§5a): every one an object with its Arabic words, and its switch a boolean when it has one
  if p ? 'greetings' then
    for n in 0 .. jsonb_array_length(p -> 'greetings') - 1 loop
      if jsonb_typeof(p -> 'greetings' -> n) <> 'object'
         or jsonb_typeof(p -> 'greetings' -> n -> 'ar') is distinct from 'string'
         or coalesce(jsonb_typeof(p -> 'greetings' -> n -> 'on'), 'boolean') is distinct from 'boolean' then
        raise exception 'invalid: greetings[%]', n using errcode = '22023'; end if;
    end loop;
  end if;
  -- the offers (§1-4): a date is YYYY-MM-DD or MM-DD (a yearly one), and the two are optional on the page — an empty one is empty
  if p ? 'offers' then
    for n in 0 .. jsonb_array_length(p -> 'offers') - 1 loop
      if jsonb_typeof(p -> 'offers' -> n) <> 'object'
         or jsonb_typeof(p -> 'offers' -> n -> 'ar') is distinct from 'string'
         or coalesce(p -> 'offers' -> n ->> 'from', '') !~ '^((\d{4}-)?\d{2}-\d{2})?$'
         or coalesce(p -> 'offers' -> n ->> 'to', '') !~ '^((\d{4}-)?\d{2}-\d{2})?$' then
        raise exception 'invalid: offers[%]', n using errcode = '22023'; end if;
    end loop;
  end if;
  -- the numbers a state carries are whole numbers: 1.5 is refused here with its own code, not by a cast later
  if p ? 'states' then
    for k in select jsonb_object_keys(p -> 'states') loop
      if jsonb_typeof(p -> 'states' -> k) <> 'object' then raise exception 'invalid: states.%', k using errcode = '22023'; end if;
      if (p -> 'states' -> k ? 'gap' and (jsonb_typeof(p -> 'states' -> k -> 'gap') is distinct from 'number' or (p -> 'states' -> k ->> 'gap')::numeric <> trunc((p -> 'states' -> k ->> 'gap')::numeric)))
         or (p -> 'states' -> k ? 'days' and (jsonb_typeof(p -> 'states' -> k -> 'days') is distinct from 'number' or (p -> 'states' -> k ->> 'days')::numeric <> trunc((p -> 'states' -> k ->> 'days')::numeric)))
         or (p -> 'states' -> k ? 'views' and (jsonb_typeof(p -> 'states' -> k -> 'views') is distinct from 'number' or (p -> 'states' -> k ->> 'views')::numeric <> trunc((p -> 'states' -> k ->> 'views')::numeric))) then
        raise exception 'invalid: states.%.number', k using errcode = '22023'; end if;
    end loop;
  end if;
  -- «حد تاني عدّل» (§9): the page sends the `updated_at` it read; a different one is somebody else's save
  select s.updated_at into cur from public.settings s where s.section = 'seller' for update; -- two saves at once: the second waits, then sees the first
  if p_at is not null and cur is not null and p_at <> cur then
    raise exception 'IBSTL' using errcode = '40001';
  end if;
  insert into public.settings (section, data, updated_at, updated_by) values ('seller', p, now(), auth.uid())
  on conflict (section) do update set data = excluded.data, updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.seller', 'settings', 'seller',
      jsonb_build_object('keys', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_object_keys(p) x), 'on', coalesce((p ->> 'on')::boolean, false)));
  return public.seller_settings();
end
$$;

revoke execute on function public.seller_settings_set(jsonb, timestamptz) from public, anon;
grant execute on function public.seller_settings_set(jsonb, timestamptz) to authenticated, service_role;
