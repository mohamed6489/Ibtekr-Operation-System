-- Tests for 0280 (Safwat 21 Dec — «خلي النغزة اللحظية علي تنبيهات المبتكرين كمان»):
--   * notify_fast_claim knows «makers» and gives each kind its own gap (a sync's orders must not swallow the maker's poke);
--   * a row written by 0276 (an `at` / `what` and no `kinds`) is still read as that kind's own moment;
--   * order_events has its trigger, and it is «for each statement» (a sync's rows poke once);
--   * notify_poke('makers') on a plain Postgres writes nothing and raises nothing;
--   * the functions stay the server's alone.
-- Depends on 0001 … 0280. One transaction, rolled back; NOTICE 'rls_notify_fast_makers: ok' only if every case passed.

begin;

do $$
declare v jsonb; n integer;
begin
  -- ---- the maker's kind and the gap per kind
  delete from public.sync_state where key = 'notify_fast';
  if public.notify_fast_claim('makers', 60) is not true then raise exception 'the maker''s first poke must be given'; end if;
  if public.notify_fast_claim('makers', 60) is not false then raise exception 'a maker''s poke inside its gap must be refused'; end if;
  if public.notify_fast_claim('orders', 20) is not true then raise exception 'the orders'' poke must not wait on the maker''s'; end if;
  select value into v from public.sync_state where key = 'notify_fast';
  if coalesce(v -> 'kinds' ->> 'makers', '') = '' or coalesce(v -> 'kinds' ->> 'orders', '') = ''
    then raise exception 'each kind must keep its own moment'; end if;
  -- the gap passed (moved back by hand — no waiting in a test)
  update public.sync_state set value = jsonb_set(v, '{kinds,makers}', to_jsonb((now() - interval '2 minutes')::text)) where key = 'notify_fast';
  if public.notify_fast_claim('makers', 60) is not true then raise exception 'after its gap the maker''s poke must be given'; end if;

  -- ---- a row 0276 wrote (no `kinds`): its `at` is the moment of the kind it names
  delete from public.sync_state where key = 'notify_fast';
  insert into public.sync_state (key, value, updated_at) values ('notify_fast', jsonb_build_object('at', now()::text, 'what', 'makers'), now());
  if public.notify_fast_claim('makers', 60) is not false then raise exception 'an old row''s moment must still hold its kind back'; end if;
  if public.notify_fast_claim('orders', 20) is not true then raise exception 'an old row must not hold another kind back'; end if;

  -- ---- the poke on a plain Postgres: nothing written, nothing raised
  delete from public.sync_state where key = 'notify_fast';
  perform public.notify_poke('makers');
  select count(*) into n from public.sync_state where key = 'notify_fast';
  if to_regnamespace('net') is null and n <> 0 then raise exception 'with no pg_net the poke must write nothing'; end if;

  -- ---- the trigger on the orders' status log
  if not exists (select 1 from pg_trigger where tgrelid = 'public.order_events'::regclass and tgname = 'order_events_notify_fast' and not tgisinternal)
    then raise exception 'order_events is missing its trigger'; end if;
  if exists (select 1 from pg_trigger where tgrelid = 'public.order_events'::regclass and tgname = 'order_events_notify_fast' and tgtype & 1 = 1)
    then raise exception 'the trigger must be «for each statement»'; end if;

  -- ---- the server's alone
  if has_function_privilege('authenticated', 'public.order_events_notify_fast()', 'execute')
     or has_function_privilege('anon', 'public.order_events_notify_fast()', 'execute')
    then raise exception 'a member must not run order_events_notify_fast'; end if;
  if has_function_privilege('authenticated', 'public.notify_poke(text)', 'execute')
     or has_function_privilege('anon', 'public.notify_fast_claim(text, integer)', 'execute')
    then raise exception 'a member must not poke the engine'; end if;

  raise notice 'rls_notify_fast_makers: ok';
end $$;

rollback;
