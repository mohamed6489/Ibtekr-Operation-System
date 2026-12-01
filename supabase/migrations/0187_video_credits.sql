-- 0187 — the video tools that bill in credits on a monthly cap of their own (Safwat 30 Nov — «سقف كريدت شهري»;
-- docs/superpowers/plans/2026-11-30-video-tools.md decisions 5 and 12).
-- * ai_runs.tool: the video tool a run spent on (higgsfield · magnific · veo …; null = everything before, and every non-video run).
-- * ai_video_credits_start(row, tool, cap, credits, throttle, window): the reservation of a clip's credits before the tool is
--   called — the same lock and throttle as ai_run_start / ai_image_run_start; over the tool's monthly cap (settings «ai»
--   video_credits.<tool>, the server passes it) = a 'cap' row and nothing called. The month is Cairo's.
-- * ai_video_credits_used(tool): the credits of this Cairo month on that tool (the cost line before «ولّد»).
-- * ai_month_credits() (the image credits cap, 0025) no longer counts the video runs — a tool's credits are its own cap's.
-- All for the server only (service_role). Re-runnable. Depends on 0024, 0025, 0049, 0126.

alter table public.ai_runs add column if not exists tool text;
do $$ begin
  alter table public.ai_runs add constraint ai_runs_tool_check check (tool is null or tool ~ '^[a-z0-9_]{1,20}$');
exception when duplicate_object then null; end $$;
create index if not exists ai_runs_tool_idx on public.ai_runs (tool, created_at desc) where tool is not null;

create or replace function public.ai_month_credits()
returns bigint
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(credits), 0)::bigint from public.ai_runs
  where action = 'image' and coalesce(source, '') <> 'video'
    and created_at >= (date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo')
$$;
revoke execute on function public.ai_month_credits() from public, anon;
grant execute on function public.ai_month_credits() to authenticated, service_role;

create or replace function public.ai_video_credits_used(p_tool text)
returns bigint
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(credits), 0)::bigint from public.ai_runs
  where tool = p_tool and status <> 'cap'
    and created_at >= (date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo')
$$;
revoke execute on function public.ai_video_credits_used(text) from public, anon, authenticated;
grant execute on function public.ai_video_credits_used(text) to service_role;

create or replace function public.ai_video_credits_start(p_row jsonb, p_tool text, p_cap int, p_credits int, p_throttle int, p_window_minutes int)
returns jsonb
language plpgsql volatile security invoker set search_path = public as $$
declare
  v_by uuid := nullif(p_row ->> 'created_by', '')::uuid;
  v_id bigint;
begin
  if p_tool is null or p_tool !~ '^[a-z0-9_]{1,20}$' then raise exception 'invalid: tool' using errcode = '22023'; end if;
  -- the same lock as ai_run_start (0024): one reservation at a time, content, image or video
  perform pg_advisory_xact_lock(hashtext('public.ai_run_start'));
  if v_by is not null and p_throttle is not null and (
       select count(*) from public.ai_runs
       where created_by = v_by and created_at >= now() - make_interval(mins => coalesce(p_window_minutes, 10))
     ) >= p_throttle then
    return jsonb_build_object('result', 'busy');
  end if;
  if p_cap is not null and public.ai_video_credits_used(p_tool) + greatest(coalesce(p_credits, 0), 0) > p_cap then
    insert into public.ai_runs (created_by, action, source, label, tool, status, error, credits, cost_usd)
    values (v_by, 'image', 'video', p_row ->> 'label', p_tool, 'cap', 'ai_cap', 0, 0)
    returning id into v_id;
    return jsonb_build_object('result', 'cap', 'id', v_id, 'used', public.ai_video_credits_used(p_tool));
  end if;
  insert into public.ai_runs (created_by, action, source, label, tool, status, credits, cost_usd)
  values (v_by, 'image', 'video', p_row ->> 'label', p_tool, 'pending', greatest(coalesce(p_credits, 0), 0), 0)
  returning id into v_id;
  return jsonb_build_object('result', 'ok', 'id', v_id);
end $$;
revoke execute on function public.ai_video_credits_start(jsonb, text, int, int, int, int) from public, anon, authenticated;
grant execute on function public.ai_video_credits_start(jsonb, text, int, int, int, int) to service_role;
