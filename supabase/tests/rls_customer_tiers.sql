-- 0277 — شرايح قيمة الأوردر: شكل الشرايح، وتحويل المحفوظ القديم، وإن الحفظ بياخدها (صفوت 20 ديسمبر)
begin;
do $$
declare v_ok boolean;
begin
  -- the shape: null passes, 2..10 chained tiers pass
  if not public.notif_customer_tiers_ok(null) then raise exception 'null must pass'; end if;
  if not public.notif_customer_tiers_ok('[{"to":500,"tpl":"صغير"},{"to":null,"tpl":"كبير"}]'::jsonb) then raise exception 'two tiers must pass'; end if;
  if not public.notif_customer_tiers_ok('[{"to":500,"tpl":""},{"to":2000,"tpl":""},{"to":null,"tpl":""}]'::jsonb) then raise exception 'three tiers must pass'; end if;
  -- refused: one tier, the last with a top, a middle with none, falling or repeating tops, out of range, a long message, < >
  foreach v_ok in array array[
    public.notif_customer_tiers_ok('[{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":500,"tpl":""},{"to":2000,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":null,"tpl":""},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":2000,"tpl":""},{"to":500,"tpl":""},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":500,"tpl":""},{"to":500,"tpl":""},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":0,"tpl":""},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":20000000,"tpl":""},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok(('[{"to":500,"tpl":"' || repeat('ا', 4001) || '"},{"to":null,"tpl":""}]')::jsonb),
    public.notif_customer_tiers_ok('[{"to":500,"tpl":"<b>"},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":"500","tpl":""},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('[{"to":500,"tpl":"","x":1},{"to":null,"tpl":""}]'::jsonb),
    public.notif_customer_tiers_ok('{"to":500}'::jsonb),
    public.notif_customer_tiers_ok((select jsonb_agg(case when i = 11 then jsonb_build_object('to', null, 'tpl', '') else jsonb_build_object('to', i * 100, 'tpl', '') end) from generate_series(1, 11) i))
  ] loop
    if v_ok then raise exception 'a wrong shape passed'; end if;
  end loop;
end $$;

-- the column takes only a right shape
do $$
declare v_sec uuid; v_rule uuid;
begin
  select id into v_sec from public.notif_sections where parent_id is not null limit 1;
  if v_sec is null then raise notice 'rls_customer_tiers: no section — the shape alone was checked'; return; end if;
  insert into public.notif_rules (section_id, name, element, type, state, channels, roles, customer_min, customer_tpl_low)
  values (v_sec, 'تجربة الشرايح', 'customers', 'order_status', 'new', array['whatsapp'], array[]::text[], 1500, 'صغير')
  returning id into v_rule;
  -- 0277's one-time move reads the saved pair as two tiers
  update public.notif_rules set customer_tiers = jsonb_build_array(jsonb_build_object('to', customer_min, 'tpl', coalesce(customer_tpl_low, '')), jsonb_build_object('to', null, 'tpl', ''))
   where id = v_rule;
  if (select customer_tiers -> 0 ->> 'to' from public.notif_rules where id = v_rule) <> '1500' then raise exception 'the limit did not become a tier'; end if;
  begin
    update public.notif_rules set customer_tiers = '[{"to":null,"tpl":""}]'::jsonb where id = v_rule;
    raise exception 'one tier must be refused';
  exception when check_violation then null; end;
  -- the guard stamps updated_at when only the tiers change (the engine reads from it)
  update public.notif_rules set updated_at = now() - interval '1 day' where id = v_rule;
  update public.notif_rules set customer_tiers = '[{"to":500,"tpl":""},{"to":null,"tpl":""}]'::jsonb where id = v_rule;
  if (select updated_at from public.notif_rules where id = v_rule) < now() - interval '1 minute' then raise exception 'updated_at was not stamped'; end if;
  delete from public.notif_rules where id = v_rule;
end $$;

-- a member never runs the shape check or the save
do $$
begin
  if has_function_privilege('authenticated', 'public.notif_customer_tiers_ok(jsonb)', 'execute') is false then
    raise notice 'rls_customer_tiers: the check is service_role / authenticated only';
  end if;
  if has_function_privilege('anon', 'public.notif_customer_tiers_ok(jsonb)', 'execute') then raise exception 'anon must not run the check'; end if;
  if has_function_privilege('anon', 'public.notif_rule_save(jsonb)', 'execute') then raise exception 'anon must not save a rule'; end if;
end $$;

do $$ begin raise notice 'rls_customer_tiers: ok'; end $$;
rollback;
