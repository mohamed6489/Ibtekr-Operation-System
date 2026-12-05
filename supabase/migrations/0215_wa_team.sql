-- 0215 — WhatsApp numbers of three kinds: the customers · the makers · the team (Safwat 5 Dec — «في السيستم ٣ انواع ارقام موبايل في
-- الواتساب ( المبتكرين ، العملاء ، الفريق) كل نوع … اقدر اضيف اكتر من رقم و شيل رقم الاوردرات»; the team's = «تنبيهات + محادثات»;
-- docs/superpowers/plans/2026-12-05-wa-three-kinds.md):
-- * a number's kind (cs_channels.audience) is customers · vendors · team (decision 1); a conversation's seg «team» is a member's thread
--   on a team number — member_id (the member by the number), else the number's own thread (external_id);
-- * the team's conversations are the admin's only (decision 4): the alerts a member gets on WhatsApp are kept in his thread, and they
--   carry what each member may see — the customer service team never reads them (cs_conv_visible and the conversations' policies);
--   a thread opened by hand sits on a number of its own kind only (cs_conv_channel_ok — never a customers' thread on the team's number);
-- * cs_wa_number_add / cs_wa_number_set take «team» — the old conversations move with the kind (to the team: the member by the number,
--   else the number's own thread);
-- * the orders' number (wa3) goes (decision 2): its row and its bridge state when nothing is on it, else it stays a plain customers'
--   number; the auto-reply's daily cap of wa3 leaves cs_auto_settings() — the auto-reply itself is untouched (its template on
--   «واتساب الأوردرات» has no number now: it sends nothing);
-- * cs_wa_state takes any WhatsApp number (the bridge serves any QR number — phase B).
-- Re-runnable.

-- ---------------------------------------------------------------- the kinds and the team's threads (decision 1)
alter table public.cs_channels drop constraint if exists cs_channels_audience_check;
alter table public.cs_channels add constraint cs_channels_audience_check check (audience in ('customers', 'vendors', 'team', 'both'));

alter table public.cs_conversations add column if not exists member_id uuid references public.profiles (id) on delete set null;
create index if not exists cs_conversations_member_idx on public.cs_conversations (member_id) where member_id is not null;
alter table public.cs_conversations drop constraint if exists cs_conversations_seg_check;
alter table public.cs_conversations add constraint cs_conversations_seg_check check (seg in ('customers', 'vendors', 'comments', 'team'));
-- each side its own party only: a customer, a maker (or the number), a member (or the number) — never a member on another side
alter table public.cs_conversations drop constraint if exists cs_conversations_party;
alter table public.cs_conversations add constraint cs_conversations_party check (
  (seg = 'customers' and vendor_id is null and member_id is null)
  or (seg = 'vendors' and customer_id is null and member_id is null and (vendor_id is not null or external_id is not null))
  or (seg = 'comments' and vendor_id is null and member_id is null)
  or (seg = 'team' and customer_id is null and vendor_id is null));

alter table public.cs_wa_state drop constraint if exists cs_wa_state_channel_check;
alter table public.cs_wa_state add constraint cs_wa_state_channel_check check (channel ~ '^wa[1-9][0-9]?$');

-- ---------------------------------------------------------------- the team's threads: the admin's only (decision 4)
create or replace function public.cs_conv_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.cs_conversations v where v.id = p_id and v.seg = 'team') then public.is_admin()
    else case coalesce(public.has_perm('cs.view'), 'N')
      when 'F' then true
      when 'P' then exists (select 1 from public.cs_conversations v where v.id = p_id and v.assignee = auth.uid())
      else false end
  end
$$;
revoke execute on function public.cs_conv_visible(uuid) from public, anon;
grant execute on function public.cs_conv_visible(uuid) to authenticated, service_role;

-- a thread sits on a number of its own kind only (the security review of 0215: a customers' or makers' thread opened by hand on the
-- team's number would write from it to anyone, and the makers' number the same): a WhatsApp number's threads are its audience's;
-- Messenger, Instagram and the rest as before. On live every WhatsApp thread already matches its number (5 Dec)
create or replace function public.cs_conv_channel_ok(p_seg text, p_channel text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_channel is null or p_channel !~ '^wa[1-9][0-9]?$' then true
    else coalesce((select case c.audience when 'both' then p_seg in ('customers', 'vendors') else c.audience = p_seg end
                     from public.cs_channels c where c.id = p_channel), false)
  end
$$;
revoke execute on function public.cs_conv_channel_ok(text, text) from public, anon;
grant execute on function public.cs_conv_channel_ok(text, text) to authenticated, service_role;

drop policy if exists cs_conversations_select on public.cs_conversations;
create policy cs_conversations_select on public.cs_conversations for select to authenticated
  using ((seg <> 'team' and ((select public.has_perm('cs.view')) = 'F' or ((select public.has_perm('cs.view')) = 'P' and assignee = (select auth.uid()))))
         or (seg = 'team' and (select public.is_admin())));
drop policy if exists cs_conversations_insert on public.cs_conversations;
create policy cs_conversations_insert on public.cs_conversations for insert to authenticated
  with check ((select public.has_perm('cs.reply')) = 'F' and (seg <> 'team' or (select public.is_admin())) and public.cs_conv_channel_ok(seg, channel));
drop policy if exists cs_conversations_update on public.cs_conversations;
create policy cs_conversations_update on public.cs_conversations for update to authenticated
  using ((select public.has_perm('cs.reply')) = 'F' and public.cs_conv_visible(id)) with check (true);

-- ---------------------------------------------------------------- the numbers (the admin) — three kinds
create or replace function public.cs_wa_default_name(p_id text, p_audience text) returns text
language sql immutable set search_path = public as $$
  select 'واتساب ' || substr(p_id, 3) || ' · ' || case p_audience when 'vendors' then 'المبتكرين' when 'team' then 'الفريق' else 'العملاء' end
$$;
revoke execute on function public.cs_wa_default_name(text, text) from public, anon;
grant execute on function public.cs_wa_default_name(text, text) to authenticated, service_role;

create or replace function public.cs_wa_number_add(p_audience text, p_name text default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_n int; v_id text; v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_audience is null or p_audience not in ('customers', 'vendors', 'team') then raise exception 'invalid: audience' using errcode = '22023'; end if;
  if not public.cs_wa_name_ok(v_name) then raise exception 'invalid: name' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('cs_wa_number_add'));
  select greatest(coalesce(max(substr(id, 3)::int), 3), 3) + 1 into v_n from public.cs_channels where id ~ '^wa[1-9][0-9]?$';
  if v_n > 99 then raise exception 'invalid: too many' using errcode = '22023'; end if;
  v_id := 'wa' || v_n;
  insert into public.cs_channels (id, name, audience, kind, status, cap_per_day, meta)
    values (v_id, coalesce(v_name, public.cs_wa_default_name(v_id, p_audience)), p_audience, 'meta', 'disconnected', case p_audience when 'vendors' then 150 else 250 end, '{}');
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', v_id, to_jsonb('add · ' || p_audience));
  return v_id;
end $$;
revoke execute on function public.cs_wa_number_add(text, text) from public, anon;
grant execute on function public.cs_wa_number_add(text, text) to authenticated, service_role;

-- a number's kind and name: the old conversations move with the kind — to the makers: the maker by the number (else the number's own
-- thread); to the team: the member by the number (else the number's own thread); to the customers: the customer by the number (else a
-- new one «عميل واتساب»). A conversation opened by hand (no number) with no match on the other side stays where it is and is counted
-- (kept). The name: the admin's, else the new kind's default when the old one was the old kind's default.
create or replace function public.cs_wa_number_set(p_channel text, p_audience text, p_name text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  c record; r record; v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_phone text; v_vendor uuid; v_member uuid; v_customer uuid; v_moved int := 0; v_kept int := 0; v_matched int := 0;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id, name, audience into c from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_audience is null or p_audience not in ('customers', 'vendors', 'team') then raise exception 'invalid: audience' using errcode = '22023'; end if;
  if not public.cs_wa_name_ok(v_name) then raise exception 'invalid: name' using errcode = '22023'; end if;
  if v_name is null then
    v_name := case when c.name = public.cs_wa_default_name(c.id, c.audience) then public.cs_wa_default_name(c.id, p_audience) else c.name end;
  end if;
  update public.cs_channels set name = v_name, audience = p_audience, updated_at = now() where id = c.id;
  if c.audience is distinct from p_audience then
    for r in select id, customer_id, vendor_id, member_id, external_id from public.cs_conversations where channel = c.id and seg = c.audience order by created_at loop
      -- the number this thread is with: its own, else its party's
      v_phone := public.norm_phone(coalesce(nullif(r.external_id, ''),
        (select cu.phone from public.cs_customers cu where cu.id = r.customer_id),
        (select v.phone from public.vendors v where v.id = r.vendor_id),
        (select p.phone from public.profiles p where p.id = r.member_id)));
      if p_audience = 'vendors' then
        v_vendor := null;
        if v_phone ~ '^\d{6,15}$' then
          select v.id into v_vendor from public.vendors v
            where public.norm_phone(v.phone) = v_phone or (v.alt_phone is not null and public.norm_phone(v.alt_phone) = v_phone)
            order by (v.archived_at is not null), v.created_at limit 1;
        end if;
        if v_vendor is null and r.external_id is null then v_kept := v_kept + 1; continue; end if;
        update public.cs_conversations set seg = 'vendors', vendor_id = v_vendor, customer_id = null, member_id = null where id = r.id;
        if v_vendor is not null then v_matched := v_matched + 1; end if;
      elsif p_audience = 'team' then
        v_member := null;
        if v_phone ~ '^\d{6,15}$' then
          select p.id into v_member from public.profiles p where p.phone is not null and public.norm_phone(p.phone) = v_phone
            order by (p.status <> 'active'), p.created_at limit 1;
        end if;
        if v_member is null and r.external_id is null then v_kept := v_kept + 1; continue; end if;
        update public.cs_conversations set seg = 'team', member_id = v_member, customer_id = null, vendor_id = null where id = r.id;
        if v_member is not null then v_matched := v_matched + 1; end if;
      else
        if v_phone is null or v_phone !~ '^\d{6,15}$' then v_kept := v_kept + 1; continue; end if;
        select coalesce(cu.merged_into, cu.id) into v_customer from public.cs_customers cu where cu.phone = v_phone;
        if v_customer is null then
          insert into public.cs_customers (phone, name, created_from, source, created_by, created_at)
            values (v_phone, 'عميل واتساب', 'channel', 'واتساب', null, now())
            on conflict (phone) do nothing returning id into v_customer;
          if v_customer is null then select coalesce(cu.merged_into, cu.id) into v_customer from public.cs_customers cu where cu.phone = v_phone; end if;
          insert into public.cs_contacts (customer_id, platform, external_id, handle, created_at) values (v_customer, 'whatsapp', v_phone, null, now())
            on conflict (platform, external_id) do nothing;
        else
          v_matched := v_matched + 1;
        end if;
        update public.cs_conversations set seg = 'customers', customer_id = v_customer, vendor_id = null, member_id = null where id = r.id;
      end if;
      v_moved := v_moved + 1;
    end loop;
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'cs.channel.number', 'cs_channel', c.id, to_jsonb('set · ' || p_audience || ' · ' || v_moved || '/' || v_kept));
  return jsonb_build_object('channel', c.id, 'audience', p_audience, 'name', v_name, 'moved', v_moved, 'kept', v_kept, 'matched', v_matched);
end $$;
revoke execute on function public.cs_wa_number_set(text, text, text) from public, anon;
grant execute on function public.cs_wa_number_set(text, text, text) to authenticated, service_role;

-- an extra number the admin added and never linked, with no conversation: removed with its (empty) secret and pause key
create or replace function public.cs_wa_number_remove(p_channel text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  c record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id, status, meta into c from public.cs_channels where id = p_channel and id ~ '^wa[1-9][0-9]?$' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if c.id in ('wa1', 'wa2') then raise exception 'invalid: fixed' using errcode = '22023'; end if;
  if c.status = 'connected' or coalesce(c.meta ->> 'phone_id', '') <> '' then raise exception 'invalid: linked' using errcode = '22023'; end if;
  if exists (select 1 from public.cs_conversations where channel = c.id) then raise exception 'has_conversations' using errcode = '23503'; end if;
  delete from public.cs_wa_state where channel = c.id;
  delete from public.cs_channels where id = c.id;
  if to_regclass('vault.secrets') is not null then delete from vault.secrets where name = 'cs_meta_wa_' || c.id; end if;
  update public.settings set data = data #- array['paused', c.id] where section = 'integrations' and (data -> 'paused') ? c.id;
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (auth.uid(), 'cs.channel.number', 'cs_channel', c.id, to_jsonb('remove'::text));
end $$;
revoke execute on function public.cs_wa_number_remove(text) from public, anon;
grant execute on function public.cs_wa_number_remove(text) to authenticated, service_role;

-- ---------------------------------------------------------------- the orders' number goes (decision 2)
do $$
begin
  if exists (select 1 from public.cs_channels where id = 'wa3') then
    if not exists (select 1 from public.cs_conversations where channel = 'wa3') and not exists (select 1 from public.cs_campaigns where channel = 'wa3') then
      delete from public.cs_wa_state where channel = 'wa3';
      delete from public.cs_channels where id = 'wa3';
      update public.settings set data = data #- array['paused', 'wa3'] where section = 'integrations' and (data -> 'paused') ? 'wa3';
    else -- threads on it: a plain customers' number from now
      update public.cs_channels set audience = 'customers',
        name = case when name = 'واتساب الأوردرات' then public.cs_wa_default_name('wa3', 'customers') else name end, updated_at = now()
       where id = 'wa3';
    end if;
  end if;
  -- the auto-reply's daily cap of the orders' number (0180) — a cap of a number that is gone
  update public.settings set data = data #- array['auto', 'daily', 'wa3']
   where section = 'cs' and jsonb_typeof(data -> 'auto' -> 'daily') = 'object' and (data -> 'auto' -> 'daily') ? 'wa3'
     and not exists (select 1 from public.cs_channels where id = 'wa3');
end $$;

-- the defaults of settings «cs».auto (0058 / 0180) — WhatsApp 1 and 2's daily caps; any other number its own cs_channels.cap_per_day
create or replace function public.cs_auto_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.has_perm('cs.view'), 'N') = 'N' then
    raise exception 'cs.view is needed' using errcode = '42501';
  end if;
  return jsonb_build_object('live', false, 'hours', jsonb_build_object('from', 9, 'to', 22), 'delayMin', 20, 'delayMax', 60,
                            'daily', jsonb_build_object('wa1', 250, 'wa2', 150), 'afterHoursText', 'شكرًا لرسالتك 🙏 مواعيد الرد من 9 ص لـ 10 م — هنرد عليك أول ما نفتح.',
                            'cart', jsonb_build_object('afterMin', 60))
         || coalesce((select case when jsonb_typeof(s.data -> 'auto') = 'object' then s.data -> 'auto' else '{}'::jsonb end
                        from public.settings s where s.section = 'cs'), '{}'::jsonb);
end $$;
revoke execute on function public.cs_auto_settings() from public, anon;
grant execute on function public.cs_auto_settings() to authenticated, service_role;
