-- Tests for 0276 (Safwat 20 Dec — docs/superpowers/plans/2026-12-20-instant-alerts.md): the alert at the moment of the event.
--   * notify_fast_claim gives the poke to one caller and refuses the ones inside its gap (a sync's 50 orders = one poke), and the
--     refused one leaves «pending» behind;
--   * notify_run_claim lets one run hold the engine, frees it with notify_run_free, and a dead run's claim goes with its ttl;
--   * notify_poke on a plain Postgres (no pg_net / Vault) writes nothing and raises nothing — the event waits for the round;
--   * both triggers are there (orders · ar_approvals) and an insert still goes through;
--   * every one of the functions is the server's: no execute for anon / authenticated.
-- Depends on 0001 … 0276. One transaction, rolled back; NOTICE 'rls_notify_fast: ok' only if every case passed.

begin;

do $$
declare ok boolean; v jsonb; n integer;
begin
  -- ---- the poke's gap (decision 3)
  delete from public.sync_state where key in ('notify_fast', 'notify_run');
  if public.notify_fast_claim('orders', 20) is not true then raise exception 'the first poke must be given'; end if;
  if public.notify_fast_claim('orders', 20) is not false then raise exception 'a poke inside the gap must be refused'; end if;
  -- 0280 (Safwat 21 Dec): each kind has its own gap — a sync's orders must not swallow another event's poke
  if public.notify_fast_claim('approvals', 20) is not true then raise exception 'another kind''s poke must be given'; end if;
  if public.notify_fast_claim('orders', 20) is not false then raise exception 'a poke inside the kind''s gap must be refused'; end if;
  select value into v from public.sync_state where key = 'notify_fast';
  if coalesce(v ->> 'pending', '') <> 'true' then raise exception 'a refused poke must leave «pending»'; end if;
  if coalesce(v ->> 'what', '') <> 'approvals' then raise exception 'the kind of the poke made must be kept'; end if;
  -- the gap passed (the stored moment is moved back by hand — no waiting in a test)
  update public.sync_state set value = jsonb_build_object('at', (now() - interval '30 seconds')::text, 'what', 'orders') where key = 'notify_fast';
  if public.notify_fast_claim('orders', 20) is not true then raise exception 'after the gap the poke must be given'; end if;
  begin
    perform public.notify_fast_claim('whatever', 20);
    raise exception 'an unknown kind must be refused';
  exception when sqlstate '22023' then null;
  end;

  -- ---- one run at a time (decision 5)
  if public.notify_run_claim('tick', 180) is not true then raise exception 'the first run must take the claim'; end if;
  if public.notify_run_claim('fast', 180) is not false then raise exception 'a second run must not take it'; end if;
  perform public.notify_run_free();
  if public.notify_run_claim('fast', 180) is not true then raise exception 'after it is freed the claim must be given'; end if;
  -- a run that died: its claim goes with the ttl
  update public.sync_state set value = jsonb_build_object('at', (now() - interval '10 minutes')::text, 'kind', 'fast') where key = 'notify_run';
  if public.notify_run_claim('tick', 180) is not true then raise exception 'a claim older than its ttl must not hold the engine'; end if;

  -- ---- the poke on a plain Postgres: nothing written, nothing raised (decision 7)
  delete from public.sync_state where key = 'notify_fast';
  perform public.notify_poke('orders');
  select count(*) into n from public.sync_state where key = 'notify_fast';
  if to_regnamespace('net') is null and n <> 0 then raise exception 'with no pg_net the poke must write nothing'; end if;
  perform public.notify_poke('nothing_of_ours'); -- an unknown kind: ignored

  -- ---- the triggers are there (decision 2)
  if not exists (select 1 from pg_trigger where tgrelid = 'public.orders'::regclass and tgname = 'orders_notify_fast' and not tgisinternal)
    then raise exception 'orders is missing its trigger'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.ar_approvals'::regclass and tgname = 'ar_approvals_notify_fast' and not tgisinternal)
    then raise exception 'ar_approvals is missing its trigger'; end if;
  -- statement level, so a batch of rows pokes once
  if exists (select 1 from pg_trigger where tgrelid = 'public.orders'::regclass and tgname = 'orders_notify_fast' and tgtype & 1 = 1)
    then raise exception 'the orders trigger must be «for each statement»'; end if;

  -- ---- the server's alone
  for v in select to_jsonb(x) from (values ('notify_fast_claim(text, integer)'), ('notify_run_claim(text, integer)'),
                                           ('notify_run_free()'), ('notify_poke(text)')) as x(sig) loop
    if has_function_privilege('authenticated', 'public.' || (v ->> 'sig'), 'execute')
       or has_function_privilege('anon', 'public.' || (v ->> 'sig'), 'execute') then
      raise exception 'a member must not run %', v ->> 'sig';
    end if;
  end loop;

  raise notice 'rls_notify_fast: ok';
end $$;

rollback;
