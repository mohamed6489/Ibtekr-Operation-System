-- 0470_shop_board: the store panel's one cycle — draft, preview, publish, restore — and «التواصل», the first
-- document on it (brief-SF-022-v1 §2, §3, §4).
--
-- The brief names 0394_shop_board.sql. 0463 is already taken (0463_shop_photos_thanks, SF-020), and migrations are
-- append-only: a number is never reused and an existing file is never edited. So the board takes the next free
-- number above the highest one on disk (0403_shop_product_kit). The shapes migration keeps the number the contract
-- gives it (0478_shop_shapes), which is still free.
--
-- Everything here is server-side: RLS with no policy, service_role only on the tables. The functions are the door,
-- security definer, and the first thing each one does is has_perm for the kind's own keys from shop_kinds. A kind
-- with no row in shop_kinds is refused — the row is how a package says its document exists.

alter table public.shop_docs
  add column if not exists draft jsonb,
  add column if not exists draft_at timestamptz,
  add column if not exists draft_by text;

comment on column public.shop_docs.draft is 'المسودة اللي لسه مانتشرتش؛ null يعني مفيش تعديل مستني.';

create table if not exists public.shop_history (
  id bigint generated always as identity primary key,
  kind text not null,
  key text not null default '',
  version int not null,
  live jsonb,
  at timestamptz not null default now(),
  by_who text,
  why text
);
create index if not exists shop_history_doc_idx on public.shop_history (kind, key, at desc);

comment on table public.shop_history is 'كل نشر: المستند زي ما بقى، ومين نشره وليه. آخر 50 لكل مستند.';

create table if not exists public.shop_shapes (
  kind text primary key,
  shape jsonb not null default '{}'::jsonb,
  money boolean not null default false,
  site boolean not null default true,
  tell boolean not null default false
);

comment on table public.shop_shapes is 'شكل كل نوع مستند: الخانات وأنواعها. بتتكتب من doc-shapes.js بـ tools/storefront/shapes.mjs.';
comment on column public.shop_shapes.site is 'نشره بيتكتب في sf_site.data.';
comment on column public.shop_shapes.tell is 'نشره بيطلّع تنبيه للأدمن.';

create table if not exists public.shop_kinds (
  kind text primary key,
  read_key text not null default 'store.view',
  write_key text not null default 'store.edit'
);

comment on table public.shop_kinds is 'مفتاح الصلاحية لكل نوع مستند. نوع مش هنا = مرفوض.';

create table if not exists public.shop_previews (
  hash text primary key,
  at timestamptz not null default now(),
  dies_at timestamptz not null,
  by_who text
);

comment on table public.shop_previews is 'مفاتيح المعاينة: الـ hash بس، والعمر 30 دقيقة.';

alter table public.shop_history enable row level security;
alter table public.shop_shapes enable row level security;
alter table public.shop_kinds enable row level security;
alter table public.shop_previews enable row level security;
revoke all on public.shop_history from anon, authenticated;
revoke all on public.shop_shapes from anon, authenticated;
revoke all on public.shop_kinds from anon, authenticated;
revoke all on public.shop_previews from anon, authenticated;
grant all on public.shop_history to service_role;
grant all on public.shop_shapes to service_role;
grant all on public.shop_kinds to service_role;
grant all on public.shop_previews to service_role;

-- «التواصل» is a money document: changing the WhatsApp number turns every customer and every guarantor.
insert into public.shop_kinds (kind, read_key, write_key)
values ('contact', 'store.money', 'store.money')
on conflict (kind) do update set read_key = excluded.read_key, write_key = excluded.write_key;

-- and the case that was missing: the whole of `shop_field_bad`, with `blocks` added and nothing else changed
create or replace function public.shop_field_bad(p_spec jsonb, p_val jsonb, p_path text)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  t text := coalesce(p_spec ->> 't', 'words');
  req boolean := coalesce((p_spec ->> 'req')::boolean, false);
  s text;
  n numeric;
  item jsonb;
  bad jsonb;
  i int;
begin
  if p_val is null or jsonb_typeof(p_val) = 'null' then
    return case when req then jsonb_build_object('path', p_path, 'why', 'required') else null end;
  end if;

  if t in ('words', 'rich', 'color', 'link', 'pic') then
    if jsonb_typeof(p_val) <> 'string' then
      return jsonb_build_object('path', p_path, 'why', 'not-text');
    end if;
    s := p_val #>> '{}';
    if req and btrim(s) = '' then
      return jsonb_build_object('path', p_path, 'why', 'required');
    end if;
    if p_spec ? 'max' and char_length(s) > (p_spec ->> 'max')::int then
      return jsonb_build_object('path', p_path, 'why', 'too-long');
    end if;
    if p_spec ? 'min' and char_length(s) < (p_spec ->> 'min')::int then
      return jsonb_build_object('path', p_path, 'why', 'too-short');
    end if;
    if t = 'color' and s <> '' and s !~ '^#[0-9a-fA-F]{6}$' then
      return jsonb_build_object('path', p_path, 'why', 'not-a-color');
    end if;
    if t = 'link' and s <> '' and s !~ '^/' and s !~* '^https://' then
      return jsonb_build_object('path', p_path, 'why', 'not-a-link');
    end if;
    return null;
  end if;

  if t = 'number' then
    if jsonb_typeof(p_val) <> 'number' then
      return jsonb_build_object('path', p_path, 'why', 'not-a-number');
    end if;
    n := (p_val #>> '{}')::numeric;
    if p_spec ? 'min' and n < (p_spec ->> 'min')::numeric then
      return jsonb_build_object('path', p_path, 'why', 'too-small');
    end if;
    if p_spec ? 'max' and n > (p_spec ->> 'max')::numeric then
      return jsonb_build_object('path', p_path, 'why', 'too-big');
    end if;
    return null;
  end if;

  if t = 'bool' then
    if jsonb_typeof(p_val) <> 'boolean' then
      return jsonb_build_object('path', p_path, 'why', 'not-a-bool');
    end if;
    return null;
  end if;

  if t = 'choice' then
    if jsonb_typeof(p_val) <> 'string' then
      return jsonb_build_object('path', p_path, 'why', 'not-text');
    end if;
    if not (p_spec -> 'of') ? (p_val #>> '{}') then
      return jsonb_build_object('path', p_path, 'why', 'not-a-choice');
    end if;
    return null;
  end if;

  if t = 'ask' then
    if jsonb_typeof(p_val) <> 'array' then
      return jsonb_build_object('path', p_path, 'why', 'not-a-list');
    end if;
    for i in 0 .. jsonb_array_length(p_val) - 1 loop
      if jsonb_typeof(p_val -> i) <> 'number' then
        return jsonb_build_object('path', p_path || '[' || i || ']', 'why', 'not-a-product');
      end if;
    end loop;
    return null;
  end if;

  if t = 'list' then
    if jsonb_typeof(p_val) <> 'array' then
      return jsonb_build_object('path', p_path, 'why', 'not-a-list');
    end if;
    if p_spec ? 'max' and jsonb_array_length(p_val) > (p_spec ->> 'max')::int then
      return jsonb_build_object('path', p_path, 'why', 'too-many');
    end if;
    if p_spec ? 'min' and jsonb_array_length(p_val) < (p_spec ->> 'min')::int then
      return jsonb_build_object('path', p_path, 'why', 'too-few');
    end if;
    for i in 0 .. jsonb_array_length(p_val) - 1 loop
      item := p_val -> i;
      -- `each` is either one field spec (a list of scalars) or a map of fields (a list of objects).
      if (p_spec -> 'each') ? 't' then
        bad := public.shop_field_bad(p_spec -> 'each', item, p_path || '[' || i || ']');
      else
        bad := public.shop_obj_bad(p_spec -> 'each', item, p_path || '[' || i || ']');
      end if;
      if bad is not null then return bad; end if;
    end loop;
    return null;
  end if;

  -- a page's blocks (SF-023 §2): a list of blocks, each one a kind `shop_blocks` knows, its fields that kind's own
  if t = 'blocks' then
    return public.shop_blocks_bad(p_val, p_path);
  end if;

  return jsonb_build_object('path', p_path, 'why', 'not-a-type');
end $$;

-- One object against a map of fields: a key the shape does not know is refused, and every key it does know is walked.
create or replace function public.shop_obj_bad(p_shape jsonb, p_val jsonb, p_path text)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  k text;
  bad jsonb;
begin
  if p_val is null or jsonb_typeof(p_val) <> 'object' then
    return jsonb_build_object('path', p_path, 'why', 'not-an-object');
  end if;
  for k in select jsonb_object_keys(p_val) loop
    if not (p_shape ? k) then
      return jsonb_build_object('path', case when p_path = '' then k else p_path || '.' || k end, 'why', 'unknown');
    end if;
  end loop;
  for k in select jsonb_object_keys(p_shape) loop
    bad := public.shop_field_bad(p_shape -> k, p_val -> k, case when p_path = '' then k else p_path || '.' || k end);
    if bad is not null then return bad; end if;
  end loop;
  return null;
end $$;

-- The whole document: {both, en, ar} against the kind's shape. null = sound, else the first wrong field with its path.
create or replace function public.shop_doc_ok(p_kind text, p_doc jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  shape jsonb;
  lang text;
  bad jsonb;
begin
  select s.shape into shape from public.shop_shapes s where s.kind = p_kind;
  if shape is null then
    return jsonb_build_object('path', '', 'why', 'unknown-kind');
  end if;
  if p_doc is null or jsonb_typeof(p_doc) <> 'object' then
    return jsonb_build_object('path', '', 'why', 'not-an-object');
  end if;
  for lang in select jsonb_object_keys(p_doc) loop
    if lang not in ('both', 'en', 'ar') then
      return jsonb_build_object('path', lang, 'why', 'unknown');
    end if;
  end loop;
  foreach lang in array array['both', 'en', 'ar'] loop
    if p_doc ? lang then
      bad := public.shop_obj_bad(shape -> lang, p_doc -> lang, lang);
      if bad is not null then return bad; end if;
    end if;
  end loop;
  return null;
end $$;

-- ---------------------------------------------------------------- the door

create or replace function public.shop_kind_of(p_kind text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('read', k.read_key, 'write', k.write_key, 'money', s.money, 'site', s.site, 'tell', s.tell)
  from public.shop_kinds k left join public.shop_shapes s on s.kind = k.kind
  where k.kind = p_kind
$$;

create or replace function public.shop_board()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  out jsonb;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'live', coalesce((select live from public.shop_mode limit 1), false),
    'last', (select jsonb_build_object('kind', h.kind, 'key', h.key, 'version', h.version, 'at', h.at, 'by', h.by_who)
             from public.shop_history h order by h.at desc limit 1),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'key', d.key, 'at', d.draft_at, 'by', d.draft_by)
                             order by d.draft_at desc)
                        from public.shop_docs d where d.draft is not null), '[]'::jsonb),
    'today', coalesce((select count(*) from public.shop_orders o where o.key_at >= date_trunc('day', now())), 0)
  ) into out;
  return out;
end $$;

-- ---------------------------------------------------------------- الصفحات اللي مالهاش مستند

/**
 * سبع صفحات في 0453 (‏`/bian/` · `/fast-login/` · `/freelancer/` · `/hands/` · `/med-store-template/` · `/my-orders/` ·
 * `/vendor-onboarding/`) عندها سطر في `sf_pages` ومفيهاش سطر في `shop_docs`، لأن مالها نسخة عربية تتجوّز بيها. المركّب
 * كان هيفتحها على مستند فاضي ويضيّع عنوانها، فـ`shop_doc` بقى **يبني المستند من السطر** لما مفيش مستند: العنوان من `path`،
 * والعناوين من السطر، والبلوكات فاضية (مفيش كلام بنخترعه). والمستند ده منشور — السطر نفسه منشور — فالنشر بعد كده بيكتبه
 * زي أي صفحة تانية.
 */
create or replace function public.shop_doc(p_kind text, p_key text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  k jsonb := public.shop_kind_of(p_kind);
  row_doc public.shop_docs;
  v_no bigint := case when coalesce(p_key, '') ~ '^[0-9]+$' then p_key::bigint end;
  v_en public.sf_pages;
  v_ar public.sf_pages;
  v_live jsonb := null;
begin
  if k is null then raise exception 'unknown kind: %', p_kind using errcode = '22023'; end if;
  if public.has_perm(k ->> 'read') = 'N' then
    raise exception 'no permission: %', k ->> 'read' using errcode = '42501';
  end if;
  select * into row_doc from public.shop_docs d where d.kind = p_kind and d.key = coalesce(p_key, '');
  if row_doc.kind is null and p_kind = 'page' and v_no is not null then
    select * into v_en from public.sf_pages where ref = v_no and lang = 'en' limit 1;
    if v_en.path is not null then
      select * into v_ar from public.sf_pages where path = v_en.other and lang = 'ar' limit 1;
      v_live := jsonb_build_object(
        'both', jsonb_build_object('path', v_en.path, 'image', v_en.image),
        'en', jsonb_build_object('title', v_en.title, 'name', coalesce(v_en.name, v_en.heading),
                                 'seo_description', v_en.description,
                                 'blocks', case when jsonb_typeof(v_en.blocks) = 'array' then v_en.blocks else '[]'::jsonb end),
        'ar', case when v_ar.path is null then '{}'::jsonb else jsonb_build_object(
                'title', v_ar.title, 'name', coalesce(v_ar.name, v_ar.heading),
                'seo_description', v_ar.description,
                'blocks', case when jsonb_typeof(v_ar.blocks) = 'array' then v_ar.blocks else '[]'::jsonb end) end);
    end if;
  end if;
  return jsonb_build_object(
    'kind', p_kind, 'key', coalesce(p_key, ''),
    'live', coalesce(row_doc.live, v_live), 'live_at', row_doc.live_at, 'live_by', row_doc.live_by,
    'draft', row_doc.draft, 'draft_at', row_doc.draft_at, 'draft_by', row_doc.draft_by,
    'version', coalesce(row_doc.version, 0),
    'shape', (select shape from public.shop_shapes where kind = p_kind)
  );
end $$;

create or replace function public.shop_doc_save(p_kind text, p_key text, p_draft jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  k jsonb := public.shop_kind_of(p_kind);
  bad jsonb;
  more jsonb;
  new_v int;
  v_key text := coalesce(p_key, '');
begin
  if k is null then raise exception 'unknown kind: %', p_kind using errcode = '22023'; end if;
  if public.has_perm(k ->> 'write') <> 'F' then
    raise exception 'no permission: %', k ->> 'write' using errcode = '42501';
  end if;
  bad := public.shop_doc_ok(p_kind, p_draft);
  if bad is not null then return jsonb_build_object('bad', bad); end if;
  -- the kind's own extra check, when it has one; the name comes from shop_kinds, never from the caller
  if to_regprocedure('public.shop_more_' || p_kind || '(jsonb)') is not null then
    execute format('select public.shop_more_%I($1)', p_kind) into more using p_draft;
    if more is not null then return jsonb_build_object('bad', more); end if;
  end if;

  update public.shop_docs d
     set draft = p_draft, draft_at = now(), draft_by = coalesce(auth.uid()::text, 'system'), version = d.version + 1
   where d.kind = p_kind and d.key = v_key and d.version = p_version
  returning d.version into new_v;

  if new_v is null and p_version = 0
     and not exists (select 1 from public.shop_docs d where d.kind = p_kind and d.key = v_key) then
    insert into public.shop_docs (kind, key, draft, draft_at, draft_by, version)
    values (p_kind, v_key, p_draft, now(), coalesce(auth.uid()::text, 'system'), 1)
    returning version into new_v;
  end if;

  if new_v is null then return jsonb_build_object('stale', true); end if;
  return jsonb_build_object('version', new_v, 'draft_at', now());
end $$;

create or replace function public.shop_publish(p_kind text, p_key text, p_version int, p_why text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  k jsonb := public.shop_kind_of(p_kind);
  row_doc public.shop_docs;
  bad jsonb;
  more jsonb;
  new_v int;
  v_lang text;
  part jsonb;
  changed jsonb;
  v_key text := coalesce(p_key, '');
begin
  if k is null then raise exception 'unknown kind: %', p_kind using errcode = '22023'; end if;
  if public.has_perm(k ->> 'write') <> 'F' then
    raise exception 'no permission: %', k ->> 'write' using errcode = '42501';
  end if;

  select * into row_doc from public.shop_docs d
   where d.kind = p_kind and d.key = v_key for update;
  if not found or row_doc.version <> p_version then
    return jsonb_build_object('stale', true);
  end if;
  if row_doc.draft is null then
    return jsonb_build_object('nothing', true);
  end if;

  bad := public.shop_doc_ok(p_kind, row_doc.draft);
  if bad is not null then return jsonb_build_object('bad', bad); end if;
  if to_regprocedure('public.shop_more_' || p_kind || '(jsonb)') is not null then
    execute format('select public.shop_more_%I($1)', p_kind) into more using row_doc.draft;
    if more is not null then return jsonb_build_object('bad', more); end if;
  end if;

  -- which fields moved: the names only, never the values (activity_log is read by the whole team)
  select coalesce(jsonb_agg(x.key), '[]'::jsonb) into changed
    from (select key from jsonb_each(coalesce(row_doc.draft -> 'both', '{}'::jsonb))
          union
          select key from jsonb_each(coalesce(row_doc.live -> 'both', '{}'::jsonb))) x
   where (row_doc.draft -> 'both' -> x.key) is distinct from (row_doc.live -> 'both' -> x.key);

  update public.shop_docs d
     set live = d.draft, live_at = now(), live_by = coalesce(auth.uid()::text, 'system'),
         draft = null, draft_at = null, draft_by = null, version = d.version + 1
   where d.kind = p_kind and d.key = v_key
  returning d.version into new_v;

  insert into public.shop_history (kind, key, version, live, by_who, why)
  values (p_kind, v_key, new_v, row_doc.draft, coalesce(auth.uid()::text, 'system'), p_why);

  if coalesce((k ->> 'site')::boolean, true) then
    foreach v_lang in array array['en', 'ar'] loop
      if to_regprocedure('public.shop_part_' || p_kind || '(jsonb,text)') is not null then
        execute format('select public.shop_part_%I($1, $2)', p_kind) into part using row_doc.draft, v_lang;
      else
        part := jsonb_build_object(p_kind, coalesce(row_doc.draft -> 'both', '{}'::jsonb) || coalesce(row_doc.draft -> v_lang, '{}'::jsonb));
      end if;
      update public.sf_site s set data = s.data || part, updated_at = now() where s.lang = v_lang;
      if not found then
        insert into public.sf_site (lang, data) values (v_lang, part);
      end if;
    end loop;
  end if;

  if to_regprocedure('public.shop_put_' || p_kind || '(text,jsonb)') is not null then
    execute format('select public.shop_put_%I($1, $2)', p_kind) using v_key, row_doc.draft;
  end if;

  perform public.log_activity('store.publish', p_kind, v_key, null,
                              jsonb_build_object('version', new_v, 'fields', changed, 'why', p_why));

  if coalesce((k ->> 'tell')::boolean, false) then
    insert into public.alerts (kind, title, body, role_id, entity, entity_id)
    values ('store', 'نشر مستند فلوس', jsonb_build_object('kind', p_kind, 'key', v_key, 'why', p_why)::text, 'admin', p_kind, v_key);
  end if;

  return jsonb_build_object('version', new_v, 'published_at', now());
end $$;

create or replace function public.shop_history_of(p_kind text, p_key text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  k jsonb := public.shop_kind_of(p_kind);
begin
  if k is null then raise exception 'unknown kind: %', p_kind using errcode = '22023'; end if;
  if public.has_perm(k ->> 'read') = 'N' then
    raise exception 'no permission: %', k ->> 'read' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', h.id, 'version', h.version, 'at', h.at, 'by', h.by_who, 'why', h.why)
                     order by h.at desc)
    from (select * from public.shop_history hh
           where hh.kind = p_kind and hh.key = coalesce(p_key, '')
           order by hh.at desc limit 50) h), '[]'::jsonb);
end $$;

-- An old version comes back as a draft. Publishing it is a second, deliberate step.
create or replace function public.shop_restore(p_history bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  h public.shop_history;
  k jsonb;
  new_v int;
begin
  select * into h from public.shop_history where id = p_history;
  if not found then raise exception 'no such history: %', p_history using errcode = '22023'; end if;
  k := public.shop_kind_of(h.kind);
  if k is null then raise exception 'unknown kind: %', h.kind using errcode = '22023'; end if;
  if public.has_perm(k ->> 'write') <> 'F' then
    raise exception 'no permission: %', k ->> 'write' using errcode = '42501';
  end if;
  update public.shop_docs d
     set draft = h.live, draft_at = now(), draft_by = coalesce(auth.uid()::text, 'system'), version = d.version + 1
   where d.kind = h.kind and d.key = h.key
  returning d.version into new_v;
  if new_v is null then
    insert into public.shop_docs (kind, key, draft, draft_at, draft_by, version)
    values (h.kind, h.key, h.live, now(), coalesce(auth.uid()::text, 'system'), 1)
    returning version into new_v;
  end if;
  return jsonb_build_object('version', new_v, 'draft', h.live);
end $$;

-- ---------------------------------------------------------------- preview

-- 32 random bytes as 64 hex characters, from two v4 UUIDs (no extension needed). The key is returned once; only its
-- hash is kept, and it dies after 30 minutes. Old keys are swept on the next open.
create or replace function public.shop_preview_open()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  token text;
begin
  if public.has_perm('store.view') = 'N' then
    raise exception 'no permission: store.view' using errcode = '42501';
  end if;
  delete from public.shop_previews where dies_at < now();
  token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.shop_previews (hash, dies_at, by_who)
  values (encode(sha256(convert_to(token, 'UTF8')), 'hex'), now() + interval '30 minutes',
          coalesce(auth.uid()::text, 'system'));
  return jsonb_build_object('token', token, 'dies_at', now() + interval '30 minutes');
end $$;

create or replace function public.shop_preview_ok(p_token text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.shop_previews p
    where p.hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
      and p.dies_at > now())
$$;

-- ---------------------------------------------------------------- المعاينة: عنوان الصفحة اللي لسه مسودة

/**
 * نفس `sf_preview` بتاعة 0470، وزيادة واحدة: `sf_links` في المعاينة بترجّع **عناوين المسودات كمان**.
 * من غيرها صفحة جديدة (مالهاش سطر في `sf_pages` لحد النشر) بتبقى 404 في معاينتها — واللي بيعاين مستند لسه بيكتبه
 * مش هيعرف يشوفه. الرد العادي (`sf_links` بره المعاينة) مابيتغيّرش.
 */
create or replace function public.sf_preview(p_token text, p_ask jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_read text := coalesce(p_ask ->> 'read', '');
  v_args jsonb := coalesce(p_ask -> 'args', '{}'::jsonb);
  v_lang text;
  out jsonb;
  part jsonb;
  drafts jsonb;
  d record;
begin
  if not public.shop_preview_ok(p_token) then
    return null;
  end if;

  if v_read = 'sf_site' then
    v_lang := case when v_args ->> 'lang' = 'ar' then 'ar' else 'en' end;
    out := coalesce(public.sf_site(v_lang), '{}'::jsonb);
    for d in select k.kind from public.shop_shapes k where k.site
              and exists (select 1 from public.shop_docs dd where dd.kind = k.kind and dd.draft is not null) loop
      if to_regprocedure('public.shop_part_' || d.kind || '(jsonb,text)') is not null then
        execute format('select public.shop_part_%I($1, $2)', d.kind) into part
          using (select dd.draft from public.shop_docs dd where dd.kind = d.kind and dd.draft is not null order by dd.draft_at desc limit 1), v_lang;
      else
        part := jsonb_build_object(d.kind,
          coalesce((select dd.draft -> 'both' from public.shop_docs dd where dd.kind = d.kind and dd.draft is not null order by dd.draft_at desc limit 1), '{}'::jsonb)
          || coalesce((select dd.draft -> v_lang from public.shop_docs dd where dd.kind = d.kind and dd.draft is not null order by dd.draft_at desc limit 1), '{}'::jsonb));
      end if;
      out := out || part;
    end loop;
    return out;
  end if;

  -- 23.7: a preview shows the same codes the page does — the block is drawn from this read, and an empty one in the
  -- preview would look like a broken block to the owner writing it
  if v_read = 'shop_public_codes' then
    return public.shop_public_codes(coalesce((v_args ->> 'most')::int, 12));
  end if;

  if v_read = 'sf_links' then
    out := public.sf_links();
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'page', 'lang', l.lang, 'id', dd.key, 'path', l.path,
             'guest', null, 'name', l.name)), '[]'::jsonb)
      into drafts
      from public.shop_docs dd
      cross join lateral (values
        ('en', dd.draft #>> '{both,path}', dd.draft #>> '{en,name}'),
        ('ar', case when (dd.draft #>> '{both,path}') = '/' then '/ar' else '/ar' || (dd.draft #>> '{both,path}') end,
               dd.draft #>> '{ar,name}')
      ) as l(lang, path, name)
     where dd.kind = 'page' and dd.draft is not null and coalesce(dd.draft #>> '{both,path}', '') <> '';
    return jsonb_set(coalesce(out, '{}'::jsonb), '{rows}',
      coalesce(out -> 'rows', '[]'::jsonb) || coalesce(drafts, '[]'::jsonb));
  end if;

  -- a read this preview does not know is not a read it will answer
  return null;
end $$;

-- «التواصل» as the site reads it: the four keys of brief-SF-014 §4 and not `code_channel` — the number that sends
-- sign-in codes never reaches the site.
create or replace function public.shop_part_contact(p_doc jsonb, p_lang text)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object('contact',
    (coalesce(p_doc -> 'both', '{}'::jsonb) || coalesce(p_doc -> coalesce(p_lang, 'ar'), '{}'::jsonb))
      - 'code_channel')
$$;

revoke execute on function public.shop_field_bad(jsonb, jsonb, text) from public, anon, authenticated;
revoke execute on function public.shop_obj_bad(jsonb, jsonb, text) from public, anon, authenticated;
revoke execute on function public.shop_kind_of(text) from public, anon, authenticated;
grant execute on function public.shop_doc_ok(text, jsonb) to authenticated, service_role;
grant execute on function public.shop_board() to authenticated, service_role;
grant execute on function public.shop_doc(text, text) to authenticated, service_role;
grant execute on function public.shop_doc_save(text, text, jsonb, int) to authenticated, service_role;
grant execute on function public.shop_publish(text, text, int, text) to authenticated, service_role;
grant execute on function public.shop_history_of(text, text) to authenticated, service_role;
grant execute on function public.shop_restore(bigint) to authenticated, service_role;
grant execute on function public.shop_preview_open() to authenticated, service_role;
grant execute on function public.shop_preview_ok(text) to service_role;
grant execute on function public.sf_preview(text, jsonb) to service_role;
revoke execute on function public.sf_preview(text, jsonb) from public, anon, authenticated;
grant execute on function public.shop_part_contact(jsonb, text) to service_role;
