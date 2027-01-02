-- 0486_shop_templates: شكل القسم والمنتج (SF-039 §3 · 39.6). الافتراضي لكل نوع، واستثناء لقسم بعينه (وكل اللي تحته) أو
-- لمنتج بعينه — والاستثناء بيتشال فيرجع الافتراضي، مش بيتخزن كـ«نفس القيمة».
--
-- الشكل بيخصّ **العرض** بس: الأعمدة والعدد والسعر القديم وزرار الإضافة ونسخة المنتج. مفيش هنا أي بيانات منتج.

create table if not exists public.shop_templates (
  id bigint generated always as identity primary key,
  scope text not null,                 -- site · category · product
  ref text not null default '',        -- the category's path or the product's number ('' for the site)
  list_layout text,                    -- side · top · tiles
  product_layout text,                 -- side · stacked · made
  columns int,
  count int,
  show_was boolean,
  add_button boolean,
  updated_at timestamptz not null default now(),
  updated_by text,
  constraint shop_templates_scope check (scope in ('site', 'category', 'product')),
  constraint shop_templates_list_layout check (list_layout is null or list_layout in ('side', 'top', 'tiles')),
  constraint shop_templates_product_layout check (product_layout is null or product_layout in ('side', 'stacked', 'made')),
  constraint shop_templates_columns check (columns is null or columns between 1 and 6),
  constraint shop_templates_count check (count is null or count between 1 and 96)
);
create unique index if not exists shop_templates_one_per_scope on public.shop_templates (scope, lower(ref));
alter table public.shop_templates enable row level security;
comment on table public.shop_templates is 'SF-039: شكل القسم والمنتج — افتراضي للموقع، واستثناء لقسم أو منتج. اللي مش مكتوب بياخد اللي فوقه.';

/**
 * الشكل النهائي (39.6): من المنتج لأقربه استثناء، بعدين قسمه، بعدين الموقع. كل خانة بتتاخد من أول سطر بيقولها — فسطر
 * بيقول نسخة المنتج بس مابيغيّرش أعمدة القسم.
 */
create or replace function public.shop_layout_of(p_what text, p_category text default '', p_product text default '')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_site public.shop_templates;
  v_cat public.shop_templates;
  v_one public.shop_templates;
  v_default jsonb;
begin
  if p_what = 'product' then
    v_default := jsonb_build_object('product_layout', 'side', 'show_was', true, 'add_button', true);
  else
    v_default := jsonb_build_object('list_layout', 'side', 'columns', 4, 'count', 24, 'show_was', true);
  end if;
  select * into v_site from public.shop_templates t where t.scope = 'site' and t.ref = '';
  select * into v_cat from public.shop_templates t where t.scope = 'category' and lower(t.ref) = lower(coalesce(p_category, '')) and coalesce(p_category, '') <> '';
  select * into v_one from public.shop_templates t where t.scope = 'product' and t.ref = coalesce(p_product, '') and coalesce(p_product, '') <> '';
  return v_default
    || jsonb_strip_nulls(jsonb_build_object('list_layout', v_site.list_layout, 'product_layout', v_site.product_layout,
         'columns', v_site.columns, 'count', v_site.count, 'show_was', v_site.show_was, 'add_button', v_site.add_button))
    || jsonb_strip_nulls(jsonb_build_object('list_layout', v_cat.list_layout, 'product_layout', v_cat.product_layout,
         'columns', v_cat.columns, 'count', v_cat.count, 'show_was', v_cat.show_was, 'add_button', v_cat.add_button))
    || jsonb_strip_nulls(jsonb_build_object('list_layout', v_one.list_layout, 'product_layout', v_one.product_layout,
         'columns', v_one.columns, 'count', v_one.count, 'show_was', v_one.show_was, 'add_button', v_one.add_button));
end $$;

revoke all on function public.shop_layout_of(text, text, text) from public, anon;
grant execute on function public.shop_layout_of(text, text, text) to authenticated, anon, service_role;

/** كتابة استثناء أو الافتراضي (39.6): `p_clear` بيشيل الاستثناء نفسه، فالشكل بيرجع للي فوقه. */
create or replace function public.shop_put_template(p jsonb, p_by text default 'system')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_scope text := coalesce(p ->> 'scope', 'site');
  v_ref text := coalesce(p ->> 'ref', '');
begin
  if public.has_perm('store.edit') <> 'F' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  if v_scope not in ('site', 'category', 'product') then
    return jsonb_build_object('bad', jsonb_build_object('path', 'scope', 'why', 'not-a-choice'));
  end if;
  if v_scope <> 'site' and btrim(v_ref) = '' then
    return jsonb_build_object('bad', jsonb_build_object('path', 'ref', 'why', 'required'));
  end if;
  if coalesce((p ->> 'clear')::boolean, false) then
    delete from public.shop_templates where scope = v_scope and lower(ref) = lower(v_ref);
    return jsonb_build_object('cleared', true, 'scope', v_scope, 'ref', v_ref);
  end if;
  insert into public.shop_templates (scope, ref, list_layout, product_layout, columns, count, show_was, add_button, updated_by, updated_at)
  values (v_scope, case when v_scope = 'site' then '' else btrim(v_ref) end,
          p ->> 'list_layout', p ->> 'product_layout', nullif(p ->> 'columns', '')::int, nullif(p ->> 'count', '')::int,
          nullif(p ->> 'show_was', '')::boolean, nullif(p ->> 'add_button', '')::boolean, p_by, now())
  on conflict (scope, lower(ref)) do update set
    list_layout = coalesce(excluded.list_layout, public.shop_templates.list_layout),
    product_layout = coalesce(excluded.product_layout, public.shop_templates.product_layout),
    columns = coalesce(excluded.columns, public.shop_templates.columns),
    count = coalesce(excluded.count, public.shop_templates.count),
    show_was = coalesce(excluded.show_was, public.shop_templates.show_was),
    add_button = coalesce(excluded.add_button, public.shop_templates.add_button),
    updated_by = excluded.updated_by, updated_at = now();
  return public.shop_layout_of('list', case when v_scope = 'category' then v_ref else '' end, case when v_scope = 'product' then v_ref else '' end);
end $$;

revoke all on function public.shop_put_template(jsonb, text) from public, anon;
grant execute on function public.shop_put_template(jsonb, text) to authenticated, service_role;

/**
 * وصلة النشر (`shop_publish` بيدوّر على `shop_put_<النوع>(key, doc)`): مستند `template` واحد للموقع كله، بيتحوّل لصفوف
 * — سطر الموقع، وسطر لكل استثناء. الكتابة **بتمسح وتكتب من جديد**، لأن المستند هو الحقيقة: استثناء اتشال من المستند
 * لازم يختفي من الجدول، مش يفضل نسخة قديمة.
 */
create or replace function public.shop_put_template(p_key text, p_doc jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b jsonb := coalesce(p_doc -> 'both', '{}'::jsonb);
  one jsonb;
  n int := 0;
begin
  if public.has_perm('store.edit') <> 'F' then
    raise exception 'no permission: store.edit' using errcode = '42501';
  end if;
  delete from public.shop_templates;
  insert into public.shop_templates (scope, ref, list_layout, product_layout, columns, count, show_was, add_button, updated_by, updated_at)
  values ('site', '', b ->> 'list_layout', b ->> 'product_layout', nullif(b ->> 'columns', '')::int,
          nullif(b ->> 'count', '')::int, nullif(b ->> 'show_was', '')::boolean, nullif(b ->> 'add_button', '')::boolean,
          coalesce(auth.uid()::text, 'system'), now());
  for one in select * from jsonb_array_elements(coalesce(b -> 'exceptions', '[]'::jsonb)) loop
    insert into public.shop_templates (scope, ref, list_layout, product_layout, columns, count, updated_by, updated_at)
    values (one ->> 'scope', btrim(coalesce(one ->> 'ref', '')), one ->> 'list_layout', one ->> 'product_layout',
            nullif(one ->> 'columns', '')::int, nullif(one ->> 'count', '')::int, coalesce(auth.uid()::text, 'system'), now());
    n := n + 1;
  end loop;
  return jsonb_build_object('rows', n + 1);
end $$;

revoke all on function public.shop_put_template(text, jsonb) from public, anon;
grant execute on function public.shop_put_template(text, jsonb) to authenticated, service_role;

/**
 * صفوف الشكل للوحة (39.6): الافتراضي والاستثناءات، الموقع الأول وبعده الأقسام ثم المنتجات. قراية بس، وبتفتح على
 * `store.view` زي باقي شاشات المتجر.
 */
create or replace function public.shop_templates_rows()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'scope', t.scope, 'ref', t.ref,
      'list_layout', t.list_layout, 'product_layout', t.product_layout,
      'columns', t.columns, 'count', t.count, 'show_was', t.show_was, 'add_button', t.add_button,
      'updated_at', t.updated_at)
    order by case t.scope when 'site' then 0 when 'category' then 1 else 2 end, lower(t.ref)), '[]'::jsonb) into out
    from public.shop_templates t;
  return out;
end $$;

revoke all on function public.shop_templates_rows() from public, anon;
grant execute on function public.shop_templates_rows() to authenticated, service_role;
