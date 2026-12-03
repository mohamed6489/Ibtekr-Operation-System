-- Tests for 0213 (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-maker-recipients.md): «المبتكرين» in an alert's recipients:
--   * notif_rules.makers defaults to false and maker_tpl to null; the maker's message ≤ 600 with no < >;
--   * the recipients: a role at least, or the alert's own maker (a rule for makers alone has no roles);
--   * notif_rule_save takes makers / maker_tpl (an update without the keys keeps them) and refuses a rule with neither a role nor the
--     makers; a member (not the admin) cannot save;
--   * notif_ext_out — the server's only: a member neither reads nor writes it; a deleted rule takes its rows with it;
--   * data_wipe_map holds it in «logs»; data_cleanup drops its rows older than 90 days and keeps the fresh ones.
-- Depends on 0001 … 0213. One transaction, rolled back; NOTICE 'rls_alert_makers: ok' only if every case passed. Live-safe: made-up
-- members, a made-up maker, sections and rules.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000213a01', 'mk-adm.dev@ibtekr.local', '0100213a01'),
  ('00000000-0000-4000-8000-000000213a02', 'mk-mem.dev@ibtekr.local', '0100213a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000213a01', 'أدمن المبتكرين', 'mk-adm.dev@ibtekr.local', '0100213a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000213a02', 'عضو المبتكرين', 'mk-mem.dev@ibtekr.local', '0100213a02', 'ops', 'active');
insert into public.vendors (id, woo_vendor_id, name, status, raw) values
  ('00000000-0000-4000-8000-000000213b01', 921301, 'مبتكر التنبيهات 0213', 'active', '{}');

do $$
declare m uuid; s uuid; r uuid;
begin
  -- the columns and their defaults
  if (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'notif_rules' and column_name = 'makers') is distinct from 'false'
    then raise exception 'case makers defaults to false failed'; end if;
  insert into public.notif_sections (name) values ('قسم المبتكرين 0213') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('فرعي المبتكرين', m) returning id into s;
  perform set_config('t213.sec', s::text, true);
  -- straight into the table: no role and no makers is refused; the makers alone are a recipient; the maker's message's limits
  begin
    insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles) values (s, 'من غير مستلم', 'makers', 'making', 'late', '09:00', '24h', 'until_state', 0, '{}');
    raise exception 'case no recipient refused failed';
  exception when check_violation then null; end;
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, makers) values (s, 'للمبتكر بس', 'makers', 'making', 'late', '09:00', '24h', 'until_state', 0, '{}', true) returning id into r;
  if (select maker_tpl from public.notif_rules where id = r) is not null then raise exception 'case maker_tpl defaults to null failed'; end if;
  begin
    update public.notif_rules set maker_tpl = 'أهلًا <b>' where id = r;
    raise exception 'case a maker message with < > refused failed';
  exception when check_violation then null; end;
  begin
    update public.notif_rules set maker_tpl = repeat('ا', 601) where id = r;
    raise exception 'case a maker message over 600 refused failed';
  exception when check_violation then null; end;
  -- the makers taken off a rule with no role: refused
  begin
    update public.notif_rules set makers = false where id = r;
    raise exception 'case the makers off with no role refused failed';
  exception when check_violation then null; end;
  perform set_config('t213.rule0', r::text, true);
end $$;

-- ---- the admin saves
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000213a01","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid := current_setting('t213.sec')::uuid; r uuid; base jsonb;
begin
  base := jsonb_build_object('section_id', s, 'name', 'مبتكر متأخر', 'element', 'makers', 'type', 'making', 'state', 'late', 'at', '09:00',
    'repeat', '24h', 'show', 'until_state', 'hours', 0, 'channels', '["bell", "whatsapp"]'::jsonb);
  -- the makers alone, with his message
  r := public.notif_rule_save(base || jsonb_build_object('roles', '[]'::jsonb, 'makers', true, 'maker_tpl', 'أهلًا {المبتكر} · {الوضع}'));
  if (select makers from public.notif_rules where id = r) is distinct from true or (select maker_tpl from public.notif_rules where id = r) is distinct from 'أهلًا {المبتكر} · {الوضع}'
    then raise exception 'case save takes makers and the message failed'; end if;
  -- an update without the keys keeps them
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'roles', '["ops"]'::jsonb, 'name', 'مبتكر متأخر 2'));
  if (select makers from public.notif_rules where id = r) is distinct from true or (select maker_tpl from public.notif_rules where id = r) is null
    then raise exception 'case an update without the keys keeps them failed'; end if;
  -- '' = the default message
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'roles', '["ops"]'::jsonb, 'maker_tpl', ''));
  if (select maker_tpl from public.notif_rules where id = r) is not null then raise exception 'case an empty message is the default failed'; end if;
  -- neither a role nor the makers: refused
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'roles', '[]'::jsonb, 'makers', false)); raise exception 'case save refuses no recipient failed';
  exception when invalid_parameter_value then null; end;
  -- a message with < >: refused
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'roles', '["ops"]'::jsonb, 'maker_tpl', '<script>')); raise exception 'case save refuses < > in the message failed';
  exception when invalid_parameter_value then null; end;
  perform set_config('t213.rule', r::text, true);
  -- the outbox is the server's: the admin neither reads nor writes it
  begin perform 1 from public.notif_ext_out limit 1; raise exception 'case a member reads notif_ext_out failed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.notif_ext_out (rule_id, entity_id, vendor_id, ch, body) values (r, 'x', '00000000-0000-4000-8000-000000213b01', 'whatsapp', 'x');
    raise exception 'case a member writes notif_ext_out failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ---- a member does not save
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000213a02","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid := current_setting('t213.sec')::uuid;
begin
  begin
    perform public.notif_rule_save(jsonb_build_object('section_id', s, 'name', 'عضو', 'element', 'makers', 'type', 'making', 'state', 'late', 'at', '09:00',
      'repeat', '24h', 'show', 'until_state', 'hours', 0, 'roles', '[]'::jsonb, 'makers', true));
    raise exception 'case a member saves failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ---- the server: the outbox, the wipe's map and the clean-up
reset role;
set local role service_role;
do $$
declare r uuid := current_setting('t213.rule')::uuid; r0 uuid := current_setting('t213.rule0')::uuid; v uuid := '00000000-0000-4000-8000-000000213b01'; res jsonb; n int;
begin
  insert into public.notif_ext_out (rule_id, entity_id, vendor_id, ch, title, body, at) values
    (r, 'mk:fresh', v, 'whatsapp', 'مبتكر متأخر', 'أهلًا', now()),
    (r, 'mk:old', v, 'email', 'مبتكر متأخر', 'أهلًا', now() - interval '91 days'),
    (r0, 'mk:gone', v, 'whatsapp', '', 'أهلًا', now());
  begin
    insert into public.notif_ext_out (rule_id, entity_id, vendor_id, ch, body) values (r, 'mk:x', v, 'sms', 'x');
    raise exception 'case a channel not in the list refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.notif_ext_out (rule_id, entity_id, vendor_id, ch, body) values (r, 'mk:x', v, 'whatsapp', '');
    raise exception 'case an empty message refused failed';
  exception when check_violation then null; end;
  -- a rule deleted takes its rows
  delete from public.notif_rules where id = r0;
  if exists (select 1 from public.notif_ext_out where entity_id = 'mk:gone') then raise exception 'case a deleted rule takes its rows failed'; end if;
  -- «امسح كل حاجة»: the table is a log
  if not exists (select 1 from public.data_wipe_map() where section = 'logs' and tbl = 'notif_ext_out') then raise exception 'case the wipe map holds notif_ext_out failed'; end if;
  -- the clean-up: older than 90 days goes, the fresh one stays
  res := public.data_cleanup('{}', '{}', '{}');
  if (res ->> 'ext_out')::int is distinct from 1 then raise exception 'case the clean-up counts the old message failed: %', res ->> 'ext_out'; end if;
  select count(*) into n from public.notif_ext_out where rule_id = r;
  if n <> 1 or not exists (select 1 from public.notif_ext_out where entity_id = 'mk:fresh') then raise exception 'case the clean-up keeps the fresh one failed'; end if;
end $$;

do $$ begin raise notice 'rls_alert_makers: ok'; end $$;
rollback;
