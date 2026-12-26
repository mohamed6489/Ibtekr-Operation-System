-- 0307 — a maker's sub-categories (Instinct's picker, fixed — 2026-12-26-instinct-items.md item 5). Safwat 26 Dec: «ما تستبعدش حاجة
-- بس صلحهم». His file added vendors.sub_categories with «no RPC — plain update»; on this table a member's update is column-granted and
-- guarded (0014), so that would have failed or skipped the rule. Here it goes the way of main_categories (0080):
--
-- * vendors.sub_categories int[] — ids of woo_categories rows WITH a parent (the site's sub-categories, any depth), kept in the system
--   only (never sent to the site — push_vendor's fields are unchanged). Members read it.
-- * The only write is vendor_sub_categories_set(p_vendor, p_ids) — the admin or vendors.edit = F (the main categories' rule): a newly
--   picked id must be a sub-category on the site (22023 invalid: sub_categories), 100 at most, a repeat kept once; an id already on the
--   row stays even if the category later leaves the site. The live signal (0104 «vendors») goes with the row's update. Idempotent.

alter table public.vendors add column if not exists sub_categories int[] not null default '{}';

do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.vendors'::regclass and conname = 'vendors_sub_categories_check') then
    alter table public.vendors add constraint vendors_sub_categories_check
      check (cardinality(sub_categories) <= 100 and array_position(sub_categories, null) is null);
  end if;
end $$;

grant select (sub_categories) on public.vendors to authenticated;

create or replace function public.vendor_sub_categories_set(p_vendor uuid, p_ids int[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cur int[];
  ids int[];
  bad int;
begin
  if not (public.is_admin() or public.has_perm('vendors.edit') = 'F') then
    raise exception 'vendors.edit = F is required to change a maker''s sub-categories' using errcode = '42501';
  end if;
  select sub_categories into cur from public.vendors where id = p_vendor and archived_at is null for update;
  if not found then
    raise exception 'maker not found' using errcode = 'P0002';
  end if;
  ids := array(select x from unnest(coalesce(p_ids, '{}'::int[])) with ordinality as t (x, n) where x is not null group by x order by min(n));
  if cardinality(ids) > 100 then
    raise exception 'invalid: sub_categories' using errcode = '22023';
  end if;
  select x into bad
    from unnest(ids) as x
   where not (x = any (cur))
     and not exists (select 1 from public.woo_categories c where c.id = x and coalesce(c.parent_id, 0) <> 0)
   limit 1;
  if bad is not null then
    raise exception 'invalid: sub_categories' using errcode = '22023';
  end if;
  update public.vendors set sub_categories = ids where id = p_vendor;
  return jsonb_build_object('sub_categories', to_jsonb(ids));
end
$$;

revoke execute on function public.vendor_sub_categories_set(uuid, int[]) from public, anon;
grant execute on function public.vendor_sub_categories_set(uuid, int[]) to authenticated, service_role;
