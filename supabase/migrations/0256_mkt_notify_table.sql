-- 0256: the marketing live line names its table (decision 60 in docs/superpowers/plans/2026-12-06-campaign-media-pass.md).
-- The type × tool run on the live site (14 Dec 2026) read the design templates 389 times and the posts 439 times in 27 minutes
-- while nothing changed them: every autosave of a campaign sent «changed» on the private topic «marketing» and every open
-- marketing page read the campaigns, all the posts (up to 3000 rows), the templates and the wallet again — on the small instance
-- that choked the same afternoon. Now the signal says which table moved and a page reads only that one (app/js/adapter/marketing.js
-- reload); a page before this change reads everything as before, and a signal of the old shape still reads everything.
-- Same topic, same event, still private (0049 marketing_receive: marketing.view only, nobody sends). The payload is { at, t } —
-- t = the table's name; never a row, an id, a name, a caption or who wrote. Safe to run again (create or replace).

create or replace function public.mkt_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is not null then
    begin
      execute 'select realtime.send($1, $2, $3, $4)' using jsonb_build_object('at', now(), 't', tg_table_name), 'changed', 'marketing', true;
    exception when others then null; -- the write goes on; the page's periodic check picks it up
    end;
  end if;
  return null;
end $$;
revoke execute on function public.mkt_notify() from public, anon, authenticated;
