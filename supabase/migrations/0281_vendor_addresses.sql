-- 0281 — «عناوين المبتكر» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-maker-addresses.md): a maker has more than one pickup
-- address; each is kept here and may be registered on Bosta as a pickup location (bosta_id). Dokan keeps one address (vendors.address_parts)
-- — the row with is_store mirrors it. The address is the maker's business address (not a customer's), read by vendors.view.
--
-- Writes: a member (admin or vendors.edit F / P — the contact rule of 0014) adds, edits and deletes a row that is NOT on Bosta; a row on
-- Bosta changes only through woo-sync (vendor_address_update / vendor_address_delete) so Bosta and here never drift. bosta_id / bosta_at
-- are the server's alone (column grants + the guard).

create table if not exists public.vendor_addresses (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60 and name !~ '[<>]'),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 40 and first_name !~ '[<>]'),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 40 and last_name !~ '[<>]'),
  phone text not null check (phone ~ '^01[0125][0-9]{8}$'),
  state text not null check (state ~ '^[A-Za-z0-9_-]{1,20}$'),            -- Bosta's city code (zonesOf → code)
  state_name text check (state_name is null or (char_length(state_name) <= 60 and state_name !~ '[<>]')),
  district text not null check (district ~ '^[A-Za-z0-9_-]{1,40}$'),      -- Bosta's district id
  district_name text check (district_name is null or (char_length(district_name) <= 80 and district_name !~ '[<>]')),
  first_line text not null check (char_length(btrim(first_line)) between 6 and 200 and first_line !~ '[<>]'),
  second_line text check (second_line is null or (char_length(second_line) <= 200 and second_line !~ '[<>]')),  -- «علامة مميزة»
  building text check (building is null or (char_length(building) <= 20 and building !~ '[<>]')),
  floor text check (floor is null or (char_length(floor) <= 20 and floor !~ '[<>]')),
  apartment text check (apartment is null or (char_length(apartment) <= 20 and apartment !~ '[<>]')),
  is_store boolean not null default false,
  bosta_id text unique check (bosta_id is null or bosta_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  bosta_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
create index if not exists vendor_addresses_vendor on public.vendor_addresses (vendor_id);
create unique index if not exists vendor_addresses_one_store on public.vendor_addresses (vendor_id) where is_store;

alter table public.vendor_addresses enable row level security;
drop policy if exists vendor_addresses_select on public.vendor_addresses;
create policy vendor_addresses_select on public.vendor_addresses for select to authenticated
  using ((select public.has_perm('vendors.view')) <> 'N');
drop policy if exists vendor_addresses_insert on public.vendor_addresses;
create policy vendor_addresses_insert on public.vendor_addresses for insert to authenticated
  with check (((select public.is_admin()) or (select public.has_perm('vendors.edit')) in ('F', 'P')) and bosta_id is null);
drop policy if exists vendor_addresses_update on public.vendor_addresses;
create policy vendor_addresses_update on public.vendor_addresses for update to authenticated
  using ((select public.is_admin()) or (select public.has_perm('vendors.edit')) in ('F', 'P'))
  with check ((select public.is_admin()) or (select public.has_perm('vendors.edit')) in ('F', 'P'));
drop policy if exists vendor_addresses_delete on public.vendor_addresses;
create policy vendor_addresses_delete on public.vendor_addresses for delete to authenticated
  using (((select public.is_admin()) or (select public.has_perm('vendors.edit')) in ('F', 'P')) and bosta_id is null);

revoke all on public.vendor_addresses from anon, authenticated;
grant select, delete on public.vendor_addresses to authenticated;
grant insert (id, vendor_id, name, first_name, last_name, phone, state, state_name, district, district_name, first_line, second_line, building, floor, apartment, is_store)
  on public.vendor_addresses to authenticated;
grant update (name, first_name, last_name, phone, state, state_name, district, district_name, first_line, second_line, building, floor, apartment, is_store, updated_at)
  on public.vendor_addresses to authenticated;
grant select, insert, update, delete on public.vendor_addresses to service_role;

-- a member never edits a row that is on Bosta (woo-sync does it, Bosta first), never moves a row to another maker, never stamps the dates
create or replace function public.vendor_addresses_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  -- the caller's own role: the server (service_role) and the migrations (no JWT) pass
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then new.updated_at := now(); return new; end if;
  if old.bosta_id is not null then raise exception 'invalid: on_bosta' using errcode = '42501'; end if;
  if new.vendor_id <> old.vendor_id or new.bosta_id is distinct from old.bosta_id or new.created_by is distinct from old.created_by then
    raise exception 'invalid: fixed' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.vendor_addresses_guard() from public, anon, authenticated;
drop trigger if exists vendor_addresses_guard on public.vendor_addresses;
create trigger vendor_addresses_guard before update on public.vendor_addresses for each row execute function public.vendor_addresses_guard();

-- the live «vendors» signal (0104) — another member's page reads the addresses again
drop trigger if exists vendor_addresses_live on public.vendor_addresses;
create trigger vendor_addresses_live after insert or update or delete on public.vendor_addresses
  for each statement execute function public.live_changed('vendors');
