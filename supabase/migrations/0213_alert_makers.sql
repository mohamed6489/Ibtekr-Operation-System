-- 0213 — «المبتكرين» في المستلم (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-maker-recipients.md: «عايز اضيف جوه المستلم المبتكرين
-- بحيث المستخدم يقدر يحدد تنبيهات تروحلهم خلال قنوات الارسال المختلفة و دايما اول ما المستخدم يختارهم السيستم يختار الواتساب اوتوماتك مع
-- الجرس» … «المقصود بيها المبتكر صاحب الحدث مش كل المبتكرين» … «عمرها ما تتبعتلو علي الجرس … بتروح بس للقنوات المتاحة عند المستلمين»).
-- The alert's own maker gets his own message on the channels open to him — WhatsApp from WhatsApp 2 (the makers' number), e-mail to his
-- e-mail — and never the bell (the bell is the team's; one day the makers' own page — «داشبورد منفصلة» — reads notif_ext_out). Here:
--   * notif_rules.makers — the rule sends the alert's own maker his message too; with it the roles may be none (a rule for makers alone)
--   * notif_rules.maker_tpl — that message (his variables only — IBNotifCatalog.makerText; ≤ 600, no < >), null = the default one
--   * notif_ext_out — the messages to people outside the team (the makers now): a row per thing × maker × channel — the engine's own
--     memory (once per thing, the repeat, the quiet hours' wait) and what came of it; the server only, a member never reads it
--   * the guard's trigger touches updated_at on the two columns, notif_rule_save takes them
--   * data_wipe_map (0203's + notif_ext_out in «logs») and data_cleanup (0192's + the messages older than 90 days)
-- Re-runnable.

alter table public.notif_rules add column if not exists makers boolean not null default false;
alter table public.notif_rules add column if not exists maker_tpl text;
do $$ begin
  alter table public.notif_rules add constraint notif_rules_maker_tpl check (maker_tpl is null or (char_length(maker_tpl) <= 600 and maker_tpl !~ '[<>]'));
exception when duplicate_object then null; end $$;
-- the recipients: a role at least, or the alert's own maker
alter table public.notif_rules drop constraint if exists notif_rules_roles_check;
alter table public.notif_rules add constraint notif_rules_roles_check check (cardinality(roles) between 0 and 30);
do $$ begin
  alter table public.notif_rules add constraint notif_rules_recipients check (cardinality(roles) >= 1 or makers);
exception when duplicate_object then null; end $$;

drop trigger if exists notif_rules_guard on public.notif_rules;
create trigger notif_rules_guard before insert or update of section_id, roles, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, channels, template, active, mode, conds, audience, makers, maker_tpl
  on public.notif_rules for each row execute function public.notif_rules_guard();

-- the messages to the people outside the team: the alert's own maker (0213) — later the customers (their own column then)
create table if not exists public.notif_ext_out (
  id bigint generated always as identity primary key,
  rule_id uuid not null references public.notif_rules on delete cascade,
  entity_id text not null check (char_length(entity_id) between 1 and 200),
  vendor_id uuid not null references public.vendors on delete cascade,
  ch text not null check (ch in ('whatsapp', 'email')),
  title text not null default '' check (char_length(title) <= 150),
  body text not null check (char_length(body) between 1 and 1000),
  at timestamptz not null default now(),   -- when the engine planned it (the rule's run)
  sent_at timestamptz,                     -- taken by a tick to send (none in the quiet hours)
  result text check (result is null or result in ('queued', 'sent', 'failed', 'no_contact', 'not_linked', 'off', 'stale'))
);
create index if not exists notif_ext_out_last on public.notif_ext_out (rule_id, entity_id, vendor_id, ch, at desc);
create index if not exists notif_ext_out_wait on public.notif_ext_out (at) where sent_at is null;
create index if not exists notif_ext_out_vendor on public.notif_ext_out (vendor_id, at desc);
alter table public.notif_ext_out enable row level security;
revoke all on public.notif_ext_out from public, anon, authenticated;
grant select, insert, update, delete on public.notif_ext_out to service_role;

create or replace function public.notif_rule_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_roles text[] := array(select jsonb_array_elements_text(coalesce(p -> 'roles', '[]'::jsonb)));
  v_channels text[] := array(select jsonb_array_elements_text(coalesce(p -> 'channels', '["bell"]'::jsonb)));
  v_days int[] := array(select (jsonb_array_elements_text(coalesce(p -> 'days', '[]'::jsonb)))::int);
  v_conds jsonb := case when jsonb_typeof(p -> 'conds') = 'array' then p -> 'conds' else '[]'::jsonb end;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_id is null then
    insert into public.notif_rules (section_id, name, element, type, state, sub, param, at, instant, repeat, days, show, hours, roles, channels, template, active, mode, conds, level, icon, icon_img, audience, makers, maker_tpl, sort)
    values ((p ->> 'section_id')::uuid, btrim(p ->> 'name'), p ->> 'element', p ->> 'type', p ->> 'state', nullif(p ->> 'sub', ''), (p ->> 'param')::numeric,
      coalesce(p ->> 'at', '09:00'), coalesce((p ->> 'instant')::boolean, false), coalesce(p ->> 'repeat', '24h'), v_days, coalesce(p ->> 'show', 'until_state'), coalesce((p ->> 'hours')::int, 0), v_roles, v_channels,
      nullif(btrim(coalesce(p ->> 'template', '')), ''), coalesce((p ->> 'active')::boolean, true), coalesce(p ->> 'mode', 'single'), v_conds, nullif(p ->> 'level', ''),
      nullif(p ->> 'icon', ''), nullif(p ->> 'icon_img', ''), coalesce(nullif(p ->> 'audience', ''), 'all'),
      coalesce((p ->> 'makers')::boolean, false), nullif(btrim(coalesce(p ->> 'maker_tpl', '')), ''),
      coalesce((select max(sort) + 1 from public.notif_rules where section_id = (p ->> 'section_id')::uuid), 0))
    returning id into v_id;
  else
    update public.notif_rules set section_id = (p ->> 'section_id')::uuid, name = btrim(p ->> 'name'), element = p ->> 'element', type = p ->> 'type', state = p ->> 'state',
      sub = nullif(p ->> 'sub', ''), param = (p ->> 'param')::numeric, at = coalesce(p ->> 'at', at),
      instant = case when p ? 'instant' then coalesce((p ->> 'instant')::boolean, false) else instant end,
      repeat = coalesce(p ->> 'repeat', repeat), days = v_days,
      show = coalesce(p ->> 'show', show), hours = coalesce((p ->> 'hours')::int, hours), roles = v_roles, channels = v_channels,
      template = nullif(btrim(coalesce(p ->> 'template', '')), ''), active = coalesce((p ->> 'active')::boolean, active),
      mode = coalesce(p ->> 'mode', mode), conds = case when p ? 'conds' then v_conds else conds end,
      level = case when p ? 'level' then nullif(p ->> 'level', '') else level end,
      icon = case when p ? 'icon' then nullif(p ->> 'icon', '') else icon end,
      icon_img = case when p ? 'icon_img' then nullif(p ->> 'icon_img', '') else icon_img end,
      audience = case when p ? 'audience' then coalesce(nullif(p ->> 'audience', ''), 'all') else audience end,
      makers = case when p ? 'makers' then coalesce((p ->> 'makers')::boolean, false) else makers end,
      maker_tpl = case when p ? 'maker_tpl' then nullif(btrim(coalesce(p ->> 'maker_tpl', '')), '') else maker_tpl end, last_run = null
    where id = v_id;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  end if;
  perform public.log_activity('settings.notif.rule', 'settings', v_id::text, null, to_jsonb(p ->> 'element' || '.' || (p ->> 'type'))); -- no text, no picture
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'invalid: rule' using errcode = '22023';
end $$;
revoke execute on function public.notif_rule_save(jsonb) from public, anon;
grant execute on function public.notif_rule_save(jsonb) to authenticated, service_role;

-- «امسح كل حاجة» (0117 / 0133): the makers' messages are a log — from 0203's map, notif_ext_out added to «logs»
create or replace function public.data_wipe_map() returns table (section text, tbl text)
language sql immutable set search_path = public as $$
  select * from (values
    ('orders', 'orders'), ('orders', 'sub_orders'), ('orders', 'order_items'), ('orders', 'order_events'), ('orders', 'customer_ratings'), ('orders', 'returns'), ('orders', 'woo_webhook_events'), ('orders', 'sync_state'), ('orders', 'bosta_pickups'), ('orders', 'order_shipments'),
    ('vendors', 'vendors'), ('vendors', 'vendor_rates'), ('vendors', 'vendor_category_rates'), ('vendors', 'vendor_bank'), ('vendors', 'vendor_logins'), ('vendors', 'vendor_login_resets'), ('vendors', 'brands'), ('vendors', 'brand_owners'), ('vendors', 'brand_rates'),
    ('products', 'products'), ('products', 'woo_categories'), ('products', 'woo_brands'), ('products', 'product_commissions'), ('products', 'product_lead_days'), ('products', 'studio_batches'), ('products', 'image_imports'), ('products', 'image_shares'), ('products', 'price_scans'),
    ('accounts', 'acc_expenses'), ('accounts', 'acc_vendor_moves'), ('accounts', 'acc_account_moves'), ('accounts', 'acc_vendor_settlements'), ('accounts', 'dokan_withdrawals'), ('accounts', 'dokan_balances'), ('accounts', 'acc_bad_debts'), ('accounts', 'acc_subscriptions'),
    ('inventory', 'inv_lots'), ('inventory', 'inv_moves'), ('inventory', 'inv_consolidations'), ('inventory', 'inv_consolidation_items'), ('inventory', 'inv_counts'), ('inventory', 'inv_count_lines'),
    ('cs', 'cs_customers'), ('cs', 'cs_contacts'), ('cs', 'cs_customer_notes'), ('cs', 'cs_rating_overrides'), ('cs', 'cs_team_ratings'), ('cs', 'cs_conversations'), ('cs', 'cs_messages'), ('cs', 'cs_segments'), ('cs', 'cs_campaigns'), ('cs', 'cs_campaign_recipients'), ('cs', 'cs_posts'), ('cs', 'cs_carts'), ('cs', 'cs_auto_runs'),
    ('tickets', 'tickets'), ('tickets', 'ticket_events'),
    ('marketing', 'mkt_campaigns'), ('marketing', 'mkt_rival_ads'), ('marketing', 'mkt_posts'), ('marketing', 'mkt_ad_objects'), ('marketing', 'mkt_ad_stats'), ('marketing', 'mkt_suggestions'), ('marketing', 'mkt_requests'), ('marketing', 'mkt_video_jobs'), ('marketing', 'mkt_agent_chats'), ('marketing', 'mkt_agent_messages'), ('marketing', 'mkt_trends'), ('marketing', 'mkt_competitors'), ('marketing', 'site_checks'),
    ('hr', 'hr_attendance'), ('hr', 'hr_overtime'), ('hr', 'hr_requests'), ('hr', 'hr_payroll'), ('hr', 'hr_payroll_lines'), ('hr', 'hr_payroll_paid'), ('hr', 'hr_adjustments'), ('hr', 'hr_evaluations'), ('hr', 'hr_scores'), ('hr', 'hr_extras'), ('hr', 'hr_meetings'), ('hr', 'hr_notes_log'), ('hr', 'hr_ot_adjust'), ('hr', 'hr_payroll_edits'), ('hr', 'hr_tasks'),
    ('logs', 'activity_log'), ('logs', 'alerts'), ('logs', 'alert_reads'), ('logs', 'alert_state'), ('logs', 'ai_runs'), ('logs', 'woo_sync_log'), ('logs', 'cs_channel_events'), ('logs', 'login_failures'),
    ('logs', 'ai_agent_notes'), ('logs', 'ai_agent_note_reads'), ('logs', 'ai_agent_state'),
    ('logs', 'notif_ext_out')
  ) v(section, tbl)
$$;

-- the clean-up every 48 hours (0132): from 0192's, the messages to the makers older than 90 days go
create or replace function public.data_cleanup(p_studio uuid[] default '{}', p_jobs bigint[] default '{}', p_chats uuid[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n jsonb := '{}'::jsonb; c int;
begin
  delete from public.woo_sync_log where at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('sync_log', c);
  delete from public.woo_webhook_events where received_at < now() - interval '30 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('webhook_events', c);
  if to_regclass('cron.job_run_details') is not null then
    begin -- the scheduler's own table: a refusal there never stops the rest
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
  -- 0191: a competitor's ad the library has not shown for 60 days (no file of ours — its picture is Meta's own link)
  delete from public.mkt_rival_ads where seen_at < now() - interval '60 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('rival_ads', c);
  -- 0192: a product's competitors' prices read more than 60 days ago (asked again = read again)
  delete from public.price_scans where scanned_at < now() - interval '60 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('price_scans', c);
  -- 0213: the messages to people outside the team (the makers) more than 90 days old — sent or not
  delete from public.notif_ext_out where at < now() - interval '90 days';
  get diagnostics c = row_count; n := n || jsonb_build_object('ext_out', c);
  -- the rows whose files went first — each checked again against its rule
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
