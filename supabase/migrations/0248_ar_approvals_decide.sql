-- 0248 — «الرد الآلي» phase 5 (docs/superpowers/plans/2026-12-06-autoreply-live.md decision 41): the requests taken on WhatsApp.
-- A request confirmed with «تأكيد» is an ar_approvals row (0222) when its item asks for an approval — the engine writes it (the server);
-- this adds the member's decision and the line the requester is told:
--   * ar_approval_decide(id, ok, note): whoever the approval reaches (the admin, or its roles × level — ar_approvals_list's rule, 0222),
--     never on his own request; a pending one only (the first who decides closes it for the rest — `for update`). Approved = a request
--     for the item's team (tickets — the team does it in the system, decision 1: nothing is done for the requester on its own) and the
--     approval points at it; rejected = nothing written but the decision. activity_log `cs.ar.decide` — the id and the decision only.
--   * told / told_at: the line the requester got (cs-auto's tick — _shared/ar-approvals.ts): approved · rejected · done (its request was
--     solved) · expired (nobody decided in time, «إرسال تلقائي»: the team's request) · off (the auto-reply off for his audience — not told).
-- Re-runnable. Depends on 0045 (tickets), 0111 (caller_aal_ok), 0222 (ar_approvals), 0212 (notif_rule_reaches).

alter table public.ar_approvals add column if not exists told text check (told is null or told in ('approved', 'rejected', 'done', 'expired', 'off'));
alter table public.ar_approvals add column if not exists told_at timestamptz;
create index if not exists ar_approvals_untold on public.ar_approvals (status) where told is null;

create or replace function public.ar_approval_decide(p_id uuid, p_ok boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me record; a record; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_team text; v_role text; v_fallback text; v_ticket bigint; v_party text; v_status text;
begin
  select p.id, p.name, p.role_id, p.level, p.extra_roles into me from public.profiles p where p.id = auth.uid() and p.status = 'active';
  if me.id is null or not public.caller_aal_ok() then raise exception 'not allowed' using errcode = '42501'; end if; -- the 2FA rule (0056) — notif_rule_reaches alone doesn't ask it
  if p_ok is null then raise exception 'invalid: ok' using errcode = '22023'; end if;
  if v_note is not null and (char_length(v_note) > 300 or v_note ~ '[<>]') then raise exception 'invalid: note' using errcode = '22023'; end if;
  select * into a from public.ar_approvals where id = p_id for update;
  if a.id is null then raise exception 'missing' using errcode = 'P0002'; end if;
  if not (public.is_admin() or public.notif_rule_reaches(a.roles, a.level, me.role_id, me.level, me.extra_roles)) then raise exception 'not allowed' using errcode = '42501'; end if;
  if a.member_id is not null and a.member_id = me.id then raise exception 'invalid: own' using errcode = '22023'; end if;
  if a.status <> 'pending' then raise exception 'invalid: decided' using errcode = '22023'; end if;
  v_status := case when p_ok then 'approved' else 'rejected' end;
  if p_ok then
    -- the request for the item's team (its role's name today), as the member who approved it
    select i.spec ->> 'team' into v_team from public.ar_items i where i.id = a.item_id;
    v_fallback := case a.aud when 'makers' then 'vendors_followup' when 'team' then 'admin' else 'cs' end;
    select r.name into v_role from public.roles r where r.id = coalesce(nullif(v_team, ''), v_fallback);
    if v_role is null then select r.name into v_role from public.roles r where r.id = v_fallback; end if;
    select coalesce(cu.name, v.name, m.name) into v_party from public.ar_approvals x
      left join public.cs_customers cu on cu.id = x.customer_id left join public.vendors v on v.id = x.vendor_id left join public.profiles m on m.id = x.member_id where x.id = a.id;
    insert into public.tickets (type, title, description, priority, assignee_role, cs_customer_id, cs_conversation_id, vendor_id, created_by, created_by_name, created_by_role)
      values ('internal', left('طلب: ' || a.title, 80),
              left('طلب من الواتساب' || coalesce(' — ' || left(v_party, 60), '') || ' (اتوافق عليه):' || chr(10) || coalesce(a.answers ->> 'details', '') || coalesce(chr(10) || 'ملاحظة: ' || v_note, ''), 5000),
              'normal', coalesce(v_role, 'خدمة العملاء'), a.customer_id, a.conversation_id, a.vendor_id, me.id, left(me.name, 120), 'الرد الآلي')
      returning id into v_ticket;
    perform public.ticket_event(v_ticket, 'event', left(me.name, 120) || ' وافق على الطلب من الرد الآلي وفتحه لدور «' || coalesce(v_role, 'خدمة العملاء') || '»', null, null, null, left(me.name, 120), 'الرد الآلي');
  end if;
  update public.ar_approvals set status = v_status, decided_by = me.id, decided_at = now(), note = v_note, ticket_id = coalesce(v_ticket, ticket_id), updated_at = now() where id = a.id;
  insert into public.activity_log (actor, action, entity, entity_id, new_value) values (me.id, 'cs.ar.decide', 'ar_approval', a.id::text, to_jsonb(v_status));
  return jsonb_build_object('status', v_status, 'ticket', v_ticket);
end $$;
revoke execute on function public.ar_approval_decide(uuid, boolean, text) from public, anon;
grant execute on function public.ar_approval_decide(uuid, boolean, text) to authenticated, service_role;
