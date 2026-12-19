-- 0264 — «الرد الآلي»: قفل المحادثة بيرجّعها للرد الآلي (صفوت 19 ديسمبر — شغّل الرد الآلي وكتب على محادثة تجربة ومفيش رد: المحادثة
-- كانت «اتحوّلت للفريق» من 12 يوم؛ docs/superpowers/plans/2026-12-19-autoreply-close.md):
--   * the engine keeps quiet in a chat it handed to the team till a member answers in it (ar_states.flags.handed — ar-engine.js), and
--     starts over in a chat the team closed (`open === false`: handed / handedAt / menu / choices). On the live road that second rule
--     never ran: a new message opens the chat again («مستنية ردنا» — cs-wa, cs-whatsapp, cs-channel) BEFORE the engine reads it, and
--     cs_conversations_guard clears closed_at with it — so the engine always saw an open chat, and a handed one stayed silent until
--     a member wrote in it, closed or not
--   * the rule is applied where the closing happens: a row trigger on cs_conversations — the step into «اتحلت» takes those four
--     flags out of the chat's ar_states row (a flag that is not there is the engine's start: false / 0 / no choices — and a row
--     never grows past its size check, so a closing never fails on it); every other flag, and updated_at, stay. Whoever closes it:
--     a member from the inbox, the server. A chat with no state, or with nothing to start over, is not touched; opening a chat
--     changes nothing
--   * a definer: a member closes a chat, and ar_states is the server's only (no grant, no policy — 0222)
--   * once: the chats closed already with one of the four still on start over as well
-- The four flags are the engine's own list (tests/functions/ar-close.test.mjs compares the two). No Edge Function changes.
-- Depends on 0034 (cs_conversations) and 0222 (ar_states). Re-runnable.

create or replace function public.ar_states_on_close() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.ar_states s
     set flags = s.flags - '{handed,handedAt,menu,choices}'::text[]
   where s.conversation_id = new.id
     and (s.flags -> 'handed' = 'true'::jsonb or s.flags -> 'menu' = 'true'::jsonb or coalesce(s.flags -> 'choices', '[]'::jsonb) <> '[]'::jsonb);
  return null;
end $$;
revoke execute on function public.ar_states_on_close() from public, anon, authenticated;

drop trigger if exists cs_conversations_ar_close on public.cs_conversations;
create trigger cs_conversations_ar_close after update on public.cs_conversations
  for each row when (new.status = 'اتحلت' and old.status is distinct from 'اتحلت')
  execute function public.ar_states_on_close();

-- the chats closed before this trigger
update public.ar_states s
   set flags = s.flags - '{handed,handedAt,menu,choices}'::text[]
  from public.cs_conversations c
 where c.id = s.conversation_id and c.status = 'اتحلت'
   and (s.flags -> 'handed' = 'true'::jsonb or s.flags -> 'menu' = 'true'::jsonb or coalesce(s.flags -> 'choices', '[]'::jsonb) <> '[]'::jsonb);
