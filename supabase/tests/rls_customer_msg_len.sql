-- 0279 — رسالة العميل من غير حد حروف من عندنا (صفوت 21 ديسمبر): 4000 بتعدّي، 4001 لأ، و< > لأ
begin;
do $$
declare v_sec uuid; v_rule uuid; v_long text := repeat('ا', 4000); v_over text := repeat('ا', 4001);
begin
  -- the shape check: a message over 600 passes now, over 4000 does not
  if not public.notif_customer_tiers_ok(('[{"to":500,"tpl":"' || repeat('ا', 1200) || '"},{"to":null,"tpl":""}]')::jsonb) then
    raise exception '1200 characters must pass'; end if;
  if public.notif_customer_tiers_ok(('[{"to":500,"tpl":"' || v_over || '"},{"to":null,"tpl":""}]')::jsonb) then
    raise exception '4001 characters must be refused'; end if;

  select id into v_sec from public.notif_sections where parent_id is not null limit 1;
  if v_sec is null then raise notice 'rls_customer_msg_len: no section — the shape alone was checked'; return; end if;
  insert into public.notif_rules (section_id, name, element, type, state, channels, roles, customer_tpl)
  values (v_sec, 'تجربة طول الرسالة', 'customers', 'order_status', 'new', array['whatsapp'], array[]::text[], v_long)
  returning id into v_rule;
  begin
    update public.notif_rules set customer_tpl = v_over where id = v_rule;
    raise exception 'a message over 4000 must be refused';
  exception when check_violation then null; end;
  begin
    update public.notif_rules set customer_tpl = 'أهلًا <b>' where id = v_rule;
    raise exception '< > must be refused';
  exception when check_violation then null; end;
  -- the old pair's column follows it
  update public.notif_rules set customer_tpl_low = v_long where id = v_rule;
  begin
    update public.notif_rules set customer_tpl_low = v_over where id = v_rule;
    raise exception 'the low message over 4000 must be refused';
  exception when check_violation then null; end;
  delete from public.notif_rules where id = v_rule;
end $$;

do $$ begin raise notice 'rls_customer_msg_len: ok'; end $$;
rollback;
