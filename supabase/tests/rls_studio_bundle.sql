-- Tests for 0352 and 0354 (B2 — «الطقم»): the studio's batch takes a fourth type, «Bundle», and so does the image import row written for the same
-- batch — and a type that is not one of the four is still refused. The node test that reads the migration's text is not enough (review
-- B2-v1, H5): this is the statement Postgres itself runs. One transaction, rolled back; NOTICE 'rls_studio_bundle: ok' only if every case
-- passed. Live-safe: two made-up members and their own batches. 0354: the bundle's discount is the admin's alone, whoever saves the draft.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000352a01', 'bndl-dev@ibtekr.local', '0100352a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000352a01', 'طقم تجربة', 'bndl-dev@ibtekr.local', '0100352a01', 'admin', 'active', '{}');

-- ------------------------------------------------------------------ the batch: «Bundle» goes in, a word that is not a type does not
do $$
begin
  insert into public.studio_batches (title, type, status, state, created_by) values ('طقم تجربة', 'Bundle', 'draft', '{}'::jsonb, '00000000-0000-4000-8000-000000352a01');
  if not exists (select 1 from public.studio_batches where type = 'Bundle') then
    raise exception 'case a bundle batch is kept failed';
  end if;
  -- the three that were there before are still taken
  insert into public.studio_batches (title, type, status, state, created_by) values ('بسيط تجربة', 'Simple', 'draft', '{}'::jsonb, '00000000-0000-4000-8000-000000352a01');
  insert into public.studio_batches (title, type, status, state, created_by) values ('متغير تجربة', 'Variable', 'draft', '{}'::jsonb, '00000000-0000-4000-8000-000000352a01');
  -- and a word that is not one of them is refused by the database itself
  begin
    insert into public.studio_batches (title, type, status, state, created_by) values ('كومبو', 'Combo', 'draft', '{}'::jsonb, '00000000-0000-4000-8000-000000352a01');
    raise exception 'case a type that is not one of the four failed';
  exception when check_violation then null;
  end;
end $$;

-- ------------------------------------------------------------------ the import row of the same batch: the same four
do $$
begin
  insert into public.image_imports (batch_type, urls, created_by) values ('Bundle', '["https://example.test/a.jpg"]'::jsonb, '00000000-0000-4000-8000-000000352a01');
  if not exists (select 1 from public.image_imports where batch_type = 'Bundle') then
    raise exception 'case a bundle import row is kept failed';
  end if;
  begin
    insert into public.image_imports (batch_type, urls, created_by) values ('Combo', '["https://example.test/a.jpg"]'::jsonb, '00000000-0000-4000-8000-000000352a01');
    raise exception 'case an import type that is not one of the four failed';
  exception when check_violation then null;
  end;
end $$;

-- ------------------------------------------------------------------ 0354: the discount is the admin's, the rest of the draft is anybody's
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000354a02', 'bndl-member.dev@ibtekr.local', '0100354a02');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000354a02', 'بيضيف منتجات', 'bndl-member.dev@ibtekr.local', '0100354a02', 'viewer', 'active', '{"products.view":"F","products.add":"F"}');
create temp table t_bndl (id uuid, k text); grant select, insert on t_bndl to authenticated, service_role;

-- a member's new draft: the discount he sent is not kept, his pieces and his name are — and naming the batch «بسيط» first is no way round it
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000354a02","role":"authenticated"}';
do $$ declare v uuid; st jsonb; begin
  insert into public.studio_batches (title, type, state, step) values ('طقم عضو', 'Bundle', '{"bundle":{"pieces":[{"id":1,"qty":2}],"nameAr":"طقم","discountPct":25}}', 3) returning id, state into v, st;
  if st #> '{bundle,discountPct}' <> '0' or st #>> '{bundle,nameAr}' <> 'طقم' or st #> '{bundle,pieces}' <> '[{"id":1,"qty":2}]' then raise exception 'case a member''s new draft has no discount failed: %', st; end if;
  insert into t_bndl values (v, 'draft');
  update public.studio_batches set state = jsonb_set(state, '{bundle,discountPct}', '"40"') where id = v returning state into st;
  if st #> '{bundle,discountPct}' <> '0' then raise exception 'case a member''s discount on his own draft failed: %', st; end if;
  insert into public.studio_batches (title, type, state, step) values ('مش طقم', 'Simple', '{"bundle":{"discountPct":30}}', 1) returning id into v;
  update public.studio_batches set type = 'Bundle' where id = v returning state into st;
  if st #> '{bundle,discountPct}' <> '0' then raise exception 'case a type changed afterwards failed: %', st; end if;
  -- a draft without a bundle is left exactly as it was sent
  insert into public.studio_batches (title, type, state, step) values ('بسيط', 'Simple', '{"rows":[1]}', 1) returning state into st;
  if st <> '{"rows":[1]}' then raise exception 'case a batch that is not a bundle failed: %', st; end if;
end $$;

-- the admin sets it on the member's draft…
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000352a01","role":"authenticated"}';
do $$ declare st jsonb; begin
  update public.studio_batches set state = jsonb_set(state, '{bundle,discountPct}', '10') where id = (select id from t_bndl where k = 'draft') returning state into st;
  if st #> '{bundle,discountPct}' is distinct from '10'::jsonb then raise exception 'case the admin sets the discount failed: %', st; end if;
end $$;

-- …and it stays: a page the member opened before it (0 in his copy), or a number of his own, change everything but the discount
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000354a02","role":"authenticated"}';
do $$ declare st jsonb; begin
  update public.studio_batches set title = 'طقم أحلى', state = '{"bundle":{"pieces":[{"id":1,"qty":3}],"nameAr":"طقم أحلى","discountPct":0}}' where id = (select id from t_bndl where k = 'draft') returning state into st;
  if st #> '{bundle,discountPct}' <> '10' or st #>> '{bundle,nameAr}' <> 'طقم أحلى' or st #> '{bundle,pieces}' <> '[{"id":1,"qty":3}]' then raise exception 'case an old copy of the page failed: %', st; end if;
  update public.studio_batches set state = '{"bundle":{"pieces":[],"nameAr":"طقم"}}' where id = (select id from t_bndl where k = 'draft') returning state into st;
  if st #> '{bundle,discountPct}' <> '10' then raise exception 'case a save without the number failed: %', st; end if;
  -- dropping the bundle and putting it back does not take the discount off either
  update public.studio_batches set state = '{}' where id = (select id from t_bndl where k = 'draft');
  update public.studio_batches set state = '{"bundle":{"pieces":[{"id":2,"qty":1}],"nameAr":"طقم","discountPct":0}}' where id = (select id from t_bndl where k = 'draft') returning state into st;
  if st #> '{bundle,discountPct}' <> '10' or st #> '{bundle,pieces}' <> '[{"id":2,"qty":1}]' then raise exception 'case the bundle dropped and put back failed: %', st; end if;
  if (select count(*) from public.studio_batches where id = (select id from t_bndl where k = 'draft') and title = 'طقم أحلى') <> 1 then raise exception 'case the member''s own change is kept failed'; end if;
end $$;

-- the server's own write passes, and nobody calls the function by hand
reset role;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$ declare st jsonb; begin
  update public.studio_batches set state = jsonb_set(state, '{bundle,discountPct}', '12') where id = (select id from t_bndl where k = 'draft') returning state into st;
  if st #> '{bundle,discountPct}' <> '12' then raise exception 'case the server''s own write failed: %', st; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('authenticated', 'public.studio_bundle_price_keep()', 'EXECUTE') or has_function_privilege('anon', 'public.studio_bundle_price_keep()', 'EXECUTE') then raise exception 'case the guard''s own grants failed'; end if;
end $$;

do $$ begin raise notice 'rls_studio_bundle: ok'; end $$;
rollback;
