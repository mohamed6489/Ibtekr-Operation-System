-- 0400 — «الخطط والأفكار» (AM-001 — brief-AM-v3.md / answer-AM-v1.md، خطة docs/superpowers/plans/2026-12-29-marketing-assistants.md).
--
-- صفوت (29 ديسمبر): مساعد ميديا باير ومسؤول تسويق جوه مخ السيستم — واحد بياخد ميزانية ويختار المنتجات والجمهور والمنطقة ويطلّع خطة
-- كامبين، والتاني بيطلّع أفكار جديدة من الترندات والمعارض ويبني خطة (مقال · فيديو · كامبين · معرض) على ليفل البيزنس.
--
-- الجدول الواحد `mkt_plans`: الفكرة والخطة نفس الصف (الفكرة = خطة لسه ماتفصّلتش)، والحالة بتفرّق بينهم:
--   idea فكرة · draft مسودة · approved معتمدة · done خلصت · dropped اتشالت.
-- * الخطوات `steps` بشكل plan-work.js planClean، والكود `code` بشكل planCode (نفس «خطة-271226-1-k7q») — وده اللي بيركب على
--   `tickets.project` بتاع طلبات الفريق، فالخطة بتتتابع من الطلبات نفسها.
-- * `created_by` = العضو اللي طلب (زي أي كتابة)، و`agent_id` / `agent_at` = مين جهّزها وآخر مرة المساعد كتب فيها. المساعد بيكتب
--   و`agent_at` بيساوي `updated_at`؛ أي تعديل بإيد العضو بعدها بيغيّر `updated_at` لوحده، فكتابة المساعد الجاية بترجع `edited`
--   ومابتمسحش تعديل العضو. وخطة اتكتبت بالإيد من الأول (`agent_at` فاضي) المساعد مابيكتبش فوقها برضه.
-- * الصف الجديد `idea` أو `draft` (خطة متفصّلة بتبدأ مسودة)، وأي نقلة بعدها من `mkt_plan_status`.
-- * مفيش كتابة مباشرة: `mkt_plan_put` و`mkt_plan_status` و`mkt_plan_attach` بس (security definer، search_path، والصلاحية جوّه).
--   القراية `marketing.view ≠ N`، والكتابة `marketing.create = F`، و«اعتمد» محتاجة `marketing.publish = F`.
-- * الميزانية رقم تخطيط بالجنيه — مفيش أي كتابة على ميتا من هنا، ومفيش صرف.
-- Re-runnable.

create table if not exists public.mkt_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null check (char_length(btrim(code)) between 3 and 60 and code !~ '[<>]'),
  kind text not null check (kind in ('campaign', 'blog', 'vlog', 'event', 'print')),
  status text not null default 'idea' check (status in ('idea', 'draft', 'approved', 'done', 'dropped')),
  name text not null check (char_length(btrim(name)) between 1 and 120 and name !~ '[<>]'),
  idea text check (idea is null or (char_length(idea) <= 2000 and idea !~ '[<>]')),
  why text check (why is null or (char_length(why) <= 600 and why !~ '[<>]')),
  goal text check (goal is null or goal in ('منتج جديد', 'مجموعة جديدة', 'وعي بخدمة', 'عرض / خصم')),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) <= 6),
  products bigint[] not null default '{}' check (coalesce(array_length(products, 1), 0) <= 20),
  budget numeric(12,2) check (budget is null or (budget >= 0 and budget <= 1000000)),
  audience text check (audience is null or (char_length(audience) <= 600 and audience !~ '[<>]')),
  regions text[] not null default '{}' check (coalesce(array_length(regions, 1), 0) <= 27),
  from_day date,
  to_day date,
  pieces jsonb check (pieces is null or (jsonb_typeof(pieces) = 'object' and octet_length(pieces::text) <= 20000)),
  expect jsonb check (expect is null or (jsonb_typeof(expect) = 'object' and octet_length(expect::text) <= 2000)),
  steps jsonb check (steps is null or (jsonb_typeof(steps) = 'array' and octet_length(steps::text) <= 40000)),
  campaign_id uuid references public.mkt_campaigns (id) on delete set null,
  agent_id text check (agent_id is null or agent_id ~ '^[a-z][a-z0-9_]{1,30}$'),
  agent_at timestamptz,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint mkt_plans_days_ok check (from_day is null or to_day is null or to_day >= from_day)
);

create unique index if not exists mkt_plans_code_idx on public.mkt_plans (code);
create index if not exists mkt_plans_updated_idx on public.mkt_plans (updated_at desc);
create index if not exists mkt_plans_campaign_idx on public.mkt_plans (campaign_id) where campaign_id is not null;

comment on table public.mkt_plans is
  'خطة تسويق أو فكرة: الصف الواحد هو الفكرة وهي نفسها الخطة لما تتفصّل — الهدف والميزانية والجمهور والمناطق والمنتجات والتواريخ والخطوات، والكامبين اللي طلعت منه. مفيش صرف ولا كتابة على ميتا من هنا.';

alter table public.mkt_plans enable row level security;
revoke all on public.mkt_plans from anon, authenticated;
grant select on public.mkt_plans to authenticated;
grant all on public.mkt_plans to service_role;

drop policy if exists mkt_plans_select on public.mkt_plans;
create policy mkt_plans_select on public.mkt_plans for select to authenticated
  using ((select public.has_perm('marketing.view')) <> 'N');

-- ---------------------------------------------------------------- the server's stamp and the live signal

create or replace function public.mkt_plans_stamp() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now(); new.updated_at := now();
    if auth.uid() is not null then new.created_by := auth.uid(); new.updated_by := auth.uid(); end if;
    return new;
  end if;
  -- a deleted member: the foreign key empties created_by / updated_by itself (nothing else ever does) — the plan stays, not an edit
  if (new.created_by is null and old.created_by is not null) or (new.updated_by is null and old.updated_by is not null) then return new; end if;
  new.created_by := old.created_by; new.created_at := old.created_at;
  new.updated_at := now();
  if auth.uid() is not null then new.updated_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists mkt_plans_stamp on public.mkt_plans;
create trigger mkt_plans_stamp before insert or update on public.mkt_plans for each row execute function public.mkt_plans_stamp();

drop trigger if exists mkt_plans_notify on public.mkt_plans;
create trigger mkt_plans_notify after insert or update on public.mkt_plans for each statement execute function public.mkt_notify();

-- ---------------------------------------------------------------- the code (plan-work.js planCode, same shape)

-- p_n is a count(*): a bigint
create or replace function public.mkt_plan_code(p_day date, p_n bigint, p_rand text) returns text
language sql immutable set search_path = public as $$
  select 'خطة-' || to_char(p_day, 'DDMMYY') || '-' || greatest(least(coalesce(p_n, 1), 99), 1)::text
    || coalesce('-' || nullif(left(regexp_replace(lower(coalesce(p_rand, '')), '[^a-z0-9]', '', 'g'), 4), ''), '')
$$;

-- ---------------------------------------------------------------- put: a new plan / idea, or an edit of one

create or replace function public.mkt_plan_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_row public.mkt_plans; v_new public.mkt_plans;
  v_name text; v_kind text; v_idea text; v_why text; v_goal text;
  v_budget numeric; v_from date; v_to date; v_aud text;
  v_regions text[]; v_sources jsonb; v_products bigint[]; v_pieces jsonb; v_expect jsonb; v_steps jsonb;
  v_agent text; v_seen timestamptz; v_code text; v_status text; v_day date;
  v_try int := 0; v_tail text; v_back boolean := false;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('ok', false, 'error', 'invalid:input'); end if;
  if v_uid is null or not exists (select 1 from public.profiles pr where pr.id = v_uid and pr.status = 'active') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if (select public.has_perm('marketing.create')) <> 'F' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;

  if nullif(p ->> 'id', '') is not null then
    begin v_id := (p ->> 'id')::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'invalid:id'); end;
  end if;

  -- a new plan needs its name; an edit may send only what changed
  if v_id is null or p ? 'name' then
    v_name := btrim(coalesce(p ->> 'name', ''));
    if char_length(v_name) < 1 or char_length(v_name) > 120 or v_name ~ '[<>]' then return jsonb_build_object('ok', false, 'error', 'invalid:name'); end if;
  end if;
  -- an idea, or a plan written out (a draft): every other status is mkt_plan_status's
  v_status := coalesce(nullif(p ->> 'status', ''), 'idea');
  if v_status not in ('idea', 'draft') then return jsonb_build_object('ok', false, 'error', 'invalid:status'); end if;
  v_kind := coalesce(p ->> 'kind', 'campaign');
  if v_kind not in ('campaign', 'blog', 'vlog', 'event', 'print') then return jsonb_build_object('ok', false, 'error', 'invalid:kind'); end if;
  v_idea := nullif(btrim(coalesce(p ->> 'idea', '')), '');
  if v_idea is not null and (char_length(v_idea) > 2000 or v_idea ~ '[<>]') then return jsonb_build_object('ok', false, 'error', 'invalid:idea'); end if;
  v_why := nullif(btrim(coalesce(p ->> 'why', '')), '');
  if v_why is not null and (char_length(v_why) > 600 or v_why ~ '[<>]') then return jsonb_build_object('ok', false, 'error', 'invalid:why'); end if;
  v_goal := nullif(btrim(coalesce(p ->> 'goal', '')), '');
  if v_goal is not null and v_goal not in ('منتج جديد', 'مجموعة جديدة', 'وعي بخدمة', 'عرض / خصم') then return jsonb_build_object('ok', false, 'error', 'invalid:goal'); end if;
  if p ? 'budget' and nullif(p ->> 'budget', '') is not null then
    begin v_budget := round((p ->> 'budget')::numeric, 2); exception when others then return jsonb_build_object('ok', false, 'error', 'invalid:budget'); end;
    if v_budget < 0 or v_budget > 1000000 then return jsonb_build_object('ok', false, 'error', 'invalid:budget'); end if;
  end if;
  v_aud := nullif(btrim(coalesce(p ->> 'audience', '')), '');
  if v_aud is not null and (char_length(v_aud) > 600 or v_aud ~ '[<>]') then return jsonb_build_object('ok', false, 'error', 'invalid:audience'); end if;
  begin
    if p ? 'from_day' and nullif(p ->> 'from_day', '') is not null then v_from := (p ->> 'from_day')::date; end if;
    if p ? 'to_day' and nullif(p ->> 'to_day', '') is not null then v_to := (p ->> 'to_day')::date; end if;
  exception when others then return jsonb_build_object('ok', false, 'error', 'invalid:days'); end;
  if v_from is not null and v_to is not null and v_to < v_from then return jsonb_build_object('ok', false, 'error', 'invalid:days'); end if;

  -- the regions: codes of the site's own governorates (woo_states), never a free name
  if p ? 'regions' then
    if jsonb_typeof(p -> 'regions') <> 'array' then return jsonb_build_object('ok', false, 'error', 'invalid:regions'); end if;
    select coalesce(array_agg(distinct x), '{}') into v_regions from jsonb_array_elements_text(p -> 'regions') x;
    if coalesce(array_length(v_regions, 1), 0) > 27 then return jsonb_build_object('ok', false, 'error', 'invalid:regions'); end if;
    if exists (select 1 from unnest(v_regions) r where not exists (select 1 from public.woo_states s where s.code = r)) then
      return jsonb_build_object('ok', false, 'error', 'invalid:regions');
    end if;
  end if;

  -- the sources: up to six, each a title and an https address (what the idea leaned on)
  if p ? 'sources' then
    v_sources := p -> 'sources';
    if jsonb_typeof(v_sources) <> 'array' or jsonb_array_length(v_sources) > 6 then return jsonb_build_object('ok', false, 'error', 'invalid:sources'); end if;
    if exists (select 1 from jsonb_array_elements(v_sources) s
               where jsonb_typeof(s) <> 'object' or char_length(btrim(coalesce(s ->> 'title', ''))) not between 1 and 120
                 or coalesce(s ->> 'url', '') !~ '^https://[^\s<>"]+$' or char_length(coalesce(s ->> 'url', '')) > 500) then
      return jsonb_build_object('ok', false, 'error', 'invalid:sources');
    end if;
  end if;

  if p ? 'products' then
    if jsonb_typeof(p -> 'products') <> 'array' or jsonb_array_length(p -> 'products') > 20 then return jsonb_build_object('ok', false, 'error', 'invalid:products'); end if;
    begin select coalesce(array_agg((x)::bigint), '{}') into v_products from jsonb_array_elements_text(p -> 'products') x;
    exception when others then return jsonb_build_object('ok', false, 'error', 'invalid:products'); end;
    if exists (select 1 from unnest(v_products) x where x is null or x <= 0) then return jsonb_build_object('ok', false, 'error', 'invalid:products'); end if;
  end if;

  if p ? 'pieces' then
    v_pieces := p -> 'pieces';
    if jsonb_typeof(v_pieces) <> 'object' or octet_length(v_pieces::text) > 20000 then return jsonb_build_object('ok', false, 'error', 'invalid:pieces'); end if;
  end if;
  if p ? 'expect' then
    v_expect := p -> 'expect';
    if jsonb_typeof(v_expect) <> 'object' or octet_length(v_expect::text) > 2000 then return jsonb_build_object('ok', false, 'error', 'invalid:expect'); end if;
  end if;
  if p ? 'steps' then
    v_steps := p -> 'steps';
    if jsonb_typeof(v_steps) <> 'array' or octet_length(v_steps::text) > 40000 then return jsonb_build_object('ok', false, 'error', 'invalid:steps'); end if;
  end if;

  v_agent := nullif(btrim(coalesce(p ->> 'agent', '')), '');
  if v_agent is not null and v_agent !~ '^[a-z][a-z0-9_]{1,30}$' then return jsonb_build_object('ok', false, 'error', 'invalid:agent'); end if;
  -- a `seen` nobody can read is never «no check»: it matches no row
  if nullif(p ->> 'seen', '') is not null then
    begin v_seen := (p ->> 'seen')::timestamptz; exception when others then v_seen := '-infinity'; end;
  end if;

  if v_id is null then
    v_day := (now() at time zone 'Africa/Cairo')::date;
    loop
      v_try := v_try + 1;
      v_tail := substr(md5(random()::text || clock_timestamp()::text), 1, 4);
      v_code := public.mkt_plan_code(v_day, (select count(*) + 1 from public.mkt_plans where (created_at at time zone 'Africa/Cairo')::date = v_day), v_tail);
      begin
        insert into public.mkt_plans (code, kind, status, name, idea, why, goal, sources, products, budget, audience, regions, from_day, to_day, pieces, expect, steps, agent_id, agent_at)
        values (v_code, v_kind, v_status, v_name, v_idea, v_why, v_goal, coalesce(v_sources, '[]'::jsonb), coalesce(v_products, '{}'), v_budget, v_aud,
                coalesce(v_regions, '{}'), v_from, v_to, v_pieces, v_expect, v_steps, v_agent, case when v_agent is null then null else now() end)
        returning * into v_row;
        exit;
      exception when unique_violation then
        if v_try >= 5 then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
      end;
    end loop;
    return jsonb_build_object('ok', true, 'id', v_row.id, 'code', v_row.code, 'status', v_row.status, 'updated_at', v_row.updated_at);
  end if;

  select * into v_row from public.mkt_plans where id = v_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  -- the assistant writes over its own last write only: a plan written by hand, or edited by hand since, is the member's. Asked before
  -- `seen`: the card has to hear «edited» (its two buttons), not «stale»
  if v_agent is not null and v_row.agent_at is distinct from v_row.updated_at then
    return jsonb_build_object('ok', false, 'error', 'edited', 'updated_at', v_row.updated_at);
  end if;
  if v_seen is not null and v_seen <> v_row.updated_at then return jsonb_build_object('ok', false, 'error', 'stale', 'updated_at', v_row.updated_at); end if;
  -- one day sent alone is checked against the other one the row holds
  if (case when p ? 'to_day' then v_to else v_row.to_day end) < (case when p ? 'from_day' then v_from else v_row.from_day end) then
    return jsonb_build_object('ok', false, 'error', 'invalid:days');
  end if;

  -- a key the caller did not send is left as it is (a write from the assistant may name only what changed)
  v_new := v_row;
  v_new.name := coalesce(v_name, v_row.name);
  if p ? 'kind' then v_new.kind := v_kind; end if;
  if p ? 'idea' then v_new.idea := v_idea; end if;
  if p ? 'why' then v_new.why := v_why; end if;
  if p ? 'goal' then v_new.goal := v_goal; end if;
  if p ? 'sources' then v_new.sources := coalesce(v_sources, '[]'::jsonb); end if;
  if p ? 'products' then v_new.products := coalesce(v_products, '{}'); end if;
  if p ? 'budget' then v_new.budget := v_budget; end if;
  if p ? 'audience' then v_new.audience := v_aud; end if;
  if p ? 'regions' then v_new.regions := coalesce(v_regions, '{}'); end if;
  if p ? 'from_day' then v_new.from_day := v_from; end if;
  if p ? 'to_day' then v_new.to_day := v_to; end if;
  if p ? 'pieces' then v_new.pieces := v_pieces; end if;
  if p ? 'expect' then v_new.expect := v_expect; end if;
  if p ? 'steps' then v_new.steps := v_steps; end if;

  -- an approved plan goes back to a draft when its money, its products or its days change (the approval was for the old numbers), and on
  -- any change at all by a member who may not approve: an approval never stands over words its approver has not seen
  if v_row.status = 'approved' and v_new is distinct from v_row and (
       (v_new.budget, v_new.products, v_new.from_day, v_new.to_day) is distinct from (v_row.budget, v_row.products, v_row.from_day, v_row.to_day)
       or coalesce((select public.has_perm('marketing.publish')), '') <> 'F') then
    v_back := true; v_new.status := 'draft';
  elsif v_row.status = 'idea' and v_status = 'draft' then -- an idea written out becomes a draft in the same write
    v_new.status := 'draft';
  end if;
  if v_agent is not null then v_new.agent_id := v_agent; v_new.agent_at := now(); end if;

  update public.mkt_plans set kind = v_new.kind, status = v_new.status, name = v_new.name, idea = v_new.idea, why = v_new.why, goal = v_new.goal,
    sources = v_new.sources, products = v_new.products, budget = v_new.budget, audience = v_new.audience, regions = v_new.regions,
    from_day = v_new.from_day, to_day = v_new.to_day, pieces = v_new.pieces, expect = v_new.expect, steps = v_new.steps,
    agent_id = v_new.agent_id, agent_at = v_new.agent_at
  where id = v_id
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'code', v_row.code, 'status', v_row.status, 'updated_at', v_row.updated_at, 'back_to_draft', v_back);
end $$;

-- ---------------------------------------------------------------- the status: the member's, and «اعتمد» needs marketing.publish

create or replace function public.mkt_plan_status(p_id uuid, p_status text, p_seen timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.mkt_plans;
begin
  if v_uid is null or not exists (select 1 from public.profiles pr where pr.id = v_uid and pr.status = 'active') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if (select public.has_perm('marketing.create')) <> 'F' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_status is null or p_status not in ('idea', 'draft', 'approved', 'done', 'dropped') then return jsonb_build_object('ok', false, 'error', 'invalid:status'); end if;
  if p_status = 'approved' and (select public.has_perm('marketing.publish')) <> 'F' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;

  select * into v_row from public.mkt_plans where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if p_seen is not null and p_seen <> v_row.updated_at then return jsonb_build_object('ok', false, 'error', 'stale', 'updated_at', v_row.updated_at); end if;
  if p_status = v_row.status then return jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status, 'updated_at', v_row.updated_at); end if;
  if not (
       (v_row.status = 'idea' and p_status in ('draft', 'dropped'))
    or (v_row.status = 'draft' and p_status in ('approved', 'dropped'))
    or (v_row.status = 'approved' and p_status in ('done', 'draft', 'dropped'))
    or (v_row.status = 'done' and p_status in ('draft', 'dropped'))
    or (v_row.status = 'dropped' and p_status in ('draft'))
  ) then return jsonb_build_object('ok', false, 'error', 'invalid:status'); end if;

  update public.mkt_plans set status = p_status where id = p_id returning * into v_row;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status, 'updated_at', v_row.updated_at);
end $$;

-- ---------------------------------------------------------------- the campaign a plan becomes (one, never two)

create or replace function public.mkt_plan_attach(p_id uuid, p_campaign uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.mkt_plans;
begin
  if v_uid is null or not exists (select 1 from public.profiles pr where pr.id = v_uid and pr.status = 'active') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if (select public.has_perm('marketing.create')) <> 'F' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_campaign is null or not exists (select 1 from public.mkt_campaigns c where c.id = p_campaign and c.archived_at is null) then
    return jsonb_build_object('ok', false, 'error', 'invalid:campaign');
  end if;
  select * into v_row from public.mkt_plans where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  -- the plan keeps its campaign — unless that one was archived: then the new one takes its place
  if v_row.campaign_id <> p_campaign and exists (select 1 from public.mkt_campaigns c where c.id = v_row.campaign_id and c.archived_at is null) then
    return jsonb_build_object('ok', true, 'campaign_id', v_row.campaign_id, 'kept', true);
  end if;
  update public.mkt_plans set campaign_id = p_campaign where id = p_id returning * into v_row;
  return jsonb_build_object('ok', true, 'campaign_id', v_row.campaign_id, 'kept', false);
end $$;

-- the server's functions only through their own checks; the client never calls them as anon
revoke execute on function public.mkt_plans_stamp() from public, anon, authenticated;
revoke execute on function public.mkt_plan_code(date, bigint, text) from public, anon, authenticated;
revoke execute on function public.mkt_plan_put(jsonb) from public, anon;
revoke execute on function public.mkt_plan_status(uuid, text, timestamptz) from public, anon;
revoke execute on function public.mkt_plan_attach(uuid, uuid) from public, anon;
grant execute on function public.mkt_plan_put(jsonb) to authenticated, service_role;
grant execute on function public.mkt_plan_status(uuid, text, timestamptz) to authenticated, service_role;
grant execute on function public.mkt_plan_attach(uuid, uuid) to authenticated, service_role;

-- «مسح البيانات»: الجدول بتاع قسم التسويق (آخر تعريف للدالة هو اللي بيتعدّل — مش إعادة كتابة)
do $wipe$
declare d text;
begin
  select pg_get_functiondef('public.data_wipe_map()'::regprocedure) into d;
  if d is null or d like '%mkt_plans%' then return; end if;
  d := replace(d, ') v(section, tbl)', $$, ('marketing', 'mkt_plans')$$ || ') v(section, tbl)');
  if d not like '%mkt_plans%' then raise exception '0400: data_wipe_map has no values list to extend'; end if;
  execute d;
end $wipe$;
