-- 0917 (P8): the design's own files go the way every other file goes — through `notify`, because SQL cannot delete a Storage object.
--
-- The plan's row (§9): «Storage: buckets مقفولة. Supabase مابيسمحش بمسح ملف من SQL، فـ pg_cron بيشغّل notify وهو اللي بيمسح. صور
-- العملاء وملفات الطباعة مقفولين، والمسح بنفس الطريقة.» So this migration only decides what is spent; `notify` deletes the files through
-- the Storage API (like 0132 and 0234) and then calls the second function, which re-checks every row before it goes.
--
-- What is spent:
--   · a customer's photo in the `designs` bucket that its own design no longer names in its document, once it is 30 days old — the photo
--     a customer removed, or one from a design that was thrown away before it ever became an order;
--   · a print file in `design-print` whose design row is gone (a design that became an order is never deleted — 0916 — so this is a file
--     left behind by a design that never did);
--   · a design that never left the cart: `draft` / `in_cart`, no order and no line, untouched for 90 days. The trigger of 0916 refuses
--     the delete of anything that did reach an order, so this cannot reach one.
create or replace function public.design_files_plan(p_limit int default 500)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_lim int := greatest(1, least(coalesce(p_limit, 500), 2000));
        v_photos jsonb; v_prints jsonb; v_designs jsonb;
begin
  select coalesce(jsonb_agg(o.name), '[]'::jsonb) into v_photos
    from (select o.name from storage.objects o
           where o.bucket_id = 'designs'
             and o.created_at < now() - interval '30 days'
             and not exists (select 1 from public.designs d
                              where position(o.name in coalesce(d.doc::text, '')) > 0)
           order by o.created_at limit v_lim) o;
  select coalesce(jsonb_agg(o.name), '[]'::jsonb) into v_prints
    from (select o.name from storage.objects o
           where o.bucket_id = 'design-print'
             and o.created_at < now() - interval '30 days'
             and not exists (select 1 from public.designs d where d.id::text = split_part(o.name, '/', 1))
           order by o.created_at limit v_lim) o;
  select coalesce(jsonb_agg(d.id), '[]'::jsonb) into v_designs
    from (select id from public.designs
           where status in ('draft', 'in_cart')
             and order_id is null and order_item_id is null
             and coalesce(updated_at, created_at) < now() - interval '90 days'
           order by coalesce(updated_at, created_at) limit v_lim) d;
  return jsonb_build_object('buckets', jsonb_build_object('designs', v_photos, 'design-print', v_prints), 'designs', v_designs);
end
$$;
revoke execute on function public.design_files_plan(int) from public, anon, authenticated;
grant execute on function public.design_files_plan(int) to service_role;

-- the rows, after the files went: every design is re-checked here (no order, no line, still a draft, still old) so a design that took an
-- order between the plan and this call stays, whatever the caller sent
create or replace function public.design_files_done(p_designs uuid[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c int;
begin
  delete from public.designs
   where id = any(coalesce(p_designs, '{}'::uuid[]))
     and status in ('draft', 'in_cart')
     and order_id is null and order_item_id is null
     and coalesce(updated_at, created_at) < now() - interval '90 days';
  get diagnostics c = row_count;
  return jsonb_build_object('designs', c);
end
$$;
revoke execute on function public.design_files_done(uuid[]) from public, anon, authenticated;
grant execute on function public.design_files_done(uuid[]) to service_role;
