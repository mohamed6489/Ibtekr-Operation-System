-- 0287: بوابة المبتكر — النسخة التانية، المرحلة 1 (صفوت 22–23 ديسمبر: «كل تعديل من المبتكر = طلب بالتفاصيل اللي عدّلها و«إرسال طلب»»
-- و«الطلبات … دور متابعة المبتكرين مستوي المدير و في الاعدادات خليني اقدر اتحكم فيه»؛ docs/superpowers/plans/2026-12-23-maker-portal-v2.md).
-- * portal_requests: a maker's request from the portal — the kind, what he changed (details, JSON — numbers and names only: never a
--   phone, an address, a card or an IBAN), a one-line summary, the state pending → done / rejected (the team) or cancelled (the maker),
--   the team's reply. The maker writes through the Edge Function `portal` (service_role) only; the team reads with vendors.view and
--   decides through portal_request_decide only — no member insert / update / delete.
-- * Who decides: the admin, or the roles × levels in the settings row «portal».approvers ({ "<role id>": ["manager" | "employee" |
--   "viewer"] } — the ai_agents.access shape, 0185); none set = «متابعة المبتكرين» (vendors_followup) at «مدير». A member's main role at
--   his level, or an extra role at «موظف» (the way has_perm reads them). portal_approvers_set = the admin; null = back to the default.
-- * The pictures of «إضافة منتجات جديدة»: the private bucket «portal-files» (pictures only, 2 MB) — the server uploads, vendors.view reads.
-- * activity_log portal.req.* with the request id and the kind only.
-- Re-runnable. Depends on 0001 (has_perm / is_admin), 0007 (vendors), 0056 (settings), 0096 (profiles.level / extra_roles).

create table if not exists public.portal_requests (
  id bigint generated always as identity primary key,
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  kind text not null,
  details jsonb not null default '{}'::jsonb,
  summary text not null,
  status text not null default 'pending',
  reply text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz
);
alter table public.portal_requests drop constraint if exists portal_requests_kind_check;
alter table public.portal_requests add constraint portal_requests_kind_check
  check (kind in ('newprod', 'price', 'stock', 'lead', 'capacity', 'delivery', 'withdraw', 'bank', 'other'));
alter table public.portal_requests drop constraint if exists portal_requests_status_check;
alter table public.portal_requests drop constraint if exists portal_requests_bank_check;
alter table public.portal_requests add constraint portal_requests_bank_check
  check (kind <> 'bank' or ((details - 'note') = '{}'::jsonb and regexp_replace(regexp_replace(translate(normalize(coalesce(details ->> 'note', ''), NFKC), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[ـ\u200b-\u200f\u202a-\u202e\u2060\ufeff\u064b-\u065f]', '', 'g'), '([0-9])[^[:alnum:]]+(?=[0-9])', '\1', 'g') !~ '[0-9]{8,}'));
alter table public.portal_requests add constraint portal_requests_status_check check (status in ('pending', 'done', 'rejected', 'cancelled'));
alter table public.portal_requests drop constraint if exists portal_requests_details_check;
alter table public.portal_requests add constraint portal_requests_details_check
  check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 60000);
alter table public.portal_requests drop constraint if exists portal_requests_summary_check;
alter table public.portal_requests add constraint portal_requests_summary_check check (char_length(summary) between 1 and 300 and summary !~ '[<>]');
alter table public.portal_requests drop constraint if exists portal_requests_reply_check;
alter table public.portal_requests add constraint portal_requests_reply_check check (reply is null or (char_length(reply) <= 1000 and reply !~ '[<>]'));
-- one pending withdrawal per maker, even for two calls in the same instant (security review)
create unique index if not exists portal_requests_one_withdraw on public.portal_requests (vendor_id) where kind = 'withdraw' and status = 'pending';
create index if not exists portal_requests_vendor_idx on public.portal_requests (vendor_id, created_at desc);
create index if not exists portal_requests_pending_idx on public.portal_requests (created_at desc) where status = 'pending';

alter table public.portal_requests enable row level security;
drop policy if exists portal_requests_select on public.portal_requests;
create policy portal_requests_select on public.portal_requests for select to authenticated
  using (((select public.is_admin()) or (select public.has_perm('vendors.view')) <> 'N')
     and (kind <> 'bank' or (select public.is_admin()) or (select public.has_perm('sensitive.vendor_bank')) = 'F'));

-- rule 4: the members read (the policy above); the server writes; nothing for anon
revoke all on public.portal_requests from anon, authenticated;
grant select on public.portal_requests to authenticated;
grant all on public.portal_requests to service_role;

-- ---------------------------------------------------------------- who decides
-- the approvers in force: the admin's choice (settings «portal».approvers) or the default (vendors_followup at «مدير»)
create or replace function public.portal_approvers() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select s.data -> 'approvers' from public.settings s where s.section = 'portal' and jsonb_typeof(s.data -> 'approvers') = 'object'),
                  jsonb_build_object('vendors_followup', jsonb_build_array('manager')))
$$;

-- the member decides a portal request: the admin, or his main role at his level / an extra role at «موظف» is in the approvers
create or replace function public.portal_req_can_decide() returns boolean
language sql stable security definer set search_path = public as $$
  -- has_perm carries the 2FA rule (aal2 when force2fa is on) and the member's own overrides (security review)
  select public.is_admin() or (public.has_perm('vendors.view') <> 'N' and exists (
    select 1 from public.profiles p cross join lateral (select public.portal_approvers() as acc) x
     where p.id = auth.uid() and p.status = 'active'
       and (coalesce((x.acc -> p.role_id) ? coalesce(p.level, 'employee'), false)
         or exists (select 1 from unnest(coalesce(p.extra_roles, '{}'::text[])) e(rid)
                      join public.roles r on r.id = e.rid and not coalesce(r.hidden, false) and r.id <> 'admin'
                     where coalesce((x.acc -> e.rid) ? 'employee', false)))))
$$;

-- the page's settings: the approvers in force, whether they are the admin's own, the default, and whether this member decides
create or replace function public.portal_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public.has_perm('vendors.view') <> 'N' then jsonb_build_object(
    'approvers', public.portal_approvers(),
    'approvers_custom', exists (select 1 from public.settings s where s.section = 'portal' and jsonb_typeof(s.data -> 'approvers') = 'object'),
    'approvers_default', jsonb_build_object('vendors_followup', jsonb_build_array('manager')),
    'can_decide', public.portal_req_can_decide()) end
$$;

-- p_access: { "<role id>": [levels] } — a role that is not hidden and not the admin's (the admin is always in), the three levels only;
-- a role with no level is dropped; {} = the admin only; null = back to the default. Returns the approvers in force.
create or replace function public.portal_approvers_set(p_access jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_out jsonb := '{}'::jsonb; v_lv jsonb; k text; v jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_access is not null then
    if jsonb_typeof(p_access) <> 'object' then raise exception 'invalid: access' using errcode = '22023'; end if;
    for k, v in select e.key, e.value from jsonb_each(p_access) e loop
      if not exists (select 1 from public.roles r where r.id = k and not coalesce(r.hidden, false) and r.id <> 'admin') then
        raise exception 'invalid: role' using errcode = '22023';
      end if;
      if jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) x
                                                where jsonb_typeof(x) <> 'string' or (x #>> '{}') not in ('manager', 'employee', 'viewer')) then
        raise exception 'invalid: level' using errcode = '22023';
      end if;
      select jsonb_agg(l order by array_position(array['manager', 'employee', 'viewer'], l)) into v_lv
        from (select distinct x #>> '{}' as l from jsonb_array_elements(v) x) q;
      if v_lv is not null then v_out := v_out || jsonb_build_object(k, v_lv); end if;
    end loop;
  end if;
  insert into public.settings (section, data, updated_at, updated_by)
    values ('portal', case when p_access is null then '{}'::jsonb else jsonb_build_object('approvers', v_out) end, now(), auth.uid())
  on conflict (section) do update
    set data = case when p_access is null then coalesce(public.settings.data, '{}'::jsonb) - 'approvers'
                    else coalesce(public.settings.data, '{}'::jsonb) || jsonb_build_object('approvers', v_out) end,
        updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'portal.approvers', 'settings', 'portal',
            jsonb_build_object('default', p_access is null, 'roles', case when p_access is null then null
              else (select coalesce(jsonb_agg(r order by r), '[]'::jsonb) from jsonb_object_keys(v_out) r) end));
  return public.portal_approvers();
end
$$;

-- the team's decision on a pending request: done (it was carried out) or rejected, with an optional reply the maker reads
create or replace function public.portal_request_decide(p_id bigint, p_decision text, p_reply text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_row public.portal_requests; v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  if not public.portal_req_can_decide() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_decision not in ('done', 'rejected') then raise exception 'invalid: decision' using errcode = '22023'; end if;
  if v_reply is not null and (char_length(v_reply) > 1000 or v_reply ~ '[<>]') then raise exception 'invalid: reply' using errcode = '22023'; end if;
  if p_decision = 'rejected' and v_reply is null then raise exception 'invalid: reply' using errcode = '22023'; end if; -- a refusal says why
  select * into v_row from public.portal_requests where id = p_id for update;
  if not found then raise exception 'request not found' using errcode = 'P0002'; end if;
  if v_row.kind = 'bank' and not (public.is_admin() or public.has_perm('sensitive.vendor_bank') = 'F') then
    raise exception 'not allowed' using errcode = '42501'; end if; -- bank requests: the vendor_bank permission, as vendor_bank itself
  if v_row.status <> 'pending' then raise exception 'invalid: not pending' using errcode = '22023'; end if;
  update public.portal_requests set status = p_decision, reply = v_reply, decided_at = now(), decided_by = auth.uid()
   where id = p_id returning * into v_row;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'portal.req.' || p_decision, 'portal_requests', p_id::text, jsonb_build_object('kind', v_row.kind));
  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'reply', v_row.reply, 'decided_at', v_row.decided_at);
end
$$;

revoke execute on function public.portal_approvers(), public.portal_req_can_decide(), public.portal_settings(),
  public.portal_approvers_set(jsonb), public.portal_request_decide(bigint, text, text) from public, anon;
grant execute on function public.portal_approvers(), public.portal_req_can_decide(), public.portal_settings(),
  public.portal_approvers_set(jsonb), public.portal_request_decide(bigint, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------- the pictures of «إضافة منتجات جديدة»
-- private, pictures only, 2 MB; the server uploads (service_role), a member with vendors.view reads; nobody deletes from the API
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
               values ('portal-files', 'portal-files', false, 2097152, '{image/png,image/jpeg,image/webp}')
               on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types$s$;
    execute $s$drop policy if exists portal_files_select on storage.objects$s$;
    execute $s$create policy portal_files_select on storage.objects for select to authenticated
               using (bucket_id = 'portal-files' and ((select public.is_admin()) or (select public.has_perm('vendors.view')) <> 'N'))$s$;
  end if;
end $storage$;
