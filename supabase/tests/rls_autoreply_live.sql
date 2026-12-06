-- Tests for 0222 (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-autoreply-live.md): «الرد الآلي» on live, phase 1:
--   * the old rules and templates are gone; the quick replies stay, and the twelve new ones are there;
--   * ar_items: a shape ar_spec_ok refuses (keywords, text, choices, how); the customers' and the makers' written by cs.manage = F, the
--     team's by the admin only; cs.manage = N reads, never writes; the audience and the kind never change;
--   * ar_approvals / ar_states: no member reads them; ar_approvals_list by the alerts' rule (the roles × the level), the admin every one;
--   * ar_learned: the team's for the admin only; ar_learned_decide by the same rule, a pending one only;
--   * ar_runs: the team's for the admin only; ar_settings(): an object for a reader of the page ('{}' till 0223 seeds it), null with cs.view = N;
--   * data_wipe_map holds the four data tables in «cs»; data_cleanup knows their periods.
-- Depends on 0001 … 0222. One transaction, rolled back; NOTICE 'rls_autoreply_live: ok' only if every case passed. Live-safe: made-up
-- members, approvals, suggestions and log rows.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000222a01', 'ar-adm.dev@ibtekr.local', '0100222a01'),
  ('00000000-0000-4000-8000-000000222a02', 'ar-cs.dev@ibtekr.local', '0100222a02'),
  ('00000000-0000-4000-8000-000000222a03', 'ar-ops.dev@ibtekr.local', '0100222a03'),
  ('00000000-0000-4000-8000-000000222a04', 'ar-acc.dev@ibtekr.local', '0100222a04');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000222a01', 'أدمن الرد الآلي', 'ar-adm.dev@ibtekr.local', '0100222a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000222a02', 'خدمة عملاء الرد الآلي', 'ar-cs.dev@ibtekr.local', '0100222a02', 'cs', 'active'),
  ('00000000-0000-4000-8000-000000222a03', 'عمليات الرد الآلي', 'ar-ops.dev@ibtekr.local', '0100222a03', 'ops', 'active'),
  ('00000000-0000-4000-8000-000000222a04', 'حسابات الرد الآلي', 'ar-acc.dev@ibtekr.local', '0100222a04', 'accounts', 'active');

do $$
begin
  -- decision 4: the old rules and templates are gone; the quick replies stay and grow
  if exists (select 1 from public.cs_auto_rules) then raise exception 'case the old rules are gone failed'; end if;
  if exists (select 1 from public.cs_templates) then raise exception 'case the old templates are gone failed'; end if;
  if (select count(*) from public.cs_quick_replies where id::text like 'a2220000-%') <> 12 then raise exception 'case the twelve new quick replies failed'; end if;
  if exists (select 1 from public.cs_quick_replies where id::text like 'a2220000-%' and label like '%تجريبي%') then raise exception 'case the new quick replies are real ones failed'; end if;
  -- the wipe and the cleanup know the data tables
  if (select count(*) from public.data_wipe_map() where section = 'cs' and tbl in ('ar_approvals', 'ar_learned', 'ar_runs', 'ar_states')) <> 4 then
    raise exception 'case data_wipe_map holds the auto-reply data failed'; end if;
  if exists (select 1 from public.data_wipe_map() where tbl in ('ar_items', 'ar_subs')) then raise exception 'case the items are settings, not data failed'; end if;
  if pg_get_functiondef('public.data_cleanup(uuid[],bigint[],uuid[])'::regprocedure) !~ 'ar_runs' then raise exception 'case data_cleanup knows ar_runs failed'; end if;
  -- the server's rows: two pending approvals (ops · cs), one done; a customers' and a team's suggestion; a customers' and a team's run
  insert into public.ar_approvals (id, aud, title, roles, level, status) values
    ('00000000-0000-4000-8000-000000222b01', 'customers', 'طلب مرتجع', '{ops}', 'all', 'pending'),
    ('00000000-0000-4000-8000-000000222b02', 'customers', 'إلغاء الأوردر', '{cs}', 'all', 'pending'),
    ('00000000-0000-4000-8000-000000222b03', 'customers', 'طلب تبديل', '{ops}', 'all', 'done');
  insert into public.ar_learned (id, aud, message, how) values
    ('00000000-0000-4000-8000-000000222c01', 'customers', 'عندكم فرع؟', 'human'),
    ('00000000-0000-4000-8000-000000222c02', 'team', 'فين تقرير الشهر؟', 'mgr');
  insert into public.ar_runs (aud, what, result) values ('customers', 'reply', 'sent'), ('team', 'ask', 'sent');
  -- a bad shape is refused even for the server
  begin
    insert into public.ar_approvals (aud, title, channels) values ('customers', 'x', '{sms}');
    raise exception 'case an approval channel not in the list refused failed';
  exception when check_violation then null; end;
end $$;

-- ---- خدمة العملاء (cs.view = F, cs.manage = F)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000222a02","role":"authenticated","aal":"aal2"}';
do $$
declare i uuid;
begin
  insert into public.ar_items (aud, kind, name, spec) values ('customers', 'reply', 'شكر', '{"keys":["شكرا"],"keysEn":["thanks"],"text":"العفو يا {الاسم} 🙏","choices":[{"label":"أوردري","to":"ask:orders:status"}]}')
    returning id into i;
  if (select updated_by from public.ar_items where id = i) is not null then raise exception 'case a new item has no editor yet failed'; end if;
  update public.ar_items set name = 'شكر 2' where id = i;
  if (select updated_by from public.ar_items where id = i) is distinct from '00000000-0000-4000-8000-000000222a02'::uuid then raise exception 'case the editor is stamped failed'; end if;
  begin
    update public.ar_items set aud = 'team' where id = i;
    raise exception 'case the audience never changes failed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('team', 'reply', 'فريق', '{}');
    raise exception 'case a team item by a non-admin refused failed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('customers', 'reply', 'x', '{"keys":[1]}');
    raise exception 'case a keyword that is no string refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('customers', 'reply', 'x', jsonb_build_object('keys', jsonb_build_array(repeat('ك', 61))));
    raise exception 'case a keyword over 60 refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('customers', 'reply', 'x', jsonb_build_object('text', repeat('ا', 1501)));
    raise exception 'case a text over 1500 refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('customers', 'reply', 'x',
      jsonb_build_object('choices', (select jsonb_agg(jsonb_build_object('label', 'ا' || g, 'to', 'human')) from generate_series(1, 9) g)));
    raise exception 'case nine choices refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('customers', 'req', 'x', '{"how":"sms"}');
    raise exception 'case a request''s how not in the list refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('customers', 'reply', 'x', '[]');
    raise exception 'case a spec that is no object refused failed';
  exception when check_violation then null; end;
  -- the server's tables
  begin perform 1 from public.ar_states limit 1; raise exception 'case a member reads ar_states failed';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.ar_approvals limit 1; raise exception 'case a member reads ar_approvals failed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ar_runs (aud, what, result) values ('customers', 'reply', 'sent');
    raise exception 'case a member writes ar_runs failed';
  exception when insufficient_privilege then null; end;
  -- «مستني موافقة»: his role's pending one only
  if (select count(*) from public.ar_approvals_list('pending')) <> 1 or (select title from public.ar_approvals_list('pending') limit 1) <> 'إلغاء الأوردر' then
    raise exception 'case the approvals reach by role failed'; end if;
  -- «السيستم اتعلّم»: the customers' one, never the team's
  if (select count(*) from public.ar_learned) <> 1 then raise exception 'case the team''s suggestions are the admin''s failed'; end if;
  perform public.ar_learned_decide('00000000-0000-4000-8000-000000222c01', 'dismissed');
  begin perform public.ar_learned_decide('00000000-0000-4000-8000-000000222c01', 'added'); raise exception 'case a decided suggestion refused failed';
  exception when no_data_found then null; end;
  begin perform public.ar_learned_decide('00000000-0000-4000-8000-000000222c02', 'added'); raise exception 'case the team''s suggestion by a non-admin refused failed';
  exception when insufficient_privilege then null; end;
  begin perform public.ar_learned_decide('00000000-0000-4000-8000-000000222c02', 'maybe'); raise exception 'case a status not in the list refused failed';
  exception when invalid_parameter_value then null; end;
  -- the log: the team's is the admin's
  if (select count(*) from public.ar_runs) <> 1 then raise exception 'case the team''s runs are the admin''s failed'; end if;
  -- ('{}' before 0223's settings row, the row after it — an object either way)
  if jsonb_typeof(public.ar_settings()) is distinct from 'object' then raise exception 'case ar_settings for a reader of the page failed'; end if;
end $$;

-- ---- العمليات (cs.manage = N): reads, never writes; his role's approvals
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000222a03","role":"authenticated","aal":"aal2"}';
do $$
begin
  if not exists (select 1 from public.ar_items) then raise exception 'case cs.view reads the items failed'; end if;
  begin
    insert into public.ar_items (aud, kind, name, spec) values ('customers', 'reply', 'عمليات', '{}');
    raise exception 'case cs.manage = N writes failed';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.ar_approvals_list('pending')) <> 1 or (select title from public.ar_approvals_list('pending') limit 1) <> 'طلب مرتجع' then
    raise exception 'case the ops approval reaches ops failed'; end if;
end $$;

-- ---- الحسابات (cs.view = N): nothing
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000222a04","role":"authenticated","aal":"aal2"}';
do $$
begin
  if exists (select 1 from public.ar_items) then raise exception 'case cs.view = N reads no item failed'; end if;
  if public.ar_settings() is not null then raise exception 'case ar_settings with cs.view = N failed'; end if;
  if exists (select 1 from public.ar_approvals_list(null)) then raise exception 'case no approval reaches accounts failed'; end if;
end $$;

-- ---- the admin: the team's items, every approval and suggestion
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000222a01","role":"authenticated","aal":"aal2"}';
do $$
begin
  insert into public.ar_items (aud, kind, name, spec) values ('team', 'ask', 'الأوردرات المتأخرة', '{"el":"orders","d":"delay","keys":["متأخر"]}');
  insert into public.ar_subs (aud, kind, name) values ('team', 'ask', 'قسم مخصص');
  if (select count(*) from public.ar_approvals_list('pending')) <> 2 then raise exception 'case the admin sees every pending approval failed'; end if;
  if (select count(*) from public.ar_approvals_list(null)) <> 3 then raise exception 'case the admin sees every approval failed'; end if;
  perform public.ar_learned_decide('00000000-0000-4000-8000-000000222c02', 'added');
  if (select status from public.ar_learned where id = '00000000-0000-4000-8000-000000222c02') <> 'added' then raise exception 'case the admin decides the team''s suggestion failed'; end if;
  if (select count(*) from public.ar_runs) <> 2 then raise exception 'case the admin reads every run failed'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_autoreply_live: ok'; end $$;
rollback;
