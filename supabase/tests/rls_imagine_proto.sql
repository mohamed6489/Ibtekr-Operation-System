-- Tests for «تخيّل» part two (0294; docs/superpowers/plans/2026-12-23-imagine.md decisions 13–19):
--   * the new settings' shape (range · questions · sell · fashion · room_week · slots · lights), written by an editor only;
--   * a look's lighting / English description / main piece / up to 10 pieces with a quantity;
--   * the public config: room_open (never the weekly number), sell, questions, no editors / ai;
--   * the shopper's counters; the weekly limit of customers' room pictures (the server only).
-- One transaction rolled back; prints NOTICE 'rls_imagine_proto: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000002920a1', 'im2-designer.dev@ibtekr.local', '01000292a01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000002920a1', 'ديزاينر تخيّل 2', 'im2-designer.dev@ibtekr.local', '01000292a01', 'designer', 'active');
insert into public.products (id, name, price, status) values
  (9292001, 'Sofa', 12000, 'publish'), (9292002, 'Table', 3500, 'publish'), (9292003, 'Rug', 2200, 'publish');
delete from public.settings where section = 'imagine';
delete from public.imagine_room_week;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000002920a1","role":"authenticated"}';
do $$
declare r jsonb; s jsonb;
begin
  s := public.imagine_settings();
  if jsonb_array_length(s -> 'lights') <> 5 or (s -> 'sell' ->> 'discount')::int <> 5 or s ->> 'fashion' <> 'soon' or (s ->> 'room_week')::int <> 0 then
    raise exception 'case the defaults failed: %', s; end if;
  if (s -> 'rooms' -> 0 ->> 'img')::bigint <> 160246 then raise exception 'case the room picture failed'; end if;

  -- a look: lighting, English description, the main piece, quantities
  r := public.imagine_look_save('{"title":"صالة","title_en":"Living","descr_en":"A cosy room","room":"living","light":"macrame",
    "items":[{"id":9292001,"qty":1},{"id":9292002,"qty":2}],"hero":9292002}'::jsonb);
  if r ->> 'light' <> 'macrame' or r ->> 'descr_en' <> 'A cosy room' or (r ->> 'hero')::bigint <> 9292002 or (r -> 'items' -> 1 ->> 'qty')::int <> 2 then
    raise exception 'case the look shape failed: %', r; end if;
  r := public.imagine_look_save('{"title":"صالة","items":[{"id":9292003}],"status":"hidden"}'::jsonb);
  if r ->> 'status' <> 'hidden' then raise exception 'case a hidden look failed: %', r; end if;
  if (r ->> 'hero')::bigint <> 9292003 or (r -> 'items' -> 0 ->> 'qty')::int <> 1 then raise exception 'case the default hero / qty failed: %', r; end if;
  begin perform public.imagine_look_save('{"title":"x","light":"neon"}'::jsonb); raise exception 'case an unknown light failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","items":[{"id":9292001,"qty":12}]}'::jsonb); raise exception 'case qty 12 failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.imagine_look_save('{"title":"x","items":[{"id":9292001}],"hero":9292002}'::jsonb); raise exception 'case a hero not in the look failed';
  exception when invalid_parameter_value then null; end;

  -- the whole-look discount is the admin's (security review): an editor's change refused
  begin perform public.imagine_settings_set('{"sell":{"discount":10,"whatsapp":"201000000000","oos":"alt","name":{"ar":"a"},"disclaimer":{"ar":"b"}}}'::jsonb);
    raise exception 'case an editor changing the discount failed'; exception when insufficient_privilege then null; end;
  begin perform public.imagine_settings_set('{"sell":{"discount":5,"tiers":[{"min":5000,"pct":3}],"whatsapp":"201000000000","oos":"alt","name":{"ar":"a"},"disclaimer":{"ar":"b"}}}'::jsonb);
    raise exception 'case an editor changing the values failed'; exception when insufficient_privilege then null; end;
  if public.imagine_tiers_ok('[{"min":10000,"pct":8},{"min":20000,"pct":5}]'::jsonb) then raise exception 'case a smaller discount for a bigger cart failed'; end if;
  if not public.imagine_tiers_ok('[{"min":10000,"pct":5},{"min":20000,"pct":8}]'::jsonb) then raise exception 'case good values failed'; end if;
  begin perform public.imagine_settings_set('{"sell":null}'::jsonb);
    raise exception 'case an editor dropping «sell» failed'; exception when insufficient_privilege then null; end;
  -- the settings' shape (the coupon the page sends is dropped: its name is the server's)
  s := public.imagine_settings_set('{"sell":{"discount":5,"tiers":[{"min":10000,"pct":5},{"min":20000,"pct":8},{"min":40000,"pct":12}],"coupon":"LOOK10","whatsapp":"201000000000","oos":"hide",
     "name":{"ar":"تخيّل","en":"Imagine"},"disclaimer":{"ar":"تنويه","en":"Note"}},"fashion":"hidden",
     "questions":[{"id":"room","on":true},{"id":"budget","on":false,"label":{"ar":"ميزانيتك؟"}}],"range":{"max":200000,"step":500},
     "rules":{"smallMax":12,"medMax":20,"clear":60,"maxPct":40,"chF":8.3,"counts":{"S":{"furniture":2,"rugs":1},"M":{"furniture":3},"L":{"furniture":4}}},
     "roles":{"living":{"furn":[{"k":"sofa","sec":"furniture","cats":[4482],"main":1,"ex":"outdoor|chair"}],"rug":{"k":"rug","sec":"rugs","cats":[4041]}}},
     "pals":{"boho":[{"id":"b1","ar":"ترابي دافي","en":"Warm earth","sw":["#EAD9BF","#B9835A","#7A4E2D"],"tags":["beige","natural"]}]}}'::jsonb);
  if (s -> 'sell' ->> 'discount')::int <> 5 or (s -> 'sell' ->> 'coupon') is not null or s -> 'sell' ->> 'oos' <> 'hide' or s ->> 'fashion' <> 'hidden' then raise exception 'case the settings save failed: %', s; end if;
  begin perform public.imagine_settings_set('{"sell":{"discount":60,"whatsapp":"201000000000","oos":"alt","name":{"ar":"a"},"disclaimer":{"ar":"b"}}}'::jsonb);
    raise exception 'case a 60%% discount failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"sell":{"discount":5,"coupon":"bad code!","whatsapp":"201000000000","oos":"alt","name":{"ar":"a"},"disclaimer":{"ar":"b"}}}'::jsonb);
    raise exception 'case a bad coupon failed'; exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"questions":[{"id":"budget","on":true}]}'::jsonb); raise exception 'case questions without the room failed';
  exception when invalid_parameter_value then null; end;
  -- visitors' own pictures are money the public spends: the weekly number is the admin's (0306, decision 33)
  begin perform public.imagine_settings_set('{"room_week":25}'::jsonb); raise exception 'case an editor setting the weekly limit failed';
  exception when insufficient_privilege then null; end;
  if public.imagine_setting_ok('room_week', '-1') or public.imagine_setting_ok('room_week', '2.5') or not public.imagine_setting_ok('room_week', '25') then raise exception 'case the weekly limit''s shape failed'; end if;
  begin perform public.imagine_settings_set('{"roles":{"living":{"furn":[{"k":"sofa","sec":"garage","cats":[1]}]}}}'::jsonb); raise exception 'case a role with an unknown section failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"rules":{"smallMax":30,"medMax":20,"clear":60,"maxPct":40,"chF":8,"counts":{"S":{},"M":{},"L":{}}}}'::jsonb); raise exception 'case small over medium failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.imagine_settings_set('{"pals":{"boho":[{"id":"b1","ar":"x","sw":["red"],"tags":[]}]}}'::jsonb); raise exception 'case a palette with a bad colour failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.imagine_room_take(); raise exception 'case imagine_room_take is the server''s failed'; exception when insufficient_privilege then null; end;
  perform public.imagine_settings_set('{"on":true}'::jsonb);
end $$;

reset role;
do $$
declare r jsonb; i int;
begin
  update public.settings set data = data || '{"room_week":25,"shop_ai":{"tool":"gemini","model":"gemini-2.5-flash-image"}}' where section = 'imagine';
  r := public.imagine_public();
  if not (r ->> 'room_open')::boolean or r ? 'room_week' or r ? 'editors' or r ? 'ai' or (r -> 'sell' ->> 'coupon') is not null then
    raise exception 'case the public config failed: %', r; end if;
  -- decision 16: woo-sync writes the coupon's name alone; the rest of «sell» kept — the name «imagine» (decision 22, 0297)
  perform public.imagine_sell_coupon_set(true);
  r := public.imagine_public();
  if r -> 'sell' ->> 'coupon' <> 'imagine' or r -> 'sell' ->> 'oos' <> 'hide' then raise exception 'case the coupon name failed: %', r; end if;
  perform public.imagine_sell_coupon_set(false);
  if (public.imagine_public() -> 'sell' ->> 'coupon') is not null or public.imagine_public() -> 'sell' ->> 'oos' <> 'hide' then raise exception 'case the coupon name off failed'; end if;
  perform public.imagine_sell_coupon_set(true);
  -- the weekly limit (25): 25 pictures, then no; one given back = one more
  for i in 1..25 loop if not public.imagine_room_take() then raise exception 'case under the weekly limit failed at %', i; end if; end loop;
  if public.imagine_room_take() then raise exception 'case over the weekly limit failed'; end if;
  perform public.imagine_room_take(true);
  if not public.imagine_room_take() then raise exception 'case a picture given back failed'; end if;
  -- the shopper's counters
  if not public.imagine_count('notify') or not public.imagine_count('light', 'macrame') or not public.imagine_count('cart') then raise exception 'case the new counters failed'; end if;
  if public.imagine_count('notify', 'x') or public.imagine_count('swap', '1') then raise exception 'case a bad new counter failed'; end if;
  if not public.imagine_count('swap', '9292002') then raise exception 'case a swap to a product on sale failed'; end if;
  update public.settings set data = data || '{"room_week":0}' where section = 'imagine';
  if public.imagine_room_take() then raise exception 'case a closed weekly limit failed'; end if;
  raise notice 'rls_imagine_proto: ok';
end $$;

rollback;
