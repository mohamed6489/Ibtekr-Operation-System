-- Tests for 0221 (Safwat 5 Dec — «المنتجات › التفاصيل» in the reports; docs/superpowers/plans/2026-12-05-products-types.md phase B):
--   * products.attrs — null (not read yet) or an object up to 20,000 characters; an array / a string / a bigger object refused (23514);
--   * a member reads it with the rest of the mirror (the table's select grant) and never writes it;
--   * report_spec_ok — a state up to 400 characters (a detail with the values picked under it: 'price:1000..3000', 'colors:Black|Beige'),
--     still nothing past 400, no < > and no control characters.
-- Depends on 0001 … 0221. One transaction, rolled back; NOTICE 'rls_products_details: ok' only if every case passed. Live-safe: made-up
-- products with negative ids, all rolled back.
begin;
insert into public.products (id, sku, name, price) values (-21901, 'PD-1', 'منتج التفاصيل 1', 1200), (-21902, 'PD-2', 'منتج التفاصيل 2', 800);
do $$
declare big text := repeat('x', 20001); s400 text := 'colors:' || repeat('ب', 393); s401 text := 'colors:' || repeat('ب', 394);
begin
  -- the shape
  update public.products set attrs = '{"colors":["Black","Beige"],"size":["40×180 cm"],"material":["خشب"],"style":["Bohemian"]}'::jsonb where id = -21901;
  update public.products set attrs = '{}'::jsonb where id = -21902;
  if (select attrs -> 'colors' ->> 1 from public.products where id = -21901) <> 'Beige' then raise exception 'case an object kept failed'; end if;
  begin update public.products set attrs = '["Black"]'::jsonb where id = -21902; raise exception 'case an array refused failed';
  exception when check_violation then null; end;
  begin update public.products set attrs = '"Black"'::jsonb where id = -21902; raise exception 'case a string refused failed';
  exception when check_violation then null; end;
  begin update public.products set attrs = jsonb_build_object('colors', jsonb_build_array(big)) where id = -21902; raise exception 'case too big refused failed';
  exception when check_violation then null; end;
  update public.products set attrs = null where id = -21902;
  if (select attrs from public.products where id = -21902) is not null then raise exception 'case null (not read yet) failed'; end if;

  -- a report's state: up to 400, as before nothing else
  if not public.report_spec_ok('{"parts":[{"element":"products","type":"details","states":["price:1000..3000","colors:Black|Beige","size"],"items":[]}]}'::jsonb)
    then raise exception 'case a detail with its values failed'; end if;
  if not public.report_spec_ok(jsonb_build_object('parts', jsonb_build_array(jsonb_build_object('element', 'products', 'type', 'details', 'states', jsonb_build_array(s400)))))
    then raise exception 'case 400 characters failed'; end if;
  if public.report_spec_ok(jsonb_build_object('parts', jsonb_build_array(jsonb_build_object('element', 'products', 'type', 'details', 'states', jsonb_build_array(s401)))))
    then raise exception 'case 401 characters refused failed'; end if;
  if public.report_spec_ok('{"parts":[{"element":"products","type":"details","states":["colors:<b>Black</b>"]}]}'::jsonb)
    then raise exception 'case markup refused failed'; end if;
  if public.report_spec_ok(jsonb_build_object('parts', jsonb_build_array(jsonb_build_object('element', 'products', 'type', 'details', 'states', jsonb_build_array('colors:Black' || chr(10) || 'Beige')))))
    then raise exception 'case a control character refused failed'; end if;
  if not public.report_spec_ok('{"parts":[{"element":"orders","type":"value","states":["gt:1000"],"items":[]}]}'::jsonb) then raise exception 'case the states before stay failed'; end if;
end $$;

-- a member with products.view F: reads attrs with the mirror, never writes it (the table is select only for authenticated)
insert into auth.users (id, email, phone) values ('00000000-0000-4000-8000-000000219a01', 'pd-v.dev@ibtekr.local', '0100219a01');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-000000219a01', 'منتجات التفاصيل', 'pd-v.dev@ibtekr.local', '0100219a01', 'viewer', 'active', '{"products.view":"F"}');
do $$ begin
  if has_table_privilege('authenticated', 'public.products', 'UPDATE') or has_table_privilege('anon', 'public.products', 'SELECT')
    then raise exception 'case products grants (authenticated select only) failed'; end if;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000219a01","role":"authenticated"}';
do $$ begin
  if (select attrs ->> 'material' from public.products where id = -21901) is distinct from '["خشب"]' then raise exception 'case the member reads attrs failed'; end if;
  begin update public.products set attrs = '{}'::jsonb where id = -21901; raise exception 'case the member writes attrs failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin raise notice 'rls_products_details: ok'; end $$;
rollback;
