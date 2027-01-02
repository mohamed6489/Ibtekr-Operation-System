-- SF-024 · آلة التجربة (§6): نفس مفاتيح `shop_facts` بالظبط، والمستند اللي له مسودة بيتقري من المسودة، والفرق
-- بيبان في `trial` — من غير ما الحساب يتكرر في مكان تاني.
begin;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000430e5', 'try-money.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000430e5', 'أدمن التجربة', 'try-money.dev@ibtekr.local', 'viewer', 'active',
   '{"store.money":"F","store.edit":"F"}');

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

do $$
declare
  v_live jsonb;
  v_try jsonb;
  v_keys_live text[];
  v_keys_try text[];
  v_lines jsonb := '[]'::jsonb;
begin
  reset role;
  -- مستند شحن منشور، ومسودة بمنطقة تانية — عشان الفرق يبقى حقيقي
  insert into public.shop_docs (kind, key, live, version)
  values ('ship', '', '{"zones":[{"key":"cairo","plain":150}]}'::jsonb, 1)
  on conflict (kind, key) do update set live = excluded.live, draft = null;
  insert into public.shop_docs (kind, key, live, draft, version)
  values ('checkout', '', '{"deposit":{"usual":50,"custom":30}}'::jsonb, '{"deposit":{"usual":25,"custom":15}}'::jsonb, 2)
  on conflict (kind, key) do update set live = excluded.live, draft = excluded.draft;

  -- shop_facts مسموحة لـ service_role بس، فالمنشور بيتقرا من برّه الدور
  v_live := public.shop_facts('ar', v_lines, '{}'::text[]);
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000430e5');
  v_try := public.shop_try_facts(v_lines, '{}'::text[], 'ar');

  -- نفس المفاتيح بالظبط: زيادة مفتاح أو نقصانه = الشاشة بتقارن حاجتين مش زي بعض
  select array_agg(k order by k) into v_keys_live from jsonb_object_keys(v_live) k;
  select array_agg(k order by k) into v_keys_try from jsonb_object_keys(v_try) k;
  if v_keys_live <> v_keys_try then
    raise exception '6.1: المفاتيح مختلفة: % مقابل %', v_keys_live, v_keys_try;
  end if;
  raise notice '6.1 ok — shop_try_facts returns exactly the keys shop_facts returns';

  -- العربون: المسودة 25، والمنشور 50
  if (v_live -> 'deposit' ->> 'usual')::int <> 50 then
    raise exception '6.2: المنشور مش 50: %', v_live -> 'deposit';
  end if;
  if (v_try -> 'deposit' ->> 'usual')::int <> 25 then
    raise exception '6.2: التجربة مش 25: %', v_try -> 'deposit';
  end if;
  raise notice '6.2 ok — the trial reads the draft deposit (25) while the shop still quotes 50';

  -- الشحن: مفيش مسودة، فالتجربة = المنشور
  if (v_try -> 'shipDoc') <> (v_live -> 'shipDoc') then
    raise exception '6.3: الشحن اتغيّر من غير مسودة';
  end if;
  -- والفرق بين النداءين هو اللي بيقول إيه اللي هيتغيّر: مفاتيح متساوية، والقيمة مختلفة في العربون بس
  if (v_try - 'deposit') <> (v_live - 'deposit') then
    raise exception '6.3: التجربة غيّرت حاجة غير العربون';
  end if;
  raise notice '6.3 ok — no draft means the trial equals the shop; with a draft only the drafted number moves';

  -- الصلاحية: العضو اللي مالوش store.money مابيشوفش التجربة
  reset role;
  update public.profiles set custom_perms = '{"store.edit":"F"}'::jsonb
   where id = '00000000-0000-4000-8000-0000000430e5';
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000430e5');
  begin
    perform public.shop_try_facts(v_lines, '{}'::text[], 'ar');
    raise exception '6.4: عضو بلا store.money شاف التجربة';
  exception when insufficient_privilege then
    raise notice '6.4 ok — a member without store.money cannot run the trial';
  end;

  -- 24.11: المنشور من `shop_try_facts` = `shop_facts` سطر بسطر — مش حساب تاني
  reset role;
  update public.profiles set custom_perms = '{"store.money":"F","store.edit":"F"}'::jsonb
   where id = '00000000-0000-4000-8000-0000000430e5';
  v_live := public.shop_facts('ar', v_lines, '{}'::text[]);
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000430e5');
  v_try := public.shop_try_facts(v_lines, '{}'::text[], 'ar', false);
  if v_try is distinct from v_live then
    raise exception '24.11: المنشور مختلف عن shop_facts: % مقابل %', v_try, v_live;
  end if;
  raise notice '24.11 ok — the live branch of shop_try_facts is shop_facts itself, field for field';

  reset role;
  delete from public.shop_docs where kind = 'checkout' and key = '';
end $$;
commit;
