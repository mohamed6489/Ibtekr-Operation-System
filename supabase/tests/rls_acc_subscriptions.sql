-- Tests for 0203 (Safwat 2 Dec — the subscriptions page: stop, hold for a month / two / a year, delete, the renewal cycle — any length from 0205): the state of
-- a subscription by its name; read with accounts.view, written only through acc_subs_set / acc_subs_rename with accounts.add F; a hold
-- needs a day after today and within 3 years; the patch's keys only; a rename moves the row (a row under the new name wins).
-- Depends on 0001 … 0205. One transaction, rolled back; NOTICE 'rls_acc_subscriptions: ok' only if every case passed.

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
  -- 0205: any length — N days / weeks / months / years within the limits; the first words still accepted
  perform public.acc_subs_set(array['n8n'], '{"cycle":"45d"}');
  if (select cycle from public.acc_subscriptions where name_key = 'n8n') <> '45d' then raise exception 'case a custom cycle (45 days) failed'; end if;
  perform public.acc_subs_set(array['n8n'], '{"cycle":"6m"}');
  begin perform public.acc_subs_set(array['n8n'], '{"cycle":"37m"}'); raise exception 'case 37 months refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['n8n'], '{"cycle":"0d"}'); raise exception 'case 0 days refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.acc_subs_set(array['n8n'], '{"cycle":"11y"}'); raise exception 'case 11 years refused failed'; exception when invalid_parameter_value then null; end;
  if (select cycle from public.acc_subscriptions where name_key = 'n8n') <> '6m' then raise exception 'case a refused cycle kept the stored one failed'; end if;
  -- a rename moves the row; a row under the new name wins
  if not public.acc_subs_rename('Figma', 'Figma Pro') then raise exception 'case rename moved failed'; end if;
  if not exists (select 1 from public.acc_subscriptions where name_key = 'figma pro' and cycle = 'month') or exists (select 1 from public.acc_subscriptions where name_key = 'figma') then raise exception 'case rename keeps the state failed'; end if;
  if public.acc_subs_rename('n8n', 'figma pro') then raise exception 'case rename onto an existing one failed'; end if;
  if exists (select 1 from public.acc_subscriptions where name_key = 'n8n') or (select cycle from public.acc_subscriptions where name_key = 'figma pro') <> 'month' then raise exception 'case the existing row wins failed'; end if;
  -- no direct write
  begin insert into public.acc_subscriptions (name_key) values ('direct'); raise exception 'case no direct insert failed'; exception when insufficient_privilege then null; end;
  begin update public.acc_subscriptions set status = 'paused'; raise exception 'case no direct update failed'; exception when insufficient_privilege then null; end;
end $$;

-- accounts.view without accounts.add: reads, never writes
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000201a02","role":"authenticated"}';
do $$ begin
  if (select count(*) from public.acc_subscriptions) <> 1 then raise exception 'case the viewer reads failed'; end if;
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
