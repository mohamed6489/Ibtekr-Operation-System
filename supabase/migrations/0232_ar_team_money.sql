-- 0232 — «الرد الآلي» phase 4c2 (docs/superpowers/plans/2026-12-06-autoreply-live.md decisions 29, 30 and 33): (1) a member's «المبيعات»
-- inquiry on WhatsApp is answered with the accounts page's own numbers — accounts_sales (0193) — as that member would see them.
-- accounts_sales reads its caller (auth.uid(): accounts.view to call it, sensitive.commission for the rates), so the server's
-- client (no uid) can't call it; ar_member_sales sets the member as the caller for this one call (the transaction's claims only) and
-- returns the totals' rows of the four period groups and the ones of «now»: the group, its orders and its sales — never a maker, never
-- Ibtekr's share. The member's own view permission is asked first (member_perm_raw — the same rule as the rest of 4c, his status and
-- his 2FA are the WhatsApp number's to prove, not the session's): N = nothing.
-- service_role only; (2) the sheets' bucket below. Re-runnable.

create or replace function public.ar_member_sales(p_member uuid, p_from date, p_to date)
returns table (grp text, orders bigint, sales numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_member is null or coalesce(public.member_perm_raw(p_member, 'accounts.view'), 'N') = 'N' then return; end if;
  if not exists (select 1 from public.profiles p where p.id = p_member and p.status = 'active') then return; end if;
  -- the member as the caller of this transaction only (accounts_sales asks auth.uid() / has_perm)
  perform set_config('request.jwt.claims', json_build_object('sub', p_member::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  return query
    select s.grp, s.orders, round(s.sales, 2)
    from public.accounts_sales(p_from, p_to) s
    where s.is_total;
end $$;
revoke execute on function public.ar_member_sales(uuid, date, date) from public, anon, authenticated;
grant execute on function public.ar_member_sales(uuid, date, date) to service_role;

-- ---------------------------------------------------------------- the sheets (decision 29)
-- «محتاج المعلومات دي في شيت؟» — «أيوه»: the answer's rows as an Excel file the server writes to a private bucket, sent as a link signed
-- for an hour (the QR bridge sends text only). No policy for members: the server writes, signs and clears (a day's folder is removed
-- the day after — _shared/ar-sheet.ts). The bucket is a data bucket: «امسح كل حاجة» clears it with the rest (wipe_file_buckets — 0134's
-- list + this one).
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
               values ('ar-sheets', 'ar-sheets', false, 5242880, '{application/vnd.openxmlformats-officedocument.spreadsheetml.sheet}')
               on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types$s$;
  end if;
end
$storage$;

create or replace function public.wipe_file_buckets() returns text[]
language sql immutable set search_path = public as $$
  select array['hr-docs', 'tickets', 'cs-media', 'studio', 'ai-images', 'marketing', 'vendor-photos', 'vendor-contracts', 'ar-sheets']::text[]
$$;
revoke execute on function public.wipe_file_buckets() from public, anon;
grant execute on function public.wipe_file_buckets() to authenticated, service_role;
