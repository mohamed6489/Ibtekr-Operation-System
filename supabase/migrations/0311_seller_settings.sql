-- «البائع الذكي» (docs/superpowers/plans/2026-12-26-smart-seller.md, task 3): the seller's settings from its page in the system — the row
-- settings «seller» (on · welcome · offer · states · occasions · freeShip · imagine · voice / rate / pitch; the shape IBSellerSay.clean reads).
-- The settings table is read with settings.view and written by the admin (0002), so the page reads and writes through two functions:
--   * seller_settings() — the saved row and whether the caller edits; for an editor of «تخيّل» or anyone who sees the products.
--   * seller_settings_set(p) — the whole row, by an editor of «تخيّل» (imagine_can_edit): an object of the known keys only, ≤ 30,000
--     characters, no < > anywhere. The words are cleaned again on every read (IBSellerSay.clean on the server and the page) — this is
--     the gate against what never belongs in it. Logged with the keys only (no words).

create or replace function public.seller_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.imagine_can_edit() or public.has_perm('products.view') <> 'N' then
    jsonb_build_object('data', coalesce((select s.data from public.settings s where s.section = 'seller'), '{}'::jsonb),
      'updated_at', (select s.updated_at from public.settings s where s.section = 'seller'),
      'can_edit', public.imagine_can_edit())
  end
$$;

create or replace function public.seller_settings_set(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k text;
begin
  if not public.imagine_can_edit() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or char_length(p::text) > 30000 or p::text ~ '[<>]' then
    raise exception 'invalid: input' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('on', 'welcome', 'offer', 'states', 'occasions', 'freeShip', 'imagine', 'voice', 'rate', 'pitch') then
      raise exception 'invalid: %', k using errcode = '22023'; end if;
  end loop;
  if (p ? 'on' and jsonb_typeof(p -> 'on') <> 'boolean') or (p ? 'voice' and jsonb_typeof(p -> 'voice') <> 'boolean')
     or (p ? 'welcome' and jsonb_typeof(p -> 'welcome') <> 'object') or (p ? 'offer' and jsonb_typeof(p -> 'offer') <> 'object')
     or (p ? 'states' and jsonb_typeof(p -> 'states') <> 'object') or (p ? 'occasions' and jsonb_typeof(p -> 'occasions') <> 'array')
     or (p ? 'occasions' and jsonb_array_length(p -> 'occasions') > 20)
     or (p ? 'freeShip' and jsonb_typeof(p -> 'freeShip') <> 'number') or (p ? 'rate' and jsonb_typeof(p -> 'rate') <> 'number')
     or (p ? 'pitch' and jsonb_typeof(p -> 'pitch') <> 'number')
     or (p ? 'imagine' and (jsonb_typeof(p -> 'imagine') <> 'string' or (p ->> 'imagine' <> '' and p ->> 'imagine' !~ '^https://[^\s"]+$'))) then
    raise exception 'invalid: shape' using errcode = '22023'; end if;
  insert into public.settings (section, data, updated_at, updated_by) values ('seller', p, now(), auth.uid())
  on conflict (section) do update set data = excluded.data, updated_at = now(), updated_by = auth.uid();
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
    values (auth.uid(), 'imagine.seller', 'settings', 'seller', jsonb_build_object('keys', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from jsonb_object_keys(p) x), 'on', coalesce((p ->> 'on')::boolean, false)));
  return public.seller_settings();
end
$$;

revoke execute on function public.seller_settings() from public, anon;
revoke execute on function public.seller_settings_set(jsonb) from public, anon;
grant execute on function public.seller_settings() to authenticated, service_role;
grant execute on function public.seller_settings_set(jsonb) to authenticated, service_role;
