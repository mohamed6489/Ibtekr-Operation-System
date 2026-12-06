-- Tests for 0223 (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-autoreply-live.md, phase 2): «الرد الآلي» on live — the starters and
-- the page's own rules:
--   * the seed: 197 items (customers 48 · makers 28 · team 121), every one a shape ar_spec_ok takes, the roles by id (never a name), a
--     choice to a reply on an existing row, one «أول رسالة» reply per audience, and the settings row «ar» with the master switch off;
--   * ar_items_first_one: saving a reply as the first takes it off the others of its audience (only its own audience's);
--   * ar_hidden: cs.manage = F hides a customers' box, never the team's; cs.view = N reads none;
--   * ar_items_specs: the followers of a default in one request — under the member's own RLS (a team row by a non-admin stays), 300 at most;
--   * the change signal (the group «autoreply») on the items, the sub-sections and the deleted boxes.
-- Depends on 0001 … 0223. One transaction, rolled back; NOTICE 'rls_autoreply_seed: ok' only if every case passed. Live-safe: made-up
-- members; every change is rolled back.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000223a01', 'ar2-adm.dev@ibtekr.local', '0100223a01'),
  ('00000000-0000-4000-8000-000000223a02', 'ar2-cs.dev@ibtekr.local', '0100223a02'),
  ('00000000-0000-4000-8000-000000223a04', 'ar2-acc.dev@ibtekr.local', '0100223a04');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000223a01', 'أدمن الردود', 'ar2-adm.dev@ibtekr.local', '0100223a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000223a02', 'خدمة عملاء الردود', 'ar2-cs.dev@ibtekr.local', '0100223a02', 'cs', 'active'),
  ('00000000-0000-4000-8000-000000223a04', 'حسابات الردود', 'ar2-acc.dev@ibtekr.local', '0100223a04', 'accounts', 'active');

do $$
declare s jsonb;
begin
  -- the seed (its fixed ids — a live system may have more items of its own)
  if (select count(*) from public.ar_items where id::text like 'a2230000-%') <> 197 then raise exception 'case the 197 starters failed'; end if;
  if (select count(*) from public.ar_items where id::text like 'a2230000-%' and aud = 'customers') <> 48
    or (select count(*) from public.ar_items where id::text like 'a2230000-%' and aud = 'makers') <> 28
    or (select count(*) from public.ar_items where id::text like 'a2230000-%' and aud = 'team') <> 121 then raise exception 'case the starters by audience failed'; end if;
  if exists (select 1 from public.ar_items where id::text like 'a2230000-%' and not public.ar_spec_ok(kind, spec)) then raise exception 'case every starter''s shape failed'; end if;
  -- the roles by id: an approval's roles, the team and the after-team are ids of public.roles or «@self» / empty
  if exists (select 1 from public.ar_items i, jsonb_array_elements_text(coalesce(i.spec -> 'approval' -> 'roles', '[]'::jsonb)) r(v)
      where i.id::text like 'a2230000-%' and r.v <> '@self' and not exists (select 1 from public.roles where id = r.v)) then raise exception 'case the approval roles by id failed'; end if;
  if exists (select 1 from public.ar_items i where i.id::text like 'a2230000-%' and coalesce(i.spec ->> 'team', '') <> '' and not exists (select 1 from public.roles where id = i.spec ->> 'team'))
    then raise exception 'case the team by id failed'; end if;
  if exists (select 1 from public.ar_items i where i.id::text like 'a2230000-%' and coalesce(i.spec -> 'after' ->> 'team', '') <> '' and not exists (select 1 from public.roles where id = i.spec -> 'after' ->> 'team'))
    then raise exception 'case the after-team by id failed'; end if;
  -- no demo numbers: no starter names its channels (none = every number of its kind)
  if exists (select 1 from public.ar_items where id::text like 'a2230000-%' and spec ? 'channels') then raise exception 'case no demo channels failed'; end if;
  -- a choice to a reply points at an existing reply row
  if exists (select 1 from public.ar_items i, jsonb_array_elements(coalesce(i.spec -> 'choices', '[]'::jsonb)) c
      where i.id::text like 'a2230000-%' and c ->> 'to' like 'reply:%' and not exists (select 1 from public.ar_items r where r.id::text = substr(c ->> 'to', 7) and r.kind = 'reply'))
    then raise exception 'case a choice to a reply failed'; end if;
  -- one «أول رسالة» per audience
  if (select count(*) from public.ar_items where kind = 'reply' and (spec -> 'first') = 'true'::jsonb and aud = 'customers') <> 1
    or (select count(*) from public.ar_items where kind = 'reply' and (spec -> 'first') = 'true'::jsonb and aud = 'makers') <> 1 then raise exception 'case one first reply per audience failed'; end if;
  -- the settings row: the master switch off, the roles by id
  select data into s from public.settings where section = 'ar';
  if s is null or (s ->> 'live') <> 'false' then raise exception 'case the settings row with the master switch off failed'; end if;
  if (s -> 'unk' -> 'to' -> 'customers' ->> 0) <> 'cs' or (s -> 'def' -> 'teamReq' -> 'roles' ->> 0) <> '@self' then raise exception 'case the settings'' roles by id failed'; end if;
  -- the change signal on the three tables
  if (select count(*) from pg_trigger where tgname in ('ar_items_live', 'ar_subs_live', 'ar_hidden_live') and not tgisinternal) <> 3 then raise exception 'case the change signal failed'; end if;
end $$;

-- ---- خدمة العملاء (cs.manage = F)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000223a02","role":"authenticated","aal":"aal2"}';
do $$
declare was uuid; mine uuid; t uuid; n int;
begin
  -- «أول رسالة»: another customers' reply saved as the first takes it off the old one — the makers' first stays
  select id into was from public.ar_items where aud = 'customers' and kind = 'reply' and (spec -> 'first') = 'true'::jsonb;
  select id into mine from public.ar_items where aud = 'customers' and kind = 'reply' and id <> was order by sort limit 1;
  update public.ar_items set spec = jsonb_set(spec, '{first}', 'true'::jsonb) where id = mine;
  if (select (spec -> 'first') = 'true'::jsonb from public.ar_items where id = was) then raise exception 'case the first moves failed'; end if;
  if (select count(*) from public.ar_items where kind = 'reply' and (spec -> 'first') = 'true'::jsonb and aud = 'customers') <> 1 then raise exception 'case still one first reply failed'; end if;
  if (select count(*) from public.ar_items where kind = 'reply' and (spec -> 'first') = 'true'::jsonb and aud = 'makers') <> 1 then raise exception 'case the other audience''s first stays failed'; end if;
  -- «أقسام اتمسحت»: a customers' box, never the team's
  insert into public.ar_hidden (aud, kind, box) values ('customers', 'ask', 'orders');
  if not exists (select 1 from public.ar_hidden where aud = 'customers' and box = 'orders') then raise exception 'case cs hides a customers'' box failed'; end if;
  begin
    insert into public.ar_hidden (aud, kind, box) values ('team', 'ask', 'orders');
    raise exception 'case a team box by a non-admin refused failed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ar_hidden (aud, kind, box) values ('customers', 'ask', '<x>');
    raise exception 'case a box name with <> refused failed';
  exception when check_violation then null; end;
  -- the followers of a default: his own audience's rows change, the team's stay
  select id into t from public.ar_items where aud = 'team' and kind = 'req' order by sort limit 1;
  n := public.ar_items_specs(jsonb_build_array(
    jsonb_build_object('id', mine, 'spec', (select jsonb_set(spec, '{timing}', '{"mode":"wait","n":10,"unit":"m"}'::jsonb) from public.ar_items where id = mine)),
    jsonb_build_object('id', t, 'spec', (select jsonb_set(spec, '{timing}', '{"mode":"wait","n":10,"unit":"m"}'::jsonb) from public.ar_items where id = t))));
  if n <> 1 then raise exception 'case the followers under his RLS (got %) failed', n; end if;
  if (select spec -> 'timing' ->> 'mode' from public.ar_items where id = mine) <> 'wait' then raise exception 'case his row followed failed'; end if;
  if (select spec -> 'timing' ->> 'mode' from public.ar_items where id = t) = 'wait' then raise exception 'case the team''s row stays failed'; end if;
  begin
    perform public.ar_items_specs((select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'spec', '{}'::jsonb)) from generate_series(1, 301)));
    raise exception 'case 301 rows refused failed';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.ar_items_specs(jsonb_build_array(jsonb_build_object('id', mine, 'spec', '{"keys":[1]}'::jsonb)));
    raise exception 'case a follower''s bad shape refused failed';
  exception when check_violation then null; end;
end $$;

-- ---- الحسابات (cs.view = N): no box, no item
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000223a04","role":"authenticated","aal":"aal2"}';
do $$
begin
  if exists (select 1 from public.ar_hidden) then raise exception 'case cs.view = N reads no box failed'; end if;
  if public.ar_items_specs(jsonb_build_array(jsonb_build_object('id', (select '00000000-0000-4000-8000-000000000000'::uuid), 'spec', '{}'::jsonb)))  <> 0 then raise exception 'case nothing changes for cs.view = N failed'; end if;
end $$;

-- ---- the admin: the team's box and the team's followers
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000223a01","role":"authenticated","aal":"aal2"}';
do $$
declare t uuid;
begin
  insert into public.ar_hidden (aud, kind, box) values ('team', 'ask', 'orders');
  select id into t from public.ar_items where aud = 'team' and kind = 'req' order by sort limit 1;
  if public.ar_items_specs(jsonb_build_array(jsonb_build_object('id', t, 'spec', (select jsonb_set(spec, '{timing}', '{"mode":"wait","n":5,"unit":"m"}'::jsonb) from public.ar_items where id = t)))) <> 1
    then raise exception 'case the admin moves the team''s followers failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_autoreply_seed: ok'; end $$;
rollback;
