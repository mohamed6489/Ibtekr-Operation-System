-- Tests for 0263 (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-order-new-split.md): «أوردر جديد» is a state of «حالة الأوردر الرئيسي»
-- and its customer's message splits by a value limit:
--   * a rule saved on customers.order_new.new moves to customers.order_status.new (notif_rules_move), its alerts' kind with it;
--   * notif_rules.customer_min (≥ 1, ≤ 10,000,000) and customer_tpl_low (≤ 600, no < >) default to null;
--   * notif_rule_save takes both (an update without the keys keeps them, '' = none).
-- Depends on 0001 … 0263. One transaction, rolled back; NOTICE 'rls_order_new_split: ok' only if every case passed. Live-safe: a made-up
-- admin, section and rule.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000262a01', 'on-adm.dev@ibtekr.local', '0100262a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000262a01', 'أدمن أوردر جديد', 'on-adm.dev@ibtekr.local', '0100262a01', 'admin', 'active');

do $$
declare m uuid; s uuid; r uuid; v text[];
begin
  insert into public.notif_sections (name) values ('قسم 0263') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('فرعي 0263', m) returning id into s;
  perform set_config('t262.sec', s::text, true);
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, channels, instant)
    values (s, 'تأكيد أوردر جديد', 'customers', 'order_new', 'new', '09:00', '24h', 'until_state', 0, '{}', '{whatsapp}', true) returning id into r;
  insert into public.alerts (kind, rule_id, entity_id, title) values ('rule:customers.order_new', r, 'cus:o:1:new', 'x');
  perform public.notif_rules_move();
  select array[element, type, state] into v from public.notif_rules where id = r;
  if v is distinct from array['customers', 'order_status', 'new'] then raise exception 'case the rule moved failed: %', v; end if;
  if (select kind from public.alerts where rule_id = r) <> 'rule:customers.order_status' then raise exception 'case its alerts moved failed'; end if;
  if (select customer_min from public.notif_rules where id = r) is not null or (select customer_tpl_low from public.notif_rules where id = r) is not null then raise exception 'case defaults null failed'; end if;
  if public.notif_rule_moved('customers', 'order_status', 'new') is distinct from array['customers', 'order_status', 'new'] then raise exception 'case today''s id stays failed'; end if;
  begin update public.notif_rules set customer_min = 0 where id = r; raise exception 'case a limit of 0 refused failed'; exception when check_violation then null; end;
  begin update public.notif_rules set customer_min = 20000000 where id = r; raise exception 'case a limit over 10,000,000 refused failed'; exception when check_violation then null; end;
  begin update public.notif_rules set customer_tpl_low = 'أهلًا <b>' where id = r; raise exception 'case a second message with < > refused failed'; exception when check_violation then null; end;
  begin update public.notif_rules set customer_tpl_low = repeat('ا', 4001) where id = r; raise exception 'case a second message over 4000 refused failed'; exception when check_violation then null; end;   -- 0279
  perform set_config('t262.rule', r::text, true);
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000262a01","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid := current_setting('t262.sec')::uuid; r uuid := current_setting('t262.rule')::uuid; base jsonb; n uuid;
begin
  base := jsonb_build_object('id', r, 'section_id', s, 'name', 'تأكيد أوردر جديد', 'element', 'customers', 'type', 'order_status', 'state', 'new', 'at', '09:00',
    'instant', true, 'repeat', '24h', 'show', 'until_state', 'hours', 0, 'channels', '["whatsapp"]'::jsonb, 'roles', '[]'::jsonb);
  perform public.notif_rule_save(base || jsonb_build_object('customer_min', 2000, 'customer_tpl_low', ' أهلًا {العميل} '));
  if (select customer_min from public.notif_rules where id = r) <> 2000 or (select customer_tpl_low from public.notif_rules where id = r) <> 'أهلًا {العميل}' then raise exception 'case save takes both failed'; end if;
  perform public.notif_rule_save(base);
  if (select customer_min from public.notif_rules where id = r) <> 2000 then raise exception 'case an update without the keys keeps them failed'; end if;
  perform public.notif_rule_save(base || jsonb_build_object('customer_min', '', 'customer_tpl_low', ''));
  if (select customer_min from public.notif_rules where id = r) is not null or (select customer_tpl_low from public.notif_rules where id = r) is not null then raise exception 'case empty = none failed'; end if;
  n := public.notif_rule_save((base - 'id') || jsonb_build_object('customer_min', 1500, 'customer_tpl_low', 'صغير'));
  if (select customer_min from public.notif_rules where id = n) <> 1500 then raise exception 'case a new rule takes the limit failed'; end if;
  begin perform public.notif_rule_save(base || jsonb_build_object('customer_min', -5)); raise exception 'case a negative limit refused failed';
  exception when sqlstate '22023' then null; end;
end $$;

do $$ begin raise notice 'rls_order_new_split: ok'; end $$;
rollback;
