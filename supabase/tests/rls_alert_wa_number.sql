-- 0283 — التنبيه بيتبعت من أنهي رقم، والرقم بيشتغل في إيه (صفوت 22 ديسمبر)
begin;

-- the number's job: «alerts» / «auto» / «both» only, «both» the default
do $$
declare v_uses text;
begin
  insert into public.cs_channels (id, name, audience, kind, status) values ('wa42', 'رقم تجربة', 'team', 'meta', 'disconnected');
  select uses into v_uses from public.cs_channels where id = 'wa42';
  if v_uses <> 'both' then raise exception 'the default job must be both, not %', v_uses; end if;
  update public.cs_channels set uses = 'alerts' where id = 'wa42';
  begin
    update public.cs_channels set uses = 'sometimes' where id = 'wa42';
    raise exception 'a job that is not one of the three must be refused';
  exception when check_violation then null; end;
  delete from public.cs_channels where id = 'wa42';
end $$;

-- the alert's own number: wa1 … wa99 or none
do $$
declare v_sec uuid; v_rule uuid;
begin
  select id into v_sec from public.notif_sections where parent_id is not null limit 1;
  if v_sec is null then raise notice 'rls_alert_wa_number: no section — the column alone was checked'; return; end if;
  insert into public.notif_rules (section_id, name, element, type, state, channels, roles)
  values (v_sec, 'تجربة الرقم', 'orders', 'confirm', 'غير مؤكد', array['whatsapp'], array['cs'])
  returning id into v_rule;
  if (select wa_number from public.notif_rules where id = v_rule) is not null then raise exception 'a new rule picks no number'; end if;
  update public.notif_rules set wa_number = 'wa7' where id = v_rule;
  begin
    update public.notif_rules set wa_number = 'messenger' where id = v_rule;
    raise exception 'a channel that is not a WhatsApp number must be refused';
  exception when check_violation then null; end;
  -- the guard stamps updated_at when only the number changes (the engine reads from it)
  update public.notif_rules set updated_at = now() - interval '1 day' where id = v_rule;
  update public.notif_rules set wa_number = 'wa8' where id = v_rule;
  if (select updated_at from public.notif_rules where id = v_rule) < now() - interval '1 minute' then raise exception 'updated_at was not stamped'; end if;
  delete from public.notif_rules where id = v_rule;
end $$;

-- the writes are the admin's: never anon's
do $$
begin
  if has_function_privilege('anon', 'public.cs_wa_number_uses_set(text, text)', 'execute') then raise exception 'anon must not set a number''s job'; end if;
  if has_function_privilege('anon', 'public.cs_wa_number_add(text, text, text)', 'execute') then raise exception 'anon must not add a number'; end if;
  if has_function_privilege('anon', 'public.notif_rule_save(jsonb)', 'execute') then raise exception 'anon must not save a rule'; end if;
  if has_function_privilege('authenticated', 'public.cs_wa_number_uses_set(text, text)', 'execute') is false then raise exception 'the admin runs it through authenticated'; end if;
end $$;

do $$ begin raise notice 'rls_alert_wa_number: ok'; end $$;
rollback;
