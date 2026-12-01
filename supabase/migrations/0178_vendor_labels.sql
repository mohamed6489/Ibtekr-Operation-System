-- 0178 — «حالة المتابعة» on a maker (Safwat 29 Nov — docs/superpowers/plans/2026-11-29-maker-labels.md): a label the team puts on a
-- maker by hand — «عنده تأخير» · «عربون» · «منتج مفقود» · «استبدال» · «إصدار بوليصة» · «منتجات جديدة» · «تغيير سعر» and any the team
-- adds — one at a time, with an optional note. «تبقي زى label بس»: it never touches vendors.status, Dokan or the orders (no sync
-- field, no push).
--   * vendor_labels (id · name · sort): the seven seeded with fixed keys; read by vendors.view ≠ N; no member writes (RPCs only);
--   * vendors.label (→ vendor_labels, cleared when its label goes) · label_note (≤ 300) · label_at · label_by — members read them,
--     never write them (vendors_guard_update refuses any column it does not list);
--   * vendor_label_set(vendor, label, note) — the admin or vendors.edit ≠ N; an archived maker is refused (vendors_archived_guard);
--     logs vendor.label with the label's key only (never the note) — the alerts' engine reads it (notify «makers.label»);
--   * vendor_label_add(name) — the admin or vendors.edit = F (Safwat: «اللي معاه تعديل المبتكرين»); vendor_label_rename /
--     vendor_label_delete — the admin (the settings page); a delete takes the label off its makers first and says how many;
--   * vendor_labels joins the «vendors» live group (0104);
--   * a member's own activity row named vendor.label… is refused (the engine trusts those rows — the functions write them).
-- Every DELETE / UPDATE has its WHERE (0137). Re-runnable.

create table if not exists public.vendor_labels (
  id text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 2 and 30 and name !~ '[<>]'),
  sort int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists vendor_labels_name_key on public.vendor_labels (lower(btrim(name)));
alter table public.vendor_labels enable row level security;
drop policy if exists vendor_labels_select on public.vendor_labels;
create policy vendor_labels_select on public.vendor_labels for select to authenticated using (public.has_perm('vendors.view') <> 'N');
revoke all on public.vendor_labels from public, anon, authenticated;
grant select on public.vendor_labels to authenticated;
grant select, insert, update, delete on public.vendor_labels to service_role;

insert into public.vendor_labels (id, name, sort) values
  ('late', 'عنده تأخير', 1), ('deposit', 'عربون', 2), ('lost', 'منتج مفقود', 3), ('exchange', 'استبدال', 4),
  ('waybill', 'إصدار بوليصة', 5), ('new_products', 'منتجات جديدة', 6), ('price', 'تغيير سعر', 7)
on conflict (id) do nothing;

alter table public.vendors add column if not exists label text references public.vendor_labels (id) on delete set null;
alter table public.vendors add column if not exists label_note text check (label_note is null or char_length(label_note) <= 300);
alter table public.vendors add column if not exists label_at timestamptz;
alter table public.vendors add column if not exists label_by uuid references public.profiles (id) on delete set null;
grant select (label, label_note, label_at, label_by) on public.vendors to authenticated;
grant select, update (label, label_note, label_at, label_by) on public.vendors to service_role;

-- a label on a maker (or none): the admin or vendors.edit ≠ N
create or replace function public.vendor_label_set(p_vendor uuid, p_label text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
  v_note text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), '');
begin
  if not (public.is_admin() or public.has_perm('vendors.edit') <> 'N') then
    raise exception 'vendors.edit is required to set a maker''s follow-up label' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vendors where id = p_vendor) then
    raise exception 'maker not found' using errcode = 'P0002';
  end if;
  if v_label is not null and not exists (select 1 from public.vendor_labels where id = v_label) then
    raise exception 'invalid: label' using errcode = '22023';
  end if;
  if v_label is null then v_note := null; end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then
    raise exception 'invalid: note' using errcode = '22023';
  end if;
  update public.vendors
     set label = v_label, label_note = v_note, label_at = case when v_label is null then null else now() end, label_by = case when v_label is null then null else auth.uid() end
   where id = p_vendor;
  -- the key only (the engine's «makers.label» reads it); the note never leaves the row
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'vendor.label', 'vendor', p_vendor::text, to_jsonb(coalesce(v_label, '')));
  return jsonb_build_object('label', v_label, 'note', v_note);
end $$;
revoke execute on function public.vendor_label_set(uuid, text, text) from public, anon;
grant execute on function public.vendor_label_set(uuid, text, text) to authenticated, service_role;

-- a new label: the admin or vendors.edit = F; its key is made here
create or replace function public.vendor_label_add(p_name text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_id text;
begin
  if not (public.is_admin() or public.has_perm('vendors.edit') = 'F') then
    raise exception 'vendors.edit = F is required to add a follow-up label' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 30 or v_name ~ '[<>]' then
    raise exception 'invalid: name' using errcode = '22023';
  end if;
  if exists (select 1 from public.vendor_labels where lower(btrim(name)) = lower(v_name)) then
    raise exception 'label exists' using errcode = '23505';
  end if;
  if (select count(*) from public.vendor_labels) >= 40 then
    raise exception 'invalid: too many' using errcode = '22023';
  end if;
  v_id := 'l_' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
  insert into public.vendor_labels (id, name, sort, created_by)
    values (v_id, v_name, coalesce((select max(sort) from public.vendor_labels), 0) + 1, auth.uid());
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'vendor.label.add', 'vendor_label', v_id, to_jsonb(v_name));
  return jsonb_build_object('id', v_id, 'name', v_name);
end $$;
revoke execute on function public.vendor_label_add(text) from public, anon;
grant execute on function public.vendor_label_add(text) to authenticated, service_role;

-- the settings page (the admin): a new name for a label (the key and the makers on it stay)
create or replace function public.vendor_label_rename(p_id text, p_name text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not public.is_admin() then
    raise exception 'the admin renames a follow-up label' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 30 or v_name ~ '[<>]' then
    raise exception 'invalid: name' using errcode = '22023';
  end if;
  if not exists (select 1 from public.vendor_labels where id = p_id) then
    raise exception 'label not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.vendor_labels where lower(btrim(name)) = lower(v_name) and id <> p_id) then
    raise exception 'label exists' using errcode = '23505';
  end if;
  update public.vendor_labels set name = v_name where id = p_id;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'vendor.label.rename', 'vendor_label', p_id, to_jsonb(v_name));
  return jsonb_build_object('id', p_id, 'name', v_name);
end $$;
revoke execute on function public.vendor_label_rename(text, text) from public, anon;
grant execute on function public.vendor_label_rename(text, text) to authenticated, service_role;

-- the settings page (the admin): a label goes — off its makers first (they become «من غير حالة»), then the row; the count back
create or replace function public.vendor_label_delete(p_id text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n int := 0;
begin
  if not public.is_admin() then
    raise exception 'the admin deletes a follow-up label' using errcode = '42501';
  end if;
  if not exists (select 1 from public.vendor_labels where id = p_id) then
    raise exception 'label not found' using errcode = 'P0002';
  end if;
  update public.vendors set label = null, label_note = null, label_at = null, label_by = null where label = p_id;
  get diagnostics n = row_count;
  delete from public.vendor_labels where id = p_id;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'vendor.label.delete', 'vendor_label', p_id, to_jsonb(n));
  return jsonb_build_object('id', p_id, 'makers', n);
end $$;
revoke execute on function public.vendor_label_delete(text) from public, anon;
grant execute on function public.vendor_label_delete(text) to authenticated, service_role;

-- the alerts' engine («makers.label») reads the vendor.label rows: only the four functions above write them (security definer — the
-- owner's insert is not under RLS); a member's own row (log_activity is security invoker) is refused, as 0014 did for vendor.sync —
-- so nobody can raise a «حالة المتابعة» alert for a label he never set (security review of this PR)
alter policy activity_log_insert on public.activity_log
  with check (exists (select 1 from public.profiles p
                      where p.id = (select auth.uid()) and p.status = 'active')
              and action not like 'vendor.sync%'
              and action not like 'vendor.label%');

-- the live line (0104): the labels change with the makers' group
do $$
begin
  if to_regprocedure('public.live_changed()') is null then return; end if;
  drop trigger if exists vendor_labels_live on public.vendor_labels;
  create trigger vendor_labels_live after insert or update or delete on public.vendor_labels
    for each statement execute function public.live_changed('vendors');
end $$;
