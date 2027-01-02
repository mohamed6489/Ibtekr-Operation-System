-- 0479_shop_look: the look, the menus and the words (brief-SF-038-v1 §1–§4). Functions only, as the contract's §12 asks
-- of this number: the tables it needs already exist (shop_docs · shop_shapes · shop_kinds), and the one new table is the
-- site's own list of words, which the tool writes (0480).
--
--   shop_more_look    the contrast the shape cannot judge: two colours that are written on each other
--   shop_part_look    what goes into sf_site.data: the look, and the one it replaced (look_prev, for the file's name)
--   shop_more_texts   a key the site does not have, or a text that lost a variable the original has
--   shop_part_texts   { texts: { key: text } } for one language — the changed words only
--   shop_words        every key the site has, and the variables its text carries
--
-- The menus need nothing of their own: a published `menus` document is written into sf_site.data.menus by the ordinary
-- path. What this migration adds for them is the first document: made from the site's own menus so the screen does not
-- start empty and the first publish cannot wipe them.

insert into public.shop_kinds (kind, read_key, write_key) values
  ('look', 'store.view', 'store.edit'),
  ('menus', 'store.view', 'store.edit'),
  ('texts', 'store.view', 'store.edit')
on conflict (kind) do update set read_key = excluded.read_key, write_key = excluded.write_key;

create table if not exists public.shop_words (
  key text primary key,
  vars text[] not null default '{}'
);

comment on table public.shop_words is
  'كل كلمة على الموقع ومتغيّراتها (brief-SF-038 §4): بتتكتب من storefront/words بـ tools/storefront/words.mjs، والموقع بيقرا منها.';

alter table public.shop_words enable row level security;
revoke all on public.shop_words from anon, authenticated;
grant all on public.shop_words to service_role;

-- ---------------------------------------------------------------- the look

-- The pairs are look-css.js's table, written once more here because the database has to judge the same look before it is
-- published. Same order, same numbers: text on both grounds and the words on the brand's green are refused under 4.5; the
-- gold's words (2.37 today) are measured in the panel and not refused here — the owner's palette is his to keep.
create or replace function public.shop_look_ratio(p_one text, p_two text)
returns numeric language sql immutable set search_path = public as $$
  with c as (
    select
      (0.2126 * case when ((('x' || substr(p_one, 2, 2))::bit(8)::int) / 255.0) <= 0.03928
                then ((('x' || substr(p_one, 2, 2))::bit(8)::int) / 255.0) / 12.92
                else power((((('x' || substr(p_one, 2, 2))::bit(8)::int) / 255.0) + 0.055) / 1.055, 2.4) end
     + 0.7152 * case when ((('x' || substr(p_one, 4, 2))::bit(8)::int) / 255.0) <= 0.03928
                then ((('x' || substr(p_one, 4, 2))::bit(8)::int) / 255.0) / 12.92
                else power((((('x' || substr(p_one, 4, 2))::bit(8)::int) / 255.0) + 0.055) / 1.055, 2.4) end
     + 0.0722 * case when ((('x' || substr(p_one, 6, 2))::bit(8)::int) / 255.0) <= 0.03928
                then ((('x' || substr(p_one, 6, 2))::bit(8)::int) / 255.0) / 12.92
                else power((((('x' || substr(p_one, 6, 2))::bit(8)::int) / 255.0) + 0.055) / 1.055, 2.4) end) as one,
      (0.2126 * case when ((('x' || substr(p_two, 2, 2))::bit(8)::int) / 255.0) <= 0.03928
                then ((('x' || substr(p_two, 2, 2))::bit(8)::int) / 255.0) / 12.92
                else power((((('x' || substr(p_two, 2, 2))::bit(8)::int) / 255.0) + 0.055) / 1.055, 2.4) end
     + 0.7152 * case when ((('x' || substr(p_two, 4, 2))::bit(8)::int) / 255.0) <= 0.03928
                then ((('x' || substr(p_two, 4, 2))::bit(8)::int) / 255.0) / 12.92
                else power((((('x' || substr(p_two, 4, 2))::bit(8)::int) / 255.0) + 0.055) / 1.055, 2.4) end
     + 0.0722 * case when ((('x' || substr(p_two, 6, 2))::bit(8)::int) / 255.0) <= 0.03928
                then ((('x' || substr(p_two, 6, 2))::bit(8)::int) / 255.0) / 12.92
                else power((((('x' || substr(p_two, 6, 2))::bit(8)::int) / 255.0) + 0.055) / 1.055, 2.4) end) as two
  )
  select round(((greatest(one, two) + 0.05) / (least(one, two) + 0.05))::numeric, 2) from c
$$;

create or replace function public.shop_more_look(p_doc jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v jsonb := coalesce(p_doc -> 'both', '{}'::jsonb);
  pair record;
begin
  for pair in select * from (values
    ('text_primary', 'bg_base'), ('text_primary', 'bg_tint'),
    ('text_on_brand', 'brand_default'), ('text_on_brand', 'brand_hover')) as t(on_key, under_key) loop
    if public.shop_look_ratio(v ->> pair.on_key, v ->> pair.under_key) < 4.5 then
      return jsonb_build_object('path', 'both.' || pair.on_key, 'why', 'contrast');
    end if;
  end loop;
  return null;
end $$;

-- What the site takes from a published look: the eight colours, the corner, the badge, and the look this one replaced —
-- because /_sf/look-<hash>.css has to keep answering for the one before it while a page opened before the publish is
-- still in a browser.
create or replace function public.shop_part_look(p_doc jsonb, p_lang text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'look', coalesce(p_doc -> 'both', '{}'::jsonb) || coalesce(p_doc -> coalesce(p_lang, 'ar'), '{}'::jsonb),
    'look_prev', (select h.live from public.shop_history h
                   where h.kind = 'look' and h.key = ''
                   order by h.at desc offset 1 limit 1))
$$;

-- ---------------------------------------------------------------- the words

-- A key the site does not have is refused, and so is a text that lost a variable the original carries (`{n}`) or gained
-- one the key never had. The keys and their variables come from shop_words, which the tool writes from storefront/words/.
create or replace function public.shop_more_texts(p_doc jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  lang text;
  row_one jsonb;
  vars_of text[];
  found text[];
begin
  foreach lang in array array['en', 'ar'] loop
    for row_one in select * from jsonb_array_elements(coalesce(p_doc -> lang -> 'list', '[]'::jsonb)) loop
      select w.vars into vars_of from public.shop_words w where w.key = row_one ->> 'key';
      if vars_of is null then
        return jsonb_build_object('path', lang || '.list.' || (row_one ->> 'key'), 'why', 'unknown-key');
      end if;
      found := array(select distinct x from regexp_matches(coalesce(row_one ->> 'text', ''), '\{([a-z_]+)\}', 'g') as t(x));
      if exists (select 1 from unnest(found) f where not (f = any (vars_of))) then
        return jsonb_build_object('path', lang || '.list.' || (row_one ->> 'key'), 'why', 'unknown-var');
      end if;
      if exists (select 1 from unnest(vars_of) v where not (v = any (found))) then
        return jsonb_build_object('path', lang || '.list.' || (row_one ->> 'key'), 'why', 'missing-var');
      end if;
    end loop;
  end loop;
  return null;
end $$;

-- The changed words as the site reads them: { texts: { key: text } } for one language, on top of the code's own list.
create or replace function public.shop_part_texts(p_doc jsonb, p_lang text)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object('texts', coalesce((
    select jsonb_object_agg(x ->> 'key', x ->> 'text')
    from jsonb_array_elements(coalesce(p_doc -> coalesce(p_lang, 'ar') -> 'list', '[]'::jsonb)) x), '{}'::jsonb))
$$;

-- ---------------------------------------------------------------- the first menus document

-- The screen starts from the site's own menus. Without this the first publish from an empty document would wipe them.
insert into public.shop_docs (kind, key, live, live_at, live_by, version)
select 'menus', '', jsonb_build_object(
         'both', '{}'::jsonb,
         'en', jsonb_build_object('items', coalesce((select data -> 'menus' from public.sf_site where lang = 'en'), '[]'::jsonb)),
         'ar', jsonb_build_object('items', coalesce((select data -> 'menus' from public.sf_site where lang = 'ar'), '[]'::jsonb))),
       now(), 'migration', 1
where not exists (select 1 from public.shop_docs d where d.kind = 'menus' and d.key = '');

revoke execute on function public.shop_look_ratio(text, text) from public, anon, authenticated;
grant execute on function public.shop_more_look(jsonb) to authenticated, service_role;
grant execute on function public.shop_part_look(jsonb, text) to service_role;
grant execute on function public.shop_more_texts(jsonb) to authenticated, service_role;
grant execute on function public.shop_part_texts(jsonb, text) to service_role;
