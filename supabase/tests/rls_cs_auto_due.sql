-- Tests for 0299 (the usage plan's decision 23): public.cs_auto_due() — cs-auto-tick calls cs-auto only when it is true.
--   * nothing to do → false: no rule working, the old switch off, no approval to watch, no reply held;
--   * each of the four questions alone → true: a rule enabled or asking for the silence's ticket; settings «cs».auto.live exactly true
--     (a string «true» is not — settingsOf); an approval pending / approved / not told yet (a told one is not); a reply held at a
--     number's cap (another held code is not);
--   * a member cannot call it (service_role and the cron's owner only).
-- Depends on 0001 … 0299. One transaction, rolled back.
begin;
-- a clean start whatever the migrations seeded
update public.cs_auto_rules set enabled = false, ticket_if_silent = false where true;
update public.settings set data = data - 'auto' where section = 'cs';
delete from public.ar_approvals where true;
delete from public.ar_runs where true;
do $$
declare r uuid; a uuid;
begin
  if public.cs_auto_due() then raise exception 'case nothing to do failed'; end if;

  -- a rule: off and not asking for the silence's ticket = nothing; enabled or asking = due
  insert into public.cs_auto_rules (name, event, action) values ('اختبار', 'first', 'ticket') returning id into r;
  if public.cs_auto_due() then raise exception 'case a rule off failed'; end if;
  update public.cs_auto_rules set enabled = true where id = r;
  if not public.cs_auto_due() then raise exception 'case a rule enabled failed'; end if;
  update public.cs_auto_rules set enabled = false, ticket_if_silent = true where id = r;
  if not public.cs_auto_due() then raise exception 'case the silence''s ticket failed'; end if;
  update public.cs_auto_rules set ticket_if_silent = false where id = r;

  -- the old rules' switch: exactly true only
  insert into public.settings (section, data) values ('cs', '{"auto":{"live":"true"}}')
    on conflict (section) do update set data = public.settings.data || '{"auto":{"live":"true"}}';
  if public.cs_auto_due() then raise exception 'case a string switch failed'; end if;
  update public.settings set data = jsonb_set(data, '{auto,live}', 'true') where section = 'cs';
  if not public.cs_auto_due() then raise exception 'case the switch on failed'; end if;
  update public.settings set data = data - 'auto' where section = 'cs';
  if public.cs_auto_due() then raise exception 'case the switch off again failed'; end if;

  -- an approval: pending / approved / not told = due; expired and told = nothing
  insert into public.ar_approvals (aud, title, status, told) values ('customers', 'طلب', 'expired', 'expired') returning id into a;
  if public.cs_auto_due() then raise exception 'case a told approval failed'; end if;
  update public.ar_approvals set told = null where id = a;
  if not public.cs_auto_due() then raise exception 'case not told yet failed'; end if;
  update public.ar_approvals set status = 'pending' where id = a;
  if not public.cs_auto_due() then raise exception 'case pending failed'; end if;
  update public.ar_approvals set status = 'approved', told = 'approved' where id = a;
  if not public.cs_auto_due() then raise exception 'case approved failed'; end if;
  update public.ar_approvals set status = 'done', told = 'done' where id = a;
  if public.cs_auto_due() then raise exception 'case done and told failed'; end if;

  -- a reply held at the cap = due; another held code = nothing
  insert into public.ar_runs (aud, what, result, code) values ('customers', 'reply', 'held', 'hours');
  if public.cs_auto_due() then raise exception 'case another held code failed'; end if;
  insert into public.ar_runs (aud, what, result, code, meta) values ('customers', 'reply', 'held', 'cap', '{"due":"2026-12-25T07:00:00Z"}');
  if not public.cs_auto_due() then raise exception 'case a reply held at the cap failed'; end if;
end $$;

-- a member cannot call it
set local role authenticated;
do $$
begin
  begin
    perform public.cs_auto_due();
    raise exception 'case a member calls it failed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role service_role;
do $$ begin perform public.cs_auto_due(); end $$;
reset role;
do $$ begin raise notice 'rls_cs_auto_due: ok'; end $$;
rollback;
