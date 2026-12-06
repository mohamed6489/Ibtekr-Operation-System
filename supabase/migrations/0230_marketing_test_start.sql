-- 0230 — «اختبار»: a campaign becomes a test one only while the admin's switch is on and before anything of it was scheduled
-- (the review after 0229 — phase ط3, decision 78 in docs/superpowers/plans/2026-11-30-video-tools.md).
-- state is the member's to write, so 0229 let anyone who makes campaigns write state.test = true on any campaign: with the switch off,
-- or on a real campaign that already has posts in the plan — and from then the server marks it used and its posts never publish.
-- mkt_campaigns_test_start (before insert / update): state.test turned on (a new campaign with it, or false → true) is refused 22023
-- «invalid: test» unless settings «test».on is true and the campaign has no post in mkt_posts that is not «اتحذف».
-- A campaign already a test one stays as 0229 says (turning the switch off later never turns it real); taking test off is 0229's rule.

create or replace function public.mkt_campaigns_test_start() returns trigger
language plpgsql security definer set search_path = public as $$
begin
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
drop trigger if exists mkt_campaigns_test_start on public.mkt_campaigns;
create trigger mkt_campaigns_test_start before insert or update on public.mkt_campaigns for each row execute function public.mkt_campaigns_test_start();
revoke execute on function public.mkt_campaigns_test_start() from public, anon, authenticated;
