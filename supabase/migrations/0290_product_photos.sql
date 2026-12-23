-- 0290 (Safwat 22 Dec — «لما ارفع لمساعد خدمة العملاء اي صورة لمنتج عندنا في الموقع يلاقيها حتى لو الكلام مش باين فيها»;
-- docs/superpowers/plans/2026-12-23-product-photo-search.md): the product a photo is of.
--   products.photos — the addresses of the product's photos on the site, in the site's order (woo-sync / woo-webhook — writeProducts →
--     photosOf; GET only). null = not read yet: the pull's backfill (detailsBackfill) and «جهّز صور المنتجات» read those by their ids.
--   product_photos — a row per photo of a product of the register (never a variation's row, an Arabic translation of an English product,
--     or a product in the trash), kept by a trigger from products.photos. Its print: 256 small numbers the browser's image engine reads in
--     the photo (js/pages/photo-match.js), as base64 — the search compares a photo sent with the prints on the member's own device, so the
--     photo itself goes nowhere. Nothing about a customer, a maker's money or an order in it.
--   product_print_model() — the engine and the arithmetic the prints are of. Prints of another one are not compared; a new one = a new
--     migration with its name, and every photo is prepared again.
--   product_photos_state() · product_photos_next(limit, before, again) · product_prints_pack(since, after, limit) — the counts (and whether
--     this member's prints are taken — writer), the photos still to prepare (the newest first; again = the ones left after three tries too),
--     the prints to compare with (packed, thousands in one answer, with the model they are of). products.view.
--   product_prints_put(model, rows, bad) — the whole team's search stands on these numbers, and nothing here can tell a wrong one from a
--     right one: they are taken only from a member who may edit the products (products.edit = F, the admin). Who may only see them prepares
--     a new photo for their own device (js/adapter/product-photos.js own()) and writes nothing. A print is written once, never over one that
--     is there. A photo the site did not give is counted (tries) and left after three.
--     A print that turned out wrong: update product_photos set print = null, model = null where id = … — it is prepared again by itself.
-- Additive and re-runnable. Apply before woo-sync / woo-webhook are deployed with photosOf (their product upsert names the column).

alter table public.products add column if not exists photos jsonb;
alter table public.products drop constraint if exists products_photos_shape;
alter table public.products add constraint products_photos_shape check (photos is null or (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 40 and length(photos::text) <= 24000));

create or replace function public.product_print_model() returns text language sql immutable set search_path = public as $$ select 'mnv3s-1'::text $$;
revoke execute on function public.product_print_model() from public, anon;
grant execute on function public.product_print_model() to authenticated, service_role;

create table if not exists public.product_photos (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  url text not null check (url ~ '^https://' and char_length(url) <= 500),
  print text check (print is null or (char_length(print) = 344 and print ~ '^[A-Za-z0-9+/]+={0,2}$')),
  model text check (model is null or char_length(model) between 3 and 20),
  made_at timestamptz,
  made_by uuid references public.profiles(id) on delete set null,
  tries smallint not null default 0 check (tries between 0 and 9),
  unique (product_id, url)
);
create index if not exists product_photos_todo_idx on public.product_photos (id) where print is null;
create index if not exists product_photos_made_idx on public.product_photos (made_at) where print is not null;
alter table public.product_photos enable row level security;
drop policy if exists product_photos_select on public.product_photos;
create policy product_photos_select on public.product_photos for select to authenticated using ((select public.has_perm('products.view')) <> 'N');
revoke all on public.product_photos from anon, authenticated;
grant select on public.product_photos to authenticated;
grant select, insert, update, delete on public.product_photos to service_role;

-- a product of the register: its photos are the ones searched
create or replace function public.product_photos_of(p public.products) returns boolean language sql immutable set search_path = public as $$
  select coalesce(p.type, '') <> 'variation' and coalesce(p.status, '') <> 'trash' and p.trashed_at is null
    and not (p.lang = 'ar' and coalesce(p.translation_ids ->> 'en', '') ~ '^\d{1,18}$' and p.translation_ids ->> 'en' <> p.id::text)
$$;
revoke execute on function public.product_photos_of(public.products) from public, anon, authenticated;
grant execute on function public.product_photos_of(public.products) to service_role;

create or replace function public.product_photos_sync() returns trigger language plpgsql security definer set search_path = public as $$
declare v_in boolean := public.product_photos_of(new);
begin
  if new.photos is null then return null; end if;
  if tg_op = 'UPDATE' and new.photos is not distinct from old.photos and v_in = public.product_photos_of(old) then return null; end if;
  if not v_in then delete from public.product_photos where product_id = new.id; return null; end if;
  delete from public.product_photos where product_id = new.id and url not in (select jsonb_array_elements_text(new.photos));
  insert into public.product_photos (product_id, url)
    select new.id, x.u from (select distinct jsonb_array_elements_text(new.photos) as u) x where x.u ~ '^https://' and char_length(x.u) <= 500
    on conflict (product_id, url) do nothing;
  return null;
end $$;
revoke execute on function public.product_photos_sync() from public, anon, authenticated;
drop trigger if exists products_photos_sync on public.products;
create trigger products_photos_sync after insert or update of photos, status, type, lang, translation_ids, trashed_at on public.products
  for each row execute function public.product_photos_sync();

-- the rows that are no product of the register have no photos to read: the backfill asks the site only for the rest
update public.products p set photos = '[]'::jsonb where p.photos is null and not public.product_photos_of(p);

create or replace function public.product_photos_state()
returns table (total int, ready int, bad int, unread int, writer boolean) language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.has_perm('products.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select count(*)::int, (count(*) filter (where p.print is not null and p.model = public.product_print_model()))::int,
      (count(*) filter (where p.tries >= 3 and (p.print is null or p.model is distinct from public.product_print_model())))::int,
      (select count(*)::int from public.products x where x.photos is null and x.trashed_at is null), coalesce(public.has_perm('products.edit'), 'N') = 'F'
    from public.product_photos p;
end $$;
revoke execute on function public.product_photos_state() from public, anon;
grant execute on function public.product_photos_state() to authenticated, service_role;

create or replace function public.product_photos_next(p_limit int default 48, p_before bigint default null, p_again boolean default false)
returns table (id bigint, url text, product_id bigint) language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.has_perm('products.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select p.id, p.url, p.product_id from public.product_photos p
    where (p.print is null or p.model is distinct from public.product_print_model()) and (p.tries < 3 or p_again) and (p_before is null or p.id < p_before)
    order by p.id desc limit least(greatest(coalesce(p_limit, 48), 1), 200);
end $$;
revoke execute on function public.product_photos_next(int, bigint, boolean) from public, anon;
grant execute on function public.product_photos_next(int, bigint, boolean) to authenticated, service_role;

-- the prints, packed: ids[i] is the product of the i-th print, each print 344 letters of `prints`; `at` = the server's clock (the next ask's since)
create or replace function public.product_prints_pack(p_since timestamptz default null, p_after bigint default 0, p_limit int default 3000)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if coalesce(public.has_perm('products.view'), 'N') = 'N' then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object('model', public.product_print_model(), 'n', count(*), 'after', max(t.id), 'at', now(), 'ids', coalesce(jsonb_agg(t.product_id order by t.id), '[]'::jsonb), 'prints', coalesce(string_agg(t.print, '' order by t.id), ''))
    into v from (select p.id, p.product_id, p.print from public.product_photos p
      where p.print is not null and p.model = public.product_print_model() and p.id > coalesce(p_after, 0) and (p_since is null or p.made_at > p_since)
      order by p.id limit least(greatest(coalesce(p_limit, 3000), 1), 3000)) t;
  return v;
end $$;
revoke execute on function public.product_prints_pack(timestamptz, bigint, int) from public, anon;
grant execute on function public.product_prints_pack(timestamptz, bigint, int) to authenticated, service_role;

create or replace function public.product_prints_put(p_model text, p_rows jsonb, p_bad bigint[] default null)
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if coalesce(public.has_perm('products.edit'), 'N') <> 'F' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_model is distinct from public.product_print_model() then raise exception 'invalid: model' using errcode = '22023'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 200 or coalesce(cardinality(p_bad), 0) > 200 then raise exception 'invalid: rows' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where jsonb_typeof(r) <> 'object' or coalesce(r ->> 'id', '') !~ '^\d{1,18}$'
      or coalesce(r ->> 'print', '') !~ '^[A-Za-z0-9+/]+={0,2}$' or char_length(r ->> 'print') <> 344) then raise exception 'invalid: rows' using errcode = '22023'; end if;
  update public.product_photos p set print = r.print, model = p_model, made_at = now(), made_by = auth.uid(), tries = 0
    from (select distinct on ((x ->> 'id')::bigint) (x ->> 'id')::bigint as id, x ->> 'print' as print from jsonb_array_elements(p_rows) x) r
    where p.id = r.id and (p.print is null or p.model is distinct from p_model);
  get diagnostics n = row_count;
  if p_bad is not null then update public.product_photos p set tries = least(p.tries + 1, 9) where p.id = any(p_bad) and (p.print is null or p.model is distinct from p_model); end if;
  return n;
end $$;
revoke execute on function public.product_prints_put(text, jsonb, bigint[]) from public, anon;
grant execute on function public.product_prints_put(text, jsonb, bigint[]) to authenticated, service_role;

-- «امسح كل حاجة»: the table belongs to «المنتجات» (the current data_wipe_map, with this table added — not a copy of an older body)
do $$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if position('''product_photos''' in d) = 0 then
    d := replace(d, '(''products'', ''products''),', '(''products'', ''products''), (''products'', ''product_photos''),');
    if position('''product_photos''' in d) = 0 then raise exception 'data_wipe_map: the products section was not found'; end if;
    execute d;
  end if;
end $$;
