-- 0247 — «الرد الآلي» phase 4c2b2 (docs/superpowers/plans/2026-12-06-autoreply-live.md decision 40): the team's last inquiries — the
-- messages (customers · makers · comments), the assistants' info and updates, the platforms' links and the team's own updates — are
-- answered from the system as the member would see them. Two of them read their caller: the conversations (cs_conv_visible — P = the
-- ones assigned to him, the team's threads the admin's only) and the assistants (ai_agent_can — his role × level of 0185). The server's
-- client has no uid, so each wrapper sets the member as the caller for this one call (the transaction's claims only — the way of
-- 0232's ar_member_sales and 0233's ar_member_customers). Never a customer's name, a handle, a phone or a message's words — a
-- conversation's platform, channel, status and times only. service_role only. Re-runnable.

-- the open conversations of one segment the member may see (cs.view N = none)
create or replace function public.ar_member_convs(p_member uuid, p_seg text)
returns table (id uuid, platform text, channel text, status text, unread int, waiting_since timestamptz, last_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_member is null or p_seg is null or p_seg not in ('customers', 'vendors', 'comments') then return; end if;
  if coalesce(public.member_perm_raw(p_member, 'cs.view'), 'N') = 'N' then return; end if;
  if not exists (select 1 from public.profiles p where p.id = p_member and p.status = 'active') then return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', p_member::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  return query
    select v.id, v.platform, v.channel, v.status, coalesce(v.unread, 0)::int, v.waiting_since, v.last_in_at
      from public.cs_conversations v
     where v.seg = p_seg and v.status <> 'اتحلت' and public.cs_conv_visible(v.id)
     order by coalesce(v.waiting_since, v.last_in_at) nulls last
     limit 2000;
end $$;
revoke execute on function public.ar_member_convs(uuid, text) from public, anon, authenticated;
grant execute on function public.ar_member_convs(uuid, text) to service_role;

-- may the member see an assistant (its chat, its notes in the bell): ai_agent_can as him
create or replace function public.ar_member_agent_can(p_member uuid, p_agent text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_member is null or p_agent is null then return false; end if;
  if not exists (select 1 from public.profiles p where p.id = p_member and p.status = 'active') then return false; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', p_member::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  return coalesce(public.ai_agent_can(p_agent), false);
end $$;
revoke execute on function public.ar_member_agent_can(uuid, text) from public, anon, authenticated;
grant execute on function public.ar_member_agent_can(uuid, text) to service_role;
