-- RLS / permission / trigger / function tests for 0410_portal_welcome (PW-001 v1 — the makers' portal welcome message on WhatsApp:
-- the five columns on vendor_logins with their three checks, the six functions, the cs_messages trigger and the one-time fix of
-- own_password). Depends on 0001_identity … 0287_portal_requests and 0410.
-- Runs in one transaction and rolls back; prints NOTICE 'rls_portal_welcome: ok' only if every case passed. Every count is scoped to
-- this file's own makers (…d1 / …d2 / …d3): the live tables hold real logins and real settings.
-- Each case switches role explicitly: the runner (postgres) owns the tables, bypasses RLS and plays the trusted server
-- (service_role) — the guard applies to anon / authenticated only.
-- With Vault (the live project) vendor_login_set_password and vendor_login_temp_for_send are exercised end to end; without it (a plain
-- local Postgres, CI) they must raise 0A000 and the marking of welcome_due is tested through the manual request instead, which needs no
-- Vault. The secret and every row written here roll back with the transaction.
-- No statement here removes rows or objects (the one delete below is expected to be refused and is run as text, like rls_vendors.sql),
-- so it runs live through the Supabase MCP's execute_sql unchanged. Every e-mail, phone and name is made up; the only passwords are the
-- fixed test values Test1234 / Test5678.

begin;

-- Test users (fixed UUIDs …71–…76): admin, vendors follow-up (vendors.edit F / view F), ops (vendors.edit P), accounts
-- (vendors.view F / edit N), suspended viewer, cs (vendors.view P / edit N).
insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000000071', 'pw-admin.dev@ibtekr.local',    '01000000071'),
  ('00000000-0000-4000-8000-000000000072', 'pw-vf.dev@ibtekr.local',       '01000000072'),
  ('00000000-0000-4000-8000-000000000073', 'pw-ops.dev@ibtekr.local',      '01000000073'),
  ('00000000-0000-4000-8000-000000000074', 'pw-designer.dev@ibtekr.local', '01000000074'),
  ('00000000-0000-4000-8000-000000000075', 'pw-susp.dev@ibtekr.local',     '01000000075'),
  ('00000000-0000-4000-8000-000000000076', 'pw-cs.dev@ibtekr.local',       '01000000076');

insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email)
from auth.users u
where u.id in ('00000000-0000-4000-8000-000000000071', '00000000-0000-4000-8000-000000000072', '00000000-0000-4000-8000-000000000073',
               '00000000-0000-4000-8000-000000000074', '00000000-0000-4000-8000-000000000075', '00000000-0000-4000-8000-000000000076');

insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000000071', 'أدمن الرسالة',        'pw-admin.dev@ibtekr.local',    '01000000071', 'admin',            'active',    '{}'),
  ('00000000-0000-4000-8000-000000000072', 'متابعة الرسالة',      'pw-vf.dev@ibtekr.local',       '01000000072', 'vendors_followup', 'active',    '{}'),
  ('00000000-0000-4000-8000-000000000073', 'عمليات الرسالة',      'pw-ops.dev@ibtekr.local',      '01000000073', 'ops',              'active',    '{}'),
  ('00000000-0000-4000-8000-000000000074', 'مصمم الرسالة',        'pw-designer.dev@ibtekr.local', '01000000074', 'designer',         'active',    '{}'),
  ('00000000-0000-4000-8000-000000000075', 'مشاهد موقوف الرسالة', 'pw-susp.dev@ibtekr.local',     '01000000075', 'viewer',           'suspended', '{}'),
  ('00000000-0000-4000-8000-000000000076', 'خدمة عملاء الرسالة',  'pw-cs.dev@ibtekr.local',       '01000000076', 'cs',               'active',    '{}');

-- Three makers without a store: …d1 with a phone and a login row, …d2 with a phone and a stopped login row, …d3 without a phone.
insert into public.vendors (id, name, category, status, lead_days, joined_at, phone) values
  ('00000000-0000-4000-8000-0000000000d1', 'ورشة الرسالة',      'هدايا', 'active', 7, '2026-12-01', '0100000d1'),
  ('00000000-0000-4000-8000-0000000000d2', 'ورشة الرسالة 2',    'هدايا', 'active', 7, '2026-12-01', '0100000d2'),
  ('00000000-0000-4000-8000-0000000000d3', 'ورشة بلا موبايل',   'هدايا', 'active', 7, '2026-12-01', null),
  ('00000000-0000-4000-8000-0000000000d4', 'ورشة بلا باسورد',   'هدايا', 'active', 7, '2026-12-01', '0100000d4');

insert into public.vendor_logins (vendor_id, username, email, status, must_change, created_by) values
  ('00000000-0000-4000-8000-0000000000d1', 'pw.one',  'pw-one.dev@ibtekr.local',  'invited',  true, 'السيرفر'),
  ('00000000-0000-4000-8000-0000000000d2', 'pw.two',  'pw-two.dev@ibtekr.local',  'disabled', true, 'السيرفر'),
  ('00000000-0000-4000-8000-0000000000d3', 'pw.three','pw-three.dev@ibtekr.local','invited',  true, 'السيرفر');
insert into public.vendor_logins (vendor_id, username, email, status, must_change, created_by) values
  ('00000000-0000-4000-8000-0000000000d4', 'pw.four', 'pw-four.dev@ibtekr.local', 'invited',  true, 'السيرفر');

-- Vault present? Decided here as the runner (to_regclass('vault.…') checks USAGE on the schema, which authenticated does not have).
do $$ begin
  perform set_config('rls_portal_welcome.has_vault', (to_regclass('vault.decrypted_secrets') is not null)::text, true);
end $$;

-- ================================================================ 1. the row's own welcome state: the columns, the checks, the grant
do $$ begin
  -- the five columns, their types and nullability (all nullable: an unmarked row says nothing)
  if not ((select string_agg(column_name || ':' || data_type || ':' || is_nullable, ',' order by ordinal_position)
           from information_schema.columns
           where table_schema = 'public' and table_name = 'vendor_logins'
             and column_name in ('welcome_due', 'welcome_kind', 'welcome_at', 'welcome_result', 'welcome_msg'))
          = 'welcome_due:text:YES,welcome_kind:text:YES,welcome_at:timestamp with time zone:YES,welcome_result:text:YES,welcome_msg:uuid:YES') then
    raise exception 'case vendor_logins carries the five welcome columns (text / text / timestamptz / text / uuid, all nullable) failed';
  end if;
  -- the three checks by name, and what each allows
  if not ((select string_agg(c.conname, ',' order by c.conname) from pg_constraint c
           where c.conrelid = 'public.vendor_logins'::regclass and c.conname like 'vendor_logins_welcome%_check')
          = 'vendor_logins_welcome_due_check,vendor_logins_welcome_kind_check,vendor_logins_welcome_result_check') then
    raise exception 'case the three welcome checks exist by name failed';
  end if;
  if not ((select pg_get_constraintdef(c.oid) from pg_constraint c where c.conrelid = 'public.vendor_logins'::regclass and c.conname = 'vendor_logins_welcome_result_check')
            like '%queued%sent%failed%no_phone%not_linked%no_password%disabled%capped%') then
    raise exception 'case vendor_logins_welcome_result_check lists the eight results failed';
  end if;
  -- authenticated reads the five by column (the table-wide select is still refused), and the two partial indexes are there
  if not (has_column_privilege('authenticated', 'public.vendor_logins', 'welcome_due', 'SELECT')
          and has_column_privilege('authenticated', 'public.vendor_logins', 'welcome_result', 'SELECT')
          and has_column_privilege('authenticated', 'public.vendor_logins', 'welcome_msg', 'SELECT')
          and not has_table_privilege('authenticated', 'public.vendor_logins', 'SELECT')) then
    raise exception 'case authenticated selects the welcome columns by name only failed';
  end if;
  if not (exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'vendor_logins_welcome_due_idx' and indexdef like '%WHERE (welcome_due IS NOT NULL)%')
          and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'vendor_logins_welcome_msg_idx' and indexdef like '%WHERE (welcome_msg IS NOT NULL)%')) then
    raise exception 'case the two partial indexes (due / msg) exist failed';
  end if;
  -- portal_welcome_on: on unless the admin turned that kind off; service_role only
  if not (has_function_privilege('service_role', 'public.portal_welcome_on(text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public.portal_welcome_on(text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.portal_welcome_on(text)', 'EXECUTE')
          and public.portal_welcome_on('new') and public.portal_welcome_on('reset')) then
    raise exception 'case portal_welcome_on is the server''s, and on by default failed';
  end if;
  -- the one-time fix left no row with both flags on
  if exists (select 1 from public.vendor_logins where own_password and must_change) then
    raise exception 'case no row is left with own_password and must_change together failed';
  end if;
end $$;

-- a member with vendors.edit = F may not write the row's welcome state: the guard refuses the column, not the row
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}';
do $$ begin
  begin
    update public.vendor_logins set welcome_due = 'new' where vendor_id = '00000000-0000-4000-8000-0000000000d1';
    raise exception 'case a member cannot write welcome_due failed: the update went through';
  exception when insufficient_privilege then null; -- 42501: the column is the server's
  end;
  begin
    update public.vendor_logins set welcome_result = 'sent' where vendor_id = '00000000-0000-4000-8000-0000000000d1';
    raise exception 'case a member cannot write welcome_result failed: the update went through';
  exception when insufficient_privilege then null;
  end;
  -- the four client columns still go through (the guard did not close the row)
  update public.vendor_logins set email = 'pw-one.edited@ibtekr.local' where vendor_id = '00000000-0000-4000-8000-0000000000d1';
end $$;
set local request.jwt.claims = '';
reset role;

-- ================================================================ 2. vendor_login_set_password: own_password back to false, and the row marked
-- the runner writes the rows it wants to see; the function itself is called by the admin (…71), as the popup does
do $$ begin
  insert into public.settings (section, data, updated_at, updated_by) values ('portal', '{"welcome":{"reset":{"on":false}}}'::jsonb, now(), null)
    on conflict (section) do update set data = coalesce(public.settings.data, '{}'::jsonb) || '{"welcome":{"reset":{"on":false}}}'::jsonb;
  if public.portal_welcome_on('new') is not true or public.portal_welcome_on('reset') is not false then
    raise exception 'case the switch of a kind is read from settings «portal» failed';
  end if;
  update public.vendor_logins set own_password = true where vendor_id = '00000000-0000-4000-8000-0000000000d1'; -- he made his own password
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000071","role":"authenticated"}';
do $$ declare has_vault boolean := current_setting('rls_portal_welcome.has_vault')::boolean; v_at timestamptz; v_due text;
begin
  if has_vault then
    -- a maker who made his own password: a new temporary one takes own_password back to false and marks the row «new» (no login yet)
    v_at := public.vendor_login_set_password('00000000-0000-4000-8000-0000000000d1', 'Test1234');
    if v_at is null then raise exception 'case set_password returns password_set_at failed'; end if;
    select welcome_due, own_password into v_due, v_at from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1';
    if v_due is distinct from 'new' then raise exception 'case a first password marks the row «new» failed: %', v_due; end if;
    if (select own_password from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1') then
      raise exception 'case own_password goes back to false with a temporary password failed';
    end if;
    -- the stopped account is never marked
    perform public.vendor_login_set_password('00000000-0000-4000-8000-0000000000d2', 'Test1234');
    if (select welcome_due from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d2') is not null then
      raise exception 'case a disabled account is not marked failed';
    end if;
  else
    begin
      perform public.vendor_login_set_password('00000000-0000-4000-8000-0000000000d1', 'Test1234');
      raise exception 'case set_password without Vault raises 0A000 failed';
    exception when others then
      if sqlstate <> '0A000' then raise; end if;
    end;
  end if;
end $$;
set local request.jwt.claims = '';
reset role;

do $$ begin
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    -- a maker who has signed in before: «reset» — and a kind whose switch is off is not marked at all
    update public.vendor_logins set last_login_at = now() - interval '2 days', welcome_due = null where vendor_id = '00000000-0000-4000-8000-0000000000d1';
  end if;
  -- the log row it writes stays the same: vendor.login.password with no values at all
  if current_setting('rls_portal_welcome.has_vault')::boolean
     and not exists (select 1 from public.activity_log where action = 'vendor.login.password' and entity_id = '00000000-0000-4000-8000-0000000000d1'
                     and old_value is null and new_value is null) then
    raise exception 'case vendor.login.password is logged with null, null failed';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000071","role":"authenticated"}';
do $$ declare v_due text; begin
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    perform public.vendor_login_set_password('00000000-0000-4000-8000-0000000000d1', 'Test5678');
    select welcome_due into v_due from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1';
    if v_due is not null then raise exception 'case a kind whose switch is off is not marked failed: %', v_due; end if;
  end if;
end $$;
set local request.jwt.claims = '';
reset role;

-- ================================================================ 3. vendor_login_welcome_request: the six refusals, then the mark
-- the admin makes the temporary passwords first (the runner writes the flags the cases need)
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000071","role":"authenticated"}';
do $$ begin
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    perform public.vendor_login_set_password('00000000-0000-4000-8000-0000000000d1', 'Test1234');
    perform public.vendor_login_set_password('00000000-0000-4000-8000-0000000000d2', 'Test1234'); -- a stopped account: not marked
    perform public.vendor_login_set_password('00000000-0000-4000-8000-0000000000d3', 'Test1234'); -- a maker without a phone
  end if;
end $$;
set local request.jwt.claims = '';
reset role;

-- ops has vendors.edit = P: the manual button is the follow-up's (F) or the admin's
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000073","role":"authenticated"}';
do $$ begin
  begin
    perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d1');
    raise exception 'case a member without vendors.edit = F cannot ask for the message failed';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims = '';
reset role;

-- the runner: a maker who made his own password, and the row of the success case cleared
do $$ begin
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    update public.vendor_logins set own_password = true where vendor_id = '00000000-0000-4000-8000-0000000000d1';
    update public.vendor_logins set welcome_due = null where vendor_id in ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d3');
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}';
do $$ declare v jsonb;
begin
  -- no login row at all → P0002
  begin
    perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d9');
    raise exception 'case P0002 is expected for a maker without a login row failed';
  exception when others then
    if sqlstate <> 'P0002' then raise; end if;
  end;
  -- a row with no temporary password → no_password
  begin
    perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d4');
    raise exception 'case no_password is expected before a temporary password is made failed';
  exception when others then
    if sqlstate <> '22023' or sqlerrm <> 'no_password' then raise; end if;
  end;
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    -- the maker's own password: «own»
    begin
      perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d1');
      raise exception 'case own is expected for a maker who made his own password failed';
    exception when others then
      if sqlstate <> '22023' or sqlerrm <> 'own' then raise; end if;
    end;
    -- the stopped account: «disabled»
    begin
      perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d2');
      raise exception 'case disabled is expected for a stopped account failed';
    exception when others then
      if sqlstate <> '22023' or sqlerrm <> 'disabled' then raise; end if;
    end;
    -- no phone on the maker: «no_phone»
    begin
      perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d3');
      raise exception 'case no_phone is expected for a maker without a phone failed';
    exception when others then
      if sqlstate <> '22023' or sqlerrm <> 'no_phone' then raise; end if;
    end;
  end if;
end $$;
set local request.jwt.claims = '';
reset role;

-- the runner lets go of own_password, so the request can go through
do $$ begin
  update public.vendor_logins set own_password = false where vendor_id = '00000000-0000-4000-8000-0000000000d1';
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}';
do $$ declare v jsonb;
begin
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    -- it goes: the row is marked and the log says the kind only
    v := public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d1');
    if v ->> 'kind' is distinct from 'new' then raise exception 'case the request answers {kind: new} failed: %', v; end if;
    if (select welcome_due from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1') is distinct from 'new' then
      raise exception 'case the request marks the row failed';
    end if;
    if not exists (select 1 from public.activity_log where action = 'vendor.login.welcome' and entity_id = '00000000-0000-4000-8000-0000000000d1'
                   and new_value = '{"kind":"new"}'::jsonb) then
      raise exception 'case vendor.login.welcome is logged with the kind only failed';
    end if;
    -- the same row again: «pending»
    begin
      perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d1');
      raise exception 'case pending is expected while a message waits failed';
    exception when others then
      if sqlstate <> '22023' or sqlerrm <> 'pending' then raise; end if;
    end;
  end if;
end $$;
set local request.jwt.claims = '';
reset role;

-- the runner: a message sent ten seconds ago, nothing waiting
do $$ begin
  update public.vendor_logins set welcome_due = null, welcome_at = now() - interval '10 seconds' where vendor_id = '00000000-0000-4000-8000-0000000000d1';
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}';
do $$ begin
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    begin
      perform public.vendor_login_welcome_request('00000000-0000-4000-8000-0000000000d1');
      raise exception 'case too_soon is expected right after a send failed';
    exception when others then
      if sqlstate <> '22023' or sqlerrm <> 'too_soon' then raise; end if;
    end;
  end if;
end $$;
set local request.jwt.claims = '';
reset role;

-- ================================================================ 4. vendor_login_temp_for_send: the server's door only
do $$ declare v_pw text;
begin
  if not (has_function_privilege('service_role', 'public.vendor_login_temp_for_send(uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public.vendor_login_temp_for_send(uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.vendor_login_temp_for_send(uuid)', 'EXECUTE')) then
    raise exception 'case vendor_login_temp_for_send is service_role''s alone failed';
  end if;
  if current_setting('rls_portal_welcome.has_vault')::boolean then
    v_pw := public.vendor_login_temp_for_send('00000000-0000-4000-8000-0000000000d1');
    if v_pw is distinct from 'Test1234' then raise exception 'case the temporary password is read back for the server failed'; end if;
    update public.vendor_logins set own_password = true where vendor_id = '00000000-0000-4000-8000-0000000000d1';
    if public.vendor_login_temp_for_send('00000000-0000-4000-8000-0000000000d1') is not null then
      raise exception 'case the maker''s own password is never read failed';
    end if;
    update public.vendor_logins set own_password = false, status = 'disabled' where vendor_id = '00000000-0000-4000-8000-0000000000d1';
    if public.vendor_login_temp_for_send('00000000-0000-4000-8000-0000000000d1') is not null then
      raise exception 'case a stopped account''s password is never read failed';
    end if;
    update public.vendor_logins set status = 'invited' where vendor_id = '00000000-0000-4000-8000-0000000000d1';
  end if;
end $$;

-- ================================================================ 5. portal_welcome_set: the admin alone, and the text never logged
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}';
do $$ begin
  begin
    perform public.portal_welcome_set('{"new":{"on":true,"text":null}}'::jsonb);
    raise exception 'case a member cannot save the text failed';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000071","role":"authenticated"}';
do $$ declare v jsonb; bad jsonb; v_code text;
begin
  -- every way a text can be wrong is a 22023, and nothing is stored
  foreach v_code in array array['{"new":{"on":true,"text":"أهلًا {المبتكر} {غريب}"}}', '{"new":{"on":true,"text":"أهلًا } {المبتكر}"}}',
                                   '{"new":{"on":true,"text":"أهلًا <b>"}}', '{"new":{"on":true,"text":"أهلًا {المبتكر} {الباسورد} {الباسورد} {الباسورد}"}}',
                                   '{"new":{"on":true,"text":"   "}}', '{"new":{"text":null}}', '{"other":{"on":true,"text":null}}',
                                   '{"new":{"on":true,"text":"' || repeat('ا', 501) || '"}}'] loop
    begin
      perform public.portal_welcome_set(v_code::jsonb);
      raise exception 'case a refused text was accepted: %', v_code;
    exception when others then
      if sqlstate <> '22023' then raise; end if;
    end;
  end loop;
  -- a good text goes, and its line with an empty variable is not the database's business
  v := public.portal_welcome_set('{"new":{"on":true,"text":"أهلًا {المبتكر}\n{لينك_البوابة}\n{اسم_المستخدم} / {الباسورد}"}}'::jsonb);
  if v -> 'new' ->> 'text' is null then raise exception 'case the saved text is answered back failed'; end if;
  -- the other kind is not touched by it
  v := public.portal_welcome_set('{"reset":{"on":false,"text":null}}'::jsonb);
  if (v -> 'new' ->> 'text') is null or (v -> 'reset' ->> 'on')::boolean is not false then
    raise exception 'case one kind leaves the other as it was failed: %', v;
  end if;
  -- the log says the switches and the kinds only — never a word of the text
  if exists (select 1 from public.activity_log where action = 'portal.welcome' and new_value::text like '%أهلًا%') then
    raise exception 'case portal.welcome logs no text failed';
  end if;
  if not exists (select 1 from public.activity_log where action = 'portal.welcome' and new_value ? 'kinds') then
    raise exception 'case portal.welcome logs the kinds failed';
  end if;
  -- null takes the whole thing away (back to the defaults)
  v := public.portal_welcome_set(null);
  if v is not null then raise exception 'case null removes the stored texts failed: %', v; end if;
end $$;
set local request.jwt.claims = '';
reset role;

-- ================================================================ 6. portal_settings carries the welcome and who may edit it
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000071","role":"authenticated"}';
do $$ declare v jsonb; begin
  v := public.portal_settings();
  if not (v ? 'welcome') or (v ->> 'welcome_edit')::boolean is not true then
    raise exception 'case the admin reads welcome_edit = true failed: %', v;
  end if;
  if not (v ? 'approvers') or not (v ? 'can_decide') then raise exception 'case portal_settings keeps its own keys failed'; end if;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000072","role":"authenticated"}';
do $$ declare v jsonb; begin
  v := public.portal_settings();
  if (v ->> 'welcome_edit')::boolean is not false then raise exception 'case a member reads welcome_edit = false failed: %', v; end if;
end $$;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000074","role":"authenticated"}';
do $$ begin
  if public.portal_settings() is not null then raise exception 'case an account without vendors.view reads nothing failed'; end if;
end $$;
set local request.jwt.claims = '';
reset role;

-- ================================================================ 7. the trigger: the delivery comes back on the row
do $$ declare v_conv uuid; v_msg uuid;
begin
  insert into public.cs_conversations (seg, platform, channel, vendor_id, external_id, status)
    values ('vendors', 'whatsapp', 'wa2', '00000000-0000-4000-8000-0000000000d1', '0100000d1', 'مستنية العميل') returning id into v_conv;
  insert into public.cs_messages (conversation_id, kind, text, delivery, meta)
    values (v_conv, 'auto', 'أهلًا ورشة الرسالة', 'queued', '{"notif":"portal-welcome"}'::jsonb) returning id into v_msg;
  update public.vendor_logins set welcome_due = null, welcome_kind = 'new', welcome_at = now(), welcome_result = 'queued', welcome_msg = v_msg
   where vendor_id = '00000000-0000-4000-8000-0000000000d1';
  -- the bridge says it went
  update public.cs_messages set delivery = 'sent' where id = v_msg;
  if (select welcome_result from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1') is distinct from 'sent' then
    raise exception 'case queued → sent comes back on the row failed';
  end if;
  -- a failed one says failed
  update public.vendor_logins set welcome_result = 'queued', welcome_msg = v_msg where vendor_id = '00000000-0000-4000-8000-0000000000d1';
  update public.cs_messages set delivery = 'failed', meta = '{"error":"x"}'::jsonb where id = v_msg;
  if (select welcome_result from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1') is distinct from 'failed' then
    raise exception 'case queued → failed comes back on the row failed';
  end if;
  -- another notification's message says nothing about the welcome
  update public.vendor_logins set welcome_result = 'queued', welcome_msg = v_msg where vendor_id = '00000000-0000-4000-8000-0000000000d1';
  update public.cs_messages set delivery = 'sent', meta = '{"notif":"r-mk"}'::jsonb where id = v_msg;
  if (select welcome_result from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1') is distinct from 'queued' then
    raise exception 'case a message of another notification leaves the row alone failed';
  end if;
  -- and a row that is not waiting for a delivery is not rewritten
  update public.vendor_logins set welcome_result = 'failed', welcome_msg = v_msg where vendor_id = '00000000-0000-4000-8000-0000000000d1';
  update public.cs_messages set delivery = 'sent', meta = '{"notif":"portal-welcome"}'::jsonb where id = v_msg;
  if (select welcome_result from public.vendor_logins where vendor_id = '00000000-0000-4000-8000-0000000000d1') is distinct from 'failed' then
    raise exception 'case a row that is not queued or sent is left alone failed';
  end if;
end $$;

-- ================================================================ 8. the poke: the server's alone, and never an error of the write
do $$ begin
  if not (has_function_privilege('service_role', 'public.portal_welcome_poke()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public.portal_welcome_poke()', 'EXECUTE')
          and not has_function_privilege('anon', 'public.portal_welcome_poke()', 'EXECUTE')) then
    raise exception 'case portal_welcome_poke is service_role''s alone failed';
  end if;
  perform public.portal_welcome_poke(); -- without the net schema it returns at once, and never raises
end $$;

rollback;

do $$ begin raise notice 'rls_portal_welcome: ok'; end $$;
