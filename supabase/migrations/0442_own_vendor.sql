-- 0442_own_vendor: «ابتكر» itself in the makers' register (Safwat, ST34; docs/superpowers/plans/2027-01-02-own-store.md).
-- The site's own store comes in from Dokan like any store, and orders, products and bundles point at it, but it is not a maker:
--   * `own` marks its row. It stays in the register and in the pickers (the owner of our own products) with its mark; the counters,
--     the makers' accounts and the maker portal leave it out (app: 06-vendors-domain.js summary / summaryDetails, block 28).
--   * it has no vendor_rates row (no commission) and no vendor_logins row (no portal).
--   * settings › store › ownVendor holds its number on the site, the one the bundle rules read (ownerOf / subCount in bundle-rules.js
--     compare it with the pieces' makerId, a Dokan number, never our uuid).
-- The phone is the site's own, from its contact page; a number already on the row stays. No row is invented: a system whose store has
-- not come in from the site yet has nothing to mark. Re-runnable.
alter table public.vendors add column if not exists own boolean not null default false;
comment on column public.vendors.own is 'المتجر نفسه (ابتكر) — مش مبتكر: برّه العدادات والحسابات وبوابة المبتكرين، ومن غير عمولة';

-- one store at most; members read the mark, only the server writes it (no insert / update grant, as for the sync's columns)
create unique index if not exists vendors_own_one on public.vendors (own) where own;
grant select (own) on public.vendors to authenticated;

update public.vendors v
   set own = true,
       phone = coalesce(nullif(btrim(v.phone), ''), '+201040353675')
 where v.id = (select x.id from public.vendors x
                where x.archived_at is null and x.woo_vendor_id is not null and lower(btrim(x.name)) in ('ابتكر', 'ibtekr', 'ibtekr club')
                order by x.woo_vendor_id limit 1)
   and not exists (select 1 from public.vendors o where o.own);

insert into public.settings as s (section, data, updated_at)
select 'store', jsonb_build_object('ownVendor', o.woo_vendor_id), now() from public.vendors o where o.own and o.woo_vendor_id is not null
on conflict (section) do update
   set data = coalesce(s.data, '{}'::jsonb) || excluded.data, updated_at = now()
 where s.data -> 'ownVendor' is distinct from excluded.data -> 'ownVendor';
