-- 0246 — the makers' execution limits (Safwat 13 Dec: «عايز اضيف لكل مبتكر حد اقصي للتنفيذ … "قواعد التنفيذ" … "إيقاف مؤقت للمبتكر في حالة
-- الوصول للحد الأقصى للتنفيذ" … العدد الافتراضي … ٨ … يعدل الحد الاقصي للتنفيذ من عند كل مبتكر من قسم الاتفاق التجاري», then «هنقسمها لحاجتين عدد
-- الاوردرات قيد التنفيذ و عدد القطع قيد التنفيذ بحيث ايهما اكتر يعملوا درافت … بعد ما يبعت تنبيه … قبلها بقد ايه … المبتكر … او اكتر من دور»,
-- and the way back: «يبعت تنبيه يسال اعضاء الادوار المسؤولة … هما يفعلوا او يختاروا لاحقا … احدد يبعت تنبيه الرجوع لما نوصل لقد ايه»;
-- docs/superpowers/plans/2026-12-13-maker-exec.md).
--
-- A maker's work in hand = his products whose «حالة المنتج» is «قيد التنفيذ» in live orders (from LIVE_FROM — the engines' rule): the
-- orders they are in, and their pieces. The rules: settings «makers».exec { on, orders, pieces, warn, back } (the switch is off by
-- default; 8 / 8; «near» = within `warn` of a limit; the way-back alert = both under the limit by `back`); a maker's own limits on
-- vendors.exec_orders_max / exec_pieces_max (null = the default), written by vendor_exec_limits_set only. woo-sync `exec_tick` (the cron
-- below, every 15 minutes while the switch is on) keeps maker_exec (one row a maker) and writes maker_exec_events; reaching a limit puts
-- the maker's published products to draft on the site (the product ids kept here) — «رجّع المنتجات» (woo-sync `exec_resume`, a person)
-- publishes those same ones again. notify turns the events into the alerts «المبتكرين › حدود التنفيذ».
-- Re-runnable. Depends on 0008 (sync_secret), 0209 (settings_public), 0224 (the pattern of the rules), 0240 (data_wipe_map).

alter table public.vendors add column if not exists exec_orders_max int check (exec_orders_max between 1 and 999);
alter table public.vendors add column if not exists exec_pieces_max int check (exec_pieces_max between 1 and 999);
grant select (exec_orders_max, exec_pieces_max) on public.vendors to authenticated;
grant select, insert, update (exec_orders_max, exec_pieces_max) on public.vendors to service_role;

create table if not exists public.maker_exec (
  vendor_id uuid primary key references public.vendors (id) on delete cascade,
  near_at timestamptz,                                -- «قرّب من الحد» told (cleared once the counts are back under the near line)
  paused_at timestamptz,                              -- the products put to draft (null = not paused)
  product_ids bigint[] not null default '{}',         -- the ones this system put to draft (the English record ids; their translations follow)
  orders int, pieces int,                             -- the counts when paused
  back_at timestamptz,                                -- «ممكن ترجّع منتجاته» told (cleared when the counts rise again)
  armed boolean not null default true,                -- false after «رجّع المنتجات» while still at the limit: no new pause until it is under
  resumed_at timestamptz,
  resumed_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.maker_exec enable row level security;
drop policy if exists maker_exec_read on public.maker_exec;
create policy maker_exec_read on public.maker_exec for select to authenticated
  using (coalesce(public.has_perm('vendors.view'), 'N') <> 'N');
grant select on public.maker_exec to authenticated;
grant all on public.maker_exec to service_role;

create table if not exists public.maker_exec_events (
  id bigint generated always as identity primary key,
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  kind text not null check (kind in ('near', 'paused', 'back', 'resumed')),
  orders int not null default 0, pieces int not null default 0,
  o_max int, p_max int,
  products int not null default 0,
  by uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists maker_exec_events_at on public.maker_exec_events (at);
alter table public.maker_exec_events enable row level security;
drop policy if exists maker_exec_events_read on public.maker_exec_events;
create policy maker_exec_events_read on public.maker_exec_events for select to authenticated
  using (coalesce(public.has_perm('vendors.view'), 'N') <> 'N');
grant select on public.maker_exec_events to authenticated;
grant all on public.maker_exec_events to service_role;

-- a maker's work in hand now (all makers, or one): the orders his «قيد التنفيذ» products are in, and their pieces — the server or vendors.view
create or replace function public.maker_exec_counts(p_vendor uuid default null)
returns table (vendor_id uuid, orders bigint, pieces bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and (auth.uid() is null or coalesce(public.has_perm('vendors.view'), 'N') = 'N') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select i.vendor_id, count(distinct i.order_id), coalesce(sum(greatest(coalesce(i.qty, 1), 0)), 0)::bigint
    from public.order_items i join public.orders o on o.id = i.order_id
   where i.status = 'قيد التنفيذ' and not i.removed and i.vendor_id is not null
     and o.deleted_at is null and o.archived_at is null and o.placed_at >= timestamptz '2026-08-14 00:00:00+00' -- LIVE_FROM (_shared/legacy.js)
     and (p_vendor is null or i.vendor_id = p_vendor)
   group by i.vendor_id;
end $$;
revoke execute on function public.maker_exec_counts(uuid) from public, anon;
grant execute on function public.maker_exec_counts(uuid) to authenticated, service_role;

-- a maker's own limits (null = the default of «قواعد التنفيذ»): the admin or vendors.edit = F, never an archived maker
create or replace function public.vendor_exec_limits_set(p_vendor uuid, p_orders int, p_pieces int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_arch timestamptz; v_found boolean;
begin
  if not (public.is_admin() or coalesce(public.has_perm('vendors.edit'), 'N') = 'F') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_orders is not null and (p_orders < 1 or p_orders > 999) then raise exception 'invalid: orders' using errcode = '22023'; end if;
  if p_pieces is not null and (p_pieces < 1 or p_pieces > 999) then raise exception 'invalid: pieces' using errcode = '22023'; end if;
  select true, archived_at into v_found, v_arch from public.vendors where id = p_vendor;
  if v_found is null then raise exception 'missing' using errcode = 'P0002'; end if;
  if v_arch is not null then raise exception 'archived' using errcode = '42501'; end if;
  update public.vendors set exec_orders_max = p_orders, exec_pieces_max = p_pieces where id = p_vendor;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values (auth.uid(), 'vendor.exec', 'vendor', p_vendor::text, to_jsonb(coalesce(p_orders::text, '—') || ' / ' || coalesce(p_pieces::text, '—')));
end $$;
revoke execute on function public.vendor_exec_limits_set(uuid, int, int) from public, anon;
grant execute on function public.vendor_exec_limits_set(uuid, int, int) to authenticated, service_role;

-- settings_public as 0209, with the makers' execution rules (`exec` — numbers and a switch only)
create or replace function public.settings_public() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_general jsonb; v_security jsonb; v_notif jsonb; v_lists jsonb; v_makers jsonb; v_rules jsonb; v_ai jsonb; v_img jsonb;
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id = v_uid and p.status = 'active') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select data into v_general from public.settings where section = 'general';
  select data into v_security from public.settings where section = 'security';
  select data into v_notif from public.settings where section = 'notif';
  select data into v_lists from public.settings where section = 'lists';
  select data into v_makers from public.settings where section = 'makers';
  select data into v_rules from public.settings where section = 'ai_rules';
  select data -> 'providers' into v_ai from public.settings where section = 'ai';
  v_img := case when jsonb_typeof(v_ai -> 'image') = 'object' then v_ai -> 'image' else '{}'::jsonb end;
  return jsonb_build_object(
    -- 0127: the store's platform and how the business sells (effective values — store_cfg)
    'store', public.store_cfg(),
    'makers', jsonb_build_object('delay', coalesce(v_makers -> 'delay', '{}'::jsonb))
              || case when jsonb_typeof(v_makers -> 'fake' -> 'tiers') = 'array' then jsonb_build_object('fake', jsonb_build_object('tiers', v_makers -> 'fake' -> 'tiers')) else '{}'::jsonb end
              || case when jsonb_typeof(v_makers -> 'exec') = 'object' then jsonb_build_object('exec', jsonb_strip_nulls(jsonb_build_object(
                   'on', case when jsonb_typeof(v_makers -> 'exec' -> 'on') = 'boolean' then v_makers -> 'exec' -> 'on' end,
                   'orders', case when jsonb_typeof(v_makers -> 'exec' -> 'orders') = 'number' then v_makers -> 'exec' -> 'orders' end,
                   'pieces', case when jsonb_typeof(v_makers -> 'exec' -> 'pieces') = 'number' then v_makers -> 'exec' -> 'pieces' end,
                   'warn', case when jsonb_typeof(v_makers -> 'exec' -> 'warn') = 'number' then v_makers -> 'exec' -> 'warn' end,
                   'back', case when jsonb_typeof(v_makers -> 'exec' -> 'back') = 'number' then v_makers -> 'exec' -> 'back' end))) else '{}'::jsonb end,
    'aiTemplates', coalesce((select jsonb_object_agg(t.key, (select coalesce(jsonb_agg(jsonb_build_object('id', left(x ->> 'id', 40), 'name', left(coalesce(x ->> 'name', ''), 60),
                       'prompt', left(coalesce(x ->> 'prompt', ''), 1200))), '[]'::jsonb)
                     from jsonb_array_elements(case when jsonb_typeof(t.value) = 'array' then t.value else '[]'::jsonb end) x
                    where jsonb_typeof(x) = 'object' and coalesce(x ->> 'id', '') <> ''))
                  from jsonb_each(case when jsonb_typeof(v_rules -> 'sections') = 'object' then v_rules -> 'sections' else '{}'::jsonb end) t
                 where t.key in ('img', 'vid', 'txt')), '{}'::jsonb),
    'ai', jsonb_build_object('image', jsonb_build_object(
      'default', case when v_img ->> 'default' in ('magnific', 'openai', 'gemini') then v_img ->> 'default' else 'magnific' end,
      'tools', (select jsonb_object_agg(t, case when v_img -> 'tools' ->> t in ('magnific', 'openai', 'gemini') then v_img -> 'tools' ->> t
                                               when v_img ->> 'default' in ('magnific', 'openai', 'gemini') then v_img ->> 'default' else 'magnific' end)
                  from unnest(array['studio', 'campaign', 'tool']) t))),
    'brand', coalesce((select data from public.settings where section = 'brand'), '{}'::jsonb),
    'quick', coalesce((select data from public.settings where section = 'quick'), '{}'::jsonb),
    'lists', jsonb_strip_nulls(jsonb_build_object('cancel', v_lists -> 'cancel', 'returns', v_lists -> 'returns',
                 'stop', v_lists -> 'stop', 'shipping', v_lists -> 'shipping', 'labels', v_lists -> 'labels',
                 'expenseKinds', v_lists -> 'expenseKinds', 'statusAdded', v_lists -> 'statusAdded', 'statusOrder', v_lists -> 'statusOrder',
                 'csTags', v_lists -> 'csTags', 'invRemove', v_lists -> 'invRemove', 'materials', v_lists -> 'materials', 'groups', v_lists -> 'groups',
                 'subKinds', v_lists -> 'subKinds')),
    'general', jsonb_strip_nulls(jsonb_build_object('company', v_general ->> 'company', 'site', v_general ->> 'site', 'tz', v_general ->> 'tz',
                 'week', v_general ->> 'week', 'compact', v_general -> 'compact', 'thumbs', v_general -> 'thumbs',
                 'rememberFilters', v_general -> 'rememberFilters', 'hidePhones', v_general -> 'hidePhones',
                 'clock', case when v_general ->> 'clock' in ('12', '24') then v_general ->> 'clock' end,
                 'dateFmt', case when v_general ->> 'dateFmt' in ('dmy', 'ymd') then v_general ->> 'dateFmt' end)),
    'security', jsonb_strip_nulls(jsonb_build_object('force2fa', v_security -> 'force2fa', 'idle', v_security -> 'idle',
                 'idleDesktop', v_security ->> 'idleDesktop', 'idleMobile', v_security ->> 'idleMobile', 'pwMin', v_security ->> 'pwMin')),
    'notif', jsonb_strip_nulls(jsonb_build_object('alertRoles', coalesce(v_notif -> 'alertRoles', '{}'::jsonb),
                 'alertLevels', coalesce(v_notif -> 'alertLevels', '{}'::jsonb),
                 'myOverride', coalesce(v_notif -> 'alertOverrides' -> v_uid::text, '{}'::jsonb),
                 'whatsappTemplate', v_notif ->> 'whatsappTemplate')));
end
$$;
revoke execute on function public.settings_public() from public, anon;
grant execute on function public.settings_public() to authenticated, service_role;

-- data_wipe_map: 0240's (the live one) + the two tables in «vendors»
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('orders', 'order_tracking'), ('orders', 'order_tracking_events'), ('orders', 'order_tracking_money'), ('accounts', 'bosta_cashouts'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('vendors', 'maker_exec'), ('vendors', 'maker_exec_events'),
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

-- the check every 15 minutes, only while «إيقاف مؤقت للمبتكر …» is on
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') or not exists (select 1 from pg_extension where extname = 'pg_net') then return; end if;
  if exists (select 1 from cron.job where jobname = 'woo-sync-exec') then perform cron.unschedule('woo-sync-exec'); end if;
  perform cron.schedule('woo-sync-exec', '4,19,34,49 * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"exec_tick"}'::jsonb,
      timeout_milliseconds := 120000
    )
    where exists (select 1 from public.settings s where s.section = 'makers' and s.data -> 'exec' ->> 'on' = 'true')
  $cron$);
end $$;

-- the alerts' rules: «المبتكرين › حدود التنفيذ», on the bell only (the admin turns e-mail / WhatsApp on himself), for the admin and the
-- makers' follow-up; the admin picks the recipients (roles, the maker himself) from the alert form
create or replace function pg_temp.mx_sub() returns uuid language plpgsql as $$
declare m uuid; s uuid;
begin
  select r.section_id into s from public.notif_rules r where r.element = 'makers' and r.type = 'exec' order by r.created_at, r.id limit 1;
  if s is not null then return s; end if;
  select sx.parent_id into m from public.notif_rules r join public.notif_sections sx on sx.id = r.section_id
    where r.element = 'makers' order by r.created_at, r.id limit 1;
  if m is null then select id into m from public.notif_sections where parent_id is null and name in ('متابعة المبتكرين', 'المبتكرين') order by sort limit 1; end if;
  if m is null then
    insert into public.notif_sections (name, icon, sort)
      values ('متابعة المبتكرين', 'users', coalesce((select max(sort) + 1 from public.notif_sections where parent_id is null), 0)) returning id into m;
  end if;
  select id into s from public.notif_sections where parent_id = m and name = 'حدود التنفيذ';
  if s is null then
    insert into public.notif_sections (parent_id, name, sort)
      values (m, 'حدود التنفيذ', coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m), 0)) returning id into s;
  end if;
  return s;
end $$;

create or replace function pg_temp.mx_rule(p_state text, p_name text, p_show text, p_hours int) returns void language plpgsql as $$
declare v_sec uuid;
begin
  if exists (select 1 from public.notif_rules where element = 'makers' and type = 'exec' and state = p_state) then return; end if;
  v_sec := pg_temp.mx_sub();
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, channels, active, instant, audience, sort, created_by)
  values (v_sec, p_name, 'makers', 'exec', p_state, '09:00', 'once', p_show, p_hours,
    array(select r from unnest(array['admin', 'vendors_followup']) r where exists (select 1 from public.roles x where x.id = r)), '{bell}', true,
    true, 'all', coalesce((select max(sort) + 1 from public.notif_rules where section_id = v_sec), 0), null);
end $$;

do $$
begin
  if not exists (select 1 from public.notif_sections) then return; end if;
  perform pg_temp.mx_rule('near',    'المبتكر قرّب من الحد الأقصى للتنفيذ',        'until_read', 6);
  perform pg_temp.mx_rule('paused',  'وصل للحد الأقصى — منتجاته اتقفلت',          'until_read', 6);
  perform pg_temp.mx_rule('back',    'نزل تحت الحد — ترجّع منتجاته؟',              'until_read', 6);
  perform pg_temp.mx_rule('resumed', 'منتجاته رجعت',                               'until_read', 6);
end $$;
