-- 0347 — what may be deleted, and what never is.
--   · a design that became an order's line is never deleted (the maker's file and the customer's remake point at it) — «امسح كل حاجة»
--     (data_wipe) is the one exception: it takes the orders and their designs together.
--   · a design nobody ordered goes 30 days after its last change (PLAN §5). Not while another line of the same group is an order's, or
--     is still alive: the lines share the pictures of the design they were made from.
--   · a file goes when no row names it: a photo with no design_assets row and that is no design's preview, a print file no design holds.
-- SQL may not delete a Storage object: `notify` reads the plan, deletes through the Storage API, and calls the second function.
create or replace function public.designs_keep_order() returns trigger
language plpgsql set search_path = public as $$
declare v text;
begin
  if old.order_id is not null or old.order_item_id is not null then
    get diagnostics v = pg_context;
    if v not like '%function data_wipe(%' then raise exception 'design % is an order''s line: it is not deleted', old.no using errcode = 'check_violation'; end if;
  end if;
  return old;
end $$;
revoke execute on function public.designs_keep_order() from public, anon, authenticated;
drop trigger if exists designs_keep_order on public.designs;
create trigger designs_keep_order before delete on public.designs for each row execute function public.designs_keep_order();

create or replace function public.design_spent(p_id uuid, p_days integer) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.designs x where x.id = p_id
      and x.order_id is null and x.order_item_id is null and x.locked_at is null and x.status in ('draft', 'in_cart')
      and x.updated_at < now() - make_interval(days => greatest(1, coalesce(p_days, 30)))
      and not exists (select 1 from public.designs y where x.variant_group is not null and y.variant_group = x.variant_group and y.id <> x.id
                       and (y.order_id is not null or y.locked_at is not null or y.updated_at >= now() - make_interval(days => greatest(1, coalesce(p_days, 30)))))
      and not exists (select 1 from public.designs z where z.copied_from = x.id))
$$;
revoke execute on function public.design_spent(uuid, integer) from public, anon, authenticated;
grant execute on function public.design_spent(uuid, integer) to service_role;

create or replace function public.design_files_plan(p_limit int default 500)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_lim int := greatest(1, least(coalesce(p_limit, 500), 2000)); v_photos jsonb := '[]'; v_prints jsonb := '[]'; v_designs jsonb;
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
  end if;
  select coalesce(jsonb_agg(d.id), '[]'::jsonb) into v_designs from (select x.id from public.designs x
    where x.order_id is null and x.status in ('draft', 'in_cart') and x.updated_at < now() - interval '30 days' and public.design_spent(x.id, 30) order by x.updated_at limit v_lim) d;
  return jsonb_build_object('buckets', jsonb_build_object('designs', v_photos, 'design-print', v_prints), 'designs', v_designs);
end $$;
revoke execute on function public.design_files_plan(int) from public, anon, authenticated;
grant execute on function public.design_files_plan(int) to service_role;

-- the rows: each one is asked again here, so a design that was ordered in between stays. Its photos' files have no row after it, and go
-- with the next plan.
create or replace function public.design_files_done(p_designs uuid[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  delete from public.designs where id = any (coalesce(p_designs, '{}'::uuid[])) and public.design_spent(id, 30);
  get diagnostics c = row_count;
  return jsonb_build_object('designs', c);
end $$;
revoke execute on function public.design_files_done(uuid[]) from public, anon, authenticated;
grant execute on function public.design_files_done(uuid[]) to service_role;

create index if not exists designs_item_idx on public.designs (order_item_id) where order_item_id is not null;

-- «امسح كل حاجة»: the events go with the designs, and the orders' full numbers (0304) with the orders — a wipe stopped on them
do $$
declare d text := pg_get_functiondef('public.data_wipe_map()'::regprocedure);
begin
  if d not like '%design_events%' then d := replace(d, '(''orders'', ''design_links'')', '(''orders'', ''design_links''), (''orders'', ''design_events'')'); end if;
  if d not like '%order_phones%' then d := replace(d, '(''orders'', ''design_links'')', '(''orders'', ''order_phones''), (''orders'', ''design_links'')'); end if;
  if d not like '%design_events%' or d not like '%order_phones%' then raise exception '0347: data_wipe_map has no design_links to sit next to'; end if;
  execute d;
end $$;
