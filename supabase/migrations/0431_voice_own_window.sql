-- 0431 — «البائع الذكي»: the voice's files are counted in a window of their own (Safwat 29 Dec — «… لغاية ما تولد صوت … ويطلع الاصوات»; the plan
-- docs/superpowers/plans/2026-12-26-smart-seller.md «التاسك 5»). A line's audio is a row of ai_runs, and one catalogue is hundreds of lines an hour: the
-- content, image and video tools counted those rows in the member's own limit (60 in 10 minutes), so whoever ran the voices was «busy» in every
-- assistant till the run was over — and an hour of writing held the voices back the same way. The three now count every run but the voice's, and
-- ai_voice_take the voice's alone. Nothing else in the four is changed (their last definitions: 0024 · 0025 · 0187 · 0316), and their grants stay.

create or replace function public.ai_run_start(p_row jsonb, p_cap numeric, p_reserve numeric, p_throttle int, p_window_minutes int)
returns jsonb
language plpgsql volatile security invoker set search_path = public as $$
declare
  v_by uuid := nullif(p_row ->> 'created_by', '')::uuid;
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('public.ai_run_start'));
  if v_by is not null and p_throttle is not null and (
       select count(*) from public.ai_runs
       where created_by = v_by and created_at >= now() - make_interval(mins => coalesce(p_window_minutes, 10)) and action <> 'voice'
     ) >= p_throttle then
    return jsonb_build_object('result', 'busy');
  end if;
  if p_cap is not null and public.ai_month_cost() + coalesce(p_reserve, 0) > p_cap then
    insert into public.ai_runs (created_by, action, source, label, product_id, batch_id, item_index, model, status, error)
    values (v_by, p_row ->> 'action', p_row ->> 'source', p_row ->> 'label', (p_row ->> 'product_id')::bigint, (p_row ->> 'batch_id')::uuid,
            (p_row ->> 'item_index')::int, p_row ->> 'model', 'cap', 'ai_cap')
    returning id into v_id;
    return jsonb_build_object('result', 'cap', 'id', v_id);
  end if;
  insert into public.ai_runs (created_by, action, source, label, product_id, batch_id, item_index, model, status, cost_usd)
  values (v_by, p_row ->> 'action', p_row ->> 'source', p_row ->> 'label', (p_row ->> 'product_id')::bigint, (p_row ->> 'batch_id')::uuid,
          (p_row ->> 'item_index')::int, p_row ->> 'model', 'pending', coalesce(p_reserve, 0))
  returning id into v_id;
  return jsonb_build_object('result', 'ok', 'id', v_id);
end $$;

create or replace function public.ai_image_run_start(p_row jsonb, p_cap_credits int, p_credits int, p_cost numeric, p_throttle int, p_window_minutes int)
returns jsonb
language plpgsql volatile security invoker set search_path = public as $$
declare
  v_by uuid := nullif(p_row ->> 'created_by', '')::uuid;
  v_id bigint;
begin
  -- the same lock as ai_run_start (0024): one reservation at a time, content or image
  perform pg_advisory_xact_lock(hashtext('public.ai_run_start'));
  if v_by is not null and p_throttle is not null and (
       select count(*) from public.ai_runs
       where created_by = v_by and created_at >= now() - make_interval(mins => coalesce(p_window_minutes, 10)) and action <> 'voice'
     ) >= p_throttle then
    return jsonb_build_object('result', 'busy');
  end if;
  if p_cap_credits is not null and public.ai_month_credits() + coalesce(p_credits, 0) > p_cap_credits then
    insert into public.ai_runs (created_by, action, source, label, product_id, batch_id, item_index, model, status, error, credits, cost_usd)
    values (v_by, 'image', p_row ->> 'source', p_row ->> 'label', (p_row ->> 'product_id')::bigint, (p_row ->> 'batch_id')::uuid,
            (p_row ->> 'item_index')::int, p_row ->> 'model', 'cap', 'ai_cap', 0, 0)
    returning id into v_id;
    return jsonb_build_object('result', 'cap', 'id', v_id);
  end if;
  insert into public.ai_runs (created_by, action, source, label, product_id, batch_id, item_index, model, status, credits, cost_usd)
  values (v_by, 'image', p_row ->> 'source', p_row ->> 'label', (p_row ->> 'product_id')::bigint, (p_row ->> 'batch_id')::uuid,
          (p_row ->> 'item_index')::int, p_row ->> 'model', 'pending', greatest(coalesce(p_credits, 0), 0), greatest(coalesce(p_cost, 0), 0))
  returning id into v_id;
  return jsonb_build_object('result', 'ok', 'id', v_id);
end $$;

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
       where created_by = v_by and created_at >= now() - make_interval(mins => coalesce(p_window_minutes, 10)) and action <> 'voice'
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

create or replace function public.ai_voice_take(p_row jsonb, p_chars int, p_cap int, p_throttle int, p_window_minutes int)
returns jsonb
language plpgsql volatile security invoker set search_path = public as $$
declare
  v_by uuid := nullif(p_row ->> 'created_by', '')::uuid;
  v_voice text := nullif(p_row ->> 'voice', '');
  v_id bigint;
begin
  if p_chars is null or p_chars < 1 or p_chars > 600 then raise exception 'invalid: chars' using errcode = '22023'; end if;
  if v_voice is null or v_voice !~ '^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,20}Neural$' then raise exception 'invalid: voice' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('public.ai_run_start'));
  if v_by is not null and p_throttle is not null and (
       select count(*) from public.ai_runs
       where created_by = v_by and created_at >= now() - make_interval(mins => coalesce(p_window_minutes, 10)) and action = 'voice'
     ) >= p_throttle then
    return jsonb_build_object('result', 'busy');
  end if;
  if p_cap is not null and public.ai_voice_chars_used() + p_chars > p_cap then
    insert into public.ai_runs (created_by, action, source, label, tool, model, status, error, credits, cost_usd)
    values (v_by, 'voice', 'voice', 'seller-voice', 'seller_voice', lower(v_voice), 'cap', 'ai_cap', 0, 0)
    returning id into v_id;
    return jsonb_build_object('result', 'cap', 'id', v_id, 'used', public.ai_voice_chars_used());
  end if;
  insert into public.ai_runs (created_by, action, source, label, tool, model, status, credits, cost_usd)
  values (v_by, 'voice', 'voice', 'seller-voice', 'seller_voice', lower(v_voice), 'pending', p_chars, 0)
  returning id into v_id;
  return jsonb_build_object('result', 'ok', 'id', v_id);
end $$;
