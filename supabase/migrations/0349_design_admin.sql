-- 0349 — «اعمل تصميمك», the page's other tabs (PLAN §5 and the owner's «كمّل التابات الناقصة», 28 Dec): the products, the templates and
-- their occasions, the fonts, the settings and the overview. Every write is a function here that asks design_can — nothing is written to
-- the tables by a member — and nothing the customers' designs point at is ever deleted: a product, a print area, a template or a font that
-- is taken away is marked (gone_at) and stays readable for the designs that were made with it. Safe to run twice.
-- Depends on 0001, 0002, 0330–0348.

-- ---------------------------------------------------------------- the rows
alter table public.design_products add column if not exists gone_at timestamptz;
alter table public.design_products add column if not exists name_box jsonb;       -- «اسم بس»: where the name starts, in % of the area [x, y, w, h]
alter table public.design_products add column if not exists fresh_at timestamptz;  -- the last time it joined the page («جديد»)
-- «المنتج بيلف»: { around: mm all the way round it, own: true when it was measured, box · face: the product in its picture and its plain
-- part, in % }. Without it a product that turns is our own mug, in photographs (`draw` says 'magic' for the one that comes black). «صورة بس» on one: where his photo goes, all the way round or a face each
alter table public.design_products add column if not exists turn jsonb;
alter table public.design_products add column if not exists faces text[] check (faces is null or (faces <@ array['right', 'front', 'left'] and cardinality(faces) between 1 and 3));
create or replace function public.design_turn_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select p is null or (jsonb_typeof(p) = 'object' and coalesce(p ->> 'around', '') ~ '^\d{1,5}(\.\d+)?$' and (p ->> 'around')::numeric between 10 and 20000
    and jsonb_typeof(p -> 'box') = 'array' and jsonb_array_length(p -> 'box') = 4 and (jsonb_typeof(p -> 'face') = 'array' and jsonb_array_length(p -> 'face') = 4 or coalesce(jsonb_typeof(p -> 'face'), 'null') = 'null')
    and not exists (select 1 from jsonb_array_elements(p -> 'box' || case when jsonb_typeof(p -> 'face') = 'array' then p -> 'face' else '[]'::jsonb end) v where jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 0 and 100))
$$;
alter table public.design_products drop constraint if exists design_products_turn_check;
alter table public.design_products add constraint design_products_turn_check check (public.design_turn_ok(turn));
alter table public.design_products drop constraint if exists design_products_name_box_check;
alter table public.design_products add constraint design_products_name_box_check check (name_box is null or (jsonb_typeof(name_box) = 'array' and jsonb_array_length(name_box) = 4));
-- the product's own line in the preview, over the customer's agreement, { ar, en }: «المج هيوصلك أسود، والتصميم بيظهر لما تصب حاجة سخنة»
alter table public.design_products add column if not exists note jsonb;
alter table public.design_products drop constraint if exists design_products_note_check;
alter table public.design_products add constraint design_products_note_check check (note is null or (jsonb_typeof(note) = 'object' and note ? 'ar' and note ? 'en' and char_length(note ->> 'ar') <= 200 and char_length(note ->> 'en') <= 200));
-- what it stands on in the preview, and whether the end of its print is drawn on it (empty: it is, where the product has a colour of its own)
alter table public.design_products add column if not exists scene text check (scene is null or scene in ('gold', 'green'));
alter table public.design_products add column if not exists frame boolean;
-- a size nobody measured yet is empty: the product is «ناقصه بيانات» and cannot be opened (design_product_missing)
alter table public.design_areas alter column w_mm drop not null;
alter table public.design_areas alter column h_mm drop not null;
alter table public.design_areas add column if not exists off boolean not null default false;  -- closed by the team: the customer does not see it
alter table public.design_areas add column if not exists gone_at timestamptz;
alter table public.design_areas add column if not exists pic text;                 -- the plain picture the place was marked on: the store's, or design-lib:…
alter table public.design_areas add column if not exists pic_w integer check (pic_w is null or pic_w between 1 and 8000);
alter table public.design_areas add column if not exists pic_h integer check (pic_h is null or pic_h between 1 and 8000);
alter table public.design_areas add column if not exists pic_dark boolean;         -- dark where the print sits: words start in cream there
-- the place's own outline (a hexagon, a cushion, a tray's floor): the page and the file cut to it. Straight lines and curves only
alter table public.design_areas drop constraint if exists design_areas_clip_check;
alter table public.design_areas add constraint design_areas_clip_check check (clip in ('rect', 'circle', 'arch', 'heart') or (char_length(clip) <= 600 and clip ~ '^M[0-9MHVLQZ ,.-]+Z$'));
-- a question may be answered with a photo, and its answer may be printed on another place of the product with the rest (`on` = that side)
alter table public.design_areas drop constraint if exists design_areas_question_check;
alter table public.design_areas add constraint design_areas_question_check check (question is null or (jsonb_typeof(question) = 'object' and question ? 'ar' and question ? 'en'
  and question ->> 'kind' in ('text', 'choice', 'photo') and coalesce(question ->> 'on', 'front') ~ '^[a-z0-9][a-z0-9_-]{0,30}$'));
alter table public.design_areas drop constraint if exists design_areas_pic_check;
alter table public.design_areas add constraint design_areas_pic_check check (pic is null or pic ~ '^(https://([a-z0-9-]+\.)*ibtekr\.club/|design-lib:[a-z]+/)[^\s<>"'']{1,250}$');
alter table public.design_templates add column if not exists gone_at timestamptz;
alter table public.design_templates add column if not exists art_path text check (art_path is null or art_path ~ '^templates/[a-zA-Z0-9._-]{1,120}$');
alter table public.design_templates add column if not exists page boolean not null default false; -- the drawing of a page of one product's own (a storybook's): never in the templates to pick from
alter table public.design_fonts add column if not exists gone_at timestamptz;
alter table public.design_fonts add column if not exists latin boolean not null default false; -- no Arabic letters of its own
alter table public.design_fonts add column if not exists source text not null default 'seed' check (source in ('seed', 'google', 'file'));
alter table public.designs add column if not exists viewed_at timestamptz;          -- «عاين»: the first time the preview opened
alter table public.designs add column if not exists rule jsonb;                     -- the review and money rules of the day it was ordered
alter table public.designs add column if not exists told text[] not null default '{}'; -- the messages that went by themselves
grant select (name_box, gone_at, fresh_at, opts, card_mm, threads, ink_note, note, scene, frame, turn, faces) on public.design_products to authenticated;
grant select (off, gone_at, pic, pic_w, pic_h, pic_dark, img_x, img_y, img_w, img_h) on public.design_areas to authenticated;
grant select (gone_at, art_path, updated_at, position, page) on public.design_templates to authenticated;
grant select (gone_at, latin, source) on public.design_fonts to authenticated;
grant select (rule) on public.designs to authenticated;

-- the team that keeps the products or the templates reads them even where the products page is closed to it
do $$
declare t text;
begin
  foreach t in array array['design_products', 'design_areas', 'design_templates', 'design_product_templates', 'design_occasions', 'design_fonts'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_perm(''products.view'')) <> ''N'' or (select public.has_perm(''orders.view'')) <> ''N''
      or (select public.design_can(''review'')) or (select public.design_can(''products'')) or (select public.design_can(''library'')))', t || '_select', t);
  end loop;
end $$;
drop trigger if exists design_products_live on public.design_products;
create trigger design_products_live after insert or update or delete on public.design_products for each statement execute function public.live_changed('design');

-- ---------------------------------------------------------------- the settings: every key, its default, and what a key may hold
create or replace function public.design_defaults() returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'on', true, 'en', true, 'btn_ar', 'ابدأ التصميم', 'btn_en', 'Start designing',
    'types', '["JPG","PNG","WebP"]'::jsonb, 'mb', 20, 'sharp', 'normal',
    'warn', '{"weak":"tell","hole":"stop","same":"tell","out":"tell","over":"tell"}'::jsonb,
    'sure_ar', 'راجعت التصميم، والكلام مكتوب صح', 'sure_en', 'I’ve checked my design, and the words are spelled right',
    'review', 'all', 'late_h', 24, 'edits', 'both', 'agree', true, 'link_days', 7, 'nudge_days', 3, 'giveup_days', 5,
    'after', 'deposit', 'dep', 50, 'file_min', 60, 'drafts_days', 30, 'originals_days', 90,
    'say', '{"ok":true,"printed":true}'::jsonb, 'chan', '{"wa":true,"mail":true}'::jsonb,
    'can', jsonb_build_object(
      'review', jsonb_build_object('cs', '["manager","employee"]'::jsonb, 'ops', '["manager","employee"]'::jsonb,
                                   'designer', '["manager","employee"]'::jsonb, 'vendors_followup', '["manager","employee"]'::jsonb),
      'products', jsonb_build_object('ops', '["manager","employee"]'::jsonb, 'designer', '["manager","employee"]'::jsonb),
      'library', jsonb_build_object('designer', '["manager","employee"]'::jsonb)))
$$;

-- one bad key refuses the save and says which; a key it does not know is left out
create or replace function public.design_settings_bad(p jsonb) returns text
language plpgsql immutable set search_path = public as $$
declare k text; v jsonb; r text; lv jsonb; n numeric;
begin
  if jsonb_typeof(p) is distinct from 'object' then return 'args'; end if;
  foreach k in array array['on', 'en', 'agree'] loop if p ? k and jsonb_typeof(p -> k) <> 'boolean' then return k; end if; end loop;
  for k, v in select * from (values ('btn_ar', to_jsonb(24)), ('btn_en', to_jsonb(24)), ('sure_ar', to_jsonb(90)), ('sure_en', to_jsonb(90))) x(a, b) loop
    if p ? k and (jsonb_typeof(p -> k) <> 'string' or btrim(p ->> k) = '' or char_length(p ->> k) > (v #>> '{}')::int or p ->> k ~ '[<>[:cntrl:]]') then return k; end if;
  end loop;
  for k, v in select * from (values ('mb', '[1,50]'::jsonb), ('late_h', '[1,240]'), ('link_days', '[1,60]'), ('nudge_days', '[1,30]'), ('giveup_days', '[1,60]'),
                                    ('dep', '[5,100]'), ('file_min', '[5,1440]'), ('drafts_days', '[7,365]'), ('originals_days', '[7,730]')) x(a, b) loop
    if p ? k then
      if jsonb_typeof(p -> k) <> 'number' then return k; end if; n := (p ->> k)::numeric;
      if n <> trunc(n) or n < (v ->> 0)::int or n > (v ->> 1)::int then return k; end if;
    end if;
  end loop;
  if p ? 'nudge_days' and p ? 'giveup_days' and (p ->> 'giveup_days')::int < (p ->> 'nudge_days')::int then return 'giveup_days'; end if;
  for k, v in select * from (values ('sharp', '["easy","normal","strict"]'::jsonb), ('review', '["all","flags"]'), ('edits', '["both","customer"]'), ('after', '["deposit","paid","confirmed"]')) x(a, b) loop
    if p ? k and not (v ? coalesce(p ->> k, '')) then return k; end if;
  end loop;
  if p ? 'types' and (jsonb_typeof(p -> 'types') <> 'array' or jsonb_array_length(p -> 'types') = 0 or not ((p -> 'types') <@ '["JPG","PNG","WebP"]'::jsonb)) then return 'types'; end if;
  if p ? 'warn' then
    if jsonb_typeof(p -> 'warn') <> 'object' then return 'warn'; end if;
    for k, v in select * from jsonb_each(p -> 'warn') loop if k not in ('weak', 'hole', 'same', 'out', 'over') or not ('["stop","tell","off"]'::jsonb @> v) then return 'warn'; end if; end loop;
  end if;
  foreach r in array array['say', 'chan'] loop
    if p ? r then
      if jsonb_typeof(p -> r) <> 'object' then return r; end if;
      for k, v in select * from jsonb_each(p -> r) loop if k not in ('ok', 'printed', 'wa', 'mail') or jsonb_typeof(v) <> 'boolean' then return r; end if; end loop;
    end if;
  end loop;
  if p ? 'chan' and not (coalesce((p #>> '{chan,wa}')::boolean, true) or coalesce((p #>> '{chan,mail}')::boolean, true)) then return 'chan'; end if;
  if p ? 'can' then
    if jsonb_typeof(p -> 'can') <> 'object' then return 'can'; end if;
    for k, v in select * from jsonb_each(p -> 'can') loop
      if k not in ('review', 'products', 'library') or jsonb_typeof(v) <> 'object' then return 'can'; end if;
      for r, lv in select * from jsonb_each(v) loop
        if not exists (select 1 from public.roles x where x.id = r and x.id <> 'admin') or jsonb_typeof(lv) <> 'array' or not (lv <@ '["manager","employee","viewer"]'::jsonb) then return 'can'; end if;
      end loop;
    end loop;
  end if;
  return null;
end $$;

create or replace function public.design_settings_all() returns jsonb
language sql stable security definer set search_path = public as $$ select case when public.is_admin() then public.design_cfg() end $$;

create or replace function public.design_settings_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d jsonb := public.design_defaults(); v jsonb; bad text;
begin
  if not public.is_admin() then raise exception 'admin needed' using errcode = '42501'; end if;
  bad := public.design_settings_bad(p); if bad is not null then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', bad); end if;
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v from jsonb_each(p) e where d ? e.key;
  insert into public.settings (section, data) values ('design', v) on conflict (section) do update set data = coalesce(public.settings.data, '{}'::jsonb) || excluded.data;
  return jsonb_build_object('ok', true, 'data', public.design_cfg());
end $$;

-- the maker, the store and the customers' page: no key of the team's
create or replace function public.design_page_rules() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', c -> 'on', 'en', c -> 'en', 'btn_ar', c -> 'btn_ar', 'btn_en', c -> 'btn_en', 'types', c -> 'types', 'mb', c -> 'mb',
    'sharp', c -> 'sharp', 'warn', c -> 'warn', 'sure_ar', c -> 'sure_ar', 'sure_en', c -> 'sure_en') from public.design_cfg() c
$$;

-- «بيمشي على الأوردرات الجديدة»: the rules of the day are written on the design when its order comes in
create or replace function public.design_rule_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  -- a copy made for an order line is born on it (0330, 0345): the rule is taken then too
  if new.order_item_id is not null and new.rule is null and (tg_op = 'INSERT' or old.order_item_id is null) then
    c := public.design_cfg(); new.rule := jsonb_build_object('review', c -> 'review', 'after', c -> 'after', 'dep', c -> 'dep');
  end if;
  return new;
end $$;
drop trigger if exists designs_rule on public.designs;
create trigger designs_rule before insert or update on public.designs for each row execute function public.design_rule_stamp();
-- the ones that are here already came under the rules as they are today
update public.designs set rule = jsonb_build_object('review', 'all', 'after', public.design_cfg() -> 'after', 'dep', public.design_cfg() -> 'dep') where order_item_id is not null and rule is null;
do $$
declare d text := pg_get_functiondef('public.design_review_list(bigint)'::regprocedure);
begin
  if d not like '%d.rule ->> ''after''%' then
    d := replace(d, 'case public.design_cfg() ->> ''after'' when', 'case coalesce(d.rule ->> ''after'', public.design_cfg() ->> ''after'') when');
    d := replace(d, '''lang'', d.lang,', '''lang'', d.lang, ''rule'', d.rule, ''total'', i.total,');
  end if;
  if d not like '%d.rule ->> ''after''%' then raise exception '0349: design_review_list has no money rule to change'; end if;
  execute d;
end $$;

-- ---------------------------------------------------------------- the numbers: counted as they happen, because a draft nobody ordered is deleted
-- opened (a design was made) · made (the customer changed something) · seen («عاين») · cart · tpl (a template that reached a confirmed design)
create table if not exists public.design_stats (
  day date not null, what text not null check (what in ('opened', 'made', 'seen', 'cart', 'tpl')),
  ref text not null check (char_length(ref) <= 60), n integer not null default 0, primary key (day, what, ref));
alter table public.design_stats enable row level security;
revoke all on public.design_stats from public, anon, authenticated;
grant all on public.design_stats to service_role;

create or replace function public.design_count(p_what text, p_ref text) returns void
language sql security definer set search_path = public as $$
  insert into public.design_stats (day, what, ref, n) values ((now() at time zone 'Africa/Cairo')::date, p_what, p_ref, 1)
  on conflict (day, what, ref) do update set n = public.design_stats.n + 1
$$;
create or replace function public.design_stats_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if tg_op = 'INSERT' then
    -- a cart line of a design that is already counted, and «اطلب تاني», are not another visit
    if new.variant_key is null and new.copied_from is null then perform public.design_count('opened', new.design_product_id::text); end if;
    return null;
  end if;
  if new.variant_key is not null or new.copied_from is not null then return null; end if;
  -- the first save is the page's own (the template it opened on): the second is the customer's
  if new.doc_version >= 2 and old.doc_version < 2 then perform public.design_count('made', new.design_product_id::text); end if;
  if new.viewed_at is not null and old.viewed_at is null then perform public.design_count('seen', new.design_product_id::text); end if;
  if new.cart_at is not null and old.cart_at is null then perform public.design_count('cart', new.design_product_id::text); end if;
  if new.confirmed_at is not null and old.confirmed_at is null then
    for t in select g.id from public.design_templates g where g.id in (select x #>> '{}' from jsonb_path_query(coalesce(new.doc, '{}'::jsonb), 'strict $.**.tpl') x where jsonb_typeof(x) = 'string') loop perform public.design_count('tpl', t); end loop;
  end if;
  return null;
end $$;
drop trigger if exists designs_stats_ins on public.designs;
create trigger designs_stats_ins after insert on public.designs for each row execute function public.design_stats_count();
drop trigger if exists designs_stats_upd on public.designs;
create trigger designs_stats_upd after update of doc_version, viewed_at, cart_at, confirmed_at on public.designs for each row execute function public.design_stats_count();

create or replace function public.design_seen(p_id uuid, p_hash text) returns void
language sql security definer set search_path = public as $$
  update public.designs set viewed_at = now() where id = p_id and token_hash = p_hash and viewed_at is null and locked_at is null
$$;

-- the period's numbers, the admin's alone. An order counts on the day it was placed, a cancelled one does not
create or replace function public.design_numbers(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.is_admin() then raise exception 'admin needed' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception 'invalid: period' using errcode = '22023'; end if;
  with s as (select what, ref, sum(n)::int n from public.design_stats where day between p_from and p_to group by 1, 2),
  o as (select d.id, d.design_product_id pid, coalesce(i.special_total, i.total, 0)::numeric total, d.order_id
          from public.designs d join public.order_items i on i.id = d.order_item_id join public.orders x on x.id = d.order_id
         where x.deleted_at is null and x.status not in ('ملغي', 'فشل', 'استرجاع') and coalesce(i.removed, false) = false
           and (x.placed_at at time zone 'Africa/Cairo')::date between p_from and p_to),
  p as (select id, coalesce((select n from s where what = 'made' and ref = dp.id::text), 0) made, (select count(*)::int from o where o.pid = dp.id) sold, (select coalesce(sum(total), 0) from o where o.pid = dp.id) sales
          from public.design_products dp)
  select jsonb_build_object('opened', coalesce((select sum(n) from s where what = 'opened'), 0), 'made', coalesce((select sum(n) from s where what = 'made'), 0),
    'seen', coalesce((select sum(n) from s where what = 'seen'), 0), 'cart', coalesce((select sum(n) from s where what = 'cart'), 0),
    'ordered', (select count(*) from o), 'orders', (select count(distinct order_id) from o), 'sales', (select coalesce(sum(total), 0) from o),
    'fixes', (select count(*) from o where exists (select 1 from public.design_events e where e.design_id = o.id and e.what in ('asked', 'team_edit'))),
    'products', coalesce((select jsonb_object_agg(id, jsonb_build_object('made', made, 'sold', sold, 'sales', sales)) from p where made > 0 or sold > 0), '{}'::jsonb),
    'templates', coalesce((select jsonb_object_agg(ref, n) from s where what = 'tpl'), '{}'::jsonb)) into v;
  return v;
end $$;

-- «المساحة»: the three buckets, in bytes
create or replace function public.design_space() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb := '{}';
begin
  if not public.is_admin() then raise exception 'admin needed' using errcode = '42501'; end if;
  if to_regclass('storage.objects') is not null then
    execute $q$select coalesce(jsonb_object_agg(b, n), '{}'::jsonb) from (select bucket_id b, sum(coalesce((metadata ->> 'size')::bigint, 0)) n from storage.objects
      where bucket_id in ('designs', 'design-print', 'design-lib') group by 1) x$q$ into v;
  end if;
  return v || jsonb_build_object('limit_mb', (select s.data #> '{storage,files_mb}' from public.settings s where s.section = 'system'));
end $$;

-- ---------------------------------------------------------------- one read for the tabs
-- what stops a product from opening, in one place: its maker, and the size of every place that is open
create or replace function public.design_product_missing(p_id uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when not exists (select 1 from public.design_products d join public.products p on p.id = d.product_id where d.id = p_id and p.vendor_id is not null) then 'maker' end,
    case when exists (select 1 from public.design_areas a where a.design_product_id = p_id and a.gone_at is null and not a.off and (a.w_mm is null or a.h_mm is null))
           or not exists (select 1 from public.design_areas a where a.design_product_id = p_id and a.gone_at is null and not a.off) then 'size' end], null)
$$;

create or replace function public.design_setup() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_from date := date_trunc('month', now() at time zone 'Africa/Cairo')::date;
begin
  if not (public.design_can('products') or public.design_can('library')) then raise exception 'design products needed' using errcode = '42501'; end if;
  with m as (select what, ref, sum(n)::int n from public.design_stats where day >= v_from group by 1, 2),
  sold as (select d.design_product_id pid, count(*)::int n from public.designs d join public.orders o on o.id = d.order_id
            where d.order_item_id is not null and o.deleted_at is null and o.status not in ('ملغي', 'فشل', 'استرجاع') and (o.placed_at at time zone 'Africa/Cairo')::date >= v_from group by 1)
  select jsonb_build_object(
    'products', coalesce((select jsonb_agg(to_jsonb(d) - 'created_at' - 'updated_at' || jsonb_build_object(
        'name', coalesce(ar.name, p.name), 'name_site_en', p.name, 'sku', p.sku, 'price', p.price, 'type', p.type, 'image', p.image_url, 'maker', v1.name, 'maker_id', p.vendor_id,
        'permalink', p.permalink, 'permalink_ar', ar.permalink, 'regular', p.regular_price, 'site', p.status, 'photos_site', coalesce(p.photos, '[]'::jsonb), 'attrs', p.attrs,
        'made', coalesce((select n from m where what = 'made' and ref = d.id::text), 0), 'sold', coalesce((select n from sold where pid = d.id), 0),
        'areas', coalesce((select jsonb_agg(to_jsonb(a) - 'created_at' - 'updated_at' - 'design_product_id' order by a.position, a.side) from public.design_areas a where a.design_product_id = d.id and a.gone_at is null), '[]'::jsonb),
        'templates', coalesce((select jsonb_agg(l.template_id) from public.design_product_templates l join public.design_templates g on g.id = l.template_id and not g.page where l.design_product_id = d.id and l.active), '[]'::jsonb),
        -- the drawings of its own pages: for the page beside the settings, and never in the list of templates
        'drawn', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name_ar', g.name_ar, 'name_en', g.name_en, 'occasions', g.occasions, 'elements', g.elements, 'w_mm', g.w_mm, 'h_mm', g.h_mm, 'size_w', g.size_w, 'size_h', g.size_h, 'position', g.position, 'at', g.updated_at, 'art', g.artwork is not null, 'over', g.artwork_over is not null) order by g.position, g.id)
          from public.design_product_templates l join public.design_templates g on g.id = l.template_id and g.page where l.design_product_id = d.id and l.active), '[]'::jsonb)))
      from public.design_products d join public.products p on p.id = d.product_id
      left join public.products ar on ar.id = case when p.translation_ids ->> 'ar' ~ '^\d+$' then (p.translation_ids ->> 'ar')::bigint end
      left join public.vendors v1 on v1.id = p.vendor_id where d.gone_at is null), '[]'::jsonb),
    'templates', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name_ar', t.name_ar, 'name_en', t.name_en, 'occasions', t.occasions, 'bg', t.bg, 'elements', t.elements, 'pinned', t.pinned,
        'archived', t.archived, 'w_mm', t.w_mm, 'h_mm', t.h_mm, 'size_w', t.size_w, 'size_h', t.size_h, 'position', t.position, 'at', t.updated_at, 'art', t.artwork is not null, 'over', t.artwork_over is not null,
        'used', coalesce((select n from m where what = 'tpl' and ref = t.id), 0)) order by t.position, t.id) from public.design_templates t where t.gone_at is null and not t.page), '[]'::jsonb),
    'occasions', coalesce((select jsonb_agg(to_jsonb(o) - 'created_at' order by o.position, o.slug) from public.design_occasions o), '[]'::jsonb),
    'fonts', coalesce((select jsonb_agg(to_jsonb(f) - 'created_at' order by f.position, f.slug) from public.design_fonts f where f.gone_at is null), '[]'::jsonb),
    'rules', public.design_page_rules()) into v;
  return v;
end $$;

-- ---------------------------------------------------------------- the products
create or replace function public.design_product_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_woo bigint; v_new boolean := false; a jsonb; i int := 0; v_keep text[] := '{}'; v_side text; v_on boolean; miss text[]; r public.design_products;
begin
  if not public.design_can('products') then raise exception 'design products needed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' or length(p::text) > 400000 or p::text ~ '<[a-zA-Z/!]' then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'args'); end if;
  if coalesce(p ->> 'product_id', '') !~ '^\d{1,15}$' then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'product'); end if;
  -- the picture of a colour is one of ours, put up from the page
  if exists (select 1 from jsonb_path_query(coalesce(p -> 'fields', '[]'::jsonb), 'strict $.**.pic') x where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^design-lib:products/[A-Za-z0-9._-]{1,120}$') then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'fields'); end if;
  -- the row stands on the English product: the Arabic one reaches it through design_product_of
  select coalesce(case when x.lang = 'ar' and x.translation_ids ->> 'en' ~ '^\d+$' then (x.translation_ids ->> 'en')::bigint end, x.id) into v_woo from public.products x where x.id = (p ->> 'product_id')::bigint and x.trashed_at is null;
  if v_woo is null then return jsonb_build_object('ok', false, 'reason', 'product'); end if;
  select * into r from public.design_products where product_id = v_woo for update;
  if not found then insert into public.design_products (product_id, active, fresh_at) values (v_woo, false, now()) returning * into r; v_new := true; end if;
  if r.gone_at is not null then v_new := true; end if;
  v_id := r.id;
  begin
    update public.design_products d set gone_at = null, fresh_at = case when v_new then now() else d.fresh_at end, updated_at = now(),
      -- whether the end of the print is drawn follows the way it is designed: another way asks again
      frame = case when p ? 'shape' and p ->> 'shape' is distinct from d.shape then null else d.frame end,
      shape = coalesce(p ->> 'shape', d.shape), print = coalesce(p ->> 'print', d.print), file = coalesce(p ->> 'file', d.file),
      ink = case when p ? 'ink' then upper(p ->> 'ink') else d.ink end, dpi = case when p ? 'dpi' then (p ->> 'dpi')::int else d.dpi end, safe = case when p ? 'safe' then (p ->> 'safe')::numeric else d.safe end,
      tools = case when jsonb_typeof(p -> 'tools') = 'array' then array(select jsonb_array_elements_text(p -> 'tools')) else d.tools end,
      photos = case when p ? 'photos' then (p ->> 'photos')::int else d.photos end, letters = case when p ? 'letters' then (p ->> 'letters')::int else d.letters end,
      gate = case when p ? 'gate' then (p ->> 'gate')::int else d.gate end, pages = case when p ? 'pages' then (p ->> 'pages')::int else d.pages end,
      copy = coalesce((p ->> 'copy')::boolean, d.copy), multi = coalesce((p ->> 'multi')::boolean, d.multi), mug = coalesce((p ->> 'mug')::boolean, d.mug), draw = case when p ? 'draw' then case when p ->> 'draw' = 'magic' then 'magic' end else d.draw end,
      name_box = case when p ? 'name_box' then nullif(p -> 'name_box', 'null'::jsonb) else d.name_box end, turn = case when p ? 'turn' then nullif(p -> 'turn', 'null'::jsonb) else d.turn end,
      faces = case when jsonb_typeof(p -> 'faces') = 'array' and jsonb_array_length(p -> 'faces') > 0 then array(select jsonb_array_elements_text(p -> 'faces')) when p ? 'faces' then null else d.faces end,
      fields = case when jsonb_typeof(p -> 'fields') = 'array' and jsonb_array_length(p -> 'fields') <= 6 then p -> 'fields' else d.fields end,
      opts = case when jsonb_typeof(p -> 'opts') = 'object' then p -> 'opts' else d.opts end,
      threads = case when p ? 'threads' then nullif(p -> 'threads', 'null'::jsonb) else d.threads end
     where d.id = v_id;
    if jsonb_typeof(p -> 'areas') = 'array' then
      if jsonb_array_length(p -> 'areas') not between 1 and 40 then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'areas'); end if;
      for a in select * from jsonb_array_elements(p -> 'areas') loop
        v_side := coalesce(a ->> 'side', ''); if v_side !~ '^[a-z0-9][a-z0-9_-]{0,30}$' or v_side = any (v_keep) then raise exception 'side' using errcode = 'check_violation'; end if;
        v_keep := v_keep || v_side;
        insert into public.design_areas as x (design_product_id, side, name_ar, name_en, w_mm, h_mm, clip, extra_price, position, opt, opt_value, first_template, page_key, question, off, pic, pic_w, pic_h, pic_dark, img_x, img_y, img_w, img_h)
        values (v_id, v_side, left(coalesce(a ->> 'name_ar', ''), 40), left(coalesce(a ->> 'name_en', ''), 40), nullif(a ->> 'w_mm', '')::numeric, nullif(a ->> 'h_mm', '')::numeric, coalesce(a ->> 'clip', 'rect'),
          coalesce((a ->> 'extra_price')::int, 0), i, a ->> 'opt', a ->> 'opt_value', a ->> 'first_template', a ->> 'page_key', nullif(a -> 'question', 'null'::jsonb), coalesce((a ->> 'off')::boolean, false),
          a ->> 'pic', (a ->> 'pic_w')::int, (a ->> 'pic_h')::int, (a ->> 'pic_dark')::boolean, (a ->> 'img_x')::numeric, (a ->> 'img_y')::numeric, (a ->> 'img_w')::numeric, (a ->> 'img_h')::numeric)
        on conflict (design_product_id, side) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, w_mm = excluded.w_mm, h_mm = excluded.h_mm,
          clip = case when a ? 'clip' then excluded.clip else x.clip end, extra_price = excluded.extra_price, position = excluded.position,
          opt = case when a ? 'opt' then excluded.opt else x.opt end, opt_value = case when a ? 'opt_value' then excluded.opt_value else x.opt_value end,
          first_template = case when a ? 'first_template' then excluded.first_template else x.first_template end, page_key = case when a ? 'page_key' then excluded.page_key else x.page_key end,
          question = case when a ? 'question' then excluded.question else x.question end, off = excluded.off, pic = excluded.pic, pic_w = excluded.pic_w, pic_h = excluded.pic_h, pic_dark = excluded.pic_dark,
          img_x = excluded.img_x, img_y = excluded.img_y, img_w = excluded.img_w, img_h = excluded.img_h, gone_at = null, updated_at = now();
        i := i + 1;
      end loop;
      update public.design_areas set gone_at = now(), updated_at = now() where design_product_id = v_id and gone_at is null and side <> all (v_keep);
    end if;
    if jsonb_typeof(p -> 'templates') = 'array' then
      update public.design_product_templates set active = false where design_product_id = v_id and active and template_id <> all (array(select jsonb_array_elements_text(p -> 'templates')))
        and not exists (select 1 from public.design_templates g where g.id = template_id and g.page);
      insert into public.design_product_templates (design_product_id, template_id, active)
        select v_id, t.id, true from public.design_templates t where t.gone_at is null and t.id = any (array(select jsonb_array_elements_text(p -> 'templates')))
        on conflict (design_product_id, template_id) do update set active = true;
    end if;
  exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', sqlerrm);
  end;
  miss := public.design_product_missing(v_id); v_on := coalesce((p ->> 'active')::boolean, r.active) and cardinality(miss) = 0;
  update public.design_products set active = v_on where id = v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'active', v_on, 'missing', to_jsonb(miss));
end $$;

create or replace function public.design_product_set(p_id uuid, p_what text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare miss text[];
begin
  if not public.design_can('products') then raise exception 'design products needed' using errcode = '42501'; end if;
  if not exists (select 1 from public.design_products where id = p_id and gone_at is null) then return jsonb_build_object('ok', false, 'reason', 'product'); end if;
  if p_what = 'on' then
    miss := public.design_product_missing(p_id); if cardinality(miss) > 0 then return jsonb_build_object('ok', false, 'reason', 'missing', 'missing', to_jsonb(miss)); end if;
    update public.design_products set active = true, updated_at = now() where id = p_id;
  elsif p_what = 'off' then update public.design_products set active = false, updated_at = now() where id = p_id;
  elsif p_what = 'drop' then
    update public.design_products set active = false, gone_at = now(), updated_at = now() where id = p_id;
    update public.design_product_templates set active = false where design_product_id = p_id;
  else return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the templates
-- its drawing is never SVG from a browser: it is a picture in design-lib, or another template's own drawing (`from`). Its photo places and
-- its words are cleaned here to the keys the page draws.
create or replace function public.design_template_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id text := p ->> 'id'; t public.design_templates; b public.design_templates; e jsonb; o jsonb; v_els jsonb := '[]'; v_new boolean := false; d jsonb := p -> 'doc'; v_occ text[]; v_art jsonb := p -> 'art';
begin
  if not public.design_can('library') then raise exception 'design library needed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' or length(p::text) > 200000 then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'args'); end if;
  if v_id is not null then select * into t from public.design_templates where id = v_id and gone_at is null and not page for update; if not found then return jsonb_build_object('ok', false, 'reason', 'template'); end if;
  else
    v_new := true; v_id := 'n' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 14);
    t.id := v_id; t.elements := '[]'; t.occasions := '{}'; t.position := coalesce((select max(position) from public.design_templates), 0) + 1; t.archived := true; t.pinned := false; t.used_count := 0;
  end if;
  if p ? 'name_ar' then t.name_ar := btrim(p ->> 'name_ar'); end if; if p ? 'name_en' then t.name_en := btrim(p ->> 'name_en'); end if;
  if coalesce(t.name_ar, '') = '' or char_length(t.name_ar) > 60 or t.name_ar || coalesce(t.name_en, '') ~ '[<>[:cntrl:]]' or char_length(coalesce(t.name_en, '')) > 60 then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'name'); end if;
  if jsonb_typeof(p -> 'occasions') = 'array' then
    v_occ := array(select jsonb_array_elements_text(p -> 'occasions')); if exists (select 1 from unnest(v_occ) x where not exists (select 1 from public.design_occasions z where z.slug = x)) then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'occasions'); end if;
    t.occasions := v_occ;
  end if;
  if p ? 'on' then t.archived := not (p ->> 'on')::boolean; end if; if p ? 'pinned' then t.pinned := (p ->> 'pinned')::boolean; end if;
  if v_new or d is not null or v_art is not null then
    if v_art ? 'from' then
      select * into b from public.design_templates where id = v_art ->> 'from'; if not found then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'art'); end if;
      t.artwork := b.artwork; t.artwork_over := b.artwork_over; t.size_w := b.size_w; t.size_h := b.size_h; t.art_path := b.art_path;
      if d is null then t.bg := b.bg; t.elements := b.elements; t.w_mm := b.w_mm; t.h_mm := b.h_mm; end if;
    elsif v_art ? 'path' then
      if coalesce(v_art ->> 'path', '') !~ '^templates/[a-zA-Z0-9._-]{1,120}$' or coalesce(v_art ->> 'w', '') !~ '^\d{1,4}$' or coalesce(v_art ->> 'h', '') !~ '^\d{1,4}$' or (v_art ->> 'w')::int < 1 or (v_art ->> 'h')::int < 1 then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'art'); end if;
      t.art_path := v_art ->> 'path'; t.size_w := (v_art ->> 'w')::int; t.size_h := (v_art ->> 'h')::int; t.artwork_over := null;
      t.artwork := format('<image href="design-lib:%s" x="0" y="0" width="%s" height="%s" preserveAspectRatio="none"/>', t.art_path, t.size_w, t.size_h);
    elsif v_art is not null and not v_art ? 'over' then t.artwork := null; t.artwork_over := null; t.size_w := null; t.size_h := null; t.art_path := null; end if; -- {} = no drawing
    -- a template of one drawing has it under the places for his photos, or over them
    if jsonb_typeof(v_art -> 'over') = 'boolean' and (t.artwork is null) <> (t.artwork_over is null) then
      if (v_art ->> 'over')::boolean then t.artwork_over := coalesce(t.artwork_over, t.artwork); t.artwork := null; else t.artwork := coalesce(t.artwork, t.artwork_over); t.artwork_over := null; end if;
    end if;
  end if;
  if d is not null then
    if jsonb_typeof(d -> 'objs') is distinct from 'array' or jsonb_array_length(d -> 'objs') > 40 or coalesce(d ->> 'w', '') !~ '^\d{1,4}(\.\d+)?$' or coalesce(d ->> 'h', '') !~ '^\d{1,4}(\.\d+)?$' then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'doc'); end if;
    t.w_mm := (d ->> 'w')::numeric; t.h_mm := (d ->> 'h')::numeric; t.bg := case when d ->> 'bg' ~ '^#[0-9A-Fa-f]{6}$' then d ->> 'bg' end;
    for e in select * from jsonb_array_elements(d -> 'objs') loop
      if e ->> 'k' not in ('text', 'frame') then continue; end if;
      if exists (select 1 from unnest(array['x', 'y', 'w', 'h', 'a', 'z', 'mw']) k where e ? k and jsonb_typeof(e -> k) <> 'number') then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'doc'); end if;
      select jsonb_object_agg(k, e -> k) into o from unnest(array['x', 'y', 'w', 'h', 'a', 'z', 'mw']) k where e ? k;
      o := coalesce(o, '{}'::jsonb) || jsonb_build_object('k', e ->> 'k');
      -- «العميل يقدر»: it stays where it is, or it is part of the drawing
      if e ->> 'hold' = 'pos' or (e ->> 'hold' = 'all' and e ->> 'k' = 'text') then o := o || jsonb_build_object('hold', e ->> 'hold'); end if;
      if e ->> 'k' = 'frame' then o := o || jsonb_build_object('sh', case when e ->> 'sh' in ('circle', 'arch', 'heart') then e ->> 'sh' else 'rect' end);
      else
        if coalesce(e ->> 'c', '') !~ '^#[0-9A-Fa-f]{6}$' or not exists (select 1 from public.design_fonts f where f.slug = e ->> 'f') then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'doc'); end if;
        o := o || jsonb_build_object('f', e ->> 'f', 'c', upper(e ->> 'c'), 'al', case when e ->> 'al' in ('right', 'left') then e ->> 'al' else 'center' end,
          't', case when jsonb_typeof(e -> 't') = 'object' then jsonb_build_object('ar', left(coalesce(e #>> '{t,ar}', ''), 400), 'en', left(coalesce(nullif(e #>> '{t,en}', ''), e #>> '{t,ar}', ''), 400)) else to_jsonb(left(coalesce(e ->> 't', ''), 400)) end);
      end if;
      v_els := v_els || jsonb_build_array(o);
    end loop;
    t.elements := v_els;
  end if;
  insert into public.design_templates as x (id, name_ar, name_en, occasions, bg, artwork, artwork_over, elements, pinned, archived, w_mm, h_mm, size_w, size_h, position, art_path, created_by)
    values (t.id, t.name_ar, coalesce(t.name_en, ''), t.occasions, t.bg, t.artwork, t.artwork_over, t.elements, t.pinned, t.archived, t.w_mm, t.h_mm, t.size_w, t.size_h, t.position, t.art_path, auth.uid())
    on conflict (id) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, occasions = excluded.occasions, bg = excluded.bg, artwork = excluded.artwork, artwork_over = excluded.artwork_over, elements = excluded.elements,
      pinned = excluded.pinned, archived = excluded.archived, w_mm = excluded.w_mm, h_mm = excluded.h_mm, size_w = excluded.size_w, size_h = excluded.size_h, art_path = excluded.art_path, updated_at = now();
  if jsonb_typeof(p -> 'products') = 'array' then
    update public.design_product_templates set active = false where template_id = t.id and active and design_product_id::text <> all (array(select jsonb_array_elements_text(p -> 'products')));
    insert into public.design_product_templates (design_product_id, template_id, active)
      select d2.id, t.id, true from public.design_products d2 where d2.gone_at is null and d2.id::text = any (array(select jsonb_array_elements_text(p -> 'products')))
      on conflict (design_product_id, template_id) do update set active = true;
  end if;
  return jsonb_build_object('ok', true, 'id', t.id);
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', sqlerrm);
end $$;

create or replace function public.design_template_set(p_id text, p_what text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.design_can('library') then raise exception 'design library needed' using errcode = '42501'; end if;
  if p_what not in ('on', 'off', 'pin', 'unpin', 'drop') then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  update public.design_templates set archived = case p_what when 'on' then false when 'off' then true when 'drop' then true else archived end, pinned = case p_what when 'pin' then true when 'unpin' then false else pinned end,
    gone_at = case p_what when 'drop' then now() else gone_at end, updated_at = now() where id = p_id and gone_at is null and not page;
  if not found then return jsonb_build_object('ok', false, 'reason', 'template'); end if;
  if p_what = 'drop' then update public.design_product_templates set active = false where template_id = p_id; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the occasions
create or replace function public.design_occasion_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v text := p ->> 'slug'; v_ar text := btrim(coalesce(p ->> 'name_ar', '')); v_en text := btrim(coalesce(p ->> 'name_en', '')); v_from date := nullif(p ->> 'starts_on', '')::date; v_to date := nullif(p ->> 'ends_on', '')::date;
begin
  if not public.design_can('library') then raise exception 'design library needed' using errcode = '42501'; end if;
  if v_ar = '' or v_en = '' or char_length(v_ar) > 24 or char_length(v_en) > 24 or v_ar || v_en ~ '[<>[:cntrl:]]' then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'name'); end if;
  if (v_from is null) <> (v_to is null) or v_to < v_from then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'dates'); end if;
  if exists (select 1 from public.design_occasions where name_ar = v_ar and slug is distinct from v) then return jsonb_build_object('ok', false, 'reason', 'taken'); end if;
  if v is null then v := 'o' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.design_occasions (slug, name_ar, name_en, starts_on, ends_on, position) values (v, v_ar, v_en, v_from, v_to, coalesce((select max(position) from public.design_occasions), 0) + 1);
  else update public.design_occasions set name_ar = v_ar, name_en = v_en, starts_on = v_from, ends_on = v_to where slug = v; if not found then return jsonb_build_object('ok', false, 'reason', 'occasion'); end if; end if;
  return jsonb_build_object('ok', true, 'slug', v);
exception when invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'dates');
end $$;
create or replace function public.design_occasion_drop(p_slug text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.design_can('library') then raise exception 'design library needed' using errcode = '42501'; end if;
  if exists (select 1 from public.design_templates where gone_at is null and p_slug = any (occasions)) then return jsonb_build_object('ok', false, 'reason', 'used'); end if;
  delete from public.design_occasions where slug = p_slug;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.design_library_order(p_what text, p_ids text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.design_can('library') then raise exception 'design library needed' using errcode = '42501'; end if;
  if p_what = 'occasions' then update public.design_occasions o set position = x.i from unnest(p_ids) with ordinality x(id, i) where o.slug = x.id;
  elsif p_what = 'fonts' then update public.design_fonts f set position = x.i from unnest(p_ids) with ordinality x(id, i) where f.slug = x.id;
  else return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the fonts
create or replace function public.design_font_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v text; v_name text := btrim(coalesce(p ->> 'name', '')); v_fam text := btrim(coalesce(p ->> 'family', ''));
begin
  if not public.design_can('library') then raise exception 'design library needed' using errcode = '42501'; end if;
  if v_name = '' or char_length(v_name) > 24 or v_name ~ '[<>[:cntrl:]]' then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'name'); end if;
  -- the family is written into the page's own drawing, so it is letters, digits and spaces only
  if v_fam !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,60}$' or coalesce(p ->> 'path', '') !~ '^design-lib/fonts/[a-z0-9._-]{1,100}\.(ttf|otf|woff|woff2)$' or coalesce(p ->> 'source', '') not in ('google', 'file') then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'font'); end if;
  if exists (select 1 from public.design_fonts where lower(family) = lower(v_fam) and gone_at is null) then return jsonb_build_object('ok', false, 'reason', 'taken'); end if;
  v := 'f' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  insert into public.design_fonts (slug, name_ar, name_en, family, weight, file_path, position, active, is_default, latin, source)
    values (v, v_name, v_name, v_fam, coalesce((p ->> 'weight')::int, 400), p ->> 'path', coalesce((select max(position) from public.design_fonts), 0) + 1, true, false, coalesce((p ->> 'latin')::boolean, false), p ->> 'source');
  return jsonb_build_object('ok', true, 'slug', v);
exception when check_violation or invalid_text_representation then return jsonb_build_object('ok', false, 'reason', 'invalid', 'field', 'font');
end $$;
create or replace function public.design_font_set(p_slug text, p_what text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f public.design_fonts;
begin
  if not public.design_can('library') then raise exception 'design library needed' using errcode = '42501'; end if;
  select * into f from public.design_fonts where slug = p_slug and gone_at is null for update; if not found then return jsonb_build_object('ok', false, 'reason', 'font'); end if;
  if f.is_default and p_what in ('off', 'drop') then return jsonb_build_object('ok', false, 'reason', 'default'); end if;
  if p_what = 'default' then update public.design_fonts set is_default = false where is_default; update public.design_fonts set is_default = true, active = true where slug = p_slug;
  elsif p_what in ('on', 'off') then update public.design_fonts set active = p_what = 'on' where slug = p_slug;
  elsif p_what = 'drop' then update public.design_fonts set active = false, gone_at = now() where slug = p_slug;
  else return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the messages that go by themselves, and the clean-up's own days
-- ok: approved, on its way to the printer · nudge: a customer who was asked and did not open or answer for `nudge_days` · printed: the maker pressed «اتطبع». Once each.
create or replace function public.design_tell_due() returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (select public.design_cfg() x)
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', q.kind)), '[]'::jsonb) from c, public.designs d
    join lateral (select case when d.status = 'needs_changes' and d.wait in ('edit', 'agree') and cardinality(d.sent) > 0 and d.sent_at < now() - make_interval(days => (c.x ->> 'nudge_days')::int)
          and d.sent_at > now() - interval '30 days' and not ('nudge' = any (d.told)) then 'nudge'
        when d.status = 'approved' and coalesce((c.x #>> '{say,ok}')::boolean, true) and d.approved_at > now() - interval '3 days' and not ('ok' = any (d.told)) then 'ok'
        when d.status = 'printed' and coalesce((c.x #>> '{say,printed}')::boolean, true) and d.printed_at > now() - interval '3 days' and not ('printed' = any (d.told)) then 'printed' end as kind) q on q.kind is not null
    join public.orders o on o.id = d.order_id and o.deleted_at is null and o.status not in ('ملغي', 'فشل', 'استرجاع')
$$;

/* The family of a design is every design that prints from the same original: its versions, the copies of any of them, and theirs. */
create or replace function public.design_originals_spent(p_design uuid, p_orig int, p_days int) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive fam(id) as (
    select p_design
    union
    select d.id from fam f join public.designs m on m.id = f.id
      join public.designs d on d.copied_from = m.id or d.id = m.copied_from or (m.variant_group is not null and d.variant_group = m.variant_group)
  )
  select coalesce(bool_or(d.status = 'printed'), false)
     and not coalesce(bool_or((d.status <> 'printed' or d.printed_at is null or d.printed_at > now() - make_interval(days => p_orig))
                              and (d.order_id is not null or d.updated_at > now() - make_interval(days => p_days))), false)
    from fam join public.designs d on d.id = fam.id
$$;
create or replace function public.design_files_plan(p_limit int default 500)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_lim int := greatest(1, least(coalesce(p_limit, 500), 2000)); v_photos jsonb := '[]'; v_prints jsonb := '[]'; v_lib jsonb := '[]'; v_designs jsonb; v_c jsonb := public.design_cfg(); v_days int := (v_c ->> 'drafts_days')::int; v_orig int := (v_c ->> 'originals_days')::int; v_old jsonb;
begin
  if to_regclass('storage.objects') is not null then
    -- a day's grace, not an hour's: an upload is a file before it is a row
    select coalesce(jsonb_agg(o.name), '[]'::jsonb) into v_photos from (select o.name from storage.objects o
      where o.bucket_id = 'designs' and o.created_at < now() - interval '2 days'
        and not exists (select 1 from public.design_assets s where s.storage_path = o.name)
        and not exists (select 1 from public.designs d where d.preview_path = o.name) order by o.created_at limit v_lim) o;
    select coalesce(jsonb_agg(o.name), '[]'::jsonb) into v_prints from (select o.name from storage.objects o
      where o.bucket_id = 'design-print' and o.created_at < now() - interval '30 days'
        and not exists (select 1 from public.designs d where d.id::text = split_part(o.name, '/', 1) and d.print_files::text like '%' || o.name || '%') order by o.created_at limit v_lim) o;
    -- a drawing or a product's picture that was put up and never saved
    select coalesce(jsonb_agg(o.name), '[]'::jsonb) into v_lib from (select o.name from storage.objects o
      where o.bucket_id = 'design-lib' and o.name ~ '^(templates|products)/' and o.created_at < now() - interval '2 days'
        and not exists (select 1 from public.design_templates t where t.art_path = o.name) and not exists (select 1 from public.design_areas a where a.pic = 'design-lib:' || o.name)
        and not exists (select 1 from public.design_products p where p.fields::text like '%design-lib:' || o.name || '%') order by o.created_at limit v_lim) o;
  end if;
  -- the originals of a design that was printed long enough ago, with every design that shares them printed too
  select coalesce(jsonb_agg(x.storage_path), '[]'::jsonb) into v_old from (select s.storage_path from public.design_assets s
    where s.kind = 'original' and public.design_originals_spent(s.design_id, v_orig, v_days) limit v_lim) x;
  select coalesce(jsonb_agg(d.id), '[]'::jsonb) into v_designs from (select x.id from public.designs x
    where x.order_id is null and x.status in ('draft', 'in_cart') and x.updated_at < now() - make_interval(days => v_days) and public.design_spent(x.id, v_days) order by x.updated_at limit v_lim) d;
  return jsonb_build_object('buckets', jsonb_build_object('designs', v_photos || v_old, 'design-print', v_prints, 'design-lib', v_lib), 'designs', v_designs, 'originals', v_old);
end $$;
create or replace function public.design_files_done(p_designs uuid[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  delete from public.designs where id = any (coalesce(p_designs, '{}'::uuid[])) and public.design_spent(id, (public.design_cfg() ->> 'drafts_days')::int);
  get diagnostics c = row_count;
  return jsonb_build_object('designs', c);
end $$;
create or replace function public.design_originals_done(p_paths text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  -- asked again: a copy may have been made since the plan was read
  delete from public.design_assets where storage_path = any (coalesce(p_paths, '{}'::text[])) and kind = 'original'
    and public.design_originals_spent(design_id, (public.design_cfg() ->> 'originals_days')::int, (public.design_cfg() ->> 'drafts_days')::int);
  get diagnostics c = row_count; return c; end $$;

-- ---------------------------------------------------------------- who calls what
do $$
declare f text;
begin
  foreach f in array array['design_settings_all()', 'design_settings_save(jsonb)', 'design_numbers(date, date)', 'design_space()', 'design_setup()', 'design_product_save(jsonb)', 'design_product_set(uuid, text)',
    'design_template_save(jsonb)', 'design_template_set(text, text)', 'design_occasion_save(jsonb)', 'design_occasion_drop(text)', 'design_library_order(text, text[])', 'design_font_add(jsonb)', 'design_font_set(text, text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated, service_role';
  end loop;
  foreach f in array array['design_defaults()', 'design_turn_ok(jsonb)', 'design_settings_bad(jsonb)', 'design_page_rules()', 'design_rule_stamp()', 'design_count(text, text)', 'design_stats_count()', 'design_seen(uuid, text)', 'design_product_missing(uuid)',
    'design_tell_due()', 'design_originals_spent(uuid, int, int)', 'design_files_plan(int)', 'design_files_done(uuid[])', 'design_originals_done(text[])'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

-- «design-lib» is public to read (the customers' page draws from it); the team that keeps it puts files in, and nobody writes over one
do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  update storage.buckets set allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg', 'font/ttf', 'font/otf', 'font/woff', 'font/woff2', 'application/octet-stream'], file_size_limit = 10485760 where id = 'design-lib';
  execute $s$drop policy if exists design_lib_insert on storage.objects$s$;
  execute $s$create policy design_lib_insert on storage.objects for insert to authenticated with check (bucket_id = 'design-lib'
     and ((name ~ '^products/[A-Za-z0-9._-]{1,120}$' and public.design_can('products')) or (name ~ '^(templates|fonts)/[A-Za-z0-9._-]{1,120}$' and public.design_can('library'))))$s$;
end $$;

-- «امسح كل حاجة»: the counters go with the designs
do $$
declare d text := pg_get_functiondef('public.data_wipe_map()'::regprocedure);
begin
  if d not like '%design_stats%' then d := replace(d, '(''orders'', ''design_links'')', '(''orders'', ''design_links''), (''orders'', ''design_stats'')'); end if;
  if d not like '%design_stats%' then raise exception '0349: data_wipe_map has no design_links to sit next to'; end if;
  execute d;
end $$;
