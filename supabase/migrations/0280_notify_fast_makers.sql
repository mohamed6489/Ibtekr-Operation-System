-- 0280 — النغزة اللحظية على تنبيهات المبتكرين (Safwat 21 Dec: «خلي النغزة اللحظية علي تنبيهات المبتكرين كمان»).
-- docs/superpowers/plans/2026-12-20-instant-alerts.md (decisions 8–10). Re-runnable.
--
-- 0276 gave the engine two events of its own: a new order and a request waiting for approval. The maker's «الأوردرات الفرعية ›
-- مؤكد جديد» stayed on the 15-minute round, so his WhatsApp came up to a quarter of an hour after the order was confirmed. The
-- event behind every one of those alerts is a row in the orders' own status log (order_events — the product's status, or the
-- order's confirmation), so that table pokes the engine too, and the run takes the maker's instant rules alone (notify `fast`,
-- FAST_EVENTS.makers in _shared/notif-engine.js).
--
-- The round itself is NOT shortened (Safwat 21 Dec: «سيبه زي ما هو عشان الحمل») — nothing else about it changes.
--   · the gap is per kind now, not one for the engine: a sync writing 50 orders used to swallow the poke of a member confirming
--     an order in the same twenty seconds, which is the very wait this is meant to end. Each kind keeps its own moment under
--     `kinds`, and `at` / `what` stay as the last poke made (so a reader of the row sees what 0276's did).
--   · the maker's gap is 60 seconds (POKE_GAP_MAKERS), not 20: order_events is written by every sync too, and a minute is still
--     «لحظي» for a person. At most 60 pokes an hour, and the round reads whatever a refused poke left.
-- Server only: every function is security definer, revoked from public / anon / authenticated and granted to service_role.

-- ---------------------------------------------------------------- the poke's gap, per kind
create or replace function public.notify_fast_claim(p_what text, p_gap integer default 20) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v jsonb; v_at timestamptz; v_gap integer := greatest(1, least(coalesce(p_gap, 20), 600));
begin
  if p_what is null or p_what not in ('orders', 'approvals', 'makers') then raise exception 'invalid: what' using errcode = '22023'; end if;
  insert into public.sync_state (key, value, updated_at) values ('notify_fast', '{}'::jsonb, now()) on conflict (key) do nothing;
  select value into v from public.sync_state where key = 'notify_fast' for update;
  v := coalesce(v, '{}'::jsonb);
  -- this kind's own last poke; a row written by 0276 has none, so its overall `at` stands in for the kind it names
  v_at := case when coalesce(v -> 'kinds' ->> p_what, '') <> '' then (v -> 'kinds' ->> p_what)::timestamptz
               when coalesce(v ->> 'what', '') = p_what and coalesce(v ->> 'at', '') <> '' then (v ->> 'at')::timestamptz end;
  if v_at is not null and v_at > now() - make_interval(secs => v_gap) then
    -- too soon: the poke is not made, but the kind is remembered so the next one (or the round) reads it
    update public.sync_state set value = v || jsonb_build_object('pending', true), updated_at = now() where key = 'notify_fast';
    return false;
  end if;
  update public.sync_state
     set value = (v - 'pending'::text) || jsonb_build_object('at', now(), 'what', p_what,
           'kinds', coalesce(v -> 'kinds', '{}'::jsonb) || jsonb_build_object(p_what, now())),
         updated_at = now()
   where key = 'notify_fast';
  return true;
end $$;
revoke execute on function public.notify_fast_claim(text, integer) from public, anon, authenticated;
grant execute on function public.notify_fast_claim(text, integer) to service_role;

-- ---------------------------------------------------------------- the poke itself (the maker's kind, and its own gap)
create or replace function public.notify_poke(p_what text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_secret text; v_gap integer;
begin
  if p_what is null or p_what not in ('orders', 'approvals', 'makers') then return; end if;
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  v_gap := case when p_what = 'makers' then 60 else 20 end; -- order_events is written by every sync too
  if not public.notify_fast_claim(p_what, v_gap) then return; end if;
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

-- ---------------------------------------------------------------- the event: a row in the orders' status log
-- Statement level, so a sync writing a hundred rows pokes once. The log's own trigger writes these rows, whoever moved the status.
create or replace function public.order_events_notify_fast() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.notify_poke('makers'); return null; end $$;
revoke execute on function public.order_events_notify_fast() from public, anon, authenticated;
drop trigger if exists order_events_notify_fast on public.order_events;
create trigger order_events_notify_fast after insert on public.order_events for each statement execute function public.order_events_notify_fast();
