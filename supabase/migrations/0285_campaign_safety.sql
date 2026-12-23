-- 0285 — الحملات: الاستبعاد بالاسم، «عنده أوردر لسه ما استلموش»، وإعدادات منع الحظر (صفوت 22 ديسمبر — «ابدأ على كده»؛
-- docs/superpowers/plans/2026-12-22-campaign-safety.md):
--   * cs_channels.campaigns — «الحملات» شغلانة تالتة لرقم واتساب عملاء (الافتراضي لأ — مفيش رقم بيتفعّل لوحده)، و uses بقت بتقبل «none»
--     (رقم للحملات بس: لا تنبيهات ولا رد آلي)؛ الكتابة cs_wa_number_jobs_set (الأدمن)
--   * cs_campaigns: exclude_ids (المستبعدين بالاسم) · skip_open_orders · run_from (الإيقاف التلقائي بيعد من آخر تشغيل)، وأي رقم واتساب
--     مش الأربع قنوات القديمة بس؛ والحارس: «إيقاف مؤقت» بيوقف الحملة الشغالة فعلًا (كان بيترفض)
--   * cs_campaign_recipients: «skipped» بسببه في error (الأعضاء بيقروه)
--   * cs_open_order_customers — تعريف واحد لـ «عنده أوردر لسه ما استلموش» للعدد والجدولة ووقت الإرسال
--   * للسيرفر بس: cs_campaign_pace (سرعة الرقم كله) · cs_campaign_gate (آخر فحص قبل كل رسالة) · cs_campaign_counts (أرقام الحملة من
--     كل صفوفها — القراية بالصفوف كانت بتقف عند 1,000 فحملة أكبر كانت هتتقفل بدري)
--   * cs_campaign_info() للصفحة، وcs_campaign_schedule بنفس التوقيع، وcron الحملات لأي رقم على Meta
-- مفيش افتراضي للإعدادات هنا: القواعد في campaign-safety.js (نسخة للصفحة ونسخة للدوال) والصف في settings «campaign_safety».
-- بيعتمد على 0034 و0042 و0063 و0236 و0242 و0268 و0283. Re-runnable.

-- ---------------------------------------------------------------- 1) الرقم: «الحملات»
alter table public.cs_channels add column if not exists campaigns boolean not null default false;
alter table public.cs_channels drop constraint if exists cs_channels_uses_check;
alter table public.cs_channels add constraint cs_channels_uses_check check (uses in ('alerts', 'auto', 'both', 'none'));

-- the campaigns go out on a customers' WhatsApp number only: a number turned the makers' or the team's lets go of them by itself
create or replace function public.cs_channels_campaigns_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.campaigns and (new.id !~ '^wa[1-9][0-9]?$' or new.audience is distinct from 'customers') then new.campaigns := false; end if;
  return new;
end $$;
revoke execute on function public.cs_channels_campaigns_guard() from public, anon, authenticated;
drop trigger if exists cs_channels_campaigns_guard on public.cs_channels;
create trigger cs_channels_campaigns_guard before insert or update of campaigns, audience on public.cs_channels
  for each row execute function public.cs_channels_campaigns_guard();

-- a QR number that was just given the campaigns: its loop on the bridge asks at once (0242)
create or replace function public.cs_channels_campaigns_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.wa_poke('c:' || new.id);
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.cs_channels_campaigns_poke() from public, anon, authenticated;
drop trigger if exists cs_channels_campaigns_poke on public.cs_channels;
create trigger cs_channels_campaigns_poke after update of campaigns on public.cs_channels
  for each row when (new.campaigns and not old.campaigns and new.kind = 'qr')
  execute function public.cs_channels_campaigns_poke();

-- the number's jobs together (0283's cs_wa_number_uses_set stays for a page opened before this): the alerts / the auto-reply / both /
-- neither, and the campaigns — a number is left with one job at least
create or replace function public.cs_wa_number_jobs_set(p_channel text, p_uses text, p_campaigns boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_aud text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_uses is null or p_uses not in ('alerts', 'auto', 'both', 'none') then raise exception 'invalid: uses' using errcode = '22023'; end if;
  if p_uses = 'none' and p_campaigns is not true then raise exception 'invalid: uses' using errcode = '22023'; end if;
  select audience into v_aud from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_campaigns is true and v_aud is distinct from 'customers' then raise exception 'invalid: campaigns' using errcode = '22023'; end if;
  update public.cs_channels set uses = p_uses, campaigns = p_campaigns is true, updated_at = now() where id = p_channel;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'cs.channel.number', 'cs_channel', p_channel, to_jsonb('jobs · ' || p_uses || case when p_campaigns is true then ' · campaigns' else '' end));
end $$;
revoke execute on function public.cs_wa_number_jobs_set(text, text, boolean) from public, anon;
grant execute on function public.cs_wa_number_jobs_set(text, text, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------- 2) الحملة
alter table public.cs_campaigns drop constraint if exists cs_campaigns_channel_check;
alter table public.cs_campaigns add constraint cs_campaigns_channel_check check (channel in ('messenger', 'instagram') or channel ~ '^wa[1-9][0-9]?$');
alter table public.cs_campaigns add column if not exists exclude_ids uuid[] not null default '{}';
alter table public.cs_campaigns add column if not exists skip_open_orders boolean not null default true;
alter table public.cs_campaigns add column if not exists run_from timestamptz;
do $$ begin
  alter table public.cs_campaigns add constraint cs_campaigns_exclude_check check (cardinality(exclude_ids) <= 20000);
exception when duplicate_object then null; end $$;
grant select (exclude_ids, skip_open_orders, run_from) on public.cs_campaigns to authenticated; -- insert / update are table-wide grants (0034)

-- 0063's guard, and: a running campaign is stopped by a member at any time (0034 refused it, so the page's «إيقاف مؤقت» did nothing) — the
-- pause and nothing else of the row; what it says, to whom and from where is not edited while it runs or after; run_from is the server's
create or replace function public.cs_campaigns_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.status not in ('مسودة', 'مجدولة') then raise exception 'a member saves a draft or a schedule' using errcode = '42501'; end if;
      new.created_by := auth.uid(); new.created_at := now(); new.stats := '{}'; new.run_from := null;
    elsif old.status = 'شغالة' and new.status = 'متوقفة' then
      new := old; new.status := 'متوقفة';
    else
      if old.status in ('شغالة', 'خلصت') and (old.status is distinct from new.status or old.body is distinct from new.body or old.segment_id is distinct from new.segment_id
          or old.template_id is distinct from new.template_id or old.channel is distinct from new.channel or old.discount_code is distinct from new.discount_code
          or old.exclude_ids is distinct from new.exclude_ids or old.skip_open_orders is distinct from new.skip_open_orders) then
        raise exception 'a running or finished campaign is not edited' using errcode = '42501';
      end if;
      if new.status not in ('مسودة', 'مجدولة', 'متوقفة') then raise exception 'a member sets draft, scheduled or paused' using errcode = '42501'; end if;
      new.stats := old.stats; new.run_from := old.run_from;
    end if;
  end if;
  -- it starts, or starts again after a stop: the automatic stop counts from here, and why it had stopped is over
  if new.status = 'مجدولة' then
    if tg_op = 'INSERT' then new.run_from := now();
    elsif old.status is distinct from 'مجدولة' then new.run_from := now(); new.stats := coalesce(new.stats, '{}'::jsonb) - 'stopped' - 'error';
    end if;
  end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;

-- ---------------------------------------------------------------- 3) المستلمين
alter table public.cs_campaign_recipients drop constraint if exists cs_campaign_recipients_status_check;
alter table public.cs_campaign_recipients add constraint cs_campaign_recipients_status_check
  check (status in ('queued', 'sent', 'delivered', 'read', 'replied', 'ordered', 'failed', 'opted_out', 'skipped'));
create index if not exists cs_campaign_recipients_at_idx on public.cs_campaign_recipients (campaign_id, at);
create index if not exists cs_campaign_recipients_customer_idx on public.cs_campaign_recipients (customer_id, at);
create index if not exists cs_campaign_recipients_wa_idx on public.cs_campaign_recipients (wa_id) where wa_id is not null;
grant select (error) on public.cs_campaign_recipients to authenticated; -- a code («not_on_whatsapp», «open_order» …) — never the phone

-- ---------------------------------------------------------------- 4) «عنده أوردر لسه ما استلموش»
-- the customers with an order that is not over — not completed, cancelled, returned or failed — and that did not reach them yet (its whole
-- shipment not «اتسلّمت»); a merged customer counts for the one kept
create or replace function public.cs_open_order_customers() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct coalesce(c.merged_into, c.id)
  from public.orders o
  join public.cs_customers c on c.phone = public.norm_phone(o.customer_phone)
  where o.deleted_at is null and o.status not in ('مكتمل', 'ملغي', 'استرجاع', 'فشل')
    and not exists (select 1 from public.order_tracking t where t.order_id = o.id and t.vendor_id is null and t.stage = 'delivered')
$$;
revoke execute on function public.cs_open_order_customers() from public, anon, authenticated;
grant execute on function public.cs_open_order_customers() to service_role;

-- ---------------------------------------------------------------- 5) السيرفر: سرعة الرقم، آخر فحص، والأرقام
-- what went out on a number for all its campaigns, for campaign-safety.js pace(): today (from Cairo's midnight, given), in the last hour and
-- when that hour's first one was, when the last message went (a rest is counted from it), the last row touched (its id seeds the random
-- gap) and whether WhatsApp refused it, a send in flight, and today's count of each campaign. A number that is not on WhatsApp was looked
-- up, not written to: it moves the gap, not the caps or the rests
create or replace function public.cs_campaign_pace(p_channel text, p_day timestamptz, p_now timestamptz default now()) returns jsonb
language sql stable security definer set search_path = public as $$
  with r as (
    select x.id, x.campaign_id, x.at,
           (x.status in ('sent', 'delivered', 'read', 'replied', 'ordered')
             or (x.status = 'failed' and coalesce(x.error, '') not in ('no_phone', 'missing_var', 'not_on_whatsapp'))) as tried,
           (x.status = 'failed' and coalesce(x.error, '') = 'not_on_whatsapp') as looked,
           (x.status = 'failed' and coalesce(x.error, '') not in ('no_phone', 'missing_var', 'not_on_whatsapp', 'uncertain')) as refused
    from public.cs_campaign_recipients x join public.cs_campaigns k on k.id = x.campaign_id
    where k.channel = p_channel and x.at >= least(p_day, p_now - interval '1 hour')
  ), l as (
    select id, at, refused from r where tried or looked order by at desc, id desc limit 1
  )
  select jsonb_build_object(
    'day', (select count(*) from r where tried and at >= p_day),
    'hour', (select count(*) from r where tried and at > p_now - interval '1 hour'),
    'hour_at', (select min(at) from r where tried and at > p_now - interval '1 hour'),
    'sent_at', (select max(at) from r where tried),
    'last_id', (select id from l), 'last_at', (select at from l), 'last_bad', coalesce((select refused from l), false),
    'claimed_at', (select max(x.claimed_at) from public.cs_campaign_recipients x join public.cs_campaigns k on k.id = x.campaign_id where k.channel = p_channel and x.status = 'queued'),
    'by', coalesce((select jsonb_object_agg(q.campaign_id, q.n) from (select campaign_id, count(*) as n from r where tried and at >= p_day group by campaign_id) q), '{}'::jsonb))
$$;
revoke execute on function public.cs_campaign_pace(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.cs_campaign_pace(text, timestamptz, timestamptz) to service_role;

-- the last look before a campaign's message to one customer: null = it goes, else why not. The campaign's own choices (the ones left out by
-- name, the current orders) are read here; the two of the safety settings are given (campaign-safety.js holds their defaults)
create or replace function public.cs_campaign_gate(p_recipient bigint, p_complaint boolean, p_again_days int) returns text
language plpgsql stable security definer set search_path = public as $$
declare r record; k record; cu record;
begin
  select campaign_id, customer_id into r from public.cs_campaign_recipients where id = p_recipient;
  if not found or r.customer_id is null then return 'gone'; end if;
  select exclude_ids, skip_open_orders into k from public.cs_campaigns where id = r.campaign_id;
  if not found then return 'gone'; end if;
  select id, consent, blocked_at, merged_into into cu from public.cs_customers where id = r.customer_id;
  if not found then return 'gone'; end if;
  if cu.consent is not true then return 'opted_out'; end if;
  if cu.blocked_at is not null then return 'blocked'; end if;
  if cu.merged_into is not null then return 'merged'; end if;
  if cu.id = any(k.exclude_ids) then return 'excluded'; end if;
  if k.skip_open_orders and exists (select 1 from public.cs_open_order_customers() x where x = cu.id) then return 'open_order'; end if;
  if p_complaint is true and exists (select 1 from public.cs_conversations v where v.customer_id = cu.id and v.status <> 'اتحلت' and 'شكوى' = any(v.tags)) then return 'complaint'; end if;
  if coalesce(p_again_days, 0) > 0 and exists (
    select 1 from public.cs_campaign_recipients x where x.customer_id = cu.id and x.campaign_id <> r.campaign_id
      and x.status in ('sent', 'delivered', 'read', 'replied', 'ordered') and x.at > now() - make_interval(days => p_again_days)) then return 'recent'; end if;
  -- a number WhatsApp said it does not have is not looked up again and again (90 days)
  if exists (select 1 from public.cs_campaign_recipients x where x.customer_id = cu.id and x.status = 'failed' and x.error = 'not_on_whatsapp' and x.at > now() - interval '90 days') then return 'no_whatsapp'; end if;
  return null;
end $$;
revoke execute on function public.cs_campaign_gate(bigint, boolean, int) from public, anon, authenticated;
grant execute on function public.cs_campaign_gate(bigint, boolean, int) to service_role;

-- a campaign's figures over every row of it, and since it last started what the automatic stop counts: tried, refused, who answered «إيقاف»,
-- how many of the last ones in a row were refused, and how many of the last ones in a row turned out not to be on WhatsApp (a list of
-- wrong numbers — or a line that cannot look numbers up any more, which would pass over everybody)
create or replace function public.cs_campaign_counts(p_campaign uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with k as (select status, stats, coalesce(run_from, '-infinity'::timestamptz) as run_from from public.cs_campaigns where id = p_campaign),
  r as (
    select x.status, x.error, x.at,
           (x.status in ('sent', 'delivered', 'read', 'replied', 'ordered')
             or (x.status = 'failed' and coalesce(x.error, '') not in ('no_phone', 'missing_var', 'not_on_whatsapp'))) as tried,
           (x.status = 'failed' and coalesce(x.error, '') not in ('no_phone', 'missing_var', 'not_on_whatsapp', 'uncertain')) as refused
    from public.cs_campaign_recipients x where x.campaign_id = p_campaign
  ), t as (select r.* from r, k where r.tried and r.at >= k.run_from)
  select jsonb_build_object('status', k.status, 'stopped', k.stats ->> 'stopped',
    'by', coalesce((select jsonb_object_agg(q.status, q.n) from (select status, count(*) as n from r group by status) q), '{}'::jsonb),
    'stops', (select count(*) from r where status = 'replied' and error = 'stop'),
    'run', jsonb_build_object('tried', (select count(*) from t), 'refused', (select count(*) from t where refused),
      'stops', (select count(*) from t where status = 'replied' and error = 'stop'),
      'streak', (select count(*) from t where refused and at > coalesce((select max(at) from t where not refused), '-infinity'::timestamptz)),
      'misses', (select count(*) from r where r.status = 'failed' and r.error = 'not_on_whatsapp' and r.at >= k.run_from
        and r.at > coalesce((select max(at) from t), '-infinity'::timestamptz))))
  from k
$$;
revoke execute on function public.cs_campaign_counts(uuid) from public, anon, authenticated;
grant execute on function public.cs_campaign_counts(uuid) to service_role;

-- ---------------------------------------------------------------- 6) الجدولة
-- 0042's, and: the number is a customers' one that does the campaigns; the ones left out by name and the ones waiting for an order are not
-- queued (each is looked at again before his message — cs_campaign_gate)
create or replace function public.cs_campaign_schedule(p_id uuid, p_customers uuid[], p_at timestamptz)
returns int language plpgsql security definer set search_path = public as $$
declare k record; n int;
begin
  if coalesce(public.has_perm('cs.manage'), 'N') <> 'F' then raise exception 'not allowed' using errcode = '42501'; end if;
  select status, channel, exclude_ids, skip_open_orders into k from public.cs_campaigns where id = p_id for update;
  if not found then raise exception 'no campaign' using errcode = 'P0002'; end if;
  if k.status not in ('مسودة', 'متوقفة') then raise exception 'campaign is %', k.status using errcode = '22023'; end if;
  if not exists (select 1 from public.cs_channels c where c.id = k.channel and c.id ~ '^wa[1-9][0-9]?$' and c.audience = 'customers' and c.campaigns) then
    raise exception 'invalid: channel' using errcode = '22023';
  end if;
  if p_customers is null or cardinality(p_customers) = 0 or cardinality(p_customers) > 50000 then raise exception 'bad audience' using errcode = '22023'; end if;
  delete from public.cs_campaign_recipients where campaign_id = p_id and status = 'queued';
  insert into public.cs_campaign_recipients (campaign_id, customer_id, phone, status)
  select p_id, c.id, c.phone, 'queued' from public.cs_customers c
  where c.id = any(p_customers) and c.phone is not null and c.consent and c.blocked_at is null and c.merged_into is null
    and not (c.id = any(k.exclude_ids))
    and not (k.skip_open_orders and c.id in (select x from public.cs_open_order_customers() x))
  on conflict (campaign_id, customer_id) do nothing;
  select count(*) into n from public.cs_campaign_recipients where campaign_id = p_id and status = 'queued';
  if n = 0 then raise exception 'empty audience' using errcode = '22023'; end if;
  update public.cs_campaigns set status = 'مجدولة', scheduled_at = coalesce(p_at, now()), size = n, updated_at = now() where id = p_id;
  return n;
end $$;
revoke execute on function public.cs_campaign_schedule(uuid, uuid[], timestamptz) from public, anon;
grant execute on function public.cs_campaign_schedule(uuid, uuid[], timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------- 7) اللي الصفحة محتاجاه
-- cs.view: is the sending on (the settings themselves are read with settings.view only — so a member of customer service was told «قريبًا»
-- whatever the switch said), the safety settings as saved, and each campaigns' number's pace now. cs.manage: the customers waiting for an
-- order, the ones who got a campaign in the last 60 days (when) and the ones who ever wrote to us on WhatsApp. orders.view: what each
-- campaign's receivers ordered in the seven days after their message [count, total]
create or replace function public.cs_campaign_info() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_manage boolean := public.is_admin() or coalesce(public.has_perm('cs.manage'), 'N') = 'F';
  v_orders boolean := public.is_admin() or coalesce(public.has_perm('orders.view'), 'N') <> 'N';
  v_day timestamptz := (date_trunc('day', now() at time zone 'Africa/Cairo')) at time zone 'Africa/Cairo';
  v jsonb;
begin
  if coalesce(public.has_perm('cs.view'), 'N') = 'N' then raise exception 'cs.view is needed' using errcode = '42501'; end if;
  v := jsonb_build_object(
    'live', coalesce((select (s.data -> 'live' ->> 'campaigns') = 'true' from public.settings s where s.section = 'cs'), false),
    'safety', (select s.data from public.settings s where s.section = 'campaign_safety'),
    'pace', coalesce((select jsonb_object_agg(c.id, public.cs_campaign_pace(c.id, v_day, now())) from public.cs_channels c
      where c.id ~ '^wa[1-9][0-9]?$' and c.audience = 'customers' and c.campaigns), '{}'::jsonb));
  if v_manage then
    v := v || jsonb_build_object(
      'open', coalesce((select jsonb_agg(x) from public.cs_open_order_customers() x), '[]'::jsonb),
      'recent', coalesce((select jsonb_object_agg(q.customer_id, q.at) from (
        select r.customer_id, max(r.at) as at from public.cs_campaign_recipients r
        where r.customer_id is not null and r.status in ('sent', 'delivered', 'read', 'replied', 'ordered') and r.at > now() - interval '60 days' group by r.customer_id) q), '{}'::jsonb),
      'wrote', coalesce((select jsonb_agg(distinct q.customer_id) from public.cs_conversations q
        where q.customer_id is not null and q.seg = 'customers' and q.platform = 'whatsapp' and q.last_in_at is not null), '[]'::jsonb));
  end if;
  if v_orders then
    v := v || jsonb_build_object('orders', coalesce((select jsonb_object_agg(q.campaign_id, jsonb_build_array(q.n, q.total)) from (
      select r.campaign_id, count(*) as n, coalesce(sum(o.total), 0) as total
      from public.cs_campaign_recipients r
      join public.orders o on public.norm_phone(o.customer_phone) = r.phone and o.placed_at > r.at and o.placed_at <= r.at + interval '7 days'
      where r.phone is not null and r.status in ('sent', 'delivered', 'read', 'replied', 'ordered')
        and o.deleted_at is null and o.status not in ('ملغي', 'استرجاع', 'فشل')
      group by r.campaign_id) q), '{}'::jsonb));
  end if;
  return v;
end $$;
revoke execute on function public.cs_campaign_info() from public, anon;
grant execute on function public.cs_campaign_info() to authenticated, service_role;

-- the admin changed the safety settings: the bridge asks again at once (0242's trigger, one section more)
create or replace function public.settings_cs_wa_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.section = 'campaign_safety' then
      if tg_op = 'INSERT' then perform public.wa_poke('c');
      elsif new.data is distinct from old.data then perform public.wa_poke('c'); end if;
    elsif (coalesce(new.data -> 'live' ->> 'campaigns', '') is distinct from
        coalesce(case when tg_op = 'UPDATE' then old.data -> 'live' ->> 'campaigns' end, '')) then
      perform public.wa_poke('c');
    end if;
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.settings_cs_wa_poke() from public, anon, authenticated;
drop trigger if exists settings_cs_wa_poke on public.settings;
create trigger settings_cs_wa_poke after insert or update of data on public.settings
  for each row when (new.section in ('cs', 'campaign_safety'))
  execute function public.settings_cs_wa_poke();

-- ---------------------------------------------------------------- 8) cron: a campaign on any number on Meta (it was wa1 whatever its kind)
do $$
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then
    raise notice '0285: pg_cron / pg_net / Vault not here — cs-campaign-tick is not scheduled again';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cs-campaign-tick') then perform cron.unschedule('cs-campaign-tick'); end if;
  perform cron.schedule('cs-campaign-tick', '* * * * *', $cron$
    select net.http_post(
      url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-whatsapp',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
      body := '{"action":"campaign_tick"}'::jsonb,
      timeout_milliseconds := 60000
    )
    where exists (
      select 1 from public.cs_campaigns k join public.cs_channels c on c.id = k.channel
      where c.kind = 'meta' and c.campaigns and c.id ~ '^wa[1-9][0-9]?$' and (k.status = 'شغالة' or (k.status = 'مجدولة' and k.scheduled_at <= now()))
    )
  $cron$);
end $$;
