-- Tests for 0187 (Safwat 30 Nov — «سقف كريدت شهري»; docs/superpowers/plans/2026-11-30-video-tools.md decisions 5 and 12):
--   * ai_video_credits_start reserves a clip's credits on its tool's monthly cap — over it = a 'cap' row at 0 credits and nothing
--     reserved; another tool's credits and the image credits never count; the throttle answers busy; a bad tool is refused (22023);
--   * ai_video_credits_used is this Cairo month's credits on the tool (the 'cap' rows left out);
--   * ai_month_credits (the image cap) no longer counts a video run;
--   * the server's only: a member (or anon) cannot call either function.
-- Depends on 0001 … 0187. One transaction, rolled back; NOTICE 'rls_video_credits: ok' only if every case passed. Live-safe: the tool
-- names here (vtest_*) are made up, so whatever the live project spent this month is never counted.

begin;

insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000187a01', 'vc-mkt.dev@ibtekr.local', '0100187a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000187a01', 'كامبين الكريدت', 'vc-mkt.dev@ibtekr.local', '0100187a01', 'viewer', 'active', '{"marketing.view":"F","marketing.create":"F"}');

do $$
declare r jsonb; img0 bigint; n int;
  row1 jsonb := '{"created_by":"00000000-0000-4000-8000-000000187a01","label":"فيديو 1 · المشهد 1"}';
begin
  -- the server's only
  if has_function_privilege('authenticated', 'public.ai_video_credits_start(jsonb, text, int, int, int, int)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ai_video_credits_start(jsonb, text, int, int, int, int)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.ai_video_credits_start(jsonb, text, int, int, int, int)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.ai_video_credits_used(text)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.ai_video_credits_used(text)', 'EXECUTE') then
    raise exception 'case the video credits functions are the server''s only failed';
  end if;
  img0 := public.ai_month_credits();
  -- within the cap: a pending video row on its tool with the credits
  r := public.ai_video_credits_start(row1, 'vtest_hf', 100, 60, 60, 10);
  if r ->> 'result' <> 'ok' or not exists (select 1 from public.ai_runs where id = (r ->> 'id')::bigint and status = 'pending' and credits = 60
       and tool = 'vtest_hf' and action = 'image' and source = 'video' and label = 'فيديو 1 · المشهد 1') then
    raise exception 'case a clip within the cap is reserved failed (%)', r;
  end if;
  if public.ai_video_credits_used('vtest_hf') <> 60 then raise exception 'case the month counts the reserved credits failed (%)', public.ai_video_credits_used('vtest_hf'); end if;
  -- over the cap: 60 + 50 > 100 → a cap row at 0 credits, nothing reserved
  r := public.ai_video_credits_start(row1, 'vtest_hf', 100, 50, 60, 10);
  if r ->> 'result' <> 'cap' or (r ->> 'used')::int <> 60
     or not exists (select 1 from public.ai_runs where id = (r ->> 'id')::bigint and status = 'cap' and error = 'ai_cap' and credits = 0 and tool = 'vtest_hf') then
    raise exception 'case over the cap is refused with a cap row failed (%)', r;
  end if;
  if public.ai_video_credits_used('vtest_hf') <> 60 then raise exception 'case a cap row adds nothing failed'; end if;
  -- up to the cap exactly: 60 + 40 = 100 → reserved
  r := public.ai_video_credits_start(row1, 'vtest_hf', 100, 40, 60, 10);
  if r ->> 'result' <> 'ok' or public.ai_video_credits_used('vtest_hf') <> 100 then raise exception 'case up to the cap exactly is reserved failed (%)', r; end if;
  -- another tool's credits are its own; no cap = reserved whatever
  r := public.ai_video_credits_start(row1, 'vtest_mg', 30, 30, 60, 10);
  if r ->> 'result' <> 'ok' or public.ai_video_credits_used('vtest_mg') <> 30 or public.ai_video_credits_used('vtest_hf') <> 100 then
    raise exception 'case each tool its own cap failed (%)', r;
  end if;
  r := public.ai_video_credits_start(row1, 'vtest_hf', null, 500, 60, 10);
  if r ->> 'result' <> 'ok' then raise exception 'case no cap reserves failed (%)', r; end if;
  -- the image cap never counts a video run
  if public.ai_month_credits() <> img0 then raise exception 'case the image credits leave the video runs out failed (% / %)', public.ai_month_credits(), img0; end if;
  insert into public.ai_runs (created_by, action, source, label, status, credits, cost_usd) values ('00000000-0000-4000-8000-000000187a01', 'image', 'campaign', 'صورة', 'ok', 7, 0);
  if public.ai_month_credits() <> img0 + 7 then raise exception 'case an image run still counts failed'; end if;
  -- the throttle: the member has 6 runs now (5 reserved + the cap row) — a throttle of 6 → busy, no row
  select count(*) into n from public.ai_runs;
  r := public.ai_video_credits_start(row1, 'vtest_hf', null, 1, 6, 10);
  if r ->> 'result' <> 'busy' or (select count(*) from public.ai_runs) <> n then raise exception 'case the throttle answers busy with no row failed (%)', r; end if;
  -- a bad tool name is refused
  begin perform public.ai_video_credits_start(row1, 'Higgs Field', 10, 1, 60, 10); raise exception 'case a bad tool is refused failed'; exception when invalid_parameter_value then null; end;
  begin insert into public.ai_runs (action, source, status, tool) values ('image', 'video', 'ok', 'bad tool!'); raise exception 'case the tool column is checked failed'; exception when check_violation then null; end;
end $$;

-- a member reads neither function
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000187a01","role":"authenticated"}';
do $$ begin
  begin perform public.ai_video_credits_used('vtest_hf'); raise exception 'case a member reads no tool credits failed'; exception when insufficient_privilege then null; end;
  begin perform public.ai_video_credits_start('{}'::jsonb, 'vtest_hf', 1, 1, 60, 10); raise exception 'case a member reserves nothing failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_video_credits: ok'; end $$;

rollback;
