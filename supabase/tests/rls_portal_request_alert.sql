-- 0289 — «طلب جديد من البوابة» (maker portal v2 phase 3): one rule for «متابعة الموردين» at «مدير», re-runnable.
-- One transaction rolled back; prints NOTICE 'rls_portal_request_alert: ok' only if every case passed.
begin;
insert into public.notif_sections (name, sort) select 'المبتكرين', 0 where not exists (select 1 from public.notif_sections);
\i supabase/migrations/0289_portal_request_alert.sql
\i supabase/migrations/0289_portal_request_alert.sql
do $$ begin
  if (select count(*) from public.notif_rules where element = 'makers' and type = 'portal' and state = 'new') <> 1 then raise exception 'case one rule failed'; end if;
  if not exists (select 1 from public.notif_rules r join public.notif_sections x on x.id = r.section_id
                  where r.element = 'makers' and r.type = 'portal' and r.state = 'new' and r.instant and r.audience = 'manager' and r.channels = '{bell}'
                    and x.name = 'طلبات البوابة' and (select count(*) from public.roles where id = 'vendors_followup') = coalesce(array_length(r.roles, 1), 0))
    then raise exception 'case the rule failed'; end if;
  raise notice 'rls_portal_request_alert: ok';
end $$;
rollback;
