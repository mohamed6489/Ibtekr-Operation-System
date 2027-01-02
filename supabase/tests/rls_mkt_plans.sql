-- Tests for 0400 (AM-001 — «الخطط والأفكار»، brief-AM-v3.md / answer-AM-v1.md):
--   * the table is read-only for a member: select with marketing.view, no insert / update / delete at all;
--   * mkt_plan_put writes only for marketing.create F, and the new row starts «فكرة» with a planCode-shaped code;
--   * the server's checks: a region outside woo_states and an http source are refused;
--   * «اعتمد» is marketing.publish F's — a member without it is refused, the admin's goes through;
--   * an approved plan whose money / products / days change goes back to «مسودة», and on any change by a member who may not approve;
--   * `seen` that is not the row's updated_at → stale; the assistant's write after a member's own edit → edited;
--   * mkt_plan_attach links one campaign and never replaces it with another, except one that was archived;
--   * an edit sends only what changed; a plan made by hand is never the assistant's; a deleted member leaves the plan as it was.
-- Depends on 0001 … 0400. One transaction, rolled back; NOTICE 'rls_mkt_plans: ok' only if every case passed.

begin;

insert into public.woo_states (code, name) values ('EG-01', 'القاهرة'), ('EG-02', 'الجيزة') on conflict (code) do nothing; -- the sync fills it on live

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000400a01', 'plans-mkt.dev@ibtekr.local', '0100400a01'),
  ('00000000-0000-4000-8000-000000400a02', 'plans-boss.dev@ibtekr.local', '0100400a02'),
  ('00000000-0000-4000-8000-000000400a03', 'plans-out.dev@ibtekr.local', '0100400a03');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000400a01', 'ميديا باير التجربة', 'plans-mkt.dev@ibtekr.local', '0100400a01', 'viewer', 'active', '{"marketing.view":"F","marketing.create":"F"}'),
  ('00000000-0000-4000-8000-000000400a02', 'مدير التجربة', 'plans-boss.dev@ibtekr.local', '0100400a02', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000400a03', 'بره التسويق', 'plans-out.dev@ibtekr.local', '0100400a03', 'viewer', 'active', '{}');

-- ---------------------------------------------------------------- a member who creates but does not publish
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000400a01","role":"authenticated"}';
do $$
declare r jsonb; v_id uuid; v_code text; v_seen timestamptz;
begin
  -- a plan by hand: «فكرة» first, with the code's own shape
  r := public.mkt_plan_put('{"name":"كامبين المكرمية","kind":"campaign","idea":"لوحة مكرمية للصالون","why":"ترند","goal":"منتج جديد","budget":3000,"audience":"ستات 25–45","regions":["EG-01","EG-02"],"from_day":"2026-12-30","to_day":"2027-01-10","sources":[{"title":"ترند","url":"https://example.com/trend"}]}');
  if r ->> 'ok' <> 'true' or (r ->> 'status') <> 'idea' then raise exception 'case a plan by hand is saved as an idea failed (%)', r; end if;
  v_id := (r ->> 'id')::uuid; v_code := r ->> 'code';
  if v_code !~ ('^خطة-' || to_char((now() at time zone 'Africa/Cairo')::date, 'DDMMYY') || '-1-[a-z0-9]{4}$') then raise exception 'case the code is planCode''s shape failed (%)', v_code; end if;
  if not exists (select 1 from public.mkt_plans where id = v_id and created_by = auth.uid() and budget = 3000 and regions = array['EG-01','EG-02']) then
    raise exception 'case the row holds what was written failed';
  end if;

  -- the server's checks: a region that is not a governorate, and a source that is not https
  r := public.mkt_plan_put('{"name":"خطة","kind":"campaign","regions":["XX-9"]}');
  if r ->> 'error' is distinct from 'invalid:regions' then raise exception 'case a made-up region is refused failed (%)', r; end if;
  r := public.mkt_plan_put('{"name":"خطة","kind":"campaign","sources":[{"title":"x","url":"http://example.com"}]}');
  if r ->> 'error' is distinct from 'invalid:sources' then raise exception 'case an http source is refused failed (%)', r; end if;

  -- a plan written out starts as a draft; no other status comes in with a new row
  r := public.mkt_plan_put('{"name":"خطة متفصّلة","kind":"blog","status":"draft"}');
  if r ->> 'ok' <> 'true' or r ->> 'status' <> 'draft' or r ->> 'code' !~ '-2-[a-z0-9]{4}$' then raise exception 'case a plan written out starts as a draft failed (%)', r; end if;
  r := public.mkt_plan_put('{"name":"خطة","kind":"campaign","status":"approved"}');
  if r ->> 'error' is distinct from 'invalid:status' then raise exception 'case a new row is never approved failed (%)', r; end if;
  r := public.mkt_plan_put('{"name":"خطة","kind":"campaign","products":[0]}');
  if r ->> 'error' is distinct from 'invalid:products' then raise exception 'case a product with no number is refused failed (%)', r; end if;

  -- an edit sends only what changed: the rest stays, and one day alone is checked against the other
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'audience', 'ستات 30–50'));
  if r ->> 'ok' <> 'true' or not exists (select 1 from public.mkt_plans where id = v_id and name = 'كامبين المكرمية' and audience = 'ستات 30–50' and budget = 3000 and status = 'idea') then
    raise exception 'case an edit keeps what it did not send failed (%)', r; end if;
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'from_day', '2027-02-01'));
  if r ->> 'error' is distinct from 'invalid:days' then raise exception 'case a first day after the last is refused failed (%)', r; end if;

  -- a plan written by hand is never the assistant's to write over
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'idea', 'كلام المساعد', 'agent', 'buyer'));
  if r ->> 'error' is distinct from 'edited' or (select idea from public.mkt_plans where id = v_id) <> 'لوحة مكرمية للصالون' then
    raise exception 'case the assistant never writes over a plan made by hand failed (%)', r; end if;

  -- the moves: a draft is theirs, «اعتمد» is not
  select updated_at into v_seen from public.mkt_plans where id = v_id;
  r := public.mkt_plan_status(v_id, 'draft', v_seen);
  if r ->> 'ok' <> 'true' or r ->> 'status' <> 'draft' then raise exception 'case a member makes it a draft failed (%)', r; end if;
  select updated_at into v_seen from public.mkt_plans where id = v_id;
  r := public.mkt_plan_status(v_id, 'approved', v_seen);
  if r ->> 'error' is distinct from 'forbidden' then raise exception 'case «اعتمد» without marketing.publish is refused failed (%)', r; end if;

  -- a seen that is not the row's own → stale
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'name', 'كامبين المكرمية', 'kind', 'campaign', 'seen', '2020-01-01T00:00:00Z'));
  if r ->> 'error' is distinct from 'stale' then raise exception 'case a stale write is refused failed (%)', r; end if;
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'name', 'كامبين المكرمية', 'seen', 'مش تاريخ'));
  if r ->> 'error' is distinct from 'stale' then raise exception 'case a seen nobody can read is not «no check» failed (%)', r; end if;

  -- a campaign of the plan, and the link never moves to a second one
  insert into public.mkt_campaigns (name, goal, step, state) values ('كامبين من خطة', 'منتج جديد', 1, '{}') returning id into v_id;
  r := public.mkt_plan_attach((select id from public.mkt_plans where code = v_code), v_id);
  if r ->> 'ok' <> 'true' or (r ->> 'campaign_id')::uuid <> v_id then raise exception 'case the campaign is linked failed (%)', r; end if;
  declare v_two uuid;
  begin
    insert into public.mkt_campaigns (name, goal, step, state) values ('كامبين تانية', 'منتج جديد', 1, '{}') returning id into v_two;
    r := public.mkt_plan_attach((select id from public.mkt_plans where code = v_code), v_two);
    if r ->> 'ok' <> 'true' or (r ->> 'kept') <> 'true' or (r ->> 'campaign_id')::uuid <> v_id then
      raise exception 'case a second campaign never replaces the first failed (%)', r; end if;
    update public.mkt_campaigns set archived_at = now() where id = v_id;
    r := public.mkt_plan_attach((select id from public.mkt_plans where code = v_code), v_two);
    if r ->> 'ok' <> 'true' or (r ->> 'kept') <> 'false' or (r ->> 'campaign_id')::uuid <> v_two then
      raise exception 'case an archived campaign gives its place failed (%)', r; end if;
  end;

  -- the table itself takes no write from a member
  begin insert into public.mkt_plans (code, kind, name) values ('خطة-000000-1-zzzz', 'campaign', 'مزوّرة'); raise exception 'case a member inserts directly failed';
  exception when insufficient_privilege then null; end;
  begin update public.mkt_plans set status = 'approved' where code = v_code; raise exception 'case a member approves directly failed';
  exception when insufficient_privilege then null; end;
  begin delete from public.mkt_plans where code = v_code; raise exception 'case a member deletes directly failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ---------------------------------------------------------------- the admin: «اعتمد»، والرجوع لمسودة، وكتابة المساعد
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000400a02","role":"authenticated"}';
do $$
declare r jsonb; v_id uuid; v_seen timestamptz;
begin
  select id, updated_at into v_id, v_seen from public.mkt_plans where name = 'كامبين المكرمية';
  r := public.mkt_plan_status(v_id, 'approved', v_seen);
  if r ->> 'ok' <> 'true' or r ->> 'status' <> 'approved' then raise exception 'case the admin approves failed (%)', r; end if;

  -- who may approve fixes a word and the approval stands; a member who may not: the same save changes nothing, a new word is a draft again
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'idea', 'لوحة مكرمية كبيرة للصالون'));
  if r ->> 'status' <> 'approved' or (r ->> 'back_to_draft') <> 'false' then raise exception 'case the approver''s own word keeps the approval failed (%)', r; end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000400a01","role":"authenticated"}', true);
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'idea', 'لوحة مكرمية كبيرة للصالون', 'name', 'كامبين المكرمية'));
  if r ->> 'status' <> 'approved' then raise exception 'case a save that changed nothing keeps the approval failed (%)', r; end if;
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'idea', 'فكرة تانية خالص بعد الاعتماد'));
  if r ->> 'status' <> 'draft' or (r ->> 'back_to_draft') <> 'true' then raise exception 'case new words by a member who may not approve go back to draft failed (%)', r; end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000400a02","role":"authenticated"}', true);
  r := public.mkt_plan_status(v_id, 'approved', null);
  if r ->> 'status' <> 'approved' then raise exception 'case the admin approves the new words failed (%)', r; end if;

  -- an approved plan that changes its money goes back to a draft
  select updated_at into v_seen from public.mkt_plans where id = v_id;
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'name', 'كامبين المكرمية', 'kind', 'campaign', 'budget', 5000, 'seen', v_seen));
  if r ->> 'ok' <> 'true' or r ->> 'status' <> 'draft' or (r ->> 'back_to_draft') <> 'true' then
    raise exception 'case a change of money after approval goes back to draft failed (%)', r; end if;

  -- the assistant writes, the member edits by hand, the assistant writes again → edited (the member's edit stands)
  select updated_at into v_seen from public.mkt_plans where id = v_id;
  r := public.mkt_plan_put('{"name":"خطة الباير","kind":"campaign","status":"draft","idea":"أول كلام","budget":3000,"agent":"buyer"}');
  v_id := (r ->> 'id')::uuid; v_seen := (r ->> 'updated_at')::timestamptz;
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'name', 'كامبين المكرمية', 'kind', 'campaign', 'idea', 'فكرة الميديا باير', 'agent', 'buyer', 'seen', v_seen));
  if r ->> 'ok' <> 'true' then raise exception 'case the assistant writes over its own failed (%)', r; end if;
  if (select agent_id from public.mkt_plans where id = v_id) <> 'buyer' or (select agent_at from public.mkt_plans where id = v_id) is null then
    raise exception 'case the assistant is stamped failed'; end if;
  select updated_at into v_seen from public.mkt_plans where id = v_id;
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'name', 'كامبين المكرمية', 'kind', 'campaign', 'idea', 'كلام صفوت بإيده', 'seen', v_seen));
  if r ->> 'ok' <> 'true' then raise exception 'case the member edits after the assistant failed (%)', r; end if;
end $$;
-- the whole test is one transaction (one now()): the assistant's stamp is moved back a minute, as it is between two real requests
reset role;
alter table public.mkt_plans disable trigger mkt_plans_stamp;
update public.mkt_plans set agent_at = agent_at - interval '1 minute' where agent_id = 'buyer';
alter table public.mkt_plans enable trigger mkt_plans_stamp;
set local role authenticated;
do $$
declare r jsonb; v_id uuid; v_seen timestamptz;
begin
  select id, agent_at into v_id, v_seen from public.mkt_plans where agent_id = 'buyer';
  r := public.mkt_plan_put(jsonb_build_object('id', v_id, 'name', 'كامبين المكرمية', 'kind', 'campaign', 'idea', 'المساعد تاني', 'agent', 'buyer', 'seen', v_seen));
  if r ->> 'error' is distinct from 'edited' then raise exception 'case the assistant never writes over the member''s edit failed (%)', r; end if;
  if (select idea from public.mkt_plans where id = v_id) <> 'كلام صفوت بإيده' then raise exception 'case the member''s words stand failed'; end if;
end $$;

-- ---------------------------------------------------------------- someone outside marketing
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000400a03","role":"authenticated"}';
do $$
declare r jsonb; n int;
begin
  select count(*) into n from public.mkt_plans;
  if n <> 0 then raise exception 'case a member without marketing.view reads nothing failed (%)', n; end if;
  r := public.mkt_plan_put('{"name":"خطة","kind":"campaign"}');
  if r ->> 'error' is distinct from 'forbidden' then raise exception 'case writing without marketing.create is refused failed (%)', r; end if;
end $$;

-- ---------------------------------------------------------------- a member whose account is deleted: the plan stays, and nobody «edited» it
reset role;
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000400a04', 'plans-left.dev@ibtekr.local', '0100400a04');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000400a04', 'عضو ساب الشغل', 'plans-left.dev@ibtekr.local', '0100400a04', 'viewer', 'active', '{"marketing.view":"F","marketing.create":"F"}');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000400a04","role":"authenticated"}';
do $$
declare v_id uuid; v_at timestamptz;
begin
  v_id := (public.mkt_plan_put('{"name":"خطة عضو ساب الشغل","kind":"campaign"}') ->> 'id')::uuid;
  alter table public.mkt_plans disable trigger mkt_plans_stamp;
  update public.mkt_plans set updated_at = updated_at - interval '1 day' where id = v_id returning updated_at into v_at;
  alter table public.mkt_plans enable trigger mkt_plans_stamp;
  delete from auth.users where id = '00000000-0000-4000-8000-000000400a04';
  if not exists (select 1 from public.mkt_plans where id = v_id and created_by is null and updated_by is null and updated_at = v_at) then
    raise exception 'case a deleted member leaves the plan as it was failed'; end if;
  if not exists (select 1 from public.data_wipe_map() where section = 'marketing' and tbl = 'mkt_plans') then
    raise exception 'case «مسح البيانات» knows the table failed'; end if;
end $$;

-- ---------------------------------------------------------------- the server's only
do $$ begin
  if has_function_privilege('anon', 'public.mkt_plan_put(jsonb)', 'EXECUTE')
     or has_function_privilege('anon', 'public.mkt_plan_status(uuid, text, timestamptz)', 'EXECUTE')
     or has_function_privilege('anon', 'public.mkt_plan_attach(uuid, uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.mkt_plan_code(date, bigint, text)', 'EXECUTE') then
    raise exception 'case anon cannot call the plans functions failed';
  end if;
end $$;

do $$ begin raise notice 'rls_mkt_plans: ok'; end $$;
rollback;
