-- Tests for 0217 (Safwat 3 Dec — docs/superpowers/plans/2026-12-05-customer-alerts.md): «العملاء» in the alerts — the order's own customer:
--   * notif_rules.customer_tpl defaults to null; his message with no < > (ولحد 4000 من 0279);
--   * the recipients: a role, the makers (0213), or the element «العملاء» (its rules have no role); any other rule with none is refused;
--   * notif_rule_save takes customer_tpl (an update without the key keeps it, '' = the default message);
--   * notif_ext_out: a customer's message names its order (order_id), a maker's his maker — one of the two, always; 'opted_out' is a result;
--     an order deleted takes its messages; a member neither reads nor writes the table.
-- Depends on 0001 … 0217. One transaction, rolled back; NOTICE 'rls_alert_customers: ok' only if every case passed. Live-safe: made-up
-- members, a made-up maker and order, sections and rules.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000217a01', 'cu-adm.dev@ibtekr.local', '0100217a01'),
  ('00000000-0000-4000-8000-000000217a02', 'cu-mem.dev@ibtekr.local', '0100217a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000217a01', 'أدمن العملاء', 'cu-adm.dev@ibtekr.local', '0100217a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000217a02', 'عضو العملاء', 'cu-mem.dev@ibtekr.local', '0100217a02', 'ops', 'active');
insert into public.vendors (id, woo_vendor_id, name, status, raw) values
  ('00000000-0000-4000-8000-000000217b01', 921701, 'مبتكر التنبيهات 0217', 'active', '{}');
insert into public.orders (id, number, customer_name, status, placed_at) values
  (92170001, '92170001', 'عميل التنبيهات', 'جاري التنفيذ', now());

do $$
declare m uuid; s uuid; r uuid;
begin
  insert into public.notif_sections (name) values ('قسم العملاء 0217') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('فرعي العملاء', m) returning id into s;
  perform set_config('t217.sec', s::text, true);
  -- the element «العملاء» with no role: its customer is the recipient
  insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles, channels) values (s, 'للعميل', 'customers', 'order_status', 'جاهز للشحن', '09:00', '24h', 'until_state', 0, '{}', '{whatsapp}') returning id into r;
  if (select customer_tpl from public.notif_rules where id = r) is not null then raise exception 'case customer_tpl defaults to null failed'; end if;
  -- any other element with no role and no makers: refused (0213's rule stands)
  begin
    insert into public.notif_rules (section_id, name, element, type, state, at, repeat, show, hours, roles) values (s, 'من غير مستلم', 'orders', 'status', 'جاهز للشحن', '09:00', '24h', 'until_state', 0, '{}');
    raise exception 'case no recipient refused failed';
  exception when check_violation then null; end;
  begin
    update public.notif_rules set customer_tpl = 'أهلًا <b>' where id = r;
    raise exception 'case a customer message with < > refused failed';
  exception when check_violation then null; end;
  begin
    update public.notif_rules set customer_tpl = repeat('ا', 4001) where id = r;   -- 0279: الحد بقى حد واتساب نفسه
    raise exception 'case a customer message over 4000 refused failed';
  exception when check_violation then null; end;
  -- the element moved off «العملاء» with no role: refused
  begin
    update public.notif_rules set element = 'orders', type = 'status' where id = r;
    raise exception 'case leaving «العملاء» with no role refused failed';
  exception when check_violation then null; end;
  perform set_config('t217.rule0', r::text, true);
end $$;

-- ---- the admin saves
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000217a01","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid := current_setting('t217.sec')::uuid; r uuid; base jsonb;
begin
  base := jsonb_build_object('section_id', s, 'name', 'أوردرك اتشحن', 'element', 'customers', 'type', 'order_status', 'state', 'قيد الشحن', 'at', '09:00',
    'instant', true, 'repeat', '24h', 'show', 'until_state', 'hours', 0, 'channels', '["whatsapp", "email"]'::jsonb, 'roles', '[]'::jsonb);
  r := public.notif_rule_save(base || jsonb_build_object('customer_tpl', 'أهلًا {العميل} · أوردرك {رقم_الأوردر} بقى «{الحالة}»'));
  if (select customer_tpl from public.notif_rules where id = r) is distinct from 'أهلًا {العميل} · أوردرك {رقم_الأوردر} بقى «{الحالة}»'
    then raise exception 'case save takes the customer message failed'; end if;
  -- an update without the key keeps it
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'name', 'أوردرك اتشحن 2'));
  if (select customer_tpl from public.notif_rules where id = r) is null then raise exception 'case an update without the key keeps it failed'; end if;
  -- '' = the default message
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'customer_tpl', ''));
  if (select customer_tpl from public.notif_rules where id = r) is not null then raise exception 'case an empty message is the default failed'; end if;
  -- a message with < >: refused
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'customer_tpl', '<script>')); raise exception 'case save refuses < > in the message failed';
  exception when invalid_parameter_value then null; end;
  perform set_config('t217.rule', r::text, true);
  -- the outbox is the server's
  begin perform 1 from public.notif_ext_out limit 1; raise exception 'case a member reads notif_ext_out failed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.notif_ext_out (rule_id, entity_id, order_id, ch, body) values (r, 'x', 92170001, 'whatsapp', 'x');
    raise exception 'case a member writes notif_ext_out failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ---- a member does not save
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000217a02","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid := current_setting('t217.sec')::uuid;
begin
  begin
    perform public.notif_rule_save(jsonb_build_object('section_id', s, 'name', 'عضو', 'element', 'customers', 'type', 'order_status', 'state', 'قيد الشحن', 'at', '09:00',
      'repeat', '24h', 'show', 'until_state', 'hours', 0, 'roles', '[]'::jsonb, 'channels', '["whatsapp"]'::jsonb));
    raise exception 'case a member saves failed';
  exception when insufficient_privilege then null; end;
end $$;

-- ---- the server: the outbox's two kinds of rows
reset role;
set local role service_role;
do $$
declare r uuid := current_setting('t217.rule')::uuid; v uuid := '00000000-0000-4000-8000-000000217b01';
begin
  insert into public.notif_ext_out (rule_id, entity_id, order_id, ch, title, body, result) values (r, 'cus:o:92170001:قيد الشحن', 92170001, 'whatsapp', 'أوردرك', 'أهلًا', 'opted_out');
  insert into public.notif_ext_out (rule_id, entity_id, vendor_id, ch, title, body) values (r, 'mk:x', v, 'email', 'مبتكر', 'أهلًا');
  begin
    insert into public.notif_ext_out (rule_id, entity_id, vendor_id, order_id, ch, body) values (r, 'both', v, 92170001, 'whatsapp', 'x');
    raise exception 'case a maker and an order together refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.notif_ext_out (rule_id, entity_id, ch, body) values (r, 'none', 'whatsapp', 'x');
    raise exception 'case neither a maker nor an order refused failed';
  exception when check_violation then null; end;
  begin
    insert into public.notif_ext_out (rule_id, entity_id, order_id, ch, body, result) values (r, 'bad', 92170001, 'whatsapp', 'x', 'ignored');
    raise exception 'case a result not in the list refused failed';
  exception when check_violation then null; end;
  -- an order deleted takes its messages (orders are never deleted from the pages — the wipe of «الأوردرات» does)
  delete from public.orders where id = 92170001;
  if exists (select 1 from public.notif_ext_out where order_id = 92170001) then raise exception 'case a deleted order takes its messages failed'; end if;
  if not exists (select 1 from public.notif_ext_out where entity_id = 'mk:x') then raise exception 'case the maker''s message stays failed'; end if;
end $$;

do $$ begin raise notice 'rls_alert_customers: ok'; end $$;
rollback;
