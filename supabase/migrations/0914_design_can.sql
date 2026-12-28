-- 0914 — «اعمل تصميمك»: the settings row «design» and «مين يعمل إيه» (PLAN §5 — «الإعدادات» و«مين يعمل إيه»).
-- One place for the defaults (the page, the function and the RPCs read them here); the row keeps only what the admin changed.
-- design_can(what): review / products / library — the admin always; a member by his role × level in the settings, an extra role at
-- «موظف» (the shape of imagine_can_edit, 0291). Safe to run twice. Depends on 0001, 0002, 0081, 0096, 0111.
create or replace function public.design_defaults() returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'late_h', 24,                                         -- «يتحسب متأخر بعد» (1–240)
    'edits', 'both',                                      -- who edits: both | customer
    'agree', true,                                        -- the customer agrees to the team's edit
    'link_days', 7,                                       -- (1–60)
    'after', 'deposit',                                   -- when the maker is given the file: deposit | paid | confirmed
    'chan', jsonb_build_object('wa', true, 'mail', true),
    'can', jsonb_build_object(
      'review', jsonb_build_object('cs', '["manager","employee"]'::jsonb, 'ops', '["manager","employee"]'::jsonb,
                                   'designer', '["manager","employee"]'::jsonb, 'vendors_followup', '["manager","employee"]'::jsonb),
      'products', jsonb_build_object('ops', '["manager","employee"]'::jsonb, 'designer', '["manager","employee"]'::jsonb),
      'library', jsonb_build_object('designer', '["manager","employee"]'::jsonb)))
$$;

create or replace function public.design_cfg() returns jsonb
language sql stable security definer set search_path = public as $$
  select public.design_defaults() || coalesce((select s.data from public.settings s where s.section = 'design' and jsonb_typeof(s.data) = 'object'), '{}'::jsonb)
$$;

create or replace function public.design_can(p_what text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_what in ('review', 'products', 'library') and (public.is_admin() or (public.caller_aal_ok() and exists (
    select 1 from public.profiles p cross join lateral (select public.design_cfg() -> 'can' -> p_what as acc) x
     where p.id = auth.uid() and p.status = 'active' and jsonb_typeof(x.acc) = 'object'
       and (coalesce((x.acc -> p.role_id) ? coalesce(p.level, 'employee'), false)
         or exists (select 1 from unnest(coalesce(p.extra_roles, '{}'::text[])) e(rid)
                      join public.roles r on r.id = e.rid and not coalesce(r.hidden, false) and r.id <> 'admin'
                     where coalesce((x.acc -> e.rid) ? 'employee', false))))))
$$;

-- what the page needs of the settings, for a member who may see it; what he may do comes with it
create or replace function public.design_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.design_can('review') or public.design_can('products') or public.design_can('library')
    then (public.design_cfg() - 'can') || jsonb_build_object('may', jsonb_build_object('review', public.design_can('review'),
           'products', public.design_can('products'), 'library', public.design_can('library')))
    else null end
$$;
revoke execute on function public.design_defaults(), public.design_cfg(), public.design_can(text), public.design_settings() from public, anon;
grant execute on function public.design_can(text), public.design_settings() to authenticated;
grant execute on function public.design_defaults(), public.design_cfg(), public.design_can(text), public.design_settings() to service_role;
