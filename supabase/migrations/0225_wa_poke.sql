-- 0225_wa_poke — the WhatsApp bridge is told at once, instead of asking every 3 seconds (Safwat 6 Dec: «ليه بيسأل؟ ما نخليه لحظي —
-- لما حد يبعت رسالة الجسر يشتغل ويبعت»). The bridge (services/wa-bridge) holds no database key and no open port, so it asked cs-wa
-- «outbox» every 3 s for each number: ~1,200 calls an hour, each one a function call and four reads — about half of the project's
-- log lines (the Free plan's log quota was passed). Now:
--   * a message that becomes «queued» (kind out / auto) on a thread of a QR number → the database broadcasts «poke» { ch } on a
--     Realtime topic only the bridge knows; the bridge then asks «outbox» for that number at once;
--   * the topic is a random secret in cs_wa_poke (the server's only — no member reads it); cs-wa hands it to the bridge with the
--     «channels» answer (behind X-Bridge-Secret). The broadcast is public on that topic and carries the number's id only — never a
--     message, a phone or a name; a stranger who guessed it could only make the bridge ask once more;
--   * wa_poke('t:<nonce>') is the line's test: the bridge asks cs-wa «poke», and trusts the line only while its own test comes back.
-- The outbox itself is unchanged: the claim, the pacing and the kinds are cs-wa's as before, and the bridge still asks once a minute
-- (every 3 s whenever the line is not proven). No realtime schema (a plain local Postgres) = nothing is sent. Re-runnable.

create table if not exists public.cs_wa_poke (
  id boolean primary key default true check (id),
  topic text not null default ('wa-' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
    check (topic ~ '^wa-[0-9a-f]{64}$')
);
insert into public.cs_wa_poke default values on conflict (id) do nothing;
alter table public.cs_wa_poke enable row level security;
revoke all on public.cs_wa_poke from anon, authenticated;
grant select on public.cs_wa_poke to service_role;

-- the broadcast itself: a number's id, or the bridge's own test; anything else is not sent. A failure never fails the caller
create or replace function public.wa_poke(p_ch text) returns void
language plpgsql security definer set search_path = public as $$
declare v_topic text;
begin
  if p_ch is null or p_ch !~ '^(wa[1-9][0-9]?|t:[a-z0-9]{8,32})$' then return; end if;
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null then return; end if;
  select topic into v_topic from public.cs_wa_poke where id;
  if v_topic is null then return; end if;
  begin
    execute 'select realtime.send($1, $2, $3, $4)' using jsonb_build_object('ch', p_ch), 'poke', v_topic, false;
  exception when others then null; -- the bridge's once-a-minute ask picks the message up
  end;
end $$;
revoke execute on function public.wa_poke(text) from public, anon, authenticated;
grant execute on function public.wa_poke(text) to service_role;

-- a message queued on a thread of a QR number (a Meta number is cs-whatsapp's — it sends by itself)
create or replace function public.cs_messages_wa_poke() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ch text;
begin
  begin
    select c.channel into v_ch from public.cs_conversations c join public.cs_channels n on n.id = c.channel
      where c.id = new.conversation_id and n.kind = 'qr';
    if v_ch is not null then perform public.wa_poke(v_ch); end if;
  exception when others then null; -- the write goes on
  end;
  return null;
end $$;
revoke execute on function public.cs_messages_wa_poke() from public, anon, authenticated;

drop trigger if exists cs_messages_wa_poke_ins on public.cs_messages;
create trigger cs_messages_wa_poke_ins after insert on public.cs_messages
  for each row when (new.delivery = 'queued' and new.kind in ('out', 'auto'))
  execute function public.cs_messages_wa_poke();
drop trigger if exists cs_messages_wa_poke_upd on public.cs_messages;
create trigger cs_messages_wa_poke_upd after update of delivery on public.cs_messages
  for each row when (new.delivery = 'queued' and old.delivery is distinct from 'queued' and new.kind in ('out', 'auto'))
  execute function public.cs_messages_wa_poke();
