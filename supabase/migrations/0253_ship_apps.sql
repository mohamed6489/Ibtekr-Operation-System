-- 0253 — «شحن مع…»: Uber, inDrive, our own courier and «تطبيق آخر» (Safwat 14 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md
-- decision 22: «زودلي اوبر و زودلي ان درايف و ضيف مندوب ابتكر و تطبيق اخر و اكتب اللي انا عايزه»).
--   * Three manual companies are seeded: «أوبر» (uber) · «إن درايف» (indrive) · «مندوب ابتكر» (own_courier) — only when no company has the
--     name already (the name is unique). Not built in: the admin renames, switches off or deletes them from «شركات الشحن» like any manual one.
--   * «تطبيق آخر» in the popup = the member types the app's name (p_app). tracking_manual_open finds the company by that name (a manual one
--     that is on) or adds it as a manual company on its own (its money lands in «حساب البنك» — the admin edits it later), so it shows in
--     every place that names the shipment's company and it is in the list next time. A name taken by Bosta (API) or by a company that is
--     off = 22023 «invalid: app». The same rules as 0238 for the rest. The added company is logged settings.ship.add (its id only).
-- Needs 0237 and 0238. Re-runnable.

insert into public.shipping_companies (id, name, kind, track_url, account, builtin, sort)
select v.id, v.name, 'manual', null, 'حساب البنك', false, coalesce((select max(sort) from public.shipping_companies), 0) + v.n
from (values ('uber', 'أوبر', 1), ('indrive', 'إن درايف', 2), ('own_courier', 'مندوب ابتكر', 3)) as v (id, name, n)
where not exists (select 1 from public.shipping_companies s where s.id = v.id or lower(btrim(s.name)) = lower(btrim(v.name)));

drop function if exists public.tracking_manual_open(bigint[], text, text);
create or replace function public.tracking_manual_open(p_orders bigint[], p_company text, p_note text, p_app text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_co public.shipping_companies%rowtype; v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_app text := nullif(regexp_replace(btrim(coalesce(p_app, '')), '\s+', ' ', 'g'), ''); v_added boolean := false;
  v_id bigint; v_o record; v_t record; v_open bigint[] := '{}'; v_skip jsonb := '[]'::jsonb;
begin
  if coalesce(public.has_perm('orders.view'), 'N') = 'N' or coalesce(public.has_perm('orders.status'), 'N') <> 'F' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_orders is null or cardinality(p_orders) = 0 or cardinality(p_orders) > 200 then raise exception 'invalid: orders' using errcode = '22023'; end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then raise exception 'invalid: note' using errcode = '22023'; end if;
  if v_app is not null then
    -- «تطبيق آخر»: the app the member typed — the manual company with that name, or a new one
    if char_length(v_app) not between 2 and 40 or v_app ~ '[<>]' then raise exception 'invalid: app' using errcode = '22023'; end if;
    select * into v_co from public.shipping_companies where lower(btrim(name)) = lower(v_app) for update;
    if found then
      if v_co.kind <> 'manual' or not v_co.active then raise exception 'invalid: app' using errcode = '22023'; end if;
    else
      begin
        insert into public.shipping_companies (id, name, kind, account, active, sort, updated_by)
        values ('c' || to_char(clock_timestamp(), 'YYMMDDHH24MISSMS'), v_app, 'manual', 'حساب البنك', true,
                coalesce((select max(sort) + 1 from public.shipping_companies), 0), auth.uid())
        returning * into v_co;
        v_added := true;
      exception when unique_violation then -- someone added the same name a moment ago: use theirs
        select * into v_co from public.shipping_companies where lower(btrim(name)) = lower(v_app);
        if not found or v_co.kind <> 'manual' or not v_co.active then raise exception 'invalid: app' using errcode = '22023'; end if;
      end;
      if v_added then perform public.log_activity('settings.ship.add', 'shipping_company', v_co.id, null, null); end if;
    end if;
  else
    select * into v_co from public.shipping_companies where id = p_company;
    if not found or v_co.kind <> 'manual' or not v_co.active then raise exception 'invalid: company' using errcode = '22023'; end if;
  end if;
  foreach v_id in array (select array_agg(distinct x) from unnest(p_orders) x) loop
    select id, status, deleted_at, archived_at into v_o from public.orders where id = v_id;
    if not found or v_o.deleted_at is not null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'missing'); continue; end if;
    if v_o.archived_at is not null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'archived'); continue; end if;
    if v_o.status in ('مكتمل', 'ملغي', 'استرجاع', 'فشل') then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'status'); continue; end if;
    select order_id, finished_at into v_t from public.order_tracking where order_id = v_id for update;
    if found and v_t.finished_at is null then v_skip := v_skip || jsonb_build_object('id', v_id, 'why', 'open'); continue; end if;
    insert into public.order_tracking (order_id, company, tracking, link, delivery_id, stage, carrier_state, stage_at, note, started_at, finished_at, checked_at, updated_at, updated_by)
    values (v_id, v_co.id, null, null, null, 'waiting', null, now(), v_note, now(), null, null, now(), auth.uid())
    on conflict (order_id) do update set company = excluded.company, tracking = null, link = null, delivery_id = null, stage = 'waiting',
      carrier_state = null, stage_at = now(), note = excluded.note, started_at = now(), finished_at = null, checked_at = null,
      updated_at = now(), updated_by = auth.uid();
    insert into public.order_tracking_events (order_id, stage, carrier_state, source, by_member) values (v_id, 'waiting', null, 'member', auth.uid());
    v_open := v_open || v_id;
  end loop;
  if cardinality(v_open) > 0 then
    perform public.log_activity('order.tracking.open', 'order', array_to_string(v_open, ','), null, jsonb_build_object('company', v_co.id, 'n', cardinality(v_open)));
  end if;
  return jsonb_build_object('opened', to_jsonb(v_open), 'skipped', v_skip, 'company', v_co.id, 'added', v_added);
end $$;
revoke execute on function public.tracking_manual_open(bigint[], text, text, text) from public, anon;
grant execute on function public.tracking_manual_open(bigint[], text, text, text) to authenticated, service_role;
