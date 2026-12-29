-- 0345 — approving a design: the moment a print file goes to a maker (PLAN §9 «قواعد على مستوى قاعدة البيانات» and §13).
--
-- The files are drawn in the reviewer's browser with the same render.js the customer's page draws with, at the product's own dpi, and
-- uploaded to «design-print». The approval is where a file can go wrong in a way nobody notices until the mug is printed, so the guards
-- are here, each with its own reason:
--   status   the design is not one that waits for us (a draft, or one the maker already printed) — the first of two reviewers wins
--   version  the customer's confirmed copy is not the copy the files were drawn from
--   file     an open face has no file, or the file is not this design's, or it never reached the bucket
--   size     a face's file is not that face's own pixels (15 × 20 cm at 300 = 1772 × 2362, exactly)
-- p_files: [{ area, path, w, h, kind }] — a row per open face; a PDF holds every face, so its rows name the same path.
alter table public.design_products add column if not exists file text;
alter table public.design_products drop constraint if exists design_products_file_check;
alter table public.design_products add constraint design_products_file_check check (file is null or file in ('pdf', 'png', 'svg', 'spec'));
comment on column public.design_products.file is 'the print file this product takes (PLAN §13): pdf (a page per face), png (a file per face), svg (engraving), spec (embroidery sheet); null = by its print kind';

alter table public.designs
  add column if not exists status_at timestamptz default now(),   -- when it entered the list it is in: «متأخر» and the lists' order
  add column if not exists print_path text,
  add column if not exists print_files jsonb not null default '[]'::jsonb,
  add column if not exists print_version integer,
  add column if not exists approved_by uuid references public.profiles (id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_version integer,
  add column if not exists got_at timestamptz,                    -- the maker took the file
  add column if not exists printed_at timestamptz,
  add column if not exists wait text,                             -- needs_changes: edit (the customer edits) · agree (he agrees to ours) · team (we are editing)
  add column if not exists asked text,                            -- what we asked for, or what we changed — the team's own words
  add column if not exists sent text[] not null default '{}',     -- the ways the link went
  add column if not exists sent_at timestamptz,
  add column if not exists opened_at timestamptz,
  add column if not exists prev_doc jsonb;                         -- the design before the edit («قبل التعديل»)
update public.designs set status_at = coalesce(updated_at, created_at) where status_at is null;
alter table public.designs drop constraint if exists designs_print_path_check;
alter table public.designs add constraint designs_print_path_check
  check (print_path is null or print_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$');
alter table public.designs drop constraint if exists designs_wait_check;
alter table public.designs add constraint designs_wait_check check (wait is null or wait in ('edit', 'agree', 'team'));
alter table public.designs drop constraint if exists designs_asked_check;
alter table public.designs add constraint designs_asked_check check (asked is null or char_length(asked) <= 300);

create or replace function public.design_status_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then new.status_at := now(); end if;
  return new;
end $$;
revoke execute on function public.design_status_at() from public, anon, authenticated;
drop trigger if exists designs_status_at on public.designs;
create trigger designs_status_at before update of status on public.designs for each row execute function public.design_status_at();

-- «اللي حصل»: what happened to a design and who did it — kinds only, never the customer's words
create table if not exists public.design_events (
  id bigint generated always as identity primary key,
  design_id uuid not null references public.designs (id) on delete cascade,
  at timestamptz not null default now(),
  what text not null check (what in ('confirmed', 'ordered', 'asked', 'team_edit', 'sent', 'opened', 'back', 'agreed', 'change', 'approved', 'as_is', 'undo', 'got', 'printed', 'unprinted')),
  who uuid references public.profiles (id) on delete set null
);
create index if not exists design_events_design_idx on public.design_events (design_id, at);
alter table public.design_events enable row level security;

-- a face is open when the design has it: the variant's own order, or its faces, or the one area of a one-sheet document
create or replace function public.design_open_areas(p_doc jsonb, p_area uuid) returns text[]
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p_doc -> 'variants' -> 0 -> 'order') = 'array' and jsonb_array_length(p_doc -> 'variants' -> 0 -> 'order') > 0
      then array(select jsonb_array_elements_text(p_doc -> 'variants' -> 0 -> 'order'))
    when jsonb_typeof(p_doc -> 'variants' -> 0 -> 'areas') = 'array' then array(select a ->> 'id' from jsonb_array_elements(p_doc -> 'variants' -> 0 -> 'areas') a)
    when jsonb_typeof(p_doc -> 'areas') = 'array' then array(select a ->> 'id' from jsonb_array_elements(p_doc -> 'areas') a)
    when p_area is not null then array[p_area::text]
    else '{}'::text[] end
$$;

-- did the file reach the bucket? A database with no storage schema (the tests') cannot say, and is not asked
create or replace function public.design_print_there(p_path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v boolean;
begin
  if to_regclass('storage.objects') is null then return true; end if;
  execute 'select exists (select 1 from storage.objects where bucket_id = ''design-print'' and name = $1)' into v using p_path;
  return v;
end $$;
revoke execute on function public.design_print_there(text), public.design_open_areas(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.design_print_there(text), public.design_open_areas(jsonb, uuid) to service_role;

-- p_agree: the team edited the design and the customer has to agree first — the files are kept, and the maker is given nothing yet
create or replace function public.design_approve(p_id uuid, p_version integer, p_files jsonb, p_agree boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.designs; dp public.design_products; a public.design_areas; f jsonb; open_ text[]; v_id text; v_dpi integer; w integer; h integer; v_first text;
begin
  if not public.design_can('review') then raise exception 'design review needed' using errcode = '42501'; end if;
  select * into d from public.designs where id = p_id for update;
  if not found or d.order_item_id is null then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if d.status not in ('pending_review', 'needs_changes') then return jsonb_build_object('ok', false, 'reason', 'status', 'status', d.status); end if;
  if p_version is null or p_version <> d.doc_version or coalesce(d.confirmed_version, -1) <> d.doc_version then
    return jsonb_build_object('ok', false, 'reason', 'version', 'version', d.doc_version);
  end if;
  if coalesce(p_agree, false) and d.wait is distinct from 'team' then return jsonb_build_object('ok', false, 'reason', 'status', 'status', d.status); end if;
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) not between 1 and 60 then return jsonb_build_object('ok', false, 'reason', 'file'); end if;
  select * into dp from public.design_products where id = d.design_product_id;
  v_dpi := case when coalesce(dp.dpi, 0) > 0 then dp.dpi else 300 end;
  open_ := public.design_open_areas(d.doc, d.area_id);
  if coalesce(cardinality(open_), 0) = 0 then return jsonb_build_object('ok', false, 'reason', 'file'); end if;
  for f in select e from jsonb_array_elements(p_files) e loop
    if coalesce(f ->> 'path', '') !~ ('^' || d.id::text || '/[A-Za-z0-9._-]{1,120}$') or coalesce(f ->> 'kind', '') not in ('pdf', 'png', 'svg', 'spec')
       or not public.design_print_there(f ->> 'path') then return jsonb_build_object('ok', false, 'reason', 'file'); end if;
    v_first := coalesce(v_first, f ->> 'path');
  end loop;
  foreach v_id in array open_ loop
    select e into f from jsonb_array_elements(p_files) e where e ->> 'area' = v_id limit 1;
    if not found then return jsonb_build_object('ok', false, 'reason', 'file', 'area', v_id); end if;
    continue when f ->> 'kind' = 'spec'; -- the embroidery sheet is words on a page, not the face's picture
    select * into a from public.design_areas where id::text = v_id and design_product_id = d.design_product_id;
    if not found then return jsonb_build_object('ok', false, 'reason', 'file', 'area', v_id); end if;
    w := round(a.w_mm / 25.4 * v_dpi); h := round(a.h_mm / 25.4 * v_dpi);
    if coalesce(f ->> 'w', '') !~ '^\d{1,6}$' or coalesce(f ->> 'h', '') !~ '^\d{1,6}$' or (f ->> 'w')::int <> w or (f ->> 'h')::int <> h then
      return jsonb_build_object('ok', false, 'reason', 'size', 'area', v_id, 'w', w, 'h', h);
    end if;
  end loop;
  update public.design_links set used_at = now() where design_id = d.id and kind in ('edit', 'approve') and used_at is null and expires_at > now();
  update public.designs x set print_path = v_first, print_files = p_files, print_version = d.doc_version, got_at = null, printed_at = null,
         locked_at = coalesce(x.locked_at, now()), updated_at = now(),
         status = case when p_agree then 'needs_changes' else 'approved' end, wait = case when p_agree then 'agree' end,
         approved_by = case when not p_agree then auth.uid() end, approved_at = case when not p_agree then now() end,
         approved_version = case when not p_agree then d.doc_version end
   where x.id = d.id;
  if not p_agree then insert into public.design_events (design_id, what, who) values (d.id, 'approved', auth.uid()); end if;
  return jsonb_build_object('ok', true, 'status', case when p_agree then 'needs_changes' else 'approved' end);
end $$;
revoke execute on function public.design_approve(uuid, integer, jsonb, boolean) from public, anon;
grant execute on function public.design_approve(uuid, integer, jsonb, boolean) to authenticated, service_role;

-- 0330's trigger, now that a design has a document: «اطلب تاني» and the same design in a second line take a whole copy — the drawing, its
-- place, the notes and the picture — or the reviewer would open an empty design. And the day it became an order is written.
create or replace function public.order_items_take_design() returns trigger
language plpgsql security definer set search_path = public as $$
declare d public.designs; v_id uuid;
begin
  if exists (select 1 from public.designs x where x.order_item_id = new.id) then return null; end if;
  select * into d from public.designs x where x.id = new.design_id for update;
  if not found then
    insert into public.woo_sync_log (kind, direction, entity, entity_id, action, result, detail)
    values ('sync', 'in', 'design', new.design_id::text, 'link', 'error', jsonb_build_object('reason', 'design_missing', 'order_id', new.order_id));
  elsif d.order_item_id is null then
    update public.designs set order_id = new.order_id, order_item_id = new.id, status = 'pending_review',
           locked_at = coalesce(locked_at, now()), updated_at = now() where id = d.id;
    v_id := d.id;
  else
    insert into public.designs (design_product_id, variation_id, lang, status, token_hash, order_id, order_item_id, copied_from, locked_at,
                                area_id, doc, doc_version, doc_at, confirmed_version, confirmed_at, notes, preview_path, price)
    values (d.design_product_id, d.variation_id, d.lang, 'pending_review',
            encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), -- نسخة مالهاش توكن عند حد
            new.order_id, new.id, coalesce(d.copied_from, d.id), now(),
            d.area_id, coalesce(case when d.wait in ('edit', 'team') then d.prev_doc end, d.doc), 1, d.doc_at, 1, d.confirmed_at, d.notes, d.preview_path, d.price)
    returning id into v_id;
  end if;
  if v_id is not null then insert into public.design_events (design_id, what) values (v_id, 'ordered'); end if;
  return null;
exception when others then
  begin
    insert into public.woo_sync_log (kind, direction, entity, entity_id, action, result, detail)
    values ('sync', 'in', 'design', new.design_id::text, 'link', 'error', jsonb_build_object('reason', sqlstate, 'order_id', new.order_id));
  exception when others then null; end;
  return null;
end $$;
revoke execute on function public.order_items_take_design() from public, anon, authenticated;
