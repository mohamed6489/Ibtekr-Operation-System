-- Rule tests for 0292_count_cancel_stamp — who cancelled a count and when, for «جرد سابق»
-- (docs/superpowers/plans/2026-12-22-count-add-piece.md decision 8). Depends on 0001_identity … 0292.
--   * the stamp is the server's: a member's figures never land in cancelled_at / cancelled_by — on a new count, on an open one, or
--     when he cancels it (then: now, and himself); a paused count cancelled gets it too and loses the pause;
--   * a cancelled count keeps its stamp (no member write reaches a closed count); an approved one has none;
--   * the server writes what it writes (team_wipe nulls a member's reference), and a count it cancels without a stamp gets one;
--   * the backfill of 0292 (the same statement) takes the earliest «inventory.count.cancel» row after the count started.
-- Runs in one transaction and rolls back; prints NOTICE 'rls_count_cancel_stamp: ok' only if every case passed. Live-safe:
-- everything it makes (three made-up members, a lot, the counts, two log rows) is rolled back.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000000001d1', 'cancel-ops.dev@ibtekr.local', '01000001d01'),
  ('00000000-0000-4000-8000-0000000001d2', 'cancel-ops2.dev@ibtekr.local', '01000001d02'),
  ('00000000-0000-4000-8000-0000000001d3', 'cancel-adm.dev@ibtekr.local', '01000001d03');
insert into auth.identities (user_id, provider, provider_id, identity_data)
select u.id, 'email', u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email) from auth.users u
where u.id in ('00000000-0000-4000-8000-0000000001d1', '00000000-0000-4000-8000-0000000001d2', '00000000-0000-4000-8000-0000000001d3');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-0000000001d1', 'إلغاء جرد عمليات', 'cancel-ops.dev@ibtekr.local', '01000001d01', 'ops', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000001d2', 'إلغاء جرد عمليات 2', 'cancel-ops2.dev@ibtekr.local', '01000001d02', 'ops', 'active', '{}'),
  ('00000000-0000-4000-8000-0000000001d3', 'إلغاء جرد أدمن', 'cancel-adm.dev@ibtekr.local', '01000001d03', 'admin', 'active', '{}');

create temp table cancel_ids (k text primary key, v text) on commit drop;
grant all on cancel_ids to authenticated;

-- ================================================================ ops (inventory.edit F): a count, then «إلغاء الجرد»

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001d1","role":"authenticated"}', true);

do $$
declare l uuid; n bigint; p bigint;
begin
  insert into public.inv_lots (reason, status, sku, name, loc, cost) values ('متاح للبيع', 'متاح', 'IBT-CANCEL-01', 'قطعة إلغاء', 'T', 100) returning id into l;
  insert into public.inv_moves (lot_id, type, qty, label, reason) values (l, 'in', 2, 'دخول — للبيع', 'متاح للبيع');
  insert into cancel_ids values ('lot', l::text);
  -- a new count is never born cancelled, whatever the member sends
  insert into public.inv_counts (zone, cancelled_at, cancelled_by) values ('كل المخزن', '2020-01-01', '00000000-0000-4000-8000-0000000001d3') returning id into n;
  insert into cancel_ids values ('count', n::text);
  if (select cancelled_at from public.inv_counts where id = n) is not null or (select cancelled_by from public.inv_counts where id = n) is not null then
    raise exception 'case a new count has no cancel stamp failed';
  end if;
  insert into public.inv_count_lines (count_id, lot_id, system, counted) values (n, l, 0, 1);
  -- an open count takes no stamp either
  update public.inv_counts set note = 'ملاحظة', cancelled_at = '2020-01-01', cancelled_by = '00000000-0000-4000-8000-0000000001d3' where id = n;
  if (select cancelled_at from public.inv_counts where id = n) is not null or (select cancelled_by from public.inv_counts where id = n) is not null then
    raise exception 'case an open count takes no cancel stamp failed';
  end if;
  -- «إلغاء الجرد»: the server's time and the member himself — not the figures he sent
  update public.inv_counts set status = 'cancelled', cancelled_at = '2020-01-01', cancelled_by = '00000000-0000-4000-8000-0000000001d3' where id = n and status = 'open';
  if (select status from public.inv_counts where id = n) <> 'cancelled' then raise exception 'case the member cancels the count failed'; end if;
  if (select cancelled_at from public.inv_counts where id = n) < now() - interval '1 minute' then raise exception 'case the cancel is stamped with the server''s time failed'; end if;
  if (select cancelled_by from public.inv_counts where id = n) is distinct from '00000000-0000-4000-8000-0000000001d1' then raise exception 'case the cancel is stamped with the member failed'; end if;
  if (select approved_at from public.inv_counts where id = n) is not null then raise exception 'case a cancelled count is not approved failed'; end if;
  -- a paused count cancelled: the stamp, and the pause goes (0107)
  insert into public.inv_counts (zone) values ('T') returning id into p;
  insert into cancel_ids values ('paused', p::text);
  update public.inv_counts set paused_at = now() where id = p;
  update public.inv_counts set status = 'cancelled' where id = p;
  if (select cancelled_by from public.inv_counts where id = p) is distinct from '00000000-0000-4000-8000-0000000001d1' or (select cancelled_at from public.inv_counts where id = p) is null then
    raise exception 'case a paused count cancelled is stamped failed';
  end if;
  if (select paused_at from public.inv_counts where id = p) is not null then raise exception 'case a cancelled count is not paused failed'; end if;
end $$;

-- ================================================================ another member: a cancelled count keeps its stamp

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001d2","role":"authenticated"}', true);
do $$
declare n bigint := (select v::bigint from cancel_ids where k = 'count');
begin
  begin
    update public.inv_counts set cancelled_by = '00000000-0000-4000-8000-0000000001d2', cancelled_at = now() + interval '1 day' where id = n;
    raise exception 'case a cancelled count takes no member write failed';
  exception when insufficient_privilege then null;
  end;
  if (select cancelled_by from public.inv_counts where id = n) is distinct from '00000000-0000-4000-8000-0000000001d1' then raise exception 'case the cancel keeps who cancelled it failed'; end if;
  if (select cancelled_at from public.inv_counts where id = n) > now() then raise exception 'case the cancel keeps its time failed'; end if;
end $$;

-- ================================================================ admin: an approved count has no cancel stamp

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000001d3","role":"authenticated"}', true);
do $$
declare l uuid := (select v::uuid from cancel_ids where k = 'lot'); a bigint; r int;
begin
  insert into public.inv_counts (zone) values ('كل المخزن') returning id into a;
  insert into cancel_ids values ('approved', a::text);
  insert into public.inv_count_lines (count_id, lot_id, system, counted) values (a, l, 0, 2);
  r := public.inv_count_approve(a);
  if (select status from public.inv_counts where id = a) <> 'approved' then raise exception 'case the count is approved failed'; end if;
  if (select cancelled_at from public.inv_counts where id = a) is not null or (select cancelled_by from public.inv_counts where id = a) is not null then
    raise exception 'case an approved count has no cancel stamp failed';
  end if;
end $$;

-- ================================================================ the server: writes what it writes; a cancel of its own is stamped

reset role;
select set_config('request.jwt.claims', '{}', true);
do $$
declare n bigint := (select v::bigint from cancel_ids where k = 'count'); s bigint; b bigint; started timestamptz;
begin
  -- team_wipe nulls a member's reference: it stays null
  update public.inv_counts set cancelled_by = null where id = n;
  if (select cancelled_by from public.inv_counts where id = n) is not null then raise exception 'case the server nulls cancelled_by failed'; end if;
  if (select cancelled_at from public.inv_counts where id = n) is null then raise exception 'case the server keeps cancelled_at failed'; end if;
  -- a count the server cancels with no stamp gets one
  insert into public.inv_counts (zone) values ('R') returning id into s;
  update public.inv_counts set status = 'cancelled' where id = s;
  if (select cancelled_at from public.inv_counts where id = s) is null then raise exception 'case a server cancel is stamped failed'; end if;
  -- the backfill of 0292: a cancelled count with no stamp takes the earliest «inventory.count.cancel» row after it started
  insert into public.inv_counts (zone) values ('P') returning id into b;
  update public.inv_counts set status = 'cancelled' where id = b;
  update public.inv_counts set cancelled_at = null, cancelled_by = null where id = b;
  started := (select started_at from public.inv_counts where id = b);
  -- activity_log_actor (0002) stamps actor and at on insert; the server sets the ones of the case after
  insert into public.activity_log (action, entity, entity_id, new_value) values
    ('inventory.count.cancel', 'inventory', b::text, to_jsonb('early'::text)),
    ('inventory.count.cancel', 'inventory', b::text, to_jsonb('first'::text)),
    ('inventory.count.cancel', 'inventory', b::text, to_jsonb('later'::text));
  update public.activity_log set at = started - interval '1 hour', actor = '00000000-0000-4000-8000-0000000001d3'
   where action = 'inventory.count.cancel' and entity_id = b::text and new_value = to_jsonb('early'::text);
  update public.activity_log set at = started + interval '5 minutes', actor = '00000000-0000-4000-8000-0000000001d2'
   where action = 'inventory.count.cancel' and entity_id = b::text and new_value = to_jsonb('first'::text);
  update public.activity_log set at = started + interval '9 minutes', actor = '00000000-0000-4000-8000-0000000001d1'
   where action = 'inventory.count.cancel' and entity_id = b::text and new_value = to_jsonb('later'::text);
  update public.inv_counts c set cancelled_at = a.at, cancelled_by = a.actor
    from (select distinct on (x.id) x.id, l.at, l.actor
            from public.inv_counts x
            join public.activity_log l on l.entity_id = x.id::text
           where x.status = 'cancelled' and x.cancelled_at is null
             and l.action = 'inventory.count.cancel' and l.entity = 'inventory' and l.actor is not null and l.at >= x.started_at
           order by x.id, l.at) a
   where c.id = a.id and c.status = 'cancelled' and c.cancelled_at is null;
  if (select cancelled_by from public.inv_counts where id = b) is distinct from '00000000-0000-4000-8000-0000000001d2' then raise exception 'case the backfill takes the first cancel after the start failed'; end if;
  if (select cancelled_at from public.inv_counts where id = b) <> started + interval '5 minutes' then raise exception 'case the backfill takes its time failed'; end if;
end $$;

do $$ begin raise notice 'rls_count_cancel_stamp: ok'; end $$;
rollback;
