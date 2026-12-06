-- 0222 — «الرد الآلي» على الحي — المرحلة 1: الداتابيز (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-autoreply-live.md: «طبق علي الحي
-- علي طول»). The prototype v35's model in tables; nothing here sends anything, and nothing reads it yet but the page (phase 2) and the
-- engine (phase 3). Here:
--   * ar_subs — the custom sub-sections of a tab (an audience × a kind), by name and order
--   * ar_items — every reply / inquiry / request: its audience (customers · makers · team), its kind (reply · ask · req), its name, its
--     sub-section, and `spec` — the element and the data type, the modes, the keywords in Arabic and English, the text, the choices, the
--     steps, the approval, the send time and the channels (the page's shape, checked by ar_spec_ok on its kinds and sizes); the reading
--     cs.view ≠ N, the writing cs.manage = F for the customers' and the makers', the admin's for the team's
--   * ar_approvals — «مستني موافقة»: a request after its «تأكيد» and who approves it (the roles' ids × the level, the same rule as the
--     alerts' recipients — notif_rule_reaches), its channels, timeout and after-events; no member reads the table: ar_approvals_list()
--   * ar_learned — «السيستم اتعلّم»: the message nobody understood (its digits masked by the engine) and the suggestion; the team's for the
--     admin only (the team's conversations are — 0215); ar_learned_decide() for the decision
--   * ar_runs — the engine's log, no text; ar_states — where a conversation stands in a flow (the server's only)
--   * ar_settings() — the settings row «ar» (the admin writes it as every settings row) for whoever reads the page
--   * decision 4: the old rules and templates go (7 + 7 — the six «(تجريبي)» and «رسالة الأوردر الجديد»; the customer's order-status
--     messages are the alerts' since 0217); the quick replies stay, and twelve more for the team (no number, no policy — Safwat: «خليها
--     وضيف اكتر عشان يسهل علي الفريق»)
--   * data_wipe_map (0213's + the four data tables in «cs») and data_cleanup (0213's + their periods)
-- Re-runnable.

-- ---------------------------------------------------------------- the shapes
-- a keyword list: up to 60 strings of 1–60 characters
create or replace function public.ar_words_ok(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select p is null or (jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 60
    and not exists (select 1 from jsonb_array_elements(p) e where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and 60))
$$;
revoke execute on function public.ar_words_ok(jsonb) from public, anon;
grant execute on function public.ar_words_ok(jsonb) to authenticated, service_role;

-- an item's spec: an object of the page's kinds and sizes (the meaning — the elements, the modes, the roles — is the page's and the engine's)
create or replace function public.ar_spec_ok(p_kind text, p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(p) = 'object' and octet_length(p::text) <= 24000
    and public.ar_words_ok(p -> 'keys') and public.ar_words_ok(p -> 'keysEn')
    and (p -> 'text' is null or (jsonb_typeof(p -> 'text') = 'string' and char_length(p ->> 'text') <= 1500))
    and (p -> 'textEn' is null or (jsonb_typeof(p -> 'textEn') = 'string' and char_length(p ->> 'textEn') <= 1500))
    and (p -> 'choices' is null or (jsonb_typeof(p -> 'choices') = 'array' and jsonb_array_length(p -> 'choices') <= 8
      and not exists (select 1 from jsonb_array_elements(p -> 'choices') c where jsonb_typeof(c) <> 'object'
        or char_length(coalesce(c ->> 'label', '')) not between 1 and 60 or char_length(coalesce(c ->> 'to', '')) not between 1 and 80)))
    and (p -> 'modes' is null or jsonb_typeof(p -> 'modes') = 'array')
    and (p -> 'channels' is null or jsonb_typeof(p -> 'channels') = 'array')
    and (p -> 'approval' is null or jsonb_typeof(p -> 'approval') = 'object')
    and (p -> 'timing' is null or jsonb_typeof(p -> 'timing') = 'object')
    and (p_kind <> 'req' or p -> 'how' is null or p ->> 'how' in ('steps', 'link', 'both'))
$$;
revoke execute on function public.ar_spec_ok(text, jsonb) from public, anon;
grant execute on function public.ar_spec_ok(text, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- the items
create table if not exists public.ar_subs (
  id uuid primary key default gen_random_uuid(),
  aud text not null check (aud in ('customers', 'makers', 'team')),
  kind text not null check (kind in ('reply', 'ask', 'req')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  sort int not null default 0,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.ar_items (
  id uuid primary key default gen_random_uuid(),
  aud text not null check (aud in ('customers', 'makers', 'team')),
  kind text not null check (kind in ('reply', 'ask', 'req')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  sub_id uuid references public.ar_subs on delete set null,
  spec jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort int not null default 0,
  created_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles,
  updated_at timestamptz not null default now(),
  constraint ar_items_spec check (public.ar_spec_ok(kind, spec))
);
create index if not exists ar_items_aud on public.ar_items (aud, kind, sort);

create or replace function public.ar_items_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then new.updated_by := auth.uid(); end if;
  return new;
end $$;
revoke execute on function public.ar_items_touch() from public, anon;
grant execute on function public.ar_items_touch() to authenticated, service_role;
drop trigger if exists ar_items_touch on public.ar_items;
create trigger ar_items_touch before update on public.ar_items for each row execute function public.ar_items_touch();

-- ---------------------------------------------------------------- «مستني موافقة»
create table if not exists public.ar_approvals (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.ar_items on delete set null,
  aud text not null check (aud in ('customers', 'makers', 'team')),
  conversation_id uuid references public.cs_conversations on delete set null,
  customer_id uuid references public.cs_customers on delete set null,
  vendor_id uuid references public.vendors on delete set null,
  member_id uuid references public.profiles on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 8000),
  roles text[] not null default '{}',
  level text not null default 'manager' check (level in ('manager', 'employee', 'all')),
  channels text[] not null default '{bell,wa}' check (channels <@ array['bell', 'email', 'wa']),
  after text[] not null default '{}' check (after <@ array['remind', 'mgr', 'admin', 'auto']),
  timeout_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired', 'done', 'cancelled')),
  decided_by uuid references public.profiles on delete set null,
  decided_at timestamptz,
  note text check (note is null or char_length(note) <= 300),
  ticket_id bigint references public.tickets on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ar_approvals_open on public.ar_approvals (status, timeout_at) where status in ('pending', 'approved');

-- ---------------------------------------------------------------- «السيستم اتعلّم» · the log · the flows
create table if not exists public.ar_learned (
  id uuid primary key default gen_random_uuid(),
  aud text not null check (aud in ('customers', 'makers', 'team')),
  message text not null check (char_length(btrim(message)) between 1 and 500),
  how text not null check (how in ('ai', 'menu', 'human', 'mgr', 'ext')),
  reply text check (reply is null or char_length(reply) <= 1500),
  suggestion jsonb not null default '{}'::jsonb check (jsonb_typeof(suggestion) = 'object' and octet_length(suggestion::text) <= 8000),
  conversation_id uuid references public.cs_conversations on delete set null,
  status text not null default 'pending' check (status in ('pending', 'added', 'dismissed')),
  decided_by uuid references public.profiles on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ar_learned_open on public.ar_learned (aud, created_at desc) where status = 'pending';

create table if not exists public.ar_runs (
  id bigint generated by default as identity primary key,
  at timestamptz not null default now(),
  aud text not null check (aud in ('customers', 'makers', 'team')),
  channel text check (channel is null or char_length(channel) <= 40),
  conversation_id uuid references public.cs_conversations on delete set null,
  item_id uuid references public.ar_items on delete set null,
  what text not null check (what in ('reply', 'ask', 'req', 'menu', 'handoff', 'ext', 'unknown', 'outside', 'hold', 'scope', 'approval', 'sheet')),
  result text not null check (result in ('sent', 'queued', 'held', 'skipped', 'failed')),
  code text check (code is null or char_length(code) <= 60),
  meta jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and octet_length(meta::text) <= 2000)
);
create index if not exists ar_runs_at on public.ar_runs (at desc);
create index if not exists ar_runs_aud on public.ar_runs (aud, at desc);

create table if not exists public.ar_states (
  conversation_id uuid primary key references public.cs_conversations on delete cascade,
  item_id uuid references public.ar_items on delete set null,
  step int not null default 0,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 8000),
  flags jsonb not null default '{}'::jsonb check (jsonb_typeof(flags) = 'object' and octet_length(flags::text) <= 2000),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS · grants
alter table public.ar_subs enable row level security;
alter table public.ar_items enable row level security;
alter table public.ar_approvals enable row level security;
alter table public.ar_learned enable row level security;
alter table public.ar_runs enable row level security;
alter table public.ar_states enable row level security;

drop policy if exists ar_subs_select on public.ar_subs;
create policy ar_subs_select on public.ar_subs for select to authenticated using ((select public.has_perm('cs.view')) <> 'N');
drop policy if exists ar_subs_write on public.ar_subs;
create policy ar_subs_write on public.ar_subs for all to authenticated
  using (case when aud = 'team' then (select public.is_admin()) else (select public.has_perm('cs.manage')) = 'F' end)
  with check (case when aud = 'team' then (select public.is_admin()) else (select public.has_perm('cs.manage')) = 'F' end);

drop policy if exists ar_items_select on public.ar_items;
create policy ar_items_select on public.ar_items for select to authenticated using ((select public.has_perm('cs.view')) <> 'N');
drop policy if exists ar_items_write on public.ar_items;
create policy ar_items_write on public.ar_items for all to authenticated
  using (case when aud = 'team' then (select public.is_admin()) else (select public.has_perm('cs.manage')) = 'F' end)
  with check (case when aud = 'team' then (select public.is_admin()) else (select public.has_perm('cs.manage')) = 'F' end);

drop policy if exists ar_learned_select on public.ar_learned;
create policy ar_learned_select on public.ar_learned for select to authenticated
  using (case when aud = 'team' then (select public.is_admin()) else (select public.has_perm('cs.view')) = 'F' end);

drop policy if exists ar_runs_select on public.ar_runs;
create policy ar_runs_select on public.ar_runs for select to authenticated
  using (case when aud = 'team' then (select public.is_admin()) else (select public.has_perm('cs.view')) <> 'N' end);

grant select, delete on public.ar_subs, public.ar_items to authenticated;
grant insert (aud, kind, name, sort) on public.ar_subs to authenticated;
grant update (name, sort) on public.ar_subs to authenticated;
grant insert (aud, kind, name, sub_id, spec, active, sort) on public.ar_items to authenticated;
grant update (name, sub_id, spec, active, sort) on public.ar_items to authenticated;
grant select on public.ar_learned, public.ar_runs to authenticated;
grant all on public.ar_subs, public.ar_items, public.ar_approvals, public.ar_learned, public.ar_runs, public.ar_states to service_role;
grant usage on sequence public.ar_runs_id_seq to service_role;

-- ---------------------------------------------------------------- the readers
-- the settings row «ar» for whoever reads the page (the admin writes it as every settings row; the defaults are the page's)
create or replace function public.ar_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when (select public.has_perm('cs.view')) <> 'N' then coalesce((select data from public.settings where section = 'ar'), '{}'::jsonb) end
$$;
revoke execute on function public.ar_settings() from public, anon;
grant execute on function public.ar_settings() to authenticated, service_role;

-- «مستني موافقة» of the member: the admin every one, a member those whose roles × level reach him (notif_rule_reaches — the alerts' rule);
-- the party by name only (no phone in the table, none here)
create or replace function public.ar_approvals_list(p_status text default 'pending')
returns table (id uuid, item_id uuid, aud text, title text, answers jsonb, roles text[], level text, channels text[], after text[], timeout_at timestamptz,
  status text, decided_by uuid, decided_at timestamptz, note text, ticket_id bigint, conversation_id uuid, party text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.item_id, a.aud, a.title, a.answers, a.roles, a.level, a.channels, a.after, a.timeout_at, a.status, a.decided_by, a.decided_at, a.note,
    a.ticket_id, a.conversation_id, coalesce(cu.name, v.name, m.name), a.created_at
  from public.ar_approvals a
  left join public.cs_customers cu on cu.id = a.customer_id
  left join public.vendors v on v.id = a.vendor_id
  left join public.profiles m on m.id = a.member_id
  join public.profiles me on me.id = auth.uid() and me.status = 'active'
  where (p_status is null or a.status = p_status)
    and (public.is_admin() or public.notif_rule_reaches(a.roles, a.level, me.role_id, me.level, me.extra_roles))
  order by a.created_at desc
  limit 500
$$;
revoke execute on function public.ar_approvals_list(text) from public, anon;
grant execute on function public.ar_approvals_list(text) to authenticated, service_role;

-- «السيستم اتعلّم»: add (it became a reply in the page) or dismiss — a pending one; the team's the admin's, the others' cs.manage = F
create or replace function public.ar_learned_decide(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_aud text;
begin
  if p_status not in ('added', 'dismissed') then raise exception 'invalid: status' using errcode = '22023'; end if;
  select aud into v_aud from public.ar_learned where id = p_id and status = 'pending' for update;
  if v_aud is null then raise exception 'not found' using errcode = 'P0002'; end if;
  if not (case when v_aud = 'team' then public.is_admin() else public.has_perm('cs.manage') = 'F' end) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  update public.ar_learned set status = p_status, decided_by = auth.uid(), decided_at = now() where id = p_id;
  perform public.log_activity('cs.ar.learned', 'cs', p_id::text, null, to_jsonb(p_status)); -- the decision only, never the message
end $$;
revoke execute on function public.ar_learned_decide(uuid, text) from public, anon;
grant execute on function public.ar_learned_decide(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------- decision 4: the old rules and templates go; the quick replies grow
delete from public.cs_auto_rules where true; -- their runs go with them (on delete cascade)
delete from public.cs_templates where true;
insert into public.cs_quick_replies (id, key, label, text) values
  ('a2220000-0000-4000-8000-000000000001', '/اهلا', 'ترحيب', 'أهلًا بيك يا {اسم_العميل} في إبتكر 👋 تحب نساعدك في إيه؟'),
  ('a2220000-0000-4000-8000-000000000002', '/شكر', 'شكر', 'شكرًا لتواصلك مع إبتكر يا {اسم_العميل} 🙏 إحنا في الخدمة دايمًا.'),
  ('a2220000-0000-4000-8000-000000000003', '/ثواني', 'لحظة من فضلك', 'ثواني يا {اسم_العميل} وهرجعلك حالًا 🙏'),
  ('a2220000-0000-4000-8000-000000000004', '/رقم', 'رقم الأوردر', 'ممكن رقم الأوردر عشان أتابعلك على طول؟'),
  ('a2220000-0000-4000-8000-000000000005', '/صورة', 'صورة المنتج أو المشكلة', 'ممكن تبعتلنا صورة للمنتج أو للمشكلة عشان نراجعها مع الفريق؟'),
  ('a2220000-0000-4000-8000-000000000006', '/تحويل', 'صورة التحويل', 'لو حوّلت العربون ابعتلنا صورة التحويل عشان نأكد أوردرك {رقم_الأوردر} 🙏'),
  ('a2220000-0000-4000-8000-000000000007', '/عنوان', 'تأكيد العنوان', 'ممكن تأكدلنا العنوان بالتفصيل: المحافظة والمنطقة والشارع ورقم العمارة والدور؟'),
  ('a2220000-0000-4000-8000-000000000008', '/متابعة', 'بنتابع مع المبتكر', 'بنتابع أوردرك {رقم_الأوردر} مع المبتكر، وهنرجعلك بالجديد في أقرب وقت 🙏'),
  ('a2220000-0000-4000-8000-000000000009', '/فريق', 'اتحوّل للفريق', 'حوّلت طلبك للفريق المختص، وهيتواصلوا معاك في أقرب وقت 🙏'),
  ('a2220000-0000-4000-8000-000000000010', '/تأخير', 'اعتذار عن التأخير', 'آسفين جدًا على التأخير يا {اسم_العميل} 🙏 بنتابع أوردرك {رقم_الأوردر} وهنبلّغك بالجديد أول بأول.'),
  ('a2220000-0000-4000-8000-000000000011', '/تم', 'اتحلّت', 'تمام يا {اسم_العميل} ✅ لو احتجت أي حاجة تانية إحنا موجودين.'),
  ('a2220000-0000-4000-8000-000000000012', '/مبتكر', 'ترحيب بالمبتكر', 'أهلًا يا {اسم_المبتكر} 👋 قولّي محتاج إيه وهتابعه معاك.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- «امسح كل حاجة» and the 48-hour cleanup
-- data_wipe_map: 0213's (the live one) + the auto-reply's data tables in «cs» (the items and the sub-sections are settings, as the templates)
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'), ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'), ('accounts', 'acc_bad_debts'), ('accounts', 'acc_subscriptions'),
    ('inventory', 'inv_lots'), ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'), ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'),
    ('cs', 'cs_customers'), ('cs', 'cs_contacts'), ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'), ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'), ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'),
    ('cs', 'ar_approvals'), ('cs', 'ar_learned'), ('cs', 'ar_runs'), ('cs', 'ar_states'),
    ('tickets', 'tickets'), ('tickets', 'ticket_events'),
    ('marketing', 'mkt_campaigns'), ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'), ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'), ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'), ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'),
    ('hr', 'hr_attendance'), ('hr', 'hr_overtime'), ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'), ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'), ('hr', 'hr_ot_adjust'), ('hr', 'hr_payroll_edits'), ('hr', 'hr_tasks'),
    ('logs', 'activity_log'), ('logs', 'alerts'), ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'), ('logs', 'login_failures'),
    ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state'),
    ('logs', 'notif_ext_out')
  ) v(section, tbl)
$$;

-- data_cleanup: 0213's (the live one) + the engine's log after 90 days, a flow idle 30 days, a decided suggestion after 90 days and a
-- closed approval after 180 days
create or replace function public.data_cleanup(p_studio uuid[] default '{}', p_jobs bigint[] default '{}', p_chats uuid[] default '{}')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare n jsonb := '{}'::jsonb; c int;
begin
  delete from public.woo_sync_log where at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('sync_log', c);
  delete from public.woo_webhook_events where received_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('webhook_events', c);
  if to_regclass('cron.job_run_details') is not null then
    begin
      execute 'delete from cron.job_run_details where end_time < now() - interval ''7 days''';
      get diagnostics c = row_count; n := n || jsonb_build_object('cron_log', c);
    exception when others then n := n || jsonb_build_object('cron_log', null);
    end;
  end if;
  delete from public.cs_oauth_states where created_at < now() - interval '1 day';
  get diagnostics c = row_count; n := n || jsonb_build_object('oauth_states', c);
  if to_regclass('public.magnific_oauth_states') is not null then
    delete from public.magnific_oauth_states where created_at < now() - interval '1 day';
    get diagnostics c = row_count; n := n || jsonb_build_object('oauth_states', (n->>'oauth_states')::int + c);
  end if;
  delete from public.vendor_login_resets where expires_at < now() - interval '1 day' or (used_at is not null and used_at < now() - interval '1 day');
  get diagnostics c = row_count; n := n || jsonb_build_object('reset_links', c);
  delete from public.login_failures where last_at < now() - interval '1 day' and (locked_until is null or locked_until < now());
  get diagnostics c = row_count; n := n || jsonb_build_object('login_counters', c);
  delete from public.cs_channel_events where received_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('channel_events', c);
  delete from public.alerts a where a.at < now() - interval '60 days'
    and (a.read_at is not null or exists (select 1 from public.alert_reads r where r.alert_id = a.id));
  get diagnostics c = row_count; n := n || jsonb_build_object('alerts', c);
  delete from public.ai_agent_notes where created_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('agent_notes', c);
  delete from public.mkt_rival_ads where seen_at < now() - interval '60 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('rival_ads', c);
  delete from public.price_scans where scanned_at < now() - interval '60 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('price_scans', c);
  delete from public.notif_ext_out where at < now() - interval '90 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('ext_out', c);
  delete from public.ar_runs where at < now() - interval '90 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('ar_runs', c);
  delete from public.ar_states where updated_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('ar_states', c);
  delete from public.ar_learned where status <> 'pending' and decided_at < now() - interval '90 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('ar_learned', c);
  delete from public.ar_approvals where status in ('done', 'rejected', 'expired', 'cancelled') and updated_at < now() - interval '180 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('ar_approvals', c);
  delete from public.mkt_agent_chats where id = any (coalesce(p_chats, '{}')) and deleted_at is not null and deleted_at < now() - interval '1 day';
  get diagnostics c = row_count; n := n || jsonb_build_object('chats', c);
  delete from public.studio_batches where id = any (coalesce(p_studio, '{}')) and archived_at is not null and archived_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('studio_batches', c);
  delete from public.mkt_video_jobs where id = any (coalesce(p_jobs, '{}')) and status in ('done', 'failed') and updated_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('video_jobs', c);
  return n;
end
$$;
revoke execute on function public.data_cleanup(uuid[], bigint[], uuid[]) from public, anon, authenticated;
grant execute on function public.data_cleanup(uuid[], bigint[], uuid[]) to service_role;
