-- 0201_db_tune — the database made lighter and faster, no business row touched (Safwat 2 Dec: «عايزين نعمل optimize لل database
-- من غير ما نضيع الداتا المهمة بتاعتنا»). Read on the live project the same day: 128 MB, of which the scheduled jobs' own log
-- (cron.job_run_details) is 38 MB — 48,794 rows, ~6,000 a day from the jobs that run every minute.
--
--   1. The scheduled jobs' log: a run that SUCCEEDED goes after 2 days (an hourly job, not the 48-hour clean-up — it grows back to
--      ~4 days in between otherwise). A FAILED run stays its 7 days with data_cleanup (0132), so «وجود عطل» and the developer's daily
--      check (dev_cron_health — failures only, over 1 / 24 hours) read exactly what they read before. Nothing else is deleted.
--   2. Two missing indexes for reads that scan the whole table now:
--        products (sku)              — the photos / site links by SKU (`sku = any(…)`, 7,300 calls, 0.78 s each on average);
--        woo_sync_log (result, at)   — the faults / the developer's check («result = … and at >= …», 0.3 s each).
--   3. Seven policies that ran auth.uid() / the HR checks once per ROW (Supabase advisor «auth_rls_initplan»): the same conditions,
--      each call wrapped in a sub-select so Postgres runs it once per query. Who sees what does not change.
--   4. The realtime publication: orders / order_items / sub_orders / alerts / cs_conversations / cs_messages were still published for
--      the old «postgres_changes» line. Every one of them broadcasts its own change already (0038 cs-inbox, 0104 sync — the screens
--      reload from those), so the WAL of these tables stops being decoded for Realtime; the clients' old subscriptions just stay quiet.
-- Re-runnable.

-- ---- 1. the scheduled jobs' log
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice '0201_db_tune: pg_cron not installed — the hourly trim skipped';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'cron-log-trim') then perform cron.unschedule('cron-log-trim'); end if;
  perform cron.schedule('cron-log-trim', '43 * * * *',
    $cron$ delete from cron.job_run_details where status = 'succeeded' and end_time < now() - interval '2 days' $cron$);
end $$;

-- ---- 2. the missing indexes
create index if not exists products_sku_idx on public.products (sku);
create index if not exists woo_sync_log_result_at_idx on public.woo_sync_log (result, at);

-- ---- 3. the per-row checks run once per query (same conditions)
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'hr_pay' and policyname = 'hr_pay_select') then
    alter policy hr_pay_select on public.hr_pay
      using ((select public.hr_salaries()) or (member_id = (select auth.uid()) and (select public.hr_active())));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'hr_extras' and policyname = 'hr_extras_select') then
    alter policy hr_extras_select on public.hr_extras
      using ((select public.hr_salaries()) or (member_id = (select auth.uid()) and (select public.hr_active())));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'hr_payroll_lines' and policyname = 'hr_payroll_lines_select') then
    alter policy hr_payroll_lines_select on public.hr_payroll_lines
      using ((select public.hr_salaries()) or (member_id = (select auth.uid()) and (select public.hr_active())));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'hr_adjustments' and policyname = 'hr_adjustments_select') then
    alter policy hr_adjustments_select on public.hr_adjustments
      using ((select public.hr_salaries()) or (member_id = (select auth.uid()) and voided_at is null and (select public.hr_active())));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'hr_documents' and policyname = 'hr_documents_select') then
    alter policy hr_documents_select on public.hr_documents
      using ((select public.hr_editor()) or (member_id = (select auth.uid()) and (select public.hr_active())));
  end if;
  -- the presence channel (0061): realtime.topic() stays per message; only the member's own row is read once
  if exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'presence_receive') then
    alter policy presence_receive on realtime.messages
      using (realtime.topic() = 'presence' and extension = 'presence'
             and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'presence_send') then
    alter policy presence_send on realtime.messages
      with check (realtime.topic() = 'presence' and extension = 'presence'
                  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'));
  end if;
end $$;

-- ---- 4. the old postgres_changes publication (the broadcasts carry the changes)
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['orders', 'order_items', 'sub_orders', 'alerts', 'cs_conversations', 'cs_messages'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;

analyze public.products;
analyze public.woo_sync_log;
