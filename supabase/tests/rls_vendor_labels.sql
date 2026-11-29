-- Tests for 0178_vendor_labels (Safwat 29 Nov — «حالة المتابعة» on a maker, a label only: docs/superpowers/plans/2026-11-29-maker-labels.md).
-- Depends on 0001_identity … 0178. One transaction, rolled back; NOTICE 'rls_vendor_labels: ok' only if every case passed.
-- * vendor_labels: the seven seeded; members read them (vendors.view ≠ N), never write them; the label columns on vendors read-only
-- * a member's own vendor.label… activity row is refused (log_activity or a direct insert); vendor.update still goes in
-- * vendor_label_set: vendors.edit ≠ N (ops P sets one; cs N refused); an unknown label / a long note 22023; none clears the note;
--   vendors.status and push_pending untouched; one activity row with the key only (never the note); an archived maker 42501
-- * vendor_label_add: the admin or vendors.edit = F (ops P refused); a taken name in any case 23505; a bad name 22023
-- * vendor_label_rename / vendor_label_delete: the admin only; a delete takes the label off its makers and returns the count

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000178a1', 'lb-adm.dev@ibtekr.local', '0100000178a1'),
  ('00000000-0000-4000-8000-0000000178a2', 'lb-vf.dev@ibtekr.local',  '0100000178a2'),
  ('00000000-0000-4000-8000-0000000178a3', 'lb-ops.dev@ibtekr.local', '0100000178a3'),
  ('00000000-0000-4000-8000-0000000178a4', 'lb-cs.dev@ibtekr.local',  '0100000178a4');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000178a1', 'أدمن الحالات',   'lb-adm.dev@ibtekr.local', '0100000178a1', 'admin',            'active', '{}'),
  ('00000000-0000-4000-8000-0000000178a2', 'متابعة الحالات', 'lb-vf.dev@ibtekr.local',  '0100000178a2', 'vendors_followup', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000178a3', 'عمليات الحالات', 'lb-ops.dev@ibtekr.local', '0100000178a3', 'ops',              'active', '{}'),
  ('00000000-0000-4000-8000-0000000178a4', 'خدمة الحالات',   'lb-cs.dev@ibtekr.local',  '0100000178a4', 'cs',               'active', '{}');
insert into public.vendors (id, name, status, lead_days, joined_at, push_pending) values
  ('00000000-0000-4000-8000-0000000178d1', 'ورشة الحالات', 'active', 7, '2026-11-29', '[]'),
  ('00000000-0000-4000-8000-0000000178d2', 'ورشة الحالات التانية', 'leave', 7, '2026-11-29', '[]'),
  ('00000000-0000-4000-8000-0000000178d3', 'ورشة مؤرشفة', 'inactive', 7, '2026-11-29', '[]');
update public.vendors set archived_at = now() where id = '00000000-0000-4000-8000-0000000178d3';

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- ================================================================ grants and the seed (runner)

do $$ begin
  if (select array_agg(id order by sort) from public.vendor_labels where id in ('late', 'deposit', 'lost', 'exchange', 'waybill', 'new_products', 'price'))
     is distinct from array['late', 'deposit', 'lost', 'exchange', 'waybill', 'new_products', 'price'] then
    raise exception 'case the seven seeded labels in their order failed';
  end if;
  if (select name from public.vendor_labels where id = 'waybill') is distinct from 'إصدار بوليصة' then raise exception 'case a seeded name failed'; end if;
  if not has_column_privilege('authenticated', 'public.vendors', 'label', 'SELECT') or not has_column_privilege('authenticated', 'public.vendors', 'label_note', 'SELECT') then
    raise exception 'case the members read the label columns failed';
  end if;
  if has_column_privilege('authenticated', 'public.vendors', 'label', 'UPDATE') or has_table_privilege('authenticated', 'public.vendor_labels', 'INSERT')
     or has_table_privilege('authenticated', 'public.vendor_labels', 'UPDATE') or has_table_privilege('authenticated', 'public.vendor_labels', 'DELETE') then
    raise exception 'case the members never write the labels directly failed';
  end if;
  if has_function_privilege('anon', 'public.vendor_label_set(uuid, text, text)', 'execute') or has_function_privilege('anon', 'public.vendor_label_add(text)', 'execute')
     or has_function_privilege('anon', 'public.vendor_label_delete(text)', 'execute') or has_function_privilege('anon', 'public.vendor_label_rename(text, text)', 'execute') then
    raise exception 'case the functions are closed to anon failed';
  end if;
end $$;

-- ================================================================ ops (vendors.edit P): sets a label with a note, never adds one

select pg_temp.as_member('00000000-0000-4000-8000-0000000178a3');
do $$
declare d uuid := '00000000-0000-4000-8000-0000000178d1'; r jsonb; v record;
begin
  if (select count(*) from public.vendor_labels) < 7 then raise exception 'case ops reads the labels failed'; end if;
  r := public.vendor_label_set(d, 'deposit', '  عربون   500 ج.م  ');
  select status, label, label_note, label_at, label_by, push_pending into v from public.vendors where id = d;
  if v.label is distinct from 'deposit' or v.label_note is distinct from 'عربون 500 ج.م' or v.label_at is null or v.label_by is distinct from '00000000-0000-4000-8000-0000000178a3'::uuid then
    raise exception 'case ops sets «عربون» with its note failed: %', row_to_json(v);
  end if;
  if v.status is distinct from 'active' or v.push_pending is distinct from '[]'::jsonb then raise exception 'case the label never touches the status or the push failed'; end if;
  begin perform public.vendor_label_set(d, 'not_a_label', null); raise exception 'case an unknown label failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.vendor_label_set(d, 'late', repeat('x', 301)); raise exception 'case a note over 300 failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.vendor_label_set(d, 'late', 'a <b>'); raise exception 'case a note with < > failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.vendor_label_set('00000000-0000-4000-8000-0000000178ff', 'late', null); raise exception 'case an unknown maker failed';
  exception when sqlstate 'P0002' then null; end;
  begin perform public.vendor_label_set('00000000-0000-4000-8000-0000000178d3', 'late', null); raise exception 'case an archived maker failed';
  exception when insufficient_privilege then null; end;
  begin update public.vendors set label = 'late' where id = d; raise exception 'case a direct write of the label failed';
  exception when insufficient_privilege then null; end;
  begin perform public.vendor_label_add('حالة من العمليات'); raise exception 'case ops (vendors.edit P) adds a label failed';
  exception when insufficient_privilege then null; end;
  begin perform public.vendor_label_delete('late'); raise exception 'case ops deletes a label failed';
  exception when insufficient_privilege then null; end;
  -- the engine trusts the vendor.label rows: a member's own (log_activity / a direct insert) is refused — the functions write them
  begin perform public.log_activity('vendor.label', 'vendor', d::text, null, to_jsonb('deposit'::text)); raise exception 'case a spoofed vendor.label row by log_activity failed';
  exception when insufficient_privilege then null; end;
  begin insert into public.activity_log (action, entity, entity_id, new_value) values ('vendor.label.add', 'vendor_label', 'x', '"x"'::jsonb); raise exception 'case a spoofed vendor.label.add row failed';
  exception when insufficient_privilege then null; end;
  perform public.log_activity('vendor.update', 'vendor', d::text, null, to_jsonb('phone'::text)); -- the other vendor.* rows still go in
  -- none: the label and its note go
  perform public.vendor_label_set(d, null, 'ملحوظة تتشال');
  select label, label_note, label_at into v from public.vendors where id = d;
  if v.label is not null or v.label_note is not null or v.label_at is not null then raise exception 'case none clears the label and its note failed'; end if;
  perform public.vendor_label_set(d, 'late', null);
end $$;
reset role;

-- the activity rows (runner): the key only, never the note — three sets by ops (deposit, none, late)
do $$
declare n int;
begin
  select count(*) into n from public.activity_log where action = 'vendor.label' and entity_id = '00000000-0000-4000-8000-0000000178d1' and new_value = to_jsonb('deposit'::text);
  if n <> 1 then raise exception 'case one activity row with the key only failed (%)', n; end if;
  if (select count(*) from public.activity_log where action = 'vendor.label' and entity_id = '00000000-0000-4000-8000-0000000178d1') <> 3 then raise exception 'case three label rows failed'; end if;
  if exists (select 1 from public.activity_log where action = 'vendor.label' and new_value::text like '%500%') then raise exception 'case the note never in the log failed'; end if;
  if (select actor from public.activity_log where action = 'vendor.label' and entity_id = '00000000-0000-4000-8000-0000000178d1' order by id limit 1) is distinct from '00000000-0000-4000-8000-0000000178a3'::uuid then
    raise exception 'case the row names who set it failed';
  end if;
end $$;

-- ================================================================ cs (vendors.edit N): reads, never sets

select pg_temp.as_member('00000000-0000-4000-8000-0000000178a4');
do $$ begin
  if (select count(*) from public.vendor_labels) < 7 then raise exception 'case cs (vendors.view P) reads the labels failed'; end if;
  begin perform public.vendor_label_set('00000000-0000-4000-8000-0000000178d2', 'late', null); raise exception 'case cs sets a label failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ================================================================ vendors follow-up (vendors.edit F): adds a label

select pg_temp.as_member('00000000-0000-4000-8000-0000000178a2');
do $$
declare r jsonb; id2 text;
begin
  r := public.vendor_label_add('  مستني   صور ');
  id2 := r ->> 'id';
  if id2 !~ '^l_[0-9a-f]{10}$' or r ->> 'name' is distinct from 'مستني صور' then raise exception 'case a new label with its key failed: %', r; end if;
  if (select sort from public.vendor_labels where id = id2) <= 7 then raise exception 'case a new label goes last failed'; end if;
  begin perform public.vendor_label_add('مستني صور'); raise exception 'case a taken name failed';
  exception when unique_violation then null; end;
  begin perform public.vendor_label_add('عربون'); raise exception 'case a seeded name taken failed';
  exception when unique_violation then null; end;
  begin perform public.vendor_label_add('x'); raise exception 'case a one-letter name failed';
  exception when sqlstate '22023' then null; end;
  begin perform public.vendor_label_add('<b>حالة</b>'); raise exception 'case a name with < > failed';
  exception when sqlstate '22023' then null; end;
  perform public.vendor_label_set('00000000-0000-4000-8000-0000000178d2', id2, null);
  begin perform public.vendor_label_rename(id2, 'اسم تاني'); raise exception 'case only the admin renames failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ================================================================ the admin: rename, delete (off its makers, with the count)

select pg_temp.as_member('00000000-0000-4000-8000-0000000178a1');
do $$
declare id2 text := (select id from public.vendor_labels where name = 'مستني صور'); r jsonb;
begin
  r := public.vendor_label_rename(id2, 'مستني صور المنتجات');
  if (select name from public.vendor_labels where id = id2) is distinct from 'مستني صور المنتجات' then raise exception 'case rename failed'; end if;
  if (select label from public.vendors where id = '00000000-0000-4000-8000-0000000178d2') is distinct from id2 then raise exception 'case a rename keeps its makers failed'; end if;
  begin perform public.vendor_label_rename('late', 'عربون'); raise exception 'case a rename to a taken name failed';
  exception when unique_violation then null; end;
  perform public.vendor_label_set('00000000-0000-4000-8000-0000000178d1', id2, 'تجربة');
  r := public.vendor_label_delete(id2);
  if (r ->> 'makers')::int <> 2 then raise exception 'case delete counts its two makers failed: %', r; end if;
  if exists (select 1 from public.vendor_labels where id = id2) then raise exception 'case the label goes failed'; end if;
  if exists (select 1 from public.vendors where id in ('00000000-0000-4000-8000-0000000178d1', '00000000-0000-4000-8000-0000000178d2') and (label is not null or label_note is not null))
    then raise exception 'case its makers become «من غير حالة» failed'; end if;
  if (select status from public.vendors where id = '00000000-0000-4000-8000-0000000178d2') is distinct from 'leave' then raise exception 'case a delete never touches the status failed'; end if;
  begin perform public.vendor_label_delete('not_there'); raise exception 'case an unknown label to delete failed';
  exception when sqlstate 'P0002' then null; end;
  raise notice 'rls_vendor_labels: ok';
end $$;
reset role;

rollback;
