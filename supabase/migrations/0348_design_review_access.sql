-- 0348 — what the reviewer reads: the design he approves, where it prints, the notes the customer went past, the pictures and the files.
-- Never the token's hash and never a price. A team that reviews (design_can) reads the designs even where the orders page is closed to it.
drop policy if exists designs_select on public.designs;
create policy designs_select on public.designs for select to authenticated
  using (order_id is not null and ((select public.has_perm('orders.view')) <> 'N' or (select public.design_can('review'))));
grant select (doc, doc_version, doc_at, area_id, preview_path, notes, confirmed_at, status_at, print_path, print_files, print_version, approved_by, approved_at,
  got_at, printed_at, wait, asked, sent, sent_at, opened_at, prev_doc) on public.designs to authenticated;
grant select (file, draw, name_buttons, mug, layout) on public.design_products to authenticated;
grant select (artwork_over, elements, w_mm, h_mm, size_w, size_h) on public.design_templates to authenticated;
-- What a reviewer may open beside the design itself: a photo or a file sits under the design it was made on, and an order's design may be a
-- copy (or one of a group), so the folder is asked for its orders. A draft nobody ordered is the customer's own: no member reads it.
create or replace function public.design_reviewable(p_design text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.design_can('review') and exists (select 1 from public.designs g
    join public.designs d on d.id = g.id or d.copied_from = g.id or (g.variant_group is not null and d.variant_group = g.variant_group)
    where g.id::text = p_design and d.order_id is not null)
$$;
revoke execute on function public.design_reviewable(text) from public, anon;
grant execute on function public.design_reviewable(text) to authenticated, service_role;
drop policy if exists design_assets_select on public.design_assets;
create policy design_assets_select on public.design_assets for select to authenticated
  using (public.design_reviewable(design_id::text) or ((select public.has_perm('orders.view')) <> 'N'
         and exists (select 1 from public.designs d where d.id = design_assets.design_id and d.order_id is not null)));
revoke all on public.design_events from anon, authenticated;
grant select on public.design_events to authenticated;
grant all on public.design_events to service_role;
drop policy if exists design_events_select on public.design_events;
create policy design_events_select on public.design_events for select to authenticated using (public.design_reviewable(design_id::text));
do $$
declare t text;
begin
  foreach t in array array['design_products', 'design_areas', 'design_templates', 'design_product_templates', 'design_occasions', 'design_fonts'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_perm(''products.view'')) <> ''N'' or (select public.has_perm(''orders.view'')) <> ''N'' or (select public.design_can(''review'')))', t || '_select', t);
  end loop;
end $$;

-- the photos of the design (its own and the ones of the design its line was made from): ids and paths, for the reviewer to sign
create or replace function public.design_photos(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.design_can('review') then coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'path', s.storage_path, 'w', s.w, 'h', s.h))
     from public.designs d join public.designs g on g.id = d.id or g.id = d.copied_from or (d.variant_group is not null and g.variant_group = d.variant_group)
     join public.design_assets s on s.design_id = g.id and s.kind = 'original' and s.w is not null where d.id = p_id and d.order_id is not null), '[]'::jsonb) end
$$;
revoke execute on function public.design_photos(uuid) from public, anon;
grant execute on function public.design_photos(uuid) to authenticated, service_role;

do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  update storage.buckets set allowed_mime_types = array['application/pdf', 'image/png', 'image/svg+xml'], file_size_limit = 52428800 where id = 'design-print';
  execute $s$drop policy if exists designs_files_select on storage.objects$s$;
  execute $s$create policy designs_files_select on storage.objects for select to authenticated
             using (bucket_id in ('designs', 'design-print') and public.design_reviewable(split_part(name, '/', 1)))$s$;
  execute $s$drop policy if exists design_print_insert on storage.objects$s$;
  execute $s$create policy design_print_insert on storage.objects for insert to authenticated
             with check (bucket_id = 'design-print' and public.design_reviewable(split_part(name, '/', 1)) and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$')$s$;
end $$;

-- «تصميمات العملاء» in one read: each design of an order with what its card says — the order's own state, whose it is, who makes it, and
-- whether the money the settings wait for is in (the same rule as designPaid in _shared/portal.js). No phone, no address, no price.
-- p_order: every design of that order (the order's popup); without it, the four lists — a printed one leaves when its order is complete.
create or replace function public.design_review_list(p_order bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.design_can('review') then coalesce((select jsonb_agg(x.j order by x.at, x.no) from (
    select d.status_at at, d.no, jsonb_build_object('id', d.id, 'no', d.no, 'status', d.status, 'wait', d.wait, 'version', d.doc_version, 'lang', d.lang, 'product', d.design_product_id,
        'status_at', d.status_at, 'confirmed_at', d.confirmed_at, 'approved_at', d.approved_at, 'approved_by', (select p.name from public.profiles p where p.id = d.approved_by),
        'got_at', d.got_at, 'printed_at', d.printed_at, 'asked', d.asked, 'sent', to_jsonb(d.sent), 'sent_at', d.sent_at, 'opened_at', d.opened_at, 'was', d.prev_doc is not null,
        'back', d.status = 'pending_review' and exists (select 1 from public.design_events e where e.design_id = d.id and e.what in ('back', 'change')),
        'till', (select max(l.expires_at) from public.design_links l where l.design_id = d.id and l.kind in ('edit', 'approve') and l.used_at is null and l.expires_at > now()),
        'notes', coalesce(d.notes, '[]'::jsonb), 'preview', d.preview_path, 'files', d.print_files, 'faces', cardinality(public.design_open_areas(d.doc, d.area_id)),
        'opts', d.doc -> 'variants' -> 0 -> 'opts', 'fields', dp.fields,
        'name', coalesce(nullif(i.name, ''), w.name, ''), 'image', w.image_url, 'maker', v.name,
        'order_id', o.id, 'order', coalesce(nullif(o.number, ''), o.id::text), 'state', coalesce(o.status_custom, o.status), 'confirm', o.confirm, 'who', coalesce(o.customer_name, ''),
        'closed', o.deleted_at is not null or o.archived_at is not null,
        'paid', case public.design_cfg() ->> 'after' when 'confirmed' then coalesce(o.confirm, '') like 'مؤكد%' or f.full_ when 'paid' then f.full_ else coalesce(o.confirm, '') = 'مؤكد بعربون' or f.full_ end) j
      from public.designs d join public.orders o on o.id = d.order_id
      left join public.order_items i on i.id = d.order_item_id left join public.sub_orders s on s.id = i.sub_order_id left join public.vendors v on v.id = coalesce(i.vendor_id, s.vendor_id)
      left join public.design_products dp on dp.id = d.design_product_id left join public.products w on w.id = dp.product_id
      cross join lateral (select coalesce(o.raw ->> 'date_paid_gmt', '') <> '' and coalesce(o.payment_method, '') <> 'cod' as full_) f
     where d.order_item_id is not null and d.status in ('pending_review', 'needs_changes', 'approved', 'printed')
       and (case when p_order is not null then d.order_id = p_order
                 else o.deleted_at is null and o.archived_at is null and o.status not in ('ملغي', 'فشل', 'استرجاع') and not (d.status = 'printed' and o.status = 'مكتمل') end)
     order by d.status_at desc limit 600) x), '[]'::jsonb) end
$$;
revoke execute on function public.design_review_list(bigint) from public, anon;
grant execute on function public.design_review_list(bigint) to authenticated, service_role;

-- a design that came in or moved: whoever has the page open reads again (0104's signal, its own group)
do $$
begin
  if to_regprocedure('public.live_changed()') is not null then
    execute 'drop trigger if exists designs_live on public.designs';
    execute 'create trigger designs_live after insert or update of status, got_at, opened_at, print_path on public.designs for each statement execute function public.live_changed(''designs'')';
  end if;
end $$;
