-- Tests for 0203 (Safwat 2 Dec — the subscriptions page: stop, hold for a month / two / a year, delete, the renewal cycle — any length from 0206; its price in dollars, plan and kind from 0209): the state of
-- a subscription by its name; read with accounts.view, written only through acc_subs_set / acc_subs_rename with accounts.add F; a hold
-- needs a day after today and within 3 years; the patch's keys only; a rename moves the row (a row under the new name wins).
-- Depends on 0001 … 0209. One transaction, rolled back; NOTICE 'rls_acc_subscriptions: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000201a01', 'subs-acc.dev@ibtekr.local', '0100201a01'),
  ('00000000-0000-4000-8000-000000201a02', 'subs-view.dev@ibtekr.local', '0100201a02'),
  ('00000000-0000-4000-8000-000000201a03', 'subs-none.dev@ibtekr.local', '0100201a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000201a01', 'حسابات الاشتراكات', 'subs-acc.dev@ibtekr.local', '0100201a01', 'accounts', 'active', '{"accounts.view":"F","accounts.add":"F"}'),
  ('00000000-0000-4000-8000-000000201a02', 'مشاهد الاشتراكات', 'subs-view.dev@ibtekr.local', '0100201a02', 'accounts', 'active', '{"accounts.view":"F","accounts.add":"N"}'),
  ('00000000-0000-4000-8000-000000201a03', 'من غير الحسابات', 'subs-none.dev@ibtekr.local', '0100201a03', 'ops', 'active', '{"accounts.view":"N","accounts.add":"N"}');

set local role authenticated;
-- the one who records the subscriptions: stop, hold, cycle, delete, restore, rename
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000201a01","role":"authenticated"}';
do $$ declare n int; d date := (now() at time zone 'Africa/Cairo')::date; r record; begin
  n := public.acc_subs_set(array['Figma', ' n8n '], '{"status":"paused"}');
  if n <> 2 then raise exception 'case two names stopped failed'; end if;
  select * into r from public.acc_subscriptions where name_key = 'n8n';
  if r.status <> 'paused' or r.updated_by <> '00000000-0000-4000-8000-000000201a01' then raise exception 'case the key trimmed and lower, the writer stamped failed'; end if;
  perform public.acc_subs_set(array['figma'], jsonb_build_object('status', 'hold', 'hold_until', d + 60));
  select * into r from public.acc_subscriptions where name_key = 'figma';
  if r.status <> 'hold' or r.hold_until <> d + 60 then raise exception 'case a hold of two months failed'; end if;
  perform public.acc_subs_set(array['figma'], '{"cycle":"month"}');
  select * into r from public.acc_subscriptions where name_key = 'figma';
  if r.status <> 'hold' or r.hold_until <> d + 60 or r.cycle <> 'month' then raise exception 'case the cycle alone keeps the hold failed'; end if;
  perform public.acc_subs_set(array['figma'], '{"status":"active"}');
  if (select hold_until from public.acc_subscriptions where name_key = 'figma') is not null then raise exception 'case active clears the hold failed'; end if;
  perform public.acc_subs_set(array['n8n'], '{"deleted":true}');
  if (select deleted_at from public.acc_subscriptions where name_key = 'n8n') is null then raise exception 'case delete failed'; end if;
  perform public.acc_subs_set(array['n8n'], '{"deleted":false}');
  if (select deleted_at from public.acc_subscriptions where name_key = 'n8n') is not null then raise exception 'case restore failed'; end if;
  -- refusals: a hold today, past or over 3 years; a hold day without a hold; an unknown key, status or cycle; no names
  begin perform public.acc_subs_set(array['figma'], jsonb_build_object('status', 'hold', 'hold_until', d)); raise exception 'case a hold ending today refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['figma'], jsonb_build_object('status', 'hold', 'hold_until', d + 1200)); raise exception 'case a hold over 3 years refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['figma'], '{"status":"hold"}'); raise exception 'case a hold with no day refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['figma'], jsonb_build_object('hold_until', d + 5)); raise exception 'case a day without a hold refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['figma'], '{"name_key":"x"}'); raise exception 'case an unknown key refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['figma'], '{"status":"gone"}'); raise exception 'case an unknown status refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['figma'], '{"cycle":"week"}'); raise exception 'case an unknown cycle refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array[]::text[], '{"status":"paused"}'); raise exception 'case no names refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['   '], '{"status":"paused"}'); raise exception 'case a blank name refused failed'; exception when invalid_parameter_value then null; end;
  -- 0206: any length — N days / weeks / months / years within the limits; the first words still accepted
  perform public.acc_subs_set(array['n8n'], '{"cycle":"45d"}');
  if (select cycle from public.acc_subscriptions where name_key = 'n8n') <> '45d' then raise exception 'case a custom cycle (45 days) failed'; end if;
  perform public.acc_subs_set(array['n8n'], '{"cycle":"6m"}');
  begin perform public.acc_subs_set(array['n8n'], '{"cycle":"37m"}'); raise exception 'case 37 months refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['n8n'], '{"cycle":"0d"}'); raise exception 'case 0 days refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['n8n'], '{"cycle":"11y"}'); raise exception 'case 11 years refused failed'; exception when invalid_parameter_value then null; end;
  if (select cycle from public.acc_subscriptions where name_key = 'n8n') <> '6m' then raise exception 'case a refused cycle kept the stored one failed'; end if;
  -- 0209: the terms of the next renewal — the price in dollars, the plan and the kind; a key left out keeps them, null / '' clears
  perform public.acc_subs_set(array['n8n'], '{"price_usd":258,"plan":"Business","kind":"Web Service"}');
  if (select (price_usd, plan, kind, cycle) from public.acc_subscriptions where name_key = 'n8n') is distinct from (258.00::numeric(12,2), 'Business'::text, 'Web Service'::text, '6m'::text) then raise exception 'case the terms written with the cycle kept failed'; end if;
  perform public.acc_subs_set(array['n8n'], '{"status":"paused"}');
  if (select price_usd from public.acc_subscriptions where name_key = 'n8n') <> 258 then raise exception 'case a state change keeps the price failed'; end if;
  perform public.acc_subs_set(array['n8n'], '{"price_usd":null,"plan":""}');
  if (select (price_usd, plan, kind) from public.acc_subscriptions where name_key = 'n8n') is distinct from (null::numeric(12,2), null::text, 'Web Service'::text) then raise exception 'case the price and plan cleared, the kind kept failed'; end if;
  begin perform public.acc_subs_set(array['n8n'], '{"price_usd":"12"}'); raise exception 'case a price as text refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['n8n'], '{"price_usd":-1}'); raise exception 'case a negative price refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['n8n'], '{"kind":"<b>x</b>"}'); raise exception 'case a kind with < > refused failed'; exception when invalid_parameter_value then null; end;
  perform public.acc_subs_set(array['n8n'], '{"status":"active"}');
  -- 0209: a subscription with no payment here — its shown name, renewal day, note, the dollars paid before the system; 'life'
  perform public.acc_subs_set(array['Dokan Pro (Marketplace)'], jsonb_build_object('kind', 'Plugin', 'price_usd', 249, 'prior_usd', 498, 'ends', d + 30, 'note', 'Starter Plan', 'cycle', '1y'));
  select * into r from public.acc_subscriptions where name_key = 'dokan pro (marketplace)';
  if r.name <> 'Dokan Pro (Marketplace)' or r.prior_usd <> 498 or r.ends <> d + 30 or r.note <> 'Starter Plan' then raise exception 'case a subscription without a payment failed'; end if;
  perform public.acc_subs_set(array['WP All Import'], '{"cycle":"life","price_usd":399,"prior_usd":399}');
  if (select cycle from public.acc_subscriptions where name_key = 'wp all import') <> 'life' then raise exception 'case a lifetime cycle failed'; end if;
  perform public.acc_subs_set(array['dokan pro (marketplace)'], '{"ends":null,"note":""}');
  select * into r from public.acc_subscriptions where name_key = 'dokan pro (marketplace)';
  if r.name <> 'Dokan Pro (Marketplace)' or r.ends is not null or r.note is not null then raise exception 'case the shown name kept, the day and note cleared failed'; end if;
  begin perform public.acc_subs_set(array['x'], '{"ends":"tomorrow"}'); raise exception 'case a bad day refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['x'], '{"prior_usd":"5"}'); raise exception 'case a prior as text refused failed'; exception when invalid_parameter_value then null; end;
  if not public.acc_subs_rename('WP All Import', 'WP All Import Pro') or (select name from public.acc_subscriptions where name_key = 'wp all import pro') <> 'WP All Import Pro' then raise exception 'case a rename moves the shown name failed'; end if;
  -- a rename moves the row; a row under the new name wins
  if not public.acc_subs_rename('Figma', 'Figma Pro') then raise exception 'case rename moved failed'; end if;
  if not exists (select 1 from public.acc_subscriptions where name_key = 'figma pro' and cycle = 'month') or exists (select 1 from public.acc_subscriptions where name_key = 'figma') then raise exception 'case rename keeps the state failed'; end if;
  if public.acc_subs_rename('n8n', 'figma pro') then raise exception 'case rename onto an existing one failed'; end if;
  if exists (select 1 from public.acc_subscriptions where name_key = 'n8n') or (select cycle from public.acc_subscriptions where name_key = 'figma pro') <> 'month' then raise exception 'case the existing row wins failed'; end if;
  -- 0209: each payment keeps its own price in dollars and plan
  insert into public.acc_expenses (on_date, direction, category, beneficiary, amount, sub_name, sub_ends, sub_alerts, sub_usd, sub_plan)
  values (d, 'withdraw', 'الاشتراكات', 'figma', 9600, 'figma', d + 365, array['month'], 192, 'Professional');
  if not exists (select 1 from public.acc_expenses where sub_name = 'figma' and sub_usd = 192 and sub_plan = 'Professional') then raise exception 'case a payment keeps its dollars and plan failed'; end if;
  begin insert into public.acc_expenses (on_date, direction, category, beneficiary, amount, sub_name, sub_ends, sub_alerts, sub_usd) values (d, 'withdraw', 'الاشتراكات', 'x', 1, 'x', d + 1, array['month'], -5); raise exception 'case a negative payment price refused failed'; exception when check_violation then null; end;
  -- no direct write
  begin insert into public.acc_subscriptions (name_key) values ('direct'); raise exception 'case no direct insert failed'; exception when insufficient_privilege then null; end;
  begin update public.acc_subscriptions set status = 'paused'; raise exception 'case no direct update failed'; exception when insufficient_privilege then null; end;
  -- live-safe (rls-live, 3 Dec): the live project has its own subscriptions, so the viewer is held to what the writer sees
  perform set_config('rls.subs_seen', (select count(*) from public.acc_subscriptions)::text, true);
end $$;

-- accounts.view without accounts.add: reads, never writes
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000201a02","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.acc_subscriptions) <> current_setting('rls.subs_seen')::int
     or (select count(*) from public.acc_subscriptions where name_key in ('figma pro', 'dokan pro (marketplace)', 'wp all import pro')) <> 3
  then raise exception 'case the viewer reads failed'; end if;
  begin perform public.acc_subs_set(array['figma pro'], '{"status":"paused"}'); raise exception 'case the viewer cannot write failed'; exception when insufficient_privilege then null; end;
  begin perform public.acc_subs_rename('figma pro', 'x'); raise exception 'case the viewer cannot rename failed'; exception when insufficient_privilege then null; end;
end $$;

-- no accounts.view: reads nothing
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000201a03","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.acc_subscriptions) <> 0 then raise exception 'case no accounts.view reads nothing failed'; end if;
end $$;

reset role;
do $$ begin
  if not exists (select 1 from public.data_wipe_map() where section = 'accounts' and tbl = 'acc_subscriptions') then raise exception 'case the wipe map takes it failed'; end if;
  raise notice 'rls_acc_subscriptions: ok';
end $$;

rollback;
