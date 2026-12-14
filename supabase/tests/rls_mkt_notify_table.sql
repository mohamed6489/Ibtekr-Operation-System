-- Tests for 0256_mkt_notify_table (decision 60 in docs/superpowers/plans/2026-12-06-campaign-media-pass.md): the marketing live
-- line names the table that moved — { at, t } and nothing else — so a page reads only that table again. Depends on 0049 … 0256.
-- One transaction, rolled back; NOTICE 'rls_mkt_notify_table: ok' only if every case passed. Live-safe: made-up rows, and the
-- signals the cases send are rolled back with them.

begin;

-- a plain local database has no Realtime: a stand-in that keeps what was sent, in the hosted project's shape (rls_live_sync's)
do $$
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null then
    create schema if not exists realtime;
    create table if not exists realtime.messages (topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now());
    create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as
      $f$ insert into realtime.messages (topic, extension, payload, event, private) values ($3, 'broadcast', $1, $2, $4) $f$;
  end if;
end $$;

-- what went on «marketing» since the last look, without the time and Realtime's own message id
create or replace function pg_temp.sent() returns jsonb language plpgsql as $$
declare r jsonb;
begin
  select coalesce(jsonb_agg(m.payload - 'at' - 'id' order by m.payload ->> 't'), '[]'::jsonb) into r
    from realtime.messages m where m.topic = 'marketing' and m.event = 'changed' and m.private and m.extension = 'broadcast';
  delete from realtime.messages where topic = 'marketing';
  return r;
end $$;

do $$
declare s jsonb; c uuid; t uuid; n int;
begin
  perform pg_temp.sent();

  -- 1) a campaign written: one signal that names its table
  insert into public.mkt_campaigns (name, goal, step, state) values ('كامبين الإشارة', 'منتج جديد', 1, '{}'::jsonb) returning id into c;
  s := pg_temp.sent();
  if s <> '[{"t":"mkt_campaigns"}]'::jsonb then raise exception 'campaign insert signal: %', s; end if;
  update public.mkt_campaigns set step = 2, state = '{"w":{"idea":"فكرة سرية"}}'::jsonb where id = c;
  s := pg_temp.sent();
  if s <> '[{"t":"mkt_campaigns"}]'::jsonb then raise exception 'campaign update signal: %', s; end if;

  -- 2) a post and a template: each its own table's name
  insert into public.mkt_posts (campaign_id, piece, kind, name, caption, platform, day, time)
    values (c, 'P1', 'بوست', 'بوست الإشارة', 'كابشن سري', 'فيسبوك', current_date, '19:00');
  s := pg_temp.sent();
  if s <> '[{"t":"mkt_posts"}]'::jsonb then raise exception 'post signal: %', s; end if;
  insert into public.mkt_templates (name, kind, descr) values ('قالب الإشارة', 'post', 'وصف سري') returning id into t;
  update public.mkt_templates set used = used + 1 where id = t;
  s := pg_temp.sent();
  if s <> '[{"t":"mkt_templates"},{"t":"mkt_templates"}]'::jsonb then raise exception 'template signals: %', s; end if;

  -- 3) nothing of the row ever rides on the signal: no id, no name, no caption, no idea, no description, no member
  insert into public.mkt_posts (campaign_id, piece, kind, name, caption, platform, day, time)
    values (c, 'P2', 'بوست', 'بوست تاني', 'كابشن سري تاني', 'انستجرام', current_date, '20:00');
  select count(*) into n from realtime.messages
    where topic = 'marketing' and ((payload - 'at' - 'id' - 't') <> '{}'::jsonb or payload::text ~ ('(سري|الإشارة|' || c::text || ')'));
  if n <> 0 then raise exception 'a marketing signal carries more than its table and time'; end if;
  perform pg_temp.sent();

  -- 4) still private, still «changed» on «marketing» (0049's receive policy reads exactly that)
  update public.mkt_campaigns set name = 'كامبين الإشارة ٢' where id = c;
  select count(*) into n from realtime.messages where topic = 'marketing' and (event <> 'changed' or not private or extension <> 'broadcast');
  if n <> 0 then raise exception 'the marketing signal changed its topic, event or privacy'; end if;
  perform pg_temp.sent();

  raise notice 'rls_mkt_notify_table: ok';
end $$;

rollback;
