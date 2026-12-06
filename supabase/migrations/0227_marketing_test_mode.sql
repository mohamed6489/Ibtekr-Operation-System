-- 0227 — «اختبار»: a campaign simulated end to end with nothing spent and nothing published (Safwat 6 Dec — the plan
-- docs/superpowers/plans/2026-11-30-video-tools.md, phase ط3, decisions 73–77).
-- * settings «test» { on }: the admin's switch from «الإعدادات › الربط بالمنصات» (the admin writes it — the settings policies of 0002);
--   mkt_test_mode() says it to anyone who makes campaigns (the switch at the top of the campaign shows while it is on).
-- * mkt_campaigns.test_used: the server's mark (ai-images / ai-content) once a test campaign made anything — never a member's; from it
--   the campaign stays a test one for good (mkt_campaigns_test_keep: its state.test is never taken off), so a test image is never published.
-- * mkt_schedule: a test campaign (state.test, or used) is refused 22023 «invalid: test» — nothing of it in the plan or on a page
--   (mkt-publish refuses its posts too, whatever brought them).

alter table public.mkt_campaigns add column if not exists test_used boolean not null default false;
-- the members' column grants of 0049 (insert / update) stay as they are: test_used is the server's

create or replace function public.mkt_campaigns_test_keep() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.test_used and coalesce(new.state ->> 'test', '') <> 'true' then
    raise exception 'test campaign' using errcode = '42501';
  end if;
  if new.test_used is distinct from old.test_used and new.test_used = false then
    raise exception 'test campaign' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists mkt_campaigns_test_keep on public.mkt_campaigns;
create trigger mkt_campaigns_test_keep before update on public.mkt_campaigns for each row execute function public.mkt_campaigns_test_keep();
revoke execute on function public.mkt_campaigns_test_keep() from public, anon, authenticated;

create or replace function public.mkt_test_mode() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (data ->> 'on') = 'true' from public.settings where section = 'test'), false)
    and public.has_perm('marketing.view') <> 'N';
$$;
revoke execute on function public.mkt_test_mode() from public, anon;
grant execute on function public.mkt_test_mode() to authenticated, service_role;

create or replace function public.mkt_schedule(p_campaign uuid, p_items jsonb, p_keep boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare
  c public.mkt_campaigns; it jsonb; v_today date := public.hr_today(); v_now text := public.mkt_now();
  v_piece text; v_kind text; v_name text; v_caption text; v_tags text; v_images text[]; v_platform text; v_day date; v_time text; v_how text;
  v_keys text[] := '{}'; v_key text; v_row public.mkt_posts; v_n int;
begin
  if public.has_perm('marketing.publish') <> 'F' then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into c from public.mkt_campaigns where id = p_campaign for update;
  if not found or c.archived_at is not null then raise exception 'not found' using errcode = 'P0002'; end if;
  -- 0227 (phase ط3, decision 75): a test campaign never reaches the plan or the pages — nothing scheduled from it
  if coalesce(c.state ->> 'test', '') = 'true' or c.test_used then raise exception 'invalid: test' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'invalid: items' using errcode = '22023';
  end if;
  for it in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it) <> 'object' then raise exception 'invalid: items' using errcode = '22023'; end if;
    v_piece := it ->> 'piece';
    if v_piece is null or v_piece !~ '^[A-Z][0-9]{1,2}$' then raise exception 'invalid: piece' using errcode = '22023'; end if;
    v_kind := it ->> 'kind';
    if v_kind is null or v_kind not in ('بوست', 'كاروسيل', 'ريل', 'ستوري') then raise exception 'invalid: kind' using errcode = '22023'; end if;
    v_name := left(public.mkt_clean(it ->> 'name'), 200);
    if v_name = '' then v_name := v_kind; end if;
    v_caption := public.mkt_clean(it ->> 'caption', true);
    if char_length(v_caption) > 2200 then raise exception 'invalid: caption' using errcode = '22023'; end if;
    v_tags := public.mkt_clean(it ->> 'tags');
    if char_length(v_tags) > 300 then raise exception 'invalid: tags' using errcode = '22023'; end if;
    if jsonb_typeof(coalesce(it -> 'images', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(it -> 'images', '[]'::jsonb)) > 11 then
      raise exception 'invalid: images' using errcode = '22023';
    end if;
    select coalesce(array_agg(x), '{}') into v_images from jsonb_array_elements_text(coalesce(it -> 'images', '[]'::jsonb)) as x;
    if exists (select 1 from unnest(v_images) p where p !~ ('^' || p_campaign::text || '/[A-Za-z0-9._-]{1,120}$')) then
      raise exception 'invalid: images' using errcode = '22023';
    end if;
    v_platform := it ->> 'platform';
    if v_platform is null or v_platform not in ('انستجرام', 'فيسبوك', 'تيك توك') then raise exception 'invalid: platform' using errcode = '22023'; end if;
    begin v_day := (it ->> 'day')::date; exception when others then v_day := null; end;
    if v_day is null or v_day < v_today or v_day > v_today + 365 then raise exception 'invalid: day' using errcode = '22023'; end if;
    v_time := it ->> 'time';
    if v_time is null or v_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or (v_day = v_today and v_time <= v_now) then
      raise exception 'invalid: time' using errcode = '22023';
    end if;
    v_how := coalesce(it ->> 'how', 'download');
    if v_how not in ('download', 'publish') then raise exception 'invalid: how' using errcode = '22023'; end if;
    if v_how = 'publish' then
      if v_platform not in ('انستجرام', 'فيسبوك') or v_kind not in ('بوست', 'كاروسيل', 'ستوري', 'ريل') then raise exception 'invalid: how' using errcode = '22023'; end if;
      if v_kind = 'ريل' then -- 9.5.5 (decision 63): the assembled MP4 first, its key frames may follow (the log's thumbnail)
        if cardinality(v_images) = 0 or v_images[1] !~* '\.mp4$' then raise exception 'invalid: images' using errcode = '22023'; end if;
      else
        if cardinality(v_images) = 0 or cardinality(v_images) > 10 or (v_kind = 'كاروسيل' and cardinality(v_images) < 2)
           or (v_kind <> 'كاروسيل' and cardinality(v_images) <> 1) then
          raise exception 'invalid: images' using errcode = '22023';
        end if;
        if v_platform = 'انستجرام' and exists (select 1 from unnest(v_images) p where p !~* '\.jpe?g$') then raise exception 'invalid: images' using errcode = '22023'; end if;
      end if;
      if v_platform = 'انستجرام' and v_kind <> 'ستوري' and char_length(v_caption) + (case when v_tags = '' then 0 else char_length(v_tags) + 2 end) > 2200 then
        raise exception 'invalid: caption' using errcode = '22023';
      end if;
    end if;
    v_key := v_piece || '|' || v_platform;
    if v_key = any (v_keys) then raise exception 'invalid: items' using errcode = '22023'; end if;
    v_keys := v_keys || v_key;
    select * into v_row from public.mkt_posts p
      where p.campaign_id = p_campaign and p.piece = v_piece and p.platform = v_platform and p.status <> 'اتحذف' for update;
    if found then
      if v_row.status in ('مجدول', 'فشل', 'متوقف') and not public.mkt_busy(v_row) then
        update public.mkt_posts set kind = v_kind, name = v_name, caption = v_caption, caption_orig = v_caption, tags = v_tags, images = v_images,
            day = v_day, time = v_time, how = v_how, status = 'مجدول', error = null, work = null, updated_by = auth.uid(), updated_at = now()
          where id = v_row.id;
      end if; -- a published one, or one being published now, stays as it is
    else
      insert into public.mkt_posts (campaign_id, piece, kind, name, caption, caption_orig, tags, images, platform, day, time, how, status, created_by, updated_by)
      values (p_campaign, v_piece, v_kind, v_name, v_caption, v_caption, v_tags, v_images, v_platform, v_day, v_time, v_how, 'مجدول', auth.uid(), auth.uid());
    end if;
  end loop;
  if not coalesce(p_keep, false) then
    update public.mkt_posts p set status = 'اتحذف', deleted_at = now(), deleted_by = auth.uid(), updated_by = auth.uid(), updated_at = now()
      where p.campaign_id = p_campaign and p.status in ('مجدول', 'فشل') and not public.mkt_busy(p) and not ((p.piece || '|' || p.platform) = any (v_keys));
  end if;
  update public.mkt_campaigns set scheduled_at = now(), step = 4 where id = p_campaign;
  select count(*) into v_n from public.mkt_posts where campaign_id = p_campaign and status in ('مجدول', 'فشل');
  return v_n;
end $$;

revoke execute on function public.mkt_schedule(uuid, jsonb, boolean) from public, anon;
grant execute on function public.mkt_schedule(uuid, jsonb, boolean) to authenticated, service_role;
