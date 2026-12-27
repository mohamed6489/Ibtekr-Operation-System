-- 0316 — the «البائع الذكي»'s voice files (Safwat 27 Dec, brief «brief-azure-voice.md» §3; docs/superpowers/plans/2026-12-26-smart-seller.md
-- «التاسك 5»): one audio file for every line the seller says, generated once on the server and served as a link — no call to Azure with a
-- visitor's page.
--   * seller_voice — one row a line: the product, the language, the fingerprint of the exact words + the exact voice it was made from, the
--     file's path in the private bucket «seller-voice», its characters and when. The words themselves are never copied here: the row is a
--     cache key beside the line, so a line edited (or a voice changed) leaves the old row pointing at a file the public read no longer
--     matches — it is regenerated, never served as if it were the new words.
--   * ai_runs — the log of every generation: action 'voice' (the check widened), the tool 'seller_voice', the characters in `credits` (the
--     same column the video tools bill their units in), the voice in `model`, the run's id in the page's progress. No text, ever.
--   * ai_voice_chars_used() / ai_voice_take() — the month's characters against a cap, with the same lock, throttle and «cap» row as the
--     video tools (0187). The cap itself is read by the server from settings «ai» { voice_chars } and passed in.
--   * seller_voice_stats() — what the page shows: how many lines have audio, the month's characters, the cap.
-- The bucket is private: the public reads a signed link from `imagine` (never a public URL), so an unlinked or paused Azure card leaves
-- nothing reachable. Re-runnable.

create table if not exists public.seller_voice (
  product_id bigint not null references public.products (id) on delete cascade,
  lang text not null check (lang in ('ar', 'en')),
  text_hash text not null check (text_hash ~ '^[0-9a-f]{16,32}$'),
  voice text not null check (voice ~ '^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,20}Neural$'),
  path text not null check (path ~ '^[a-z]{2}/[0-9]{1,12}-[0-9a-f]{8,32}\.mp3$'),
  chars int not null check (chars between 1 and 600),
  at timestamptz not null default now(),
  primary key (product_id, lang)
);
alter table public.seller_voice enable row level security;
revoke all on public.seller_voice from anon, authenticated;
grant all on public.seller_voice to service_role;
-- no select policy on purpose: the store's script reads the link from `imagine` (service role), and the page reads the counts from
-- seller_voice_stats(). A member's own session cannot read the table or the bucket.

-- ---------------------------------------------------------------- the bucket (private; only the server writes and signs it)
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and to_regclass('storage.buckets') is not null then
    execute $s$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
               values ('seller-voice', 'seller-voice', false, 2097152, '{audio/mpeg}')
               on conflict (id) do nothing$s$;
  end if;
end
$storage$;

-- ---------------------------------------------------------------- ai_runs: the voice's own action
alter table public.ai_runs drop constraint if exists ai_runs_action_check;
alter table public.ai_runs add constraint ai_runs_action_check check (action in ('write', 'studio', 'image', 'marketing', 'assistant', 'voice'));

create or replace function public.ai_voice_chars_used() returns bigint
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(credits), 0)::bigint from public.ai_runs
  where tool = 'seller_voice' and status <> 'cap'
    and created_at >= (date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo')
$$;
revoke execute on function public.ai_voice_chars_used() from public, anon, authenticated;
grant execute on function public.ai_voice_chars_used() to service_role;

-- the reservation of one line's characters before Azure is called: over the month's cap = a 'cap' row and nothing called (the same
-- lock and throttle as ai_run_start / ai_video_credits_start, so one generation at a time across content, image, video and voice)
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
       where created_by = v_by and created_at >= now() - make_interval(mins => coalesce(p_window_minutes, 10))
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
revoke execute on function public.ai_voice_take(jsonb, int, int, int, int) from public, anon, authenticated;
grant execute on function public.ai_voice_take(jsonb, int, int, int, int) to service_role;

-- what the page shows beside «ولّد أصوات السطور»: the lines that have audio, the month's characters, the cap. Editors of «تخيّل» or
-- anyone who sees the products reads it; nothing of a visitor and no words are in it.
create or replace function public.seller_voice_stats(p_cap int default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.imagine_can_edit() or public.has_perm('products.view') <> 'N' then
    jsonb_build_object('done', (select count(*) from public.seller_voice),
      'chars_used', public.ai_voice_chars_used(), 'cap', p_cap,
      'last_at', (select max(at) from public.seller_voice))
  end
$$;
revoke execute on function public.seller_voice_stats(int) from public, anon;
grant execute on function public.seller_voice_stats(int) to authenticated, service_role;
