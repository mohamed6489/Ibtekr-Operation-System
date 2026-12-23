-- 0288 — «جاهز للشحن» (maker portal v2 decision 11): the added product status, accepted on a line, and the rule for «العمليات والشحن».
-- One transaction rolled back; prints NOTICE 'rls_ready_to_ship: ok' only if every case passed.
begin;
-- a fresh database has no alert sections: give it the «المبتكرين» one and run 0288 again (twice — re-runnable, one rule)
insert into public.notif_sections (name, sort) select 'المبتكرين', 0 where not exists (select 1 from public.notif_sections);
\i supabase/migrations/0288_ready_to_ship.sql
\i supabase/migrations/0288_ready_to_ship.sql
do $$ begin
  if not public.status_added_ok('sub', 'جاهز للشحن') then raise exception 'case the status is accepted failed'; end if;
  if not ((select data -> 'statusAdded' -> 'sub' from public.settings where section = 'lists') ? 'جاهز للشحن') then raise exception 'case the status in the list failed'; end if;
  if (select count(*) from jsonb_array_elements_text((select data -> 'statusAdded' -> 'sub' from public.settings where section = 'lists')) x where x = 'جاهز للشحن') <> 1 then
    raise exception 'case added once failed'; end if;
  if not exists (select 1 from public.notif_rules where element = 'makers' and type = 'subs' and state = 'جاهز للشحن'
               and instant and 'ops' = any(roles) and channels = '{bell}') then raise exception 'case the ops rule failed'; end if;
  if (select count(*) from public.notif_rules where element = 'makers' and type = 'subs' and state = 'جاهز للشحن') <> 1 then raise exception 'case one rule failed'; end if;
  -- next to the other «الأوردرات الفرعية» rules when there are any, else a sub-section of that name
  if (select r.section_id from public.notif_rules r where r.state = 'جاهز للشحن') is distinct from
     coalesce((select r.section_id from public.notif_rules r where r.element = 'makers' and r.type = 'subs' and r.state <> 'جاهز للشحن' order by r.created_at, r.id limit 1),
              (select r.section_id from public.notif_rules r join public.notif_sections x on x.id = r.section_id where r.state = 'جاهز للشحن' and x.name = 'الأوردرات الفرعية'))
    then raise exception 'case the sub-section failed'; end if;
  raise notice 'rls_ready_to_ship: ok';
end $$;
rollback;
