-- Tests for 0249 (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 7 — decision 43): the auto-reply's security review.
--   * ar_approvals_list: a member with 2FA on, on a password-only (aal1) session, reads none; the same session at aal2 reads his
--   * ar_approval_decide: the «مشاهد» (viewer) level of a role an approval «الكل» reaches can't decide (42501); the employee level can
-- Depends on 0001 … 0249. One transaction, rolled back; NOTICE 'rls_ar_security: ok' only if every case passed. Live-safe: made-up rows.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000249a01', 'ars-acc.dev@ibtekr.local', '0100249a01'),
  ('00000000-0000-4000-8000-000000249a02', 'ars-view.dev@ibtekr.local', '0100249a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000249a01', 'حسابات المراجعة', 'ars-acc.dev@ibtekr.local', '0100249a01', 'accounts', 'active'),
  ('00000000-0000-4000-8000-000000249a02', 'مشاهد المراجعة', 'ars-view.dev@ibtekr.local', '0100249a02', 'accounts', 'active');
update public.profiles set twofa = true where id = '00000000-0000-4000-8000-000000249a01';
update public.profiles set level = 'viewer' where id = '00000000-0000-4000-8000-000000249a02';

insert into public.ar_items (id, aud, kind, name, spec) values
  ('00000000-0000-4000-8000-000000249e01', 'makers', 'req', 'طلب مراجعة', jsonb_build_object('el', 'withdraw', 'd', 'add', 'team', 'accounts', 'text', 'قولّي'));
insert into public.ar_approvals (id, item_id, aud, title, answers, roles, level, timeout_at) values
  ('00000000-0000-4000-8000-000000249f01', '00000000-0000-4000-8000-000000249e01', 'makers', 'طلب مراجعة', '{"details":"x"}', '{accounts}', 'all', now() + interval '15 minutes');

-- 2FA on, aal1: nothing listed; aal2: his
do $$
declare n int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000249a01', 'role', 'authenticated', 'aal', 'aal1')::text, true);
  select count(*) into n from public.ar_approvals_list('pending') where id = '00000000-0000-4000-8000-000000249f01';
  if n <> 0 then raise exception 'case aal1 reads nothing failed (%)', n; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000249a01', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select count(*) into n from public.ar_approvals_list('pending') where id = '00000000-0000-4000-8000-000000249f01';
  if n <> 1 then raise exception 'case aal2 reads it failed (%)', n; end if;
end $$;

-- the viewer: reads it (no 2FA of his), never decides
do $$
declare n int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000249a02', 'role', 'authenticated', 'aal', 'aal1')::text, true);
  select count(*) into n from public.ar_approvals_list('pending') where id = '00000000-0000-4000-8000-000000249f01';
  if n <> 1 then raise exception 'case the viewer reads it failed (%)', n; end if;
  begin perform public.ar_approval_decide('00000000-0000-4000-8000-000000249f01', true, null); raise exception 'case the viewer decides failed';
  exception when insufficient_privilege then null; end;
  if (select status from public.ar_approvals where id = '00000000-0000-4000-8000-000000249f01') <> 'pending' then raise exception 'case still pending failed'; end if;
  -- the employee of the same role (2FA, aal2) decides it
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000249a01', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  if (public.ar_approval_decide('00000000-0000-4000-8000-000000249f01', false, null) ->> 'status') <> 'rejected' then raise exception 'case the employee decides failed'; end if;
  perform set_config('request.jwt.claims', '', true);
end $$;

do $$ begin raise notice 'rls_ar_security: ok'; end $$;
rollback;
