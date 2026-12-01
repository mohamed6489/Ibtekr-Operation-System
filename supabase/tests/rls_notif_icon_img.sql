-- Tests for 0186 (Safwat 30 Nov — «ضيف امكانية اني اقدر ارفع ايقونة من عندي»): notif_rules.icon_img — an uploaded picture as a data: URI.
--   * the admin saves it and reads it back; a key left out keeps it; '' clears it; the kit icon beside it is kept as sent;
--   * SVG, a link, a broken base64 and a picture over 20 000 characters are refused (22023 invalid: rule);
--   * a member reads it with the rule and cannot save it (42501).
-- Depends on 0001 … 0186. One transaction, rolled back; NOTICE 'rls_notif_icon_img: ok' only if every case passed.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000186a01', 'ni-adm.dev@ibtekr.local', '0100186a01'),
  ('00000000-0000-4000-8000-000000186a02', 'ni-ops.dev@ibtekr.local', '0100186a02');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-000000186a01', 'أدمن الأيقونة', 'ni-adm.dev@ibtekr.local', '0100186a01', 'admin', 'active'),
  ('00000000-0000-4000-8000-000000186a02', 'عمليات الأيقونة', 'ni-ops.dev@ibtekr.local', '0100186a02', 'ops', 'active');

do $$
declare m uuid; s uuid;
begin
  insert into public.notif_sections (name) values ('قسم الأيقونة') returning id into m;
  insert into public.notif_sections (name, parent_id) values ('فرعي الأيقونة', m);
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000186a01","role":"authenticated"}';
do $$
declare s uuid; r uuid; base jsonb;
  png text := 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  webp text := 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
begin
  s := (select id from public.notif_sections where name = 'فرعي الأيقونة' limit 1);
  base := jsonb_build_object('section_id', s, 'name', 'أوردر غير مؤكد', 'element', 'orders', 'type', 'confirm', 'state', 'غير مؤكد', 'roles', '["admin"]'::jsonb);
  r := public.notif_rule_save(base || jsonb_build_object('icon_img', png));
  if (select icon_img from public.notif_rules where id = r) <> png then raise exception 'case the picture saved failed'; end if;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'name', 'أوردر غير مؤكد 2'));
  if (select icon_img from public.notif_rules where id = r) <> png then raise exception 'case a key left out keeps it failed'; end if;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon_img', webp, 'icon', 'truck'));
  if (select icon_img from public.notif_rules where id = r) <> webp or (select icon from public.notif_rules where id = r) <> 'truck' then raise exception 'case a webp and the kit icon kept as sent failed'; end if;
  -- refused: SVG, a link, a broken base64, too long
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon_img', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')); raise exception 'case an svg refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon_img', 'https://example.com/icon.png')); raise exception 'case a link refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon_img', 'data:image/png;base64,abc<script>')); raise exception 'case a broken base64 refused failed'; exception when invalid_parameter_value then null; end;
  begin perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon_img', 'data:image/png;base64,' || repeat('A', 20000))); raise exception 'case too long refused failed'; exception when invalid_parameter_value then null; end;
  if (select icon_img from public.notif_rules where id = r) <> webp then raise exception 'case a refused save changed nothing failed'; end if;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon_img', ''));
  if (select icon_img from public.notif_rules where id = r) is not null then raise exception 'case '''' clears it failed'; end if;
  perform public.notif_rule_save(base || jsonb_build_object('id', r, 'icon_img', png));
end $$;
reset role;

-- a member reads it with the rule, and saves nothing
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000186a02","role":"authenticated"}';
do $$ begin
  if not exists (select 1 from public.notif_rules r join public.notif_sections x on x.id = r.section_id where x.name = 'فرعي الأيقونة' and r.icon_img like 'data:image/png;base64,%')
    then raise exception 'case a member reads the picture failed'; end if;
  begin perform public.notif_rule_save('{"name":"x","icon_img":""}'::jsonb); raise exception 'case a non-admin saves nothing failed'; exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin raise notice 'rls_notif_icon_img: ok'; end $$;

rollback;
