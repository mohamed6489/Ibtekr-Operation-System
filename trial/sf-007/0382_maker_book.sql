-- a trial of SF-007 (0382), to try the acceptance test on: not delivered
create table if not exists public.site_rates (since date primary key, rate numeric(5,2) check (rate between 0 and 65), flat numeric(12,2) check (flat >= 0), set_by uuid references public.profiles (id) on delete set null, created_at timestamptz not null default now(), check (rate is not null or flat is not null));
create table if not exists public.mk_orders (order_id bigint primary key check (order_id > 0), main_id bigint not null check (main_id > 0), vendor_id uuid not null references public.vendors (id) on delete restrict, day date not null, due_day date not null, counts boolean not null, status text not null default 'new', status_day date, created_at timestamptz not null default now(), check (due_day >= day));
create table if not exists public.mk_shares (order_id bigint not null references public.mk_orders (order_id) on delete cascade, part text not null check (part ~ '^([0-9]{1,15}|shipping|fee)$'), total numeric(12,2) not null, ibtekr numeric(12,2) not null, maker numeric(12,2) not null, rate numeric(6,3), flat numeric(12,2), rate_from text check (rate_from in ('product', 'vendor', 'global')), category_id bigint, created_at timestamptz not null default now(), primary key (order_id, part), check (ibtekr + maker = total), check ((part in ('shipping', 'fee')) = (rate_from is null)));
create table if not exists public.mk_refunds (refund_id bigint not null check (refund_id > 0), order_id bigint not null, part text not null, day date not null, amount numeric(12,2) not null check (amount > 0), ibtekr numeric(12,2) not null, maker numeric(12,2) not null, created_at timestamptz not null default now(), primary key (refund_id, part), foreign key (order_id, part) references public.mk_shares (order_id, part) on delete cascade, check (ibtekr + maker = amount));
create table if not exists public.mk_withdraws (id bigint generated always as identity primary key, vendor_id uuid not null references public.vendors (id) on delete restrict, amount numeric(12,2) not null check (amount > 0), status text not null default 'waiting' check (status in ('waiting', 'approved', 'refused')), asked_day date not null, decided_day date, created_at timestamptz not null default now(), check ((status = 'waiting') = (decided_day is null)));
create unique index if not exists mk_withdraws_waiting_idx on public.mk_withdraws (vendor_id) where status = 'waiting';
create table if not exists public.mk_moves (id bigint generated always as identity primary key, vendor_id uuid not null references public.vendors (id) on delete restrict, kind text not null check (kind in ('share', 'refund', 'withdraw', 'opening')), ref text not null, order_id bigint, amount numeric(12,2) not null check (amount <> 0), day date not null, due_day date not null, why text not null, created_at timestamptz not null default now());
create index if not exists mk_moves_vendor_idx on public.mk_moves (vendor_id, due_day); create index if not exists mk_moves_ref_idx on public.mk_moves (ref);
create unique index if not exists mk_moves_once_idx on public.mk_moves (vendor_id, ref) where kind in ('withdraw', 'opening');

do $$ declare t text; begin
  foreach t in array array['site_rates', 'mk_orders', 'mk_shares', 'mk_refunds', 'mk_withdraws', 'mk_moves'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated, service_role', t); execute format('grant select on public.%I to authenticated, service_role', t); execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_perm(''accounts.view'')) <> ''N''%s)', t || '_select', t, case when t in ('site_rates', 'mk_shares', 'mk_refunds') then ' and (select public.has_perm(''sensitive.commission'')) = ''F''' else '' end);
  end loop; grant insert on public.site_rates to service_role; end $$;

create or replace function public.mk_rules() returns jsonb language sql stable set search_path = public as $$
  select case when d->>'wait_days' ~ '^[0-9]{1,3}$' and d->>'least' ~ '^[0-9]{1,7}$' and jsonb_typeof(d->'due') = 'array' and jsonb_array_length(d->'due') > 0 and jsonb_typeof(d->'cod_excluded') = 'boolean' then d end from (select data as d from settings where section = 'maker_book') s $$;
create or replace function public.mk_settle(p_order bigint, p_day date) returns int language plpgsql set search_path = public as $$
declare o mk_orders; due text[]; n int;
begin
  select * into o from mk_orders where order_id = p_order for update; select array_agg(x) into due from jsonb_array_elements_text(mk_rules()->'due') x; if due is null then raise exception 'maker_book: settings' using errcode = '22023'; end if;
  insert into mk_moves (vendor_id, kind, ref, order_id, amount, day, due_day, why)
  select o.vendor_id, x.kind, x.ref, o.order_id, x.want - x.have, p_day, x.due_day, o.status from (
    select q.*, coalesce((select sum(m.amount) from mk_moves m where m.ref = q.ref and m.vendor_id = o.vendor_id), 0) as have from (
      select 'share' as kind, 'share:' || o.order_id || ':' || s.part as ref, case when o.counts and o.status = any (due) then s.maker else 0 end as want, o.due_day from mk_shares s where s.order_id = o.order_id
      union all select 'refund', 'refund:' || r.refund_id || ':' || r.part, case when o.counts and o.status not in ('refunded', 'cancelled', 'failed') then -r.maker else 0 end, r.day from mk_refunds r where r.order_id = o.order_id) q) x where x.want <> x.have;
  get diagnostics n = row_count; return n;
end $$;
create or replace function public.mk_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare s jsonb := mk_rules(); o jsonb; x jsonb; v uuid; id bigint; w int := 0; k int := 0; n int; held mk_orders; d date := (p->>'day')::date;
begin
  if s is null then return jsonb_build_object('error', 'settings'); end if;
  for o in select e from jsonb_array_elements(p->'orders') e loop id := (o->>'id')::bigint; v := (o->>'vendor')::uuid;
    insert into mk_orders (order_id, main_id, vendor_id, day, due_day, counts) values (id, (p->>'main')::bigint, v, d, d + (s->>'wait_days')::int, not ((p->>'cash')::boolean and (s->>'cod_excluded')::boolean)) on conflict (order_id) do nothing;
    select * into held from mk_orders where order_id = id for update; if held.vendor_id <> v then raise exception 'maker_book: another maker''s order' using errcode = '22023'; end if;
    for x in select e from jsonb_array_elements(o->'parts') e loop
      insert into mk_shares (order_id, part, total, ibtekr, maker, rate, flat, rate_from, category_id) values (id, x->>'part', (x->>'total')::numeric, (x->>'ibtekr')::numeric, (x->>'maker')::numeric, nullif(x->>'rate', '')::numeric, nullif(x->>'flat', '')::numeric, x->>'from', (x->>'category')::bigint) on conflict (order_id, part) do nothing;
      get diagnostics n = row_count; w := w + n; k := k + 1 - n;
    end loop;
    if held.status <> 'new' then perform mk_settle(id, coalesce(held.status_day, d)); end if;
  end loop;
  return jsonb_build_object('written', w, 'kept', k);
end $$;
create or replace function public.mk_status(p_order bigint, p_status text, p_day date) returns int language plpgsql security definer set search_path = public as $$
declare v text := lower(regexp_replace(btrim(coalesce(p_status, '')), '^wc-', ''));
begin
  if v = '' or p_day is null then raise exception 'maker_book: a status and its day' using errcode = '22023'; end if;
  update mk_orders set status = v, status_day = p_day where order_id = p_order; if not found then return null; end if;
  return mk_settle(p_order, p_day);
end $$;
create or replace function public.mk_refund(p_order bigint, p_refund bigint, p_day date, p_lines jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; s mk_shares; a numeric; i numeric; w int := 0; k int := 0; n int;
begin
  perform 1 from mk_orders where order_id = p_order for update; if not found then return null; end if;
  for x in select e from jsonb_array_elements(p_lines) e where (e->>'amount')::numeric <> 0 loop a := (x->>'amount')::numeric;
    select * into s from mk_shares where order_id = p_order and part = x->>'part'; if s.order_id is null then raise exception 'maker_book: a refund of a line that is not in the order' using errcode = '22023'; end if;
    if exists (select 1 from mk_refunds where refund_id = p_refund and part = s.part) then k := k + 1; continue; end if;
    if a < 0 or a + coalesce((select sum(r.amount) from mk_refunds r where r.order_id = p_order and r.part = s.part), 0) > s.total then raise exception 'maker_book: more than the line' using errcode = '22023'; end if;
    i := round(s.ibtekr * a / s.total); insert into mk_refunds (refund_id, order_id, part, day, amount, ibtekr, maker) values (p_refund, p_order, s.part, p_day, a, i, a - i); w := w + 1;
  end loop;
  if w > 0 then perform mk_settle(p_order, p_day); end if; return jsonb_build_object('written', w, 'kept', k);
end $$;
create or replace function public.mk_balance(p_vendor uuid, p_day date) returns numeric language sql stable security definer set search_path = public as $$ select coalesce(sum(amount), 0) from mk_moves where vendor_id = p_vendor and day <= p_day and due_day <= p_day $$;
create or replace function public.mk_withdraw_ask(p_vendor uuid, p_amount numeric, p_day date) returns jsonb language plpgsql security definer set search_path = public as $$
declare s jsonb := mk_rules(); n bigint;
begin
  if s is null then return jsonb_build_object('answer', 'settings'); end if; perform 1 from vendors where id = p_vendor for update;
  if exists (select 1 from mk_withdraws where vendor_id = p_vendor and status = 'waiting') then return jsonb_build_object('answer', 'already'); end if;
  if p_amount is null or p_amount <= 0 or p_amount < (s->>'least')::numeric then return jsonb_build_object('answer', 'least'); end if;
  if p_amount > mk_balance(p_vendor, p_day) then return jsonb_build_object('answer', 'balance'); end if;
  insert into mk_withdraws (vendor_id, amount, asked_day) values (p_vendor, p_amount, p_day) returning id into n; return jsonb_build_object('answer', 'waiting', 'id', n);
end $$;
create or replace function public.mk_withdraw_decide(p_id bigint, p_ok boolean, p_day date) returns text language plpgsql security definer set search_path = public as $$
declare w mk_withdraws;
begin
  select * into w from mk_withdraws where id = p_id; if w.id is null then return null; end if; perform 1 from vendors where id = w.vendor_id for update;
  select * into w from mk_withdraws where id = p_id for update; if w.status <> 'waiting' then return 'decided'; end if;
  if p_ok and w.amount > mk_balance(w.vendor_id, p_day) then return 'balance'; end if;
  update mk_withdraws set status = case when p_ok then 'approved' else 'refused' end, decided_day = p_day where id = p_id;
  if p_ok then insert into mk_moves (vendor_id, kind, ref, amount, day, due_day, why) values (w.vendor_id, 'withdraw', 'withdraw:' || w.id, -w.amount, p_day, p_day, 'approved'); end if;
  return case when p_ok then 'approved' else 'refused' end;
end $$;
create or replace function public.mk_opening(p_vendor uuid, p_amount numeric, p_day date) returns text language plpgsql security definer set search_path = public as $$
declare n int; begin insert into mk_moves (vendor_id, kind, ref, amount, day, due_day, why) values (p_vendor, 'opening', 'opening', p_amount, p_day, p_day, 'dokan') on conflict (vendor_id, ref) where kind in ('withdraw', 'opening') do nothing; get diagnostics n = row_count; return case when n = 1 then 'written' else 'already' end; end $$;
revoke execute on function public.mk_rules(), public.mk_settle(bigint, date), public.mk_order(jsonb), public.mk_status(bigint, text, date), public.mk_refund(bigint, bigint, date, jsonb), public.mk_balance(uuid, date), public.mk_withdraw_ask(uuid, numeric, date), public.mk_withdraw_decide(bigint, boolean, date), public.mk_opening(uuid, numeric, date) from public, anon, authenticated, service_role;
grant execute on function public.mk_order(jsonb), public.mk_status(bigint, text, date), public.mk_refund(bigint, bigint, date, jsonb), public.mk_balance(uuid, date), public.mk_withdraw_ask(uuid, numeric, date), public.mk_withdraw_decide(bigint, boolean, date), public.mk_opening(uuid, numeric, date) to service_role;
do $wipe$ declare d text; begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d; if d like '%mk_moves%' then return; end if;
  d := replace(d, ') v(section, tbl)', $$, ('accounts', 'mk_moves'), ('accounts', 'mk_withdraws'), ('accounts', 'mk_refunds'), ('accounts', 'mk_shares'), ('accounts', 'mk_orders')$$ || ') v(section, tbl)'); execute d; end $wipe$;
