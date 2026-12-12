-- 0242_wa_poke_more — the WhatsApp bridge asks by itself 15× less (Safwat 12 Dec: the free plan's egress was at 4.43 / 5 GB with
-- 10 days left; «شوف حل … غير اللي كل دقيقة ده» → «ابدأ»).
--
-- After 0225 the bridge still asked cs-wa four things every minute for each number — the outbox (the poke's safety net), «any
-- campaign?», «I am alive» and the numbers' list: ~6,000 function calls a day, each a few reads. Now the database pokes it for
-- those too, on the same secret topic, and the bridge asks by itself every 15 minutes (the heartbeat every 5) while its line is
-- proven (a dead line still sends every number back to asking every 3 s — live.js):
--   * 'c:<number>' — a campaign of that QR number was scheduled or turned running; 'c' — the campaigns' live switch changed
--     (settings «cs».live.campaigns): every number's campaign loop asks at once;
--   * 's:<number>' — the admin asked that number something (cs_wa_state.command = logout, or the old conversations — .history):
--     its heartbeat says its state at once and gets the ask in the answer;
--   * 'n' — a number was added, removed or turned QR / Meta (cs_channels.kind): the bridge reads the list at once.
-- Like 0225 the broadcast carries a number's id only — never a message, a phone or a name — and a failure never fails the write.
-- No realtime schema (a plain local Postgres) = nothing is sent. Re-runnable.

create or replace function public.wa_poke(p_ch text) returns void
language plpgsql security definer set search_path = public as $$
declare v_topic text;
begin
  if p_ch is null or p_ch !~ '^(wa[1-9][0-9]?|[cs]:wa[1-9][0-9]?|c|n|t:[a-z0-9]{8,32})$' then return; end if;
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null then return; end if;
  select topic into v_topic from public.cs_wa_poke where id;
  if v_topic is null then return; end if;
  begin
    execute 'select realtime.send($1, $2, $3, $4)' using jsonb_build_object('ch', p_ch), 'poke', v_topic, false;
  exception when others then null; -- the bridge's own periodic ask picks it up
  end;
end $$;
revoke execute on function public.wa_poke(text) from public, anon, authenticated;
grant execute on function public.wa_poke(text) to service_role;

-- a campaign scheduled or running on a QR number
create or replace function public.cs_campaigns_wa_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if exists (select 1 from public.cs_channels n where n.id = new.channel and n.kind = 'qr') then perform public.wa_poke('c:' || new.channel); end if;
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.cs_campaigns_wa_poke() from public, anon, authenticated;
drop trigger if exists cs_campaigns_wa_poke on public.cs_campaigns;
create trigger cs_campaigns_wa_poke after insert or update of status, scheduled_at on public.cs_campaigns
  for each row when (new.status in ('مجدولة', 'شغالة'))
  execute function public.cs_campaigns_wa_poke();

-- the campaigns' live switch
create or replace function public.settings_cs_wa_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if (coalesce(new.data -> 'live' ->> 'campaigns', '') is distinct from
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
  for each row when (new.section = 'cs')
  execute function public.settings_cs_wa_poke();

-- the admin's ask to a number (unlink, the old conversations)
create or replace function public.cs_wa_state_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.wa_poke('s:' || new.channel);
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.cs_wa_state_poke() from public, anon, authenticated;
drop trigger if exists cs_wa_state_poke on public.cs_wa_state;
create trigger cs_wa_state_poke after update of command, history on public.cs_wa_state
  for each row when (new.command is not null and new.command is distinct from old.command
                     or new.history is distinct from old.history and new.history is not null)
  execute function public.cs_wa_state_poke();

-- a number added, removed or turned QR / Meta
create or replace function public.cs_channels_wa_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.wa_poke('n');
  exception when others then null;
  end;
  return null;
end $$;
revoke execute on function public.cs_channels_wa_poke() from public, anon, authenticated;
drop trigger if exists cs_channels_wa_poke_ins on public.cs_channels;
create trigger cs_channels_wa_poke_ins after insert or delete on public.cs_channels
  for each statement execute function public.cs_channels_wa_poke();
drop trigger if exists cs_channels_wa_poke_kind on public.cs_channels;
create trigger cs_channels_wa_poke_kind after update of kind on public.cs_channels
  for each row when (new.kind is distinct from old.kind)
  execute function public.cs_channels_wa_poke();
