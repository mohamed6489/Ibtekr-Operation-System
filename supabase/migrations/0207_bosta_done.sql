-- 0207 — Safwat 2 Dec on «تحصيل بوسطة ماتحدثش» in the bell («دي السيستم باعتها ممكن تشرحهالي … حاسس إن مفيش مشكلة أصلًا» — then
-- «اه اعمله»): 9 old orders, all delivered or returned on Bosta, were marked when 0144 went live (19 Nov) — their deposit made the cash
-- differ, and Bosta refuses any edit to a shipment it has finished. A finished shipment's cash can't change, so:
--   · the trigger (0144 orders_bosta_cod_due) no longer marks it due — bosta_state_done(): Bosta's own state words, any letter case;
--     the same list as BOSTA_DONE in supabase/functions/_shared/bosta.js (woo-sync bosta_cod skips them too, and notify raises no alert);
--   · the marks already there on finished shipments are cleared (nothing else on the order changes).
create or replace function public.bosta_state_done(p text)
returns boolean language sql immutable set search_path = public as $$
  select lower(btrim(coalesce(p, ''))) in ('delivered', 'returned to business', 'lost', 'damaged', 'terminated', 'canceled', 'cancelled', 'archived')
$$;
revoke execute on function public.bosta_state_done(text) from public, anon;
grant execute on function public.bosta_state_done(text) to authenticated, service_role;

-- 0144's trigger, with a finished shipment left alone
create or replace function public.orders_bosta_cod_due() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.bosta_delivery is not null and new.deleted_at is null and not public.bosta_state_done(new.bosta_state)
     and (new.total, new.deposit, new.payment_method) is distinct from (old.total, old.deposit, old.payment_method)
     and public.bosta_cod_of(new.payment_method, new.total, new.deposit) is distinct from coalesce(new.bosta_cod, public.bosta_cod_of(old.payment_method, old.total, old.deposit)) then
    new.bosta_cod_due := true;
    new.bosta_cod_error := null;
  end if;
  return new;
end $$;
revoke execute on function public.orders_bosta_cod_due() from public, anon, authenticated;
grant execute on function public.orders_bosta_cod_due() to service_role;

-- the marks on shipments Bosta finished: cleared
update public.orders set bosta_cod_due = false, bosta_cod_error = null
 where public.bosta_state_done(bosta_state) and (bosta_cod_error is not null or bosta_cod_due);
