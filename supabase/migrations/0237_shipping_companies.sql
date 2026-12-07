-- 0237 — shipping companies (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 2, decision 9).
-- A tab «شركات الشحن» in «الإعدادات › الربط بالمنصات» (Safwat: «جوه الربط بالمنصات»): a card a company — its name, its logo,
-- API or by hand, its tracking link, the account its money lands in, and on / off. The old free list «شركات الشحن» in
-- «القوائم والحالات» (settings.lists.shipping) stays as it is on its own (Safwat: «تفضل زي ما هي لوحدها»).
--   * shipping_companies — one row a company. Bosta (`bosta`) is built in: the system reads its states with our key (task 1), so its
--     kind stays «api» and it is never deleted. A company the admin adds is by hand («manual») — an API link for a new company is
--     code, never a switch.
--   * Members who see orders or accounts read the rows (the tracking tab, the money popup); the writes are the admin's, by RPC only.
--   * order_tracking.company points at a row (a company that has shipments is never deleted — it is switched off).

create table if not exists public.shipping_companies (
  id text primary key check (id ~ '^[a-z0-9_-]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 2 and 40 and name !~ '[<>]'),
  kind text not null default 'manual' check (kind in ('api', 'manual')),
  logo text check (logo is null or (char_length(logo) <= 40000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')),
  track_url text check (track_url is null or (char_length(track_url) <= 300 and track_url ~ '^https://[^\s<>"'']+$')),
  account text not null default 'حساب البنك' check (account in ('حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن')),
  active boolean not null default true,
  builtin boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create unique index if not exists shipping_companies_name_key on public.shipping_companies (lower(btrim(name)));

insert into public.shipping_companies (id, name, kind, track_url, account, builtin, sort)
values ('bosta', 'بوسطة', 'api', 'https://bosta.co/tracking-shipments?shipment-number={tracking}', 'حساب بوسطة', true, 0)
on conflict (id) do nothing;

alter table public.shipping_companies enable row level security;
drop policy if exists shipping_companies_select on public.shipping_companies;
create policy shipping_companies_select on public.shipping_companies for select to authenticated
  using (public.has_perm('orders.view') <> 'N' or public.has_perm('accounts.view') <> 'N' or public.is_admin());
grant select on public.shipping_companies to authenticated;
grant all on public.shipping_companies to service_role;

-- a shipment names its company (a row that has shipments is switched off, never deleted)
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'order_tracking_company_fkey') then
    alter table public.order_tracking add constraint order_tracking_company_fkey foreign key (company) references public.shipping_companies (id) on update cascade on delete restrict;
  end if;
end $$;

-- the admin adds or edits a company. p: { id?, name, logo?, track_url?, account, active } — a new one is «manual» and its id is
-- made from the time (a name can change, the id never does); Bosta keeps its kind and stays built in
create or replace function public.shipping_company_save(p jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_id text := nullif(btrim(coalesce(p->>'id', '')), ''); v_old public.shipping_companies%rowtype;
  v_name text := regexp_replace(btrim(coalesce(p->>'name', '')), '\s+', ' ', 'g');
  v_logo text := nullif(p->>'logo', ''); v_url text := nullif(btrim(coalesce(p->>'track_url', '')), '');
  v_acc text := coalesce(nullif(p->>'account', ''), 'حساب البنك'); v_on boolean := coalesce((p->>'active')::boolean, true);
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 40 or v_name ~ '[<>]' then raise exception 'invalid: name' using errcode = '22023'; end if;
  if v_url is not null and (char_length(v_url) > 300 or v_url !~ '^https://[^\s<>"'']+$') then raise exception 'invalid: track_url' using errcode = '22023'; end if;
  if v_acc not in ('حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن') then raise exception 'invalid: account' using errcode = '22023'; end if;
  if v_logo is not null and (char_length(v_logo) > 40000 or v_logo !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$') then raise exception 'invalid: logo' using errcode = '22023'; end if;
  if exists (select 1 from public.shipping_companies where lower(btrim(name)) = lower(v_name) and id is distinct from v_id) then raise exception 'invalid: name taken' using errcode = '23505'; end if;
  if v_id is null then
    v_id := 'c' || to_char(clock_timestamp(), 'YYMMDDHH24MISSMS');
    insert into public.shipping_companies (id, name, kind, logo, track_url, account, active, sort, updated_by)
    values (v_id, v_name, 'manual', v_logo, v_url, v_acc, v_on, coalesce((select max(sort) + 1 from public.shipping_companies), 0), auth.uid());
    perform public.log_activity('settings.ship.add', 'shipping_company', v_id, null, null);
  else
    select * into v_old from public.shipping_companies where id = v_id for update;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    update public.shipping_companies set name = v_name, logo = v_logo, track_url = v_url, account = v_acc, active = v_on, updated_at = now(), updated_by = auth.uid() where id = v_id;
    perform public.log_activity('settings.ship.edit', 'shipping_company', v_id, to_jsonb(v_old.active), to_jsonb(v_on));
  end if;
  return v_id;
end $$;

-- the admin deletes a company he added that never shipped (Bosta and a company with shipments are switched off instead)
create or replace function public.shipping_company_delete(p_id text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_old public.shipping_companies%rowtype;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_old from public.shipping_companies where id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if v_old.builtin then raise exception 'invalid: builtin' using errcode = '22023'; end if;
  if exists (select 1 from public.order_tracking where company = p_id) then raise exception 'in_use' using errcode = '23503'; end if;
  delete from public.shipping_companies where id = p_id;
  perform public.log_activity('settings.ship.delete', 'shipping_company', p_id, null, null);
end $$;

-- the order the admin dragged
create or replace function public.shipping_company_order(p_ids text[]) returns void
language plpgsql volatile security definer set search_path = public as $$
declare i int;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_ids is null or array_length(p_ids, 1) is null or array_length(p_ids, 1) > 100 then raise exception 'invalid: ids' using errcode = '22023'; end if;
  for i in 1 .. array_length(p_ids, 1) loop
    update public.shipping_companies set sort = i - 1, updated_at = now() where id = p_ids[i];
  end loop;
  perform public.log_activity('settings.ship.reorder', 'shipping_company', null, null, to_jsonb(array_length(p_ids, 1)));
end $$;

revoke execute on function public.shipping_company_save(jsonb) from public, anon;
revoke execute on function public.shipping_company_delete(text) from public, anon;
revoke execute on function public.shipping_company_order(text[]) from public, anon;
grant execute on function public.shipping_company_save(jsonb) to authenticated, service_role;
grant execute on function public.shipping_company_delete(text) to authenticated, service_role;
grant execute on function public.shipping_company_order(text[]) to authenticated, service_role;

-- live (0104): a change reaches every open page on the «settings» signal
do $$ begin
  if to_regprocedure('public.live_changed()') is null then return; end if;
  drop trigger if exists shipping_companies_live on public.shipping_companies;
  create trigger shipping_companies_live after insert or update or delete on public.shipping_companies for each statement execute function public.live_changed('settings');
end $$;
