-- Tests for 0352 (B2 — «الطقم»): the studio's batch takes a fourth type, «Bundle», and so does the image import row written for the same
-- batch — and a type that is not one of the four is still refused. The node test that reads the migration's text is not enough (review
-- B2-v1, H5): this is the statement Postgres itself runs. One transaction, rolled back; NOTICE 'rls_studio_bundle: ok' only if every case
-- passed. Live-safe: a made-up member, and a batch on a day far from the live ones.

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

do $$ begin raise notice 'rls_studio_bundle: ok'; end $$;
rollback;
