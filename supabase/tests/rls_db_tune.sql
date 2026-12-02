-- Tests for 0201_db_tune (Safwat 2 Dec — «optimize لل database من غير ما نضيع الداتا المهمة»):
--   * the two indexes are there;
--   * the seven policies keep their conditions with each check run once per query (a sub-select) — who reads what is the HR tests'
--     (rls_hr*.sql run after this migration, on the new policies);
--   * the old postgres_changes tables left the realtime publication (where there is one);
--   * the scheduled jobs' log trim (where pg_cron is): an hourly job that deletes succeeded runs older than 2 days only.
-- Depends on 0001 … 0201. One transaction, rolled back; NOTICE 'rls_db_tune: ok' only if every case passed.

begin;

do $$
declare v_cmd text;
begin
  if to_regclass('public.products_sku_idx') is null then raise exception 'case products (sku) index failed'; end if;
  if to_regclass('public.woo_sync_log_result_at_idx') is null then raise exception 'case woo_sync_log (result, at) index failed'; end if;

  -- each HR read policy: the checks wrapped, the conditions the same
  if exists (select 1 from pg_policies where schemaname = 'public' and policyname in ('hr_pay_select', 'hr_extras_select', 'hr_payroll_lines_select', 'hr_adjustments_select', 'hr_documents_select')
             and (qual !~ 'SELECT auth\.uid\(\)' or qual ~ '= auth\.uid\(\)'))
    then raise exception 'case auth.uid() once per query failed'; end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'hr_adjustments_select' and qual ~ 'voided_at IS NULL')
    then raise exception 'case hr_adjustments keeps its voided rule failed'; end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and policyname = 'hr_documents_select' and qual ~ 'hr_editor')
    then raise exception 'case hr_documents keeps the editor failed'; end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and policyname in ('hr_pay_select', 'hr_extras_select', 'hr_payroll_lines_select', 'hr_adjustments_select')
             and qual !~ 'SELECT hr_salaries\(\)')
    then raise exception 'case the salaries check once per query failed'; end if;

  -- the publication
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'
             and tablename in ('orders', 'order_items', 'sub_orders', 'alerts', 'cs_conversations', 'cs_messages'))
    then raise exception 'case the old postgres_changes tables left the publication failed'; end if;

  -- the trim job
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'select command from cron.job where jobname = ''cron-log-trim''' into v_cmd;
    if v_cmd is null or v_cmd !~ 'status = ''succeeded''' or v_cmd !~ '2 days' then raise exception 'case the cron log trim (succeeded, 2 days) failed'; end if;
  end if;
end $$;

do $$ begin raise notice 'rls_db_tune: ok'; end $$;

rollback;
