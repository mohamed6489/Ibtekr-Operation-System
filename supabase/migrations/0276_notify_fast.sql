-- 0276 — «التنبيه يتبعت لحظة الحدث» (Safwat 20 Dec: «اعمل اللي قلت عليه التنبيه يتبعت لحظة الحدث»).
-- docs/superpowers/plans/2026-12-20-instant-alerts.md. Re-runnable.
--
-- The engine's own round is every 15 minutes (cron notify-tick, 0056), so «لحظي» meant «the next round»: the customer's message for
-- a new order came 5 minutes late, and an approval's alert landed when its 15-minute window was already over. Shortening the round
-- would multiply every read of all 89 rules; instead the event itself pokes the engine, which then runs that event's instant rules
-- alone (notify `fast`).
--   · notify_poke(what) — called by a trigger on the table whose row is the event: one HTTP call to notify with the sync secret of
--     0008, the same way cron does it. At most one call every POKE_GAP seconds for each kind (notify_fast_claim): a sync that writes
--     50 orders pokes once. Whatever misses a poke is found by the next poke or by the round — nothing is lost.
--   · notify_run_claim / notify_run_free — one engine run at a time: a fast run leaves if a round is in flight (its pending mark is
--     kept), a round waits a few seconds for a fast run and then goes on anyway. Two runs planning the same message is the only way
--     a person could get it twice.
-- Server only: every function is security definer, revoked from public / anon / authenticated and granted to service_role.

-- ---------------------------------------------------------------- the poke's own gap and the run's claim
-- the one row of each: sync_state «notify_fast» { at, what, pending } and «notify_run» { at, kind }

create or replace function public.notify_fast_claim(p_what text, p_gap integer default 20) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v jsonb; v_at timestamptz; v_gap integer := greatest(1, least(coalesce(p_gap, 20), 600));
begin
  if p_what is null or p_what not in ('orders', 'approvals') then raise exception 'invalid: what' using errcode = '22023'; end if;
  insert into public.sync_state (key, value, updated_at) values ('notify_fast', '{}'::jsonb, now()) on conflict (key) do nothing;
  select value into v from public.sync_state where key = 'notify_fast' for update;
  v_at := case when coalesce(v ->> 'at', '') <> '' then (v ->> 'at')::timestamptz end;
  if v_at is not null and v_at > now() - make_interval(secs => v_gap) then
    -- too soon: the poke is not made, but the kind is remembered so the next one (or the round) reads it
    update public.sync_state set value = coalesce(v, '{}'::jsonb) || jsonb_build_object('pending', true), updated_at = now() where key = 'notify_fast';
    return false;
  end if;
  update public.sync_state set value = jsonb_build_object('at', now(), 'what', p_what), updated_at = now() where key = 'notify_fast';
  return true;
end $$;
revoke execute on function public.notify_fast_claim(text, integer) from public, anon, authenticated;
grant execute on function public.notify_fast_claim(text, integer) to service_role;

-- one run of the engine at a time. `p_ttl` = how long a run may hold it (a run that died never blocks the next one for longer).
create or replace function public.notify_run_claim(p_kind text, p_ttl integer default 180) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v jsonb; v_at timestamptz; v_ttl integer := greatest(10, least(coalesce(p_ttl, 180), 900));
begin
  if p_kind is null or p_kind not in ('tick', 'fast') then raise exception 'invalid: kind' using errcode = '22023'; end if;
  insert into public.sync_state (key, value, updated_at) values ('notify_run', '{}'::jsonb, now()) on conflict (key) do nothing;
  select value into v from public.sync_state where key = 'notify_run' for update;
  v_at := case when coalesce(v ->> 'at', '') <> '' then (v ->> 'at')::timestamptz end;
  if v_at is not null and v_at > now() - make_interval(secs => v_ttl) then return false; end if;
  update public.sync_state set value = jsonb_build_object('at', now(), 'kind', p_kind), updated_at = now() where key = 'notify_run';
  return true;
end $$;
revoke execute on function public.notify_run_claim(text, integer) from public, anon, authenticated;
grant execute on function public.notify_run_claim(text, integer) to service_role;

create or replace function public.notify_run_free() returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update public.sync_state set value = '{}'::jsonb, updated_at = now() where key = 'notify_run';
end $$;
revoke execute on function public.notify_run_free() from public, anon, authenticated;
grant execute on function public.notify_run_free() to service_role;

-- ---------------------------------------------------------------- the poke itself
-- Nothing of the row is sent — only which kind of event it was. A missing pg_net / Vault (a plain Postgres, the tests) is no error:
-- the event simply waits for the round.
create or replace function public.notify_poke(p_what text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_secret text;
begin
  if p_what is null or p_what not in ('orders', 'approvals') then return; end if;
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  if not public.notify_fast_claim(p_what, 20) then return; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sync_secret';
  if v_secret is null or v_secret = '' then return; end if;
  perform net.http_post(
    url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Sync-Secret', v_secret),
    body := jsonb_build_object('action', 'tick', 'fast', p_what),
    timeout_milliseconds := 60000);
exception when others then return; -- a poke that could not be made is never an error of the write that caused it
end $$;
revoke execute on function public.notify_poke(text) from public, anon, authenticated;
grant execute on function public.notify_poke(text) to service_role;

-- ---------------------------------------------------------------- the two events (decision 1)
-- a new order: the customer's own message («أوردر جديد» — 0217 / 0263). Statement level: one poke for a sync's whole batch.
create or replace function public.orders_notify_fast() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.notify_poke('orders'); return null; end $$;
revoke execute on function public.orders_notify_fast() from public, anon, authenticated;
drop trigger if exists orders_notify_fast on public.orders;
create trigger orders_notify_fast after insert on public.orders for each statement execute function public.orders_notify_fast();

-- a request waiting for an approval (0248): its people are told now, not when its window is over
create or replace function public.ar_approvals_notify_fast() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.notify_poke('approvals'); return null; end $$;
revoke execute on function public.ar_approvals_notify_fast() from public, anon, authenticated;
drop trigger if exists ar_approvals_notify_fast on public.ar_approvals;
create trigger ar_approvals_notify_fast after insert on public.ar_approvals for each statement execute function public.ar_approvals_notify_fast();
