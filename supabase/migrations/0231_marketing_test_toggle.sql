-- 0231 — «اختبار» a switch on the campaign itself (phase ي1 — Safwat 6 Dec: «عايز زر الاختبار اللي فوق ف الكامبين ده يبقي toggle …
-- بحيث اقدر اقفل او افتح الاختبار ف اي وقت»; his answers: turned off = what was made in the test is taken out and made again for real,
-- the texts stay; turned on over posts in the plan = those posts paused, resumed by hand once the test is off).
-- * mkt_campaigns.test_since: when the test was last turned on (the server's — set by mkt_campaign_test_set only).
-- * mkt_campaigns.test_wiped: the files the server made while it was a test one, taken out of the campaign when it was turned off —
--   never published (mkt_posts_test_files refuses a row carrying one, whoever writes it). The server's.
-- * mkt_campaign_test_set(campaign, on) — anyone who makes campaigns (marketing.create = F), the campaign not archived:
--   on  — the admin's switch on (mkt_test_mode); state.test = true; the campaign's posts «مجدول» / «فشل» not being published → «متوقف».
--   off — the files the server wrote for it since test_since (gen- / edit- / end- / vid- that are not the member's own uploads) are taken
--         out of its state (each path → null), its pieces back to not approved / not assembled, its video jobs of that time deleted,
--         the paths kept in test_wiped; state.test = false, test_used = false. Returns the new state (the page takes it as it is).
-- * The 0229 / 0230 triggers keep refusing a member's own write that turns the test on or off around them (the function passes them).
-- Re-runnable; no data dropped.

alter table public.mkt_campaigns add column if not exists test_since timestamptz;
alter table public.mkt_campaigns add column if not exists test_wiped text[] not null default '{}';
-- the members' column grants of 0049 stay as they are: both columns are the server's

-- the two guards pass a write made by mkt_campaign_test_set (its transaction-local mark)
create or replace function public.mkt_campaigns_test_keep() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('ibtekr.test_set', true), '') = '1' then return new; end if;
  if old.test_used and coalesce(new.state ->> 'test', '') <> 'true' then
    raise exception 'test campaign' using errcode = '42501';
  end if;
  if new.test_used is distinct from old.test_used and new.test_used = false then
    raise exception 'test campaign' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.mkt_campaigns_test_keep() from public, anon, authenticated;

create or replace function public.mkt_campaigns_test_start() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('ibtekr.test_set', true), '') = '1' then return new; end if;
  if coalesce(new.state ->> 'test', '') <> 'true' then return new; end if;
  if tg_op = 'UPDATE' and coalesce(old.state ->> 'test', '') = 'true' then return new; end if;
  if not coalesce((select (data ->> 'on') = 'true' from public.settings where section = 'test'), false) then
    raise exception 'invalid: test' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and exists (select 1 from public.mkt_posts p where p.campaign_id = new.id and p.status <> 'اتحذف') then
    raise exception 'invalid: test' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function public.mkt_campaigns_test_start() from public, anon, authenticated;

-- a post never carries a file made in a test (a path the member wrote back into the state by hand, or one sent to the plan)
create or replace function public.mkt_posts_test_files() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.mkt_campaigns c where c.id = new.campaign_id and c.test_wiped && coalesce(new.images, '{}')) then
    raise exception 'invalid: test' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists mkt_posts_test_files on public.mkt_posts;
create trigger mkt_posts_test_files before insert or update of images on public.mkt_posts for each row execute function public.mkt_posts_test_files();
revoke execute on function public.mkt_posts_test_files() from public, anon, authenticated;

create or replace function public.mkt_campaign_test_set(p_campaign uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.mkt_campaigns; v_txt text; v_state jsonb; v_paths text[] := '{}'; v_p text; v_n int := 0; v_pieces jsonb;
begin
  if public.has_perm('marketing.create') <> 'F' then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_on is null then raise exception 'invalid: on' using errcode = '22023'; end if;
  select * into c from public.mkt_campaigns where id = p_campaign for update;
  if not found or c.archived_at is not null then raise exception 'not found' using errcode = 'P0002'; end if;
  perform set_config('ibtekr.test_set', '1', true);
  if p_on then
    if not public.mkt_test_mode() then raise exception 'invalid: switch' using errcode = '22023'; end if;
    if coalesce(c.state ->> 'test', '') = 'true' then return jsonb_build_object('state', c.state, 'paused', 0); end if;
    update public.mkt_posts p set status = 'متوقف', updated_by = auth.uid(), updated_at = now()
      where p.campaign_id = p_campaign and p.status in ('مجدول', 'فشل') and not public.mkt_busy(p);
    get diagnostics v_n = row_count;
    update public.mkt_campaigns set state = jsonb_set(coalesce(state, '{}'::jsonb), '{test}', 'true'::jsonb), test_since = now()
      where id = p_campaign returning state into v_state;
    perform set_config('ibtekr.test_set', '', true);
    return jsonb_build_object('state', v_state, 'paused', v_n);
  end if;
  if coalesce(c.state ->> 'test', '') <> 'true' and not c.test_used then
    perform set_config('ibtekr.test_set', '', true);
    return jsonb_build_object('state', c.state, 'wiped', 0);
  end if;
  -- the files the server wrote for the campaign since the test was turned on (the member's uploads — up- / src- / pub- / a vid-…-up
  -- audio — are real and stay)
  if c.test_used then
    select coalesce(array_agg(o.name), '{}') into v_paths from storage.objects o
      where o.bucket_id = 'marketing' and o.name like p_campaign::text || '/%'
        and o.name ~ ('^' || p_campaign::text || '/(gen|edit|end|vid)-')
        and o.name !~ ('^' || p_campaign::text || '/vid-[A-Z][0-9]{1,2}-up')
        and (c.test_since is null or o.created_at >= c.test_since);
  end if;
  v_txt := coalesce(c.state, '{}'::jsonb)::text;
  foreach v_p in array v_paths loop v_txt := replace(v_txt, to_jsonb(v_p)::text, 'null'); end loop;
  v_state := v_txt::jsonb;
  if c.test_used then
    -- every piece back to «not approved / not assembled», a storyboard's approval asked again
    select coalesce(jsonb_agg(case when jsonb_typeof(x) = 'object'
        then x || jsonb_build_object('approved', false, 'assembled', false)
          || (case when jsonb_typeof(x -> 'board') = 'object' then jsonb_build_object('board', (x -> 'board') || '{"ok": false}'::jsonb) else '{}'::jsonb end)
        else x end order by o), '[]'::jsonb)
      into v_pieces from jsonb_array_elements(coalesce(v_state -> 'pieces', '[]'::jsonb)) with ordinality as t(x, o);
    if jsonb_typeof(v_state -> 'pieces') = 'array' then v_state := jsonb_set(v_state, '{pieces}', v_pieces); end if;
    delete from public.mkt_video_jobs j where j.campaign_id = p_campaign and (c.test_since is null or j.created_at >= c.test_since);
  end if;
  v_state := jsonb_set(v_state, '{test}', 'false'::jsonb);
  update public.mkt_campaigns set state = v_state, test_used = false, test_since = null,
      test_wiped = (select coalesce(array_agg(distinct w), '{}') from unnest(test_wiped || v_paths) w)
    where id = p_campaign;
  perform set_config('ibtekr.test_set', '', true);
  return jsonb_build_object('state', v_state, 'wiped', coalesce(cardinality(v_paths), 0));
end $$;
revoke execute on function public.mkt_campaign_test_set(uuid, boolean) from public, anon;
grant execute on function public.mkt_campaign_test_set(uuid, boolean) to authenticated, service_role;
