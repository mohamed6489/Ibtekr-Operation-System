-- 0233 — «الرد الآلي» phase 4c2b (docs/superpowers/plans/2026-12-06-autoreply-live.md decisions 36–37): a member's inquiry about the
-- customers on WhatsApp is answered with the customer-service page's own figures — cs_customers_list (0034) and cs_customers_more (0199)
-- — as that member would see them. Both read their caller (has_perm: cs.view to call them, orders.view for the orders' figures), so
-- the server's client (no uid) can't call them; ar_member_customers sets the member as the caller for this one call (the transaction's
-- claims only — the way of 0232's ar_member_sales) and returns one row per customer: the figures the filters read, never his phone,
-- his Instagram, his address, his city or his province, and the platforms of the conversations the member may see (cs_conv_visible —
-- P = his own). The member's view permission is asked first (member_perm_raw — the rule of the rest of 4c): N = nothing.
-- service_role only. Re-runnable.

create or replace function public.ar_member_customers(p_member uuid)
returns table (
  id uuid, name text, mood text, created_from text, created_at timestamptz, orders bigint, total numeric, last_order_at timestamptz,
  refused bigint, returned bigint, open_complaints bigint, late_open bigint, conversations bigint, last_active_at timestamptz,
  rating_sat numeric, rating_manners numeric, rating_count bigint, override_stars smallint,
  payments text[], confirms text[], sources text[], channels text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if p_member is null or coalesce(public.member_perm_raw(p_member, 'cs.view'), 'N') = 'N' then return; end if;
  if not exists (select 1 from public.profiles p where p.id = p_member and p.status = 'active') then return; end if;
  -- the member as the caller of this transaction only (cs_customers_list / cs_customers_more / cs_conv_visible ask auth.uid())
  perform set_config('request.jwt.claims', json_build_object('sub', p_member::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  return query
    with l as (select * from public.cs_customers_list()),
         m as (select * from public.cs_customers_more()),
         ch as (
           select v.customer_id, array_agg(distinct v.platform) as platforms
           from public.cs_conversations v
           where v.seg = 'customers' and v.customer_id is not null and v.platform is not null and public.cs_conv_visible(v.id)
           group by v.customer_id)
    select l.id, l.name, l.mood, l.created_from, l.created_at, l.orders, l.total, l.last_order_at,
           l.refused, l.returned, l.open_complaints, l.late_open, l.conversations, l.last_active_at,
           l.rating_sat, l.rating_manners, l.rating_count, l.override_stars,
           m.payments, m.confirms, m.sources, coalesce(ch.platforms, '{}'::text[])
    from l
    left join m on m.id = l.id
    left join ch on ch.customer_id = l.id;
end $$;
revoke execute on function public.ar_member_customers(uuid) from public, anon, authenticated;
grant execute on function public.ar_member_customers(uuid) to service_role;
