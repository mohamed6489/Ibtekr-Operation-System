-- 0487_shop_selling: الشحن والدفع والكوبونات وخانات التخصيص (SF-024). الرقم في البريف كان 0466 وهو مأخوذ، وآخر رقم
-- متاح بعد SF-039 كان 0487.
--
-- اللي هنا دلوقتي: فحص الشحن اللي الداتابيز نفسها بتقوله (§2 و24.6) — محافظة في منطقتين، كود محافظة مش موجود، سعر سالب
-- أو فاضي، منطقة من غير محافظات. الشاشة بتقول نفس الكلام، لكن الحكم هنا: `shop_publish` بيمر عليه قبل أي نشر.
--
-- الحساب نفسه مابيتكررش هنا: القاعدة في `money-rules.js` وحدها (C3)، والداتابيز بتاخد نتيجتها. اللي بنفحصه الشكل
-- والمدى، مش السعر النهائي.

create or replace function public.shop_more_shipping(p_doc jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_zones jsonb;
  v_zone jsonb;
  v_other jsonb;
  v_key text;
  v_state text;
  v_seen_keys text[] := '{}';
  v_seen_states text[] := '{}';
  v_kind text;
  v_kinds text[];
  v_price jsonb;
  v_n int := 0;
begin
  if p_doc is null or jsonb_typeof(p_doc) <> 'object' then
    return jsonb_build_object('path', '', 'why', 'not-an-object');
  end if;
  v_zones := p_doc -> 'zones';
  if v_zones is null or jsonb_typeof(v_zones) <> 'array' or jsonb_array_length(v_zones) = 0 then
    return jsonb_build_object('path', 'zones', 'why', 'required');
  end if;

  -- the classes the shop charges for: a price for a class the shop does not have is a typo, not a price
  if p_doc ? 'kinds' then
    if jsonb_typeof(p_doc -> 'kinds') <> 'array' then
      return jsonb_build_object('path', 'kinds', 'why', 'not-a-list');
    end if;
    select coalesce(array_agg(value), '{}') into v_kinds from jsonb_array_elements_text(p_doc -> 'kinds') as value;
  else
    v_kinds := '{}';
  end if;

  for v_zone in select * from jsonb_array_elements(v_zones) loop
    if jsonb_typeof(v_zone) <> 'object' then
      return jsonb_build_object('path', 'zones', 'why', 'not-an-object');
    end if;
    v_key := nullif(btrim(coalesce(v_zone ->> 'key', '')), '');
    if v_key is null then
      return jsonb_build_object('path', 'zones', 'why', 'key-required');
    end if;
    if v_key = any(v_seen_keys) then
      return jsonb_build_object('path', 'zones/' || v_key, 'why', 'twice');
    end if;
    v_seen_keys := v_seen_keys || v_key;

    -- a governorate belongs to one zone: in two, the customer pays whichever the loop reached first
    if v_zone ? 'states' then
      if jsonb_typeof(v_zone -> 'states') <> 'array' then
        return jsonb_build_object('path', 'zones/' || v_key || '/states', 'why', 'not-a-list');
      end if;
      for v_state in select jsonb_array_elements_text(v_zone -> 'states') loop
        if v_state !~ '^EG-(0[1-9]|1[0-9]|2[0-7])$' then
          return jsonb_build_object('path', 'zones/' || v_key || '/states', 'why', 'state-unknown', 'state', v_state);
        end if;
        if v_state = any(v_seen_states) then
          return jsonb_build_object('path', 'zones/' || v_key || '/states', 'why', 'state-twice', 'state', v_state);
        end if;
        v_seen_states := v_seen_states || v_state;
      end loop;
      if jsonb_array_length(v_zone -> 'states') = 0 then
        return jsonb_build_object('path', 'zones/' || v_key || '/states', 'why', 'states-empty');
      end if;
    end if;

    -- a price that is negative, empty or not a number is not published: «مش بنشحن» is said in words, not as a number
    if v_zone ? 'plain' and jsonb_typeof(v_zone -> 'plain') <> 'null' then
      if jsonb_typeof(v_zone -> 'plain') <> 'number' or (v_zone ->> 'plain')::numeric < 0 then
        return jsonb_build_object('path', 'zones/' || v_key || '/plain', 'why', 'price');
      end if;
    end if;
    if v_zone ? 'cost' and jsonb_typeof(v_zone -> 'cost') <> 'null' then
      if jsonb_typeof(v_zone -> 'cost') <> 'number' or (v_zone ->> 'cost')::numeric < 0 then
        return jsonb_build_object('path', 'zones/' || v_key || '/cost', 'why', 'price');
      end if;
    end if;
    if v_zone ? 'classes' and jsonb_typeof(v_zone -> 'classes') = 'object' then
      for v_kind, v_price in select key, value from jsonb_each(v_zone -> 'classes') loop
        if cardinality(v_kinds) > 0 and not (v_kind = any(v_kinds)) then
          return jsonb_build_object('path', 'zones/' || v_key || '/classes/' || v_kind, 'why', 'class-unknown');
        end if;
        if jsonb_typeof(v_price) <> 'number' or (v_price #>> '{}')::numeric < 0 then
          return jsonb_build_object('path', 'zones/' || v_key || '/classes/' || v_kind, 'why', 'price');
        end if;
      end loop;
    end if;
  end loop;

  -- the free-shipping key (SF-015): an amount that is not a number, or a negative one, is not a threshold
  if p_doc ? 'free' and jsonb_typeof(p_doc -> 'free') = 'object' then
    if p_doc -> 'free' ? 'from' and jsonb_typeof(p_doc -> 'free' -> 'from') <> 'null' then
      if jsonb_typeof(p_doc -> 'free' -> 'from') <> 'number' or (p_doc -> 'free' ->> 'from')::numeric < 0 then
        return jsonb_build_object('path', 'free/from', 'why', 'price');
      end if;
    end if;
  end if;

  -- every price row names a zone that exists, and the count is the rows there are — not a number typed beside them
  if p_doc ? 'prices' then
    if jsonb_typeof(p_doc -> 'prices') <> 'array' then
      return jsonb_build_object('path', 'prices', 'why', 'not-a-list');
    end if;
    for v_price in select * from jsonb_array_elements(p_doc -> 'prices') loop
      v_n := v_n + 1;
      v_key := coalesce(v_price ->> 'zone', '');
      if v_key = '' or not (v_key = any(v_seen_keys)) then
        return jsonb_build_object('path', 'prices/' || v_n, 'why', 'zone-unknown', 'zone', v_key);
      end if;
      if not (v_price ? 'price') or jsonb_typeof(v_price -> 'price') <> 'number' or (v_price ->> 'price')::numeric < 0 then
        return jsonb_build_object('path', 'prices/' || v_n, 'why', 'price');
      end if;
    end loop;
    if p_doc ? 'count' and jsonb_typeof(p_doc -> 'count') = 'number' and (p_doc ->> 'count')::int <> v_n then
      return jsonb_build_object('path', 'count', 'why', 'count-mismatch', 'rows', v_n);
    end if;
  end if;

  return null;
end $$;

comment on function public.shop_more_shipping(jsonb) is
  'SF-024 §2: فحص الشحن اللي الداتابيز بتقوله — محافظة في منطقتين، كود مش موجود، سعر سالب أو فاضي، منطقة من غير محافظات.';

revoke all on function public.shop_more_shipping(jsonb) from public, anon;
grant execute on function public.shop_more_shipping(jsonb) to authenticated, service_role;

-- ── الكوبونات (§4) ───────────────────────────────────────────────────────────────────────────────────────────────
-- القراية والكتابة والقراية على `store.money`، وكل واحدة بتسجّل في `activity_log` **أول حرفين من الكود وأسامي الخانات
-- اللي اتغيّرت بس** — السجل بيقراه أي حد عنده الإعدادات، فكود كوبون كامل فيه معناه إن حد ياخده ويستعمله (24.5).

/** حالة الكوبون كما هي دلوقتي، من صف واحد: شغّال · هيبدأ · خلص · مقفول. */
create or replace function public.shop_coupon_state(p_row public.shop_coupons)
returns text language sql stable set search_path = public as $$
  select case
    when not p_row.is_on then 'off'
    when p_row.starts_at is not null and p_row.starts_at > now() then 'soon'
    when p_row.ends_at is not null and p_row.ends_at < now() then 'done'
    when p_row.uses is not null and p_row.used >= p_row.uses then 'done'
    else 'live'
  end
$$;

/** شروط الكوبون بالكلام المصري، اللي الشاشة بتقراه بدل ما تترجم خانات. اللي مش موجود مايتكتبش. */
create or replace function public.shop_coupon_words(p_row public.shop_coupons)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(w order by i), '[]'::jsonb)
  from (values
    (1, case p_row.kind when 'percent' then 'نسبة ' || trim(to_char(p_row.amount, 'FM999999990.##')) || '%'
                        else 'مبلغ ثابت ' || trim(to_char(p_row.amount, 'FM999999990')) || ' جنيه' end),
    (2, case when p_row.least is not null then 'من ' || trim(to_char(p_row.least, 'FM999999990')) || ' جنيه' end),
    (3, case when p_row.most is not null then 'لحد ' || trim(to_char(p_row.most, 'FM999999990')) || ' جنيه' end),
    (4, case when p_row.first_only then 'لأول أوردر' end),
    (5, case when p_row.uses_each is not null then 'مرة واحدة لكل زبون' end),
    (6, case when p_row.alone then 'مايتجمعش مع غيره' end),
    (7, case when p_row.no_sale then 'مابيسريش على اللي عليه خصم' end),
    (8, case when p_row.ends_at is null then 'من غير ميعاد نهاية' end),
    (9, case when p_row.uses is null then 'من غير عدد' end),
    (10, case when p_row.is_public then 'بيبان على الموقع' end)
  ) as t(i, w)
  where w is not null
$$;

create or replace function public.shop_coupon_list(p_ask jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  out jsonb;
  v_q text := nullif(btrim(coalesce(p_ask ->> 'q', '')), '');
  v_state text := nullif(btrim(coalesce(p_ask ->> 'state', '')), '');
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'code', c.code, 'kind', c.kind, 'amount', c.amount,
      'words', public.shop_coupon_words(c), 'state', public.shop_coupon_state(c),
      'used', c.used, 'uses', c.uses, 'uses_each', c.uses_each,
      'starts_at', c.starts_at, 'ends_at', c.ends_at,
      'is_public', c.is_public, 'is_on', c.is_on, 'note', c.note, 'created_at', c.created_at)
      order by c.created_at desc, c.code), '[]'::jsonb) into out
    from public.shop_coupons c
    where (v_q is null or c.code ilike v_q || '%' or coalesce(c.note, '') ilike '%' || v_q || '%')
      and (v_state is null or public.shop_coupon_state(c) = v_state);
  return out;
end $$;

/** أول حرفين بس من الكود، لأي سجل. */
create or replace function public.shop_coupon_hint(p_code text)
returns text language sql immutable set search_path = public as $$
  select left(upper(coalesce(p_code, '')), 2)
$$;

create or replace function public.shop_coupon_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(btrim(coalesce(p ->> 'code', '')));
  v_old public.shop_coupons;
  v_row public.shop_coupons;
  v_fields text[] := '{}';
  v_k text;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  if v_code !~ '^[A-Z0-9_-]{3,30}$' then
    return jsonb_build_object('bad', jsonb_build_object('path', 'code', 'why', 'code'));
  end if;
  -- الشكل قبل الجدول: الخانة اللي غلط بترجع باسمها، مش «amount» لكل حاجة
  if coalesce(p ->> 'kind', '') not in ('percent', 'cart') then
    return jsonb_build_object('bad', jsonb_build_object('path', 'kind', 'why', 'not-a-choice'));
  end if;
  if (p ->> 'amount') is null or jsonb_typeof(p -> 'amount') <> 'number' or (p ->> 'amount')::numeric <= 0
     or ((p ->> 'kind') = 'percent' and (p ->> 'amount')::numeric > 100) then
    return jsonb_build_object('bad', jsonb_build_object('path', 'amount', 'why', 'not-allowed'));
  end if;
  if (p ->> 'least') is not null and (p ->> 'most') is not null and (p ->> 'least')::numeric > (p ->> 'most')::numeric then
    return jsonb_build_object('bad', jsonb_build_object('path', 'least', 'why', 'above-most'));
  end if;
  if (p ->> 'starts_at') is not null and (p ->> 'ends_at') is not null
     and (p ->> 'starts_at')::timestamptz >= (p ->> 'ends_at')::timestamptz then
    return jsonb_build_object('bad', jsonb_build_object('path', 'starts_at', 'why', 'after-end'));
  end if;
  select * into v_old from public.shop_coupons where code = v_code;

  -- كود اتستعمل مابيتغيّرش: لا نوعه ولا مبلغه ولا شروطه — بيتقفل ويتعمل واحد جديد
  if v_old.code is not null and v_old.used > 0 then
    for v_k in select jsonb_object_keys(p) loop
      if v_k in ('kind', 'amount', 'least', 'most', 'alone', 'no_sale', 'uses', 'uses_each', 'first_only',
                 'categories', 'not_categories', 'products', 'starts_at', 'ends_at') then
        return jsonb_build_object('bad', jsonb_build_object('path', v_k, 'why', 'used-code'));
      end if;
    end loop;
  end if;

  begin
    insert into public.shop_coupons as c (code, kind, amount, starts_at, ends_at, least, most, alone, no_sale,
        categories, not_categories, products, uses, uses_each, first_only, is_public, is_on, note, created_by)
    values (v_code, p ->> 'kind', (p ->> 'amount')::numeric,
        nullif(p ->> 'starts_at', '')::timestamptz, nullif(p ->> 'ends_at', '')::timestamptz,
        nullif(p ->> 'least', '')::numeric, nullif(p ->> 'most', '')::numeric,
        coalesce((p ->> 'alone')::boolean, false), coalesce((p ->> 'no_sale')::boolean, false),
        (select array_agg(x::bigint) from jsonb_array_elements_text(coalesce(p -> 'categories', '[]'::jsonb)) x),
        (select array_agg(x::bigint) from jsonb_array_elements_text(coalesce(p -> 'not_categories', '[]'::jsonb)) x),
        (select array_agg(x::bigint) from jsonb_array_elements_text(coalesce(p -> 'products', '[]'::jsonb)) x),
        nullif(p ->> 'uses', '')::int, nullif(p ->> 'uses_each', '')::int,
        coalesce((p ->> 'first_only')::boolean, false), coalesce((p ->> 'is_public')::boolean, false),
        coalesce((p ->> 'is_on')::boolean, true), nullif(p ->> 'note', ''), current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
    on conflict (code) do update set
      kind = excluded.kind, amount = excluded.amount, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
      least = excluded.least, most = excluded.most, alone = excluded.alone, no_sale = excluded.no_sale,
      categories = excluded.categories, not_categories = excluded.not_categories, products = excluded.products,
      uses = excluded.uses, uses_each = excluded.uses_each, first_only = excluded.first_only,
      is_public = excluded.is_public, is_on = excluded.is_on, note = excluded.note
    returning * into v_row;
  exception when check_violation then
    -- قيود الجدول (نسبة فوق 100 · مبلغ صفر أو سالب · least > most · كود مش على الشكل) بترجع بجملتها
    return jsonb_build_object('bad', jsonb_build_object('path', 'amount', 'why', 'not-allowed'));
  end;

  -- السجل: أول حرفين وأسامي الخانات، مش القيم
  for v_k in select jsonb_object_keys(p) loop
    v_fields := v_fields || v_k;
  end loop;
  insert into public.activity_log (actor, action, entity, entity_id, old_value, new_value)
  values ((current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid,
    case when v_old.code is null then 'shop.coupon.add' else 'shop.coupon.edit' end,
    'shop_coupon', public.shop_coupon_hint(v_code),
    case when v_old.code is null then null else jsonb_build_object('fields', to_jsonb(v_fields)) end,
    jsonb_build_object('fields', to_jsonb(v_fields)));

  return jsonb_build_object('ok', true, 'code', v_row.code, 'state', public.shop_coupon_state(v_row),
    'words', public.shop_coupon_words(v_row));
end $$;

create or replace function public.shop_coupon_close(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_row public.shop_coupons;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  update public.shop_coupons set is_on = false where code = v_code returning * into v_row;
  if v_row.code is null then
    return jsonb_build_object('missing', true);
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values ((current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid, 'shop.coupon.close', 'shop_coupon',
    public.shop_coupon_hint(v_code), jsonb_build_object('fields', jsonb_build_array('is_on')));
  return jsonb_build_object('ok', true, 'code', v_row.code, 'state', 'off');
end $$;

revoke all on function public.shop_coupon_state(public.shop_coupons) from public, anon;
revoke all on function public.shop_coupon_words(public.shop_coupons) from public, anon;
revoke all on function public.shop_coupon_list(jsonb) from public, anon;
revoke all on function public.shop_coupon_hint(text) from public, anon;
revoke all on function public.shop_coupon_save(jsonb) from public, anon;
revoke all on function public.shop_coupon_close(text) from public, anon;
grant execute on function public.shop_coupon_state(public.shop_coupons) to authenticated, service_role;
grant execute on function public.shop_coupon_words(public.shop_coupons) to authenticated, service_role;
grant execute on function public.shop_coupon_list(jsonb) to authenticated, service_role;
grant execute on function public.shop_coupon_hint(text) to authenticated, service_role;
grant execute on function public.shop_coupon_save(jsonb) to authenticated, service_role;
grant execute on function public.shop_coupon_close(text) to authenticated, service_role;

-- ── خانات التخصيص (§5) ──────────────────────────────────────────────────────────────────────────────────────────
-- الخانة اللي عليها أوردرات مابتتمسحش: بتتقفل، والأوردر القديم بيفضل شايف كلامها. والخانة بتقول على كام منتج هتبان
-- قبل ما تتخزن، عشان صفوت يشوف الرقم ده وهو بيكتب مش بعد ما ينشر.

create or replace function public.shop_field_shown(p_row public.shop_fields)
returns int language sql stable set search_path = public as $$
  -- «هتبان على كام منتج»: المنشور بس، واللي في القايمة لو القايمة مكتوبة، وقسمه لو الأقسام مكتوبة. أقسام المنتج
  -- بتتقري من عمود الكتالوج `raw` زي ما هو مكتوب فيه، مش من جدول تاني.
  select count(*)::int from public.products p
   where p.status = 'publish'
     and (coalesce(cardinality(p_row.products), 0) = 0 or p.id = any(p_row.products))
     and (coalesce(cardinality(p_row.categories), 0) = 0
          or coalesce(p.raw -> 'categories', '[]'::jsonb) ?| (select array_agg(c::text) from unnest(p_row.categories) c))
$$;

create or replace function public.shop_field_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', f.id, 'kind', f.kind, 'label_en', f.label_en, 'label_ar', f.label_ar,
      'note_en', f.note_en, 'note_ar', f.note_ar, 'required', f.required,
      'rules', f.rules, 'price', f.price, 'products', f.products, 'categories', f.categories,
      'is_on', f.is_on, 'shown', public.shop_field_shown(f))
      order by f.sort, f.id), '[]'::jsonb) into out
    from public.shop_fields f;
  return out;
end $$;

create or replace function public.shop_field_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id text := btrim(coalesce(p ->> 'id', ''));
  v_old public.shop_fields;
  v_row public.shop_fields;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  if v_id = '' then
    return jsonb_build_object('bad', jsonb_build_object('path', 'id', 'why', 'required'));
  end if;
  if coalesce(p ->> 'kind', '') not in ('size', 'text', 'photos', 'number', 'choice') then
    return jsonb_build_object('bad', jsonb_build_object('path', 'kind', 'why', 'not-a-choice'));
  end if;
  if coalesce(btrim(p ->> 'label_ar'), '') = '' and coalesce(btrim(p ->> 'label_en'), '') = '' then
    return jsonb_build_object('bad', jsonb_build_object('path', 'label_ar', 'why', 'required'));
  end if;
  -- السعر: من غير · زيادة · بالمتر — والقيمة رقم صحيح موجب
  if p ? 'price' and jsonb_typeof(p -> 'price') = 'object' then
    if coalesce(p -> 'price' ->> 'kind', 'none') not in ('none', 'add', 'meter') then
      return jsonb_build_object('bad', jsonb_build_object('path', 'price/kind', 'why', 'not-a-choice'));
    end if;
    if coalesce(p -> 'price' ->> 'kind', 'none') <> 'none'
       and (jsonb_typeof(p -> 'price' -> 'amount') <> 'number' or (p -> 'price' ->> 'amount')::numeric <= 0) then
      return jsonb_build_object('bad', jsonb_build_object('path', 'price/amount', 'why', 'not-allowed'));
    end if;
  end if;

  select * into v_old from public.shop_fields where id = v_id;
  if v_old.id is not null and v_old.kind <> (p ->> 'kind') then
    return jsonb_build_object('bad', jsonb_build_object('path', 'kind', 'why', 'kind-fixed'));
  end if;

  begin
    insert into public.shop_fields as f (id, kind, label_en, label_ar, note_en, note_ar, required, rules, price,
        products, categories, sort, is_on)
    values (v_id, p ->> 'kind', nullif(p ->> 'label_en', ''), nullif(p ->> 'label_ar', ''),
        nullif(p ->> 'note_en', ''), nullif(p ->> 'note_ar', ''), coalesce((p ->> 'required')::boolean, false),
        coalesce(p -> 'rules', '{}'::jsonb), coalesce(p -> 'price', '{"kind":"none"}'::jsonb),
        (select array_agg(x::bigint) from jsonb_array_elements_text(coalesce(p -> 'products', '[]'::jsonb)) x),
        (select array_agg(x::bigint) from jsonb_array_elements_text(coalesce(p -> 'categories', '[]'::jsonb)) x),
        coalesce((p ->> 'sort')::int, 0), coalesce((p ->> 'is_on')::boolean, true))
    on conflict (id) do update set
      label_en = excluded.label_en, label_ar = excluded.label_ar, note_en = excluded.note_en, note_ar = excluded.note_ar,
      required = excluded.required, rules = excluded.rules, price = excluded.price,
      products = excluded.products, categories = excluded.categories, sort = excluded.sort, is_on = excluded.is_on
    returning * into v_row;
  exception when check_violation then
    return jsonb_build_object('bad', jsonb_build_object('path', 'kind', 'why', 'not-allowed'));
  end;

  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values ((current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid,
    case when v_old.id is null then 'shop.field.add' else 'shop.field.edit' end, 'shop_field', v_id,
    jsonb_build_object('fields', (select to_jsonb(array_agg(k)) from jsonb_object_keys(p) k)));
  return jsonb_build_object('ok', true, 'id', v_row.id, 'shown', public.shop_field_shown(v_row));
end $$;

/** إقفال خانة: مابتتمسحش لو عليها أوردرات — بتتقفل، والأوردر القديم بيفضل شايف كلامها (§5). */
create or replace function public.shop_field_close(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_row public.shop_fields;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  update public.shop_fields set is_on = false where id = btrim(coalesce(p_id, '')) returning * into v_row;
  if v_row.id is null then
    return jsonb_build_object('missing', true);
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values ((current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid, 'shop.field.close', 'shop_field',
    v_row.id, jsonb_build_object('fields', jsonb_build_array('is_on')));
  return jsonb_build_object('ok', true, 'id', v_row.id, 'is_on', v_row.is_on);
end $$;

revoke all on function public.shop_field_shown(public.shop_fields) from public, anon;
revoke all on function public.shop_field_list() from public, anon;
revoke all on function public.shop_field_save(jsonb) from public, anon;
revoke all on function public.shop_field_close(text) from public, anon;
grant execute on function public.shop_field_shown(public.shop_fields) to authenticated, service_role;
grant execute on function public.shop_field_list() to authenticated, service_role;
grant execute on function public.shop_field_save(jsonb) to authenticated, service_role;
grant execute on function public.shop_field_close(text) to authenticated, service_role;

-- ── أنواع المستندات: الكوبون والخانة فلوس ────────────────────────────────────────────────────────────────────────
-- النوع اللي مالوش صف في `shop_kinds` مرفوض، والصف هو طريقة الحزمة إنها تقول إن المستند ده موجود. الكوبون وخانة
-- التخصيص بيغيّروا اللي الزبون بيدفعه، فقرايتهم وكتابتهم على `store.money` مش `store.edit`.
insert into public.shop_kinds (kind, read_key, write_key) values
  ('coupon', 'store.money', 'store.money'),
  ('field',  'store.money', 'store.money')
on conflict (kind) do update set read_key = excluded.read_key, write_key = excluded.write_key;

-- ── شكل المستندين: الشحن والدفع (SF-024) — مكتوب بـ tools/storefront/shapes.mjs من storefront/lib/doc-shapes.js ──
insert into public.shop_shapes (kind, shape, money, site, tell) values
  ('checkout', '{"both":{"methods":{"t":"list","max":12,"req":true,"each":{"key":{"t":"words","label":"المفتاح","req":true,"max":40},"on":{"t":"bool","label":"شغّالة"},"note":{"t":"rich","label":"نصّها","max":300}}},"deposit":{"t":"list","max":1,"each":{"percent":{"t":"number","label":"نسبة العربون","min":0,"max":100},"custom":{"t":"number","label":"نسبة المخصص","min":0,"max":100}}},"kit":{"t":"bool","label":"مفتاح الأطقم"},"call":{"t":"words","label":"هنكلّمك خلال","max":80}},"en":{"terms":{"t":"rich","label":"Terms","max":2000},"warranty":{"t":"rich","label":"Warranty","max":1200},"methods":{"t":"list","max":12,"each":{"key":{"t":"words","req":true,"max":40},"name":{"t":"words","req":true,"max":60},"on":{"t":"bool"},"note":{"t":"rich","max":300}}}},"ar":{"terms":{"t":"rich","label":"الشروط","max":2000},"warranty":{"t":"rich","label":"الضمان","max":1200},"methods":{"t":"list","max":12,"each":{"key":{"t":"words","req":true,"max":40},"name":{"t":"words","req":true,"max":60},"on":{"t":"bool"},"note":{"t":"rich","max":300}}}}}'::jsonb, true, true, false),
  ('shipping', '{"both":{"zones":{"t":"list","max":40,"req":true,"each":{"key":{"t":"words","label":"المفتاح","req":true,"max":40},"name":{"t":"words","label":"الاسم","req":true,"max":80},"states":{"t":"list","max":40,"each":{"code":{"t":"words","req":true,"max":8}}},"cost":{"t":"number","label":"التكلفة اللي بتتجمع","min":0},"plain":{"t":"number","label":"من غير كلاس","min":0},"classes":{"t":"list","max":12,"each":{"kind":{"t":"words","label":"الكلاس","req":true,"max":40},"price":{"t":"number","label":"السعر","req":true,"min":0}}},"sum":{"t":"bool","label":"بتتجمع"}}},"kinds":{"t":"list","max":12,"each":{"kind":{"t":"words","req":true,"max":40}}},"free":{"t":"list","max":1,"each":{"open":{"t":"bool","label":"الشحن المجاني مفتوح"},"from":{"t":"number","label":"من مبلغ","min":0},"or_coupon":{"t":"bool","label":"أو بكوبون"},"before_discount":{"t":"bool","label":"قبل الخصم"}}},"prices":{"t":"list","max":400,"each":{"zone":{"t":"words","label":"المنطقة","req":true,"max":40},"price":{"t":"number","label":"السعر","req":true,"min":0}}},"count":{"t":"number","label":"عدد الأسعار","min":0}}}'::jsonb, true, true, false)
on conflict (kind) do update
  set shape = excluded.shape, money = excluded.money, site = excluded.site, tell = excluded.tell;

-- ── آلة التجربة (§6) ────────────────────────────────────────────────────────────────────────────────────────────
-- نفس مفاتيح `shop_facts` بالظبط، بس المستندات اللي ليها مسودة بتتقري من المسودة. الحساب نفسه مابيتكررش: الشاشة
-- بتنده الاتنين بنفس `IBMoney.quoteOf` وبتقارن، والفرق بيبان من الفرق بين النداءين (24.8).
-- التوقيع بياخد `p_draft` اختياري: نداء بتلات أركان (زي ما البريف كتبه) بيرجع المسودة، والنداء الرابع بيرجّع
-- المنشور بنفس حساب `shop_facts` — مش نسخة تانية من الحساب.
drop function if exists public.shop_try_facts(jsonb, text[], text);
create or replace function public.shop_try_facts(p_lines jsonb, p_codes text[], p_lang text default 'ar',
  p_draft boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_out jsonb;
  v_ship jsonb;
  v_free jsonb;
  v_dep jsonb;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  v_out := public.shop_facts(case when p_lang = 'en' then 'en' else 'ar' end, p_lines, p_codes);
  -- المنشور: نفس النداء بالظبط، من غير أي فرع بيغيّر رقم — عشان الاختبار 24.11 يقدر يقارن سطر بسطر
  if not coalesce(p_draft, true) then
    return v_out;
  end if;

  -- المسودة لو موجودة، والمنشور لو مفيش — والفرق نفسه بيرجع في `trial` عشان الشاشة تقول الرقم جه منين
  select coalesce(d.draft, d.live) into v_ship from public.shop_docs d where d.kind = 'ship' and d.key = '';
  select coalesce(d.draft, d.live) into v_free from public.shop_docs d where d.kind = 'ship' and d.key = 'free';
  select coalesce(d.draft, d.live) into v_dep from public.shop_docs d where d.kind = 'checkout' and d.key = '';

  return v_out || jsonb_build_object(
    'shipDoc', coalesce(v_ship, v_out -> 'shipDoc', '{}'::jsonb),
    'free', coalesce(v_free, v_out -> 'free', '{"open":false}'::jsonb),
    'deposit', coalesce(v_dep -> 'deposit', v_out -> 'deposit', '{"usual":null,"custom":null}'::jsonb));
  -- مفيش مفتاح زيادة: نفس مفاتيح `shop_facts` بالظبط، وإلا الشاشة بتقارن شكلين مختلفين. الشاشة عارفة أي مستند
  -- عليه مسودة من `shop_docs` نفسها، ومش محتاجة الحقيقة دي تتنقل جوه النداء.
end $$;

revoke all on function public.shop_try_facts(jsonb, text[], text, boolean) from public, anon;
grant execute on function public.shop_try_facts(jsonb, text[], text, boolean) to authenticated, service_role;

/** مفتاح الكوبون: بيقفل وبيفتح، والصف بيفضل — القفل مش مسح. */
create or replace function public.shop_coupon_on(p_code text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_row public.shop_coupons;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  update public.shop_coupons set is_on = coalesce(p_on, true) where code = upper(btrim(coalesce(p_code, '')))
    returning * into v_row;
  if v_row.code is null then
    return jsonb_build_object('missing', true);
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, new_value)
  values ((current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid,
    case when p_on then 'shop.coupon.open' else 'shop.coupon.close' end, 'shop_coupon',
    public.shop_coupon_hint(v_row.code), jsonb_build_object('fields', jsonb_build_array('is_on')));
  return jsonb_build_object('ok', true, 'code', v_row.code, 'state', public.shop_coupon_state(v_row));
end $$;

revoke all on function public.shop_coupon_on(text, boolean) from public, anon;
grant execute on function public.shop_coupon_on(text, boolean) to authenticated, service_role;

/** «مين استعمله» (§4): رقم الأوردر واليوم والخصم — من غير اسم ولا تليفون ولا عنوان. */
create or replace function public.shop_coupon_orders(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if public.has_perm('store.money') <> 'F' then
    raise exception 'no permission: store.money' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'no', o.number,
      'day', to_char(s.key_at, 'YYYY-MM-DD'),
      'discount', coalesce((s.sums -> 'sums' ->> 'off')::numeric, 0))
      order by s.key_at desc), '[]'::jsonb) into out
    from public.shop_orders s join public.orders o on o.id = s.order_id
   where coalesce(s.coupons, '[]'::jsonb) ? upper(btrim(coalesce(p_code, '')));
  return out;
end $$;

revoke all on function public.shop_coupon_orders(text) from public, anon;
grant execute on function public.shop_coupon_orders(text) to authenticated, service_role;
