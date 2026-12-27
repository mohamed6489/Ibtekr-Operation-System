-- P7: approving a design — the moment a print file goes to a maker, and the three things that must be true first.
--
-- The file is drawn in the reviewer's browser with the same render.js the customer's page draws with, at the product's own dpi, and
-- uploaded to the design-print bucket. The approval is where a file can go wrong in a way nobody notices until the mug is printed, so
-- the three guards live here, on the server, and each refuses with its own reason:
--
--   file     nothing was uploaded for this design
--   version  the design changed after the file was drawn — the customer edited it, so the picture is not what they approved
--   size     the file is not the product's own pixel size (15 × 20 cm at 300 is 1772 × 2362, exactly)
--
-- «مين وافق وإمتى» and the file itself are on the design's row, so the lists can say how long a design has been where it is.

-- the moment a design entered the status it is in: what «متأخر» is measured from, and what the four lists sort by
alter table public.designs add column if not exists status_at timestamptz;
update public.designs set status_at = coalesce(status_at, updated_at, created_at) where status_at is null;
alter table public.designs alter column status_at set default now();

-- the print file the approval accepted, and the size it was drawn at
alter table public.designs add column if not exists print_path text;
alter table public.designs add column if not exists print_w integer;
alter table public.designs add column if not exists print_h integer;
alter table public.designs add column if not exists approved_by uuid references public.profiles (id) on delete set null;
alter table public.designs add column if not exists approved_at timestamptz;
alter table public.designs add column if not exists approved_version integer;
-- the file lives in the print bucket under the design's own id: `<id>/<name>.<pdf|png|svg>`
alter table public.designs drop constraint if exists designs_print_path_check;
alter table public.designs add constraint designs_print_path_check
  check (print_path is null or print_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$');

-- every status change carries its own clock: a row that moves list starts its wait again, and nothing has to remember to set it
create or replace function public.design_status_at() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then new.status_at := now(); end if;
  return new;
end $$;
drop trigger if exists designs_status_at on public.designs;
create trigger designs_status_at before insert or update of status on public.designs
  for each row execute function public.design_status_at();


-- the document's own size, for a design whose area row is gone: the document carries its millimetres
create or replace function public.doc_w(p_doc jsonb) returns numeric language sql immutable as $$
  select case when p_doc ? 'w' and jsonb_typeof(p_doc -> 'w') = 'number' then (p_doc ->> 'w')::numeric else null end
$$;
create or replace function public.doc_h(p_doc jsonb) returns numeric language sql immutable as $$
  select case when p_doc ? 'h' and jsonb_typeof(p_doc -> 'h') = 'number' then (p_doc ->> 'h')::numeric else null end
$$;

-- ---------------------------------------------------------------- الموافقة
-- p_path: the file in the print bucket · p_version: the design version the file was drawn from · p_w, p_h: its pixels
create or replace function public.design_approve(p_id uuid, p_path text, p_version integer, p_w integer, p_h integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.designs; a public.design_areas; dp public.design_products; want_w integer; want_h integer; dpi integer;
begin
  if public.has_perm('orders.edit') = 'N' then
    raise exception 'orders.edit needed' using errcode = '42501';
  end if;
  select * into d from public.designs where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  -- 1) a file, and one that belongs to this design: a path from another design is not this design's print
  if p_path is null or p_path = '' then return jsonb_build_object('ok', false, 'reason', 'file'); end if;
  if p_path !~ ('^' || d.id::text || '/[A-Za-z0-9._-]{1,120}$') then
    return jsonb_build_object('ok', false, 'reason', 'file');
  end if;
  -- 2) the version: the customer's own confirmation, and the document as it stands now. A file drawn from an older version is a
  --    picture of a design that no longer exists.
  if p_version is null or p_version <> coalesce(d.doc_version, 0) or coalesce(d.confirmed_version, -1) <> coalesce(d.doc_version, 0) then
    return jsonb_build_object('ok', false, 'reason', 'version', 'version', coalesce(d.doc_version, 0));
  end if;
  -- 3) the pixel size, worked out from the product's own numbers and compared exactly: the plan's 15 × 20 cm at 300 is 1772 × 2362
  select * into a from public.design_areas where id = d.area_id;
  select * into dp from public.design_products where id = d.design_product_id;
  dpi := greatest(1, coalesce(dp.dpi, 300));
  if a.id is null then
    want_w := greatest(1, round(coalesce(doc_w(d.doc), 0) / 25.4 * dpi))::integer;
    want_h := greatest(1, round(coalesce(doc_h(d.doc), 0) / 25.4 * dpi))::integer;
  else
    want_w := greatest(1, round(a.w_mm / 25.4 * dpi))::integer;
    want_h := greatest(1, round(a.h_mm / 25.4 * dpi))::integer;
  end if;
  if p_w is null or p_h is null or p_w <> want_w or p_h <> want_h then
    return jsonb_build_object('ok', false, 'reason', 'size', 'w', want_w, 'h', want_h);
  end if;
  update public.designs set status = 'approved', print_path = p_path, print_w = p_w, print_h = p_h,
    approved_by = auth.uid(), approved_at = now(), approved_version = p_version
   where id = d.id;
  return jsonb_build_object('ok', true, 'w', p_w, 'h', p_h);
end $$;
revoke execute on function public.design_approve(uuid, text, integer, integer, integer) from public, anon;
grant execute on function public.design_approve(uuid, text, integer, integer, integer) to authenticated, service_role;

