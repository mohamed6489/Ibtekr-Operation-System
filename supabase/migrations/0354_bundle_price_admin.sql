-- 0354 — «الطقم»: its discount is the admin's alone, on the server too (Safwat 28 Dec — the brief B2, §2.5; the page's side is
-- bndlAdmin in app/js/pages/products-flow.js). Any member with products.add writes the draft (0023's policies), so the page's lock
-- alone would let a plain request set the offer's price.
-- The draft is saved whole, on every change, by whoever has it open: a member's save is not refused — the discount in it is put back to
-- what the admin set before it (none, on a new draft) and everything else he changed is kept. Whatever the batch's type says: a draft
-- can change its type later. The server's own writes (nobody behind them) pass.
-- Nothing else changes: no table, no grant, no policy, no data_wipe_map entry. Re-runnable.

create or replace function public.studio_bundle_price_keep() returns trigger
language plpgsql set search_path = public as $$
declare v_set jsonb;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'UPDATE' then v_set := old.state #> '{bundle,discountPct}'; end if;
  if jsonb_typeof(new.state -> 'bundle') = 'object' then
    if new.state #> '{bundle,discountPct}' is distinct from coalesce(v_set, '0') then
      new.state := jsonb_set(new.state, '{bundle,discountPct}', coalesce(v_set, '0'));
    end if;
  elsif v_set is not null then
    -- the page never sends a bundle's draft without its bundle: a request that does would take the admin's discount off with it
    new.state := jsonb_set(new.state, '{bundle}', old.state -> 'bundle');
  end if;
  return new;
end $$;
revoke execute on function public.studio_bundle_price_keep() from public, anon, authenticated;
create or replace trigger studio_batches_price before insert or update of state on public.studio_batches
  for each row execute function public.studio_bundle_price_keep();
