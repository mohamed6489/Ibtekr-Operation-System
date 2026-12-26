-- «البائع الذكي» (docs/superpowers/plans/2026-12-26-smart-seller.md, task 1): the line the seller says about each product, kept on the product
-- in the system (not a static file on the store). One row a product: the Arabic and English line, where it came from (Instinct's batch, a
-- member's hand, or the system's own line from the product's data), and the fingerprint of the data it was written from — the page compares
-- it with the product now and marks a line «محتاج مراجعة» when they differ (a size or a colour changed: the line would say an old fact).
-- Nothing that changes by itself (the price, «الأكثر مبيعًا») is ever written inside a line: those are read when the line is shown.
-- Read: an editor of «تخيّل» or anyone who sees the products; written through the RPCs only, by an editor of «تخيّل» (imagine_can_edit).

create table if not exists public.product_seller_lines (
  product_id bigint primary key references public.products (id) on delete cascade,
  ar text not null check (char_length(btrim(ar)) between 1 and 600 and ar !~ '[<>]'),
  en text check (en is null or (char_length(btrim(en)) between 1 and 600 and en !~ '[<>]')),
  source text not null check (source in ('instinct', 'manual', 'auto')),
  basis text check (basis is null or basis ~ '^[0-9a-f]{8,64}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
alter table public.product_seller_lines enable row level security;
revoke all on public.product_seller_lines from anon, authenticated;
grant select on public.product_seller_lines to authenticated;
grant all on public.product_seller_lines to service_role;

drop policy if exists product_seller_lines_select on public.product_seller_lines;
create policy product_seller_lines_select on public.product_seller_lines for select to authenticated
  using ((select public.imagine_can_edit()) or (select public.has_perm('products.view')) <> 'N');

-- rows = [{ id, ar, en?, source, basis? }] (≤ 500 a call): each one put on its product; a product not in the mirror is left and named back,
-- a row of a bad shape refuses the call (22023 invalid: lines) — nothing half written. A «manual» line is never overwritten by an
-- «instinct» or «auto» one (a member's own words stay his), unless p_over.
create or replace function public.seller_lines_put(p_rows jsonb, p_over boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; v_id bigint; v_src text; v_ar text; v_en text; v_basis text; saved int := 0; kept int := 0; missing bigint[] := '{}';
begin
  if not public.imagine_can_edit() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 500 then
    raise exception 'invalid: lines' using errcode = '22023'; end if;
  for r in select e from jsonb_array_elements(p_rows) e loop
    if jsonb_typeof(r) <> 'object' or jsonb_typeof(r -> 'id') <> 'number' or jsonb_typeof(r -> 'ar') <> 'string'
       or (r ? 'en' and jsonb_typeof(r -> 'en') not in ('string', 'null')) or coalesce(r ->> 'source', '') not in ('instinct', 'manual', 'auto')
       or (r ? 'basis' and jsonb_typeof(r -> 'basis') not in ('string', 'null')) then
      raise exception 'invalid: lines' using errcode = '22023'; end if;
    v_id := (r ->> 'id')::numeric::bigint; v_src := r ->> 'source';
    v_ar := btrim(r ->> 'ar'); v_en := nullif(btrim(coalesce(r ->> 'en', '')), ''); v_basis := nullif(r ->> 'basis', '');
    if v_id::numeric <> (r ->> 'id')::numeric or char_length(v_ar) not between 1 and 600 or v_ar ~ '[<>]'
       or (v_en is not null and (char_length(v_en) > 600 or v_en ~ '[<>]')) or (v_basis is not null and v_basis !~ '^[0-9a-f]{8,64}$') then
      raise exception 'invalid: lines' using errcode = '22023'; end if;
    if not exists (select 1 from public.products p where p.id = v_id) then missing := missing || v_id; continue; end if;
    if not p_over and v_src <> 'manual' and exists (select 1 from public.product_seller_lines l where l.product_id = v_id and l.source = 'manual') then
      kept := kept + 1; continue; end if;
    insert into public.product_seller_lines (product_id, ar, en, source, basis, updated_at, updated_by)
    values (v_id, v_ar, v_en, v_src, v_basis, now(), auth.uid())
    on conflict (product_id) do update set ar = excluded.ar, en = excluded.en, source = excluded.source, basis = excluded.basis,
      updated_at = now(), updated_by = auth.uid();
    saved := saved + 1;
  end loop;
  return jsonb_build_object('saved', saved, 'kept', kept, 'missing', to_jsonb(missing));
end $$;

-- one product's line taken off (the seller falls back to the line from its data)
create or replace function public.seller_line_delete(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.imagine_can_edit() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.product_seller_lines where product_id = p_id;
  return found;
end $$;

revoke execute on function public.seller_lines_put(jsonb, boolean) from public, anon;
revoke execute on function public.seller_line_delete(bigint) from public, anon;
grant execute on function public.seller_lines_put(jsonb, boolean) to authenticated, service_role;
grant execute on function public.seller_line_delete(bigint) to authenticated, service_role;
