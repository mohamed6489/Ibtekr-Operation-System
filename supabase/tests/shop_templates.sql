-- SF-039 · 39.6: استثناء على قسم — كل اللي تحته بياخده، وإلغاؤه بيرجّع الافتراضي. البريف: brief-SF-039-v1.md §3 و§5
begin;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000429a1', 'templates.dev@ibtekr.local') on conflict do nothing;
insert into public.profiles (id, name, email, role_id, status, custom_perms)
values ('00000000-0000-4000-8000-0000000429a1', 'أدمن القوالب', 'templates.dev@ibtekr.local', 'admin', 'active', '{}')
on conflict (id) do update set role_id = 'admin', custom_perms = '{}';

do $$
declare v jsonb;
begin
  -- the default before anything is written
  v := public.shop_layout_of('list', '/product-category/decor/');
  if (v ->> 'list_layout') <> 'side' or (v ->> 'columns')::int <> 4 then raise exception '39.6 — the default is not the default: %', v; end if;
  v := public.shop_layout_of('product', '', '9101');
  if (v ->> 'product_layout') <> 'side' then raise exception '39.6 — the product default is not side: %', v; end if;

  perform pg_temp.as_member('00000000-0000-4000-8000-0000000429a1');
  -- the site says tiles with three columns
  perform public.shop_put_template(jsonb_build_object('scope', 'site', 'list_layout', 'tiles', 'columns', 3));
  v := public.shop_layout_of('list', '/product-category/decor/');
  if (v ->> 'list_layout') <> 'tiles' or (v ->> 'columns')::int <> 3 then raise exception '39.6 — the site default was not applied: %', v; end if;

  -- a category exception: everything under it takes it
  perform public.shop_put_template(jsonb_build_object('scope', 'category', 'ref', '/product-category/decor/', 'list_layout', 'top', 'columns', 2));
  v := public.shop_layout_of('list', '/product-category/decor/');
  if (v ->> 'list_layout') <> 'top' or (v ->> 'columns')::int <> 2 then raise exception '39.6 — the category exception did not apply: %', v; end if;
  v := public.shop_layout_of('list', '/product-category/decor/mirror/');
  if (v ->> 'list_layout') = 'top' then raise exception '39.6 — a child path took the parent exception without being under it'; end if;
  -- the site's other lists are untouched
  v := public.shop_layout_of('list', '/product-category/kitchen/');
  if (v ->> 'list_layout') <> 'tiles' then raise exception '39.6 — a category without an exception lost the site default: %', v; end if;

  -- a product exception carries only what it says: the layout, not the columns
  perform public.shop_put_template(jsonb_build_object('scope', 'product', 'ref', '9101', 'product_layout', 'made'));
  v := public.shop_layout_of('product', '', '9101');
  if (v ->> 'product_layout') <> 'made' then raise exception '39.6 — the product exception did not apply: %', v; end if;
  if (v ->> 'columns')::int <> 3 then raise exception '39.6 — the product exception dropped the site columns: %', v; end if;
  v := public.shop_layout_of('product', '', '9102');
  if (v ->> 'product_layout') <> 'side' then raise exception '39.6 — another product took the exception: %', v; end if;

  -- clearing it returns the default
  perform public.shop_put_template(jsonb_build_object('scope', 'product', 'ref', '9101', 'clear', true));
  v := public.shop_layout_of('product', '', '9101');
  if (v ->> 'product_layout') <> 'side' then raise exception '39.6 — clearing did not return the default: %', v; end if;

  -- a member without store.edit is refused
  reset role;
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000429a2', 'noedit.dev@ibtekr.local') on conflict do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-0000000429a2', 'بدون تعديل', 'noedit.dev@ibtekr.local', 'cs', 'active', '{}')
  on conflict (id) do update set role_id = 'cs', custom_perms = '{}';
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000429a2');
  begin
    perform public.shop_put_template(jsonb_build_object('scope', 'site', 'list_layout', 'side'));
    raise exception '39.6 — a member without store.edit wrote a template';
  exception when insufficient_privilege then null;
  end;

  raise notice '39.6 ok — the site default applies, a category exception covers its own path, a product exception carries only what it says, and clearing returns the default';
end $$;

-- 39.6 (المستند): النشر بيحوّل المستند لصفوف، واستثناء اتشال من المستند بيختفي من الجدول
do $$
declare v_out jsonb; v jsonb;
begin
  reset role;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000429a1');
  v_out := public.shop_put_template('', jsonb_build_object('both', jsonb_build_object(
    'list_layout', 'top', 'product_layout', 'stacked', 'columns', 4, 'count', 12, 'show_was', true,
    'exceptions', jsonb_build_array(
      jsonb_build_object('scope', 'category', 'ref', '/product-category/decor/', 'list_layout', 'tiles'),
      jsonb_build_object('scope', 'product', 'ref', '9102', 'product_layout', 'made'))), 'en', '{}'::jsonb, 'ar', '{}'::jsonb));
  if (v_out ->> 'rows')::int <> 3 then raise exception '39.6 — the document did not become three rows: %', v_out; end if;
  v := public.shop_layout_of('list', '/product-category/decor/');
  if (v ->> 'list_layout') <> 'tiles' or (v ->> 'count')::int <> 12 then raise exception '39.6 — the category exception or the site count is wrong: %', v; end if;
  v := public.shop_layout_of('product', '', '9102');
  if (v ->> 'product_layout') <> 'made' then raise exception '39.6 — the product exception from the document did not apply: %', v; end if;

  -- the same document with one exception removed: the row goes with it
  perform public.shop_put_template('', jsonb_build_object('both', jsonb_build_object(
    'list_layout', 'top', 'product_layout', 'stacked', 'columns', 4, 'count', 12, 'show_was', true,
    'exceptions', jsonb_build_array(jsonb_build_object('scope', 'product', 'ref', '9102', 'product_layout', 'made'))),
    'en', '{}'::jsonb, 'ar', '{}'::jsonb));
  reset role;
  if exists (select 1 from public.shop_templates where scope = 'category') then
    raise exception '39.6 — an exception removed from the document is still in the table';
  end if;
  raise notice '39.6 (document) ok — the document becomes rows, and an exception taken out of it leaves the table';
end $$;

rollback;
