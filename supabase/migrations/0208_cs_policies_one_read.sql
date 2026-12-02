-- 0208_cs_policies_one_read — the auto-reply tables read through one policy (Safwat 2 Dec: «ادمج الـ policies التلاتة في واحدة»;
-- the Supabase advisor «multiple_permissive_policies»). cs_templates / cs_quick_replies / cs_auto_rules had a read policy (cs.view ≠ N)
-- and a «for all» write policy (cs.manage = F), so every read ran both. Now:
--   * one SELECT policy: cs.view ≠ N or cs.manage = F — exactly who could read before (either policy let a row through);
--   * the write is three policies, INSERT / UPDATE / DELETE, each cs.manage = F — exactly who could write before.
-- Who reads or writes what does not change; the tables' guards (cs_autoreply_guard …) stay as they are. Re-runnable.

do $$
declare t text;
begin
  foreach t in array array['cs_templates', 'cs_quick_replies', 'cs_auto_rules'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using ((select public.has_perm('cs.view')) <> 'N' or (select public.has_perm('cs.manage')) = 'F')$p$, t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check ((select public.has_perm('cs.manage')) = 'F')$p$, t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using ((select public.has_perm('cs.manage')) = 'F') with check ((select public.has_perm('cs.manage')) = 'F')$p$, t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format($p$create policy %I on public.%I for delete to authenticated
      using ((select public.has_perm('cs.manage')) = 'F')$p$, t || '_delete', t);
  end loop;
end $$;
