-- 0297: «تخيّل» — the discount's site coupons are imagine-<min> (صفوت 23 ديسمبر «خلي الكوبون imagine بدل takhayal» — decision 22 in
-- docs/superpowers/plans/2026-12-23-imagine.md). woo-sync saves the coupons' name alone through this function (decision 16 / 0294) and the
-- customer's page builds the checkout link's code from it (<name>-<min>). A name 'takhayal' already saved (coupons made with the old
-- prefix) goes back to null: the next «حدّث الكوبونات على الموقع» makes the imagine-* coupons and saves the new name. Re-runnable.
create or replace function public.imagine_sell_coupon_set(p_on boolean) returns void
language sql volatile security definer set search_path = public as $$
  insert into public.settings (section, data, updated_at) values ('imagine',
    jsonb_build_object('sell', (public.imagine_defaults() -> 'sell') || jsonb_build_object('coupon', case when p_on then to_jsonb('imagine'::text) else 'null'::jsonb end)), now())
  on conflict (section) do update set data = jsonb_set(
    case when jsonb_typeof(public.settings.data) = 'object' then public.settings.data else '{}'::jsonb end, '{sell}',
    (case when jsonb_typeof(public.settings.data -> 'sell') = 'object' then public.settings.data -> 'sell' else public.imagine_defaults() -> 'sell' end)
      || jsonb_build_object('coupon', case when p_on then to_jsonb('imagine'::text) else 'null'::jsonb end)),
    updated_at = now();
$$;
revoke execute on function public.imagine_sell_coupon_set(boolean) from public, anon, authenticated;
grant execute on function public.imagine_sell_coupon_set(boolean) to service_role;

update public.settings set data = jsonb_set(data, '{sell,coupon}', 'null'::jsonb), updated_at = now()
 where section = 'imagine' and jsonb_typeof(data -> 'sell') = 'object' and data -> 'sell' ->> 'coupon' = 'takhayal';
