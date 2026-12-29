-- 0431: «تخيّل» — Cloudflare's free tool may make a shopper's own picture (docs/superpowers/plans/2026-12-23-imagine.md decision 37 —
-- صفوت 29 ديسمبر: «ضيف Cloudflare المجانية»).
--   * settings «imagine».shop_ai takes a third tool, cloudflare: it takes the photo inside the call, answers in it and keeps nothing (its
--     own page: «zero data retention») — decision 33's condition. imagine_settings_set is 0306's with that one word;
--   * it is free up to a share of each day (00:00 UTC to 00:00 UTC). Once Cloudflare says today's is used up, ai-images writes sync_state
--     «cloudflare_state» { low: true }, and until that day is over imagine_public answers room_open = false with room_why = 'today' — the
--     store's buttons go and the popup says it comes back tomorrow, not next week. A week whose number is reached is the week's: no reason.
-- Before the merge: nothing reads room_why until the page knows it, and ai-images refuses the tool until it is deployed. Re-runnable.

-- the settings: 0306's, with the third tool
create or replace function public.imagine_settings_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k text; v_put jsonb := '{}'::jsonb; v_drop text[] := '{}';
begin
  if not public.imagine_can_edit() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid: input' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('on', 'rooms', 'styles', 'colors', 'lights', 'budgets', 'ai', 'range', 'questions', 'sell', 'fashion', 'room_week', 'rules', 'roles', 'pals', 'home', 'site', 'seeded',
                 'buttons', 'shop_ai', 'shop_each') then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
    -- the page's address moves every visitor (decision 27), and what visitors' own pictures may cost is money the public spends
    -- (decision 33): the admin's, dropped back to the default too
    if k in ('site', 'shop_ai', 'shop_each', 'room_week') and not public.is_admin() then raise exception 'invalid: %', k using errcode = '42501'; end if;
    -- «sell» dropped back to the default changes the discount too: the admin's (security review)
    if jsonb_typeof(p -> k) = 'null' then
      if k = 'sell' and not public.is_admin() then raise exception 'invalid: discount' using errcode = '42501'; end if;
      v_drop := v_drop || k; continue; end if;
    if k = 'on' and jsonb_typeof(p -> k) <> 'boolean' then raise exception 'invalid: on' using errcode = '22023'; end if;
    if k in ('rooms', 'styles', 'colors', 'lights', 'budgets') and not public.imagine_list_ok(k, p -> k) then raise exception 'invalid: %', k using errcode = '22023'; end if;
    if k in ('range', 'questions', 'sell', 'fashion', 'room_week', 'rules', 'roles', 'pals') and not public.imagine_setting_ok(k, p -> k) then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
    if k = 'home' and not public.imagine_home_ok(p -> k) then raise exception 'invalid: home' using errcode = '22023'; end if;
    if k = 'site' and not public.imagine_site_ok(p -> k) then raise exception 'invalid: site' using errcode = '22023'; end if;
    if k = 'buttons' and not public.imagine_buttons_ok(p -> k) then raise exception 'invalid: buttons' using errcode = '22023'; end if;
    -- the shoppers' tool: one that takes a photo in the call itself and answers in it — never a tool that keeps the photo as a link
    if k = 'shop_ai' and not coalesce(jsonb_typeof(p -> k) = 'object' and (p -> k ->> 'tool') in ('openai', 'gemini', 'cloudflare')
        and jsonb_typeof(p -> k -> 'model') = 'string' and (p -> k ->> 'model') ~ '^[A-Za-z0-9._/-]{1,80}$'
        and not exists (select 1 from jsonb_object_keys(case when jsonb_typeof(p -> k) = 'object' then p -> k else '{}'::jsonb end) a where a not in ('tool', 'model')), false) then
      raise exception 'invalid: shop_ai' using errcode = '22023'; end if;
    if k = 'shop_each' and not coalesce(jsonb_typeof(p -> k) = 'number' and (p ->> k)::numeric = trunc((p ->> k)::numeric) and (p ->> k)::numeric between 1 and 20, false) then
      raise exception 'invalid: shop_each' using errcode = '22023'; end if;
    -- the ready designs the team took once (their keys in seed.js — decision 24): one it deleted is not offered again
    if k = 'seeded' and not coalesce(jsonb_typeof(p -> k) = 'array' and jsonb_array_length(case when jsonb_typeof(p -> k) = 'array' then p -> k else '[]'::jsonb end) <= 200
        and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p -> k) = 'array' then p -> k else '[]'::jsonb end) e
                        where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[a-z0-9-]{1,40}$'), false) then
      raise exception 'invalid: seeded' using errcode = '22023'; end if;
    if k = 'ai' and (jsonb_typeof(p -> k) <> 'object'
        or coalesce(p -> k ->> 'tool', '') !~ '^[a-z0-9_-]{0,30}$' or char_length(coalesce(p -> k ->> 'model', '')) > 80 or coalesce(p -> k ->> 'model', '') ~ '[<>]'
        or exists (select 1 from jsonb_object_keys(p -> k) a where a not in ('tool', 'model'))) then
      raise exception 'invalid: ai' using errcode = '22023'; end if;
    -- the whole-look discount is money (security review): only the admin changes it; the site coupon's name is the server's (woo-sync)
    if k = 'sell' then
      if ((p -> 'sell' ->> 'discount')::numeric is distinct from (public.imagine_cfg() -> 'sell' ->> 'discount')::numeric
          or coalesce(p -> 'sell' -> 'tiers', 'null'::jsonb) is distinct from coalesce(public.imagine_cfg() -> 'sell' -> 'tiers', 'null'::jsonb))
         and not public.is_admin() then raise exception 'invalid: discount' using errcode = '42501'; end if;
      v_put := v_put || jsonb_build_object('sell', (p -> 'sell') - 'coupon'
        || jsonb_build_object('coupon', coalesce(public.imagine_cfg() -> 'sell' -> 'coupon', 'null'::jsonb)));
      continue;
    end if;
    v_put := v_put || jsonb_build_object(k, p -> k);
  end loop;
  insert into public.settings (section, data, updated_at, updated_by) values ('imagine', v_put, now(), auth.uid())
  on conflict (section) do update set data = (coalesce(public.settings.data, '{}'::jsonb) - v_drop) || v_put, updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.settings', 'settings', 'imagine', jsonb_build_object('keys', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_object_keys(p) x)));
  return public.imagine_settings();
end
$$;

-- the public page's config: 0306's, with the third tool and the free tool's day
create or replace function public.imagine_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when coalesce((c ->> 'on')::boolean, false)
    then jsonb_build_object('on', true,
           'room_open', x.room and not x.spent,
           -- the shape the shoppers' tool draws wide in: the page cuts the photo to it, so «قبل» lies exactly over «بعد»
           'photo_shape', case when c -> 'shop_ai' ->> 'tool' = 'openai' then '3:2' else '4:3' end,
           'stamp', (select coalesce(floor(extract(epoch from max(u)) * 1000)::bigint, 0) from (
                      select max(l.updated_at) as u from public.imagine_looks l union all
                      select s.updated_at from public.settings s where s.section = 'imagine') t),
           'looks_n', (select count(*) from public.imagine_looks l where l.status = 'pub'))
         || case when x.room and x.spent then jsonb_build_object('room_why', 'today') else '{}'::jsonb end
         || (c - 'editors' - 'ai' - 'on' - 'room_week' - 'seeded' - 'shop_ai' - 'shop_each')
    else jsonb_build_object('on', false) end
  from (select a.c,
               -- a tool for shoppers, a weekly number, and some of this week's number left (decision 33)
               coalesce(a.c -> 'shop_ai' ->> 'tool', '') in ('openai', 'gemini', 'cloudflare')
                 and coalesce((a.c ->> 'room_week')::int, 0) > coalesce((select w.n from public.imagine_room_week w
                                                                          where w.week = date_trunc('week', (now() at time zone 'Africa/Cairo'))::date), 0) as room,
               -- the free tool's share of this UTC day is used up (the server's mark)
               coalesce(a.c -> 'shop_ai' ->> 'tool', '') = 'cloudflare'
                 and exists (select 1 from public.sync_state s where s.key = 'cloudflare_state' and s.value ->> 'low' = 'true'
                                and s.updated_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') as spent
        from (select public.imagine_cfg() as c) a) x
$$;

revoke execute on function public.imagine_settings_set(jsonb) from public, anon;
grant execute on function public.imagine_settings_set(jsonb) to authenticated, service_role;
revoke execute on function public.imagine_public() from public, anon, authenticated;
grant execute on function public.imagine_public() to service_role;
