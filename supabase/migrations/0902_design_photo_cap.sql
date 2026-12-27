-- 0902_design_photo_cap — «اعمل تصميمك»: الصور الثمانية تتقرّر في لحظة واحدة (طلب صاحب المشروع، 27 ديسمبر 2026).
-- آمنة إنها تتطبّق مرتين. بيعتمد على 0310 (الربط) و0900 (صور العملاء وحد الطلبات).
--
-- المشكلة اللي بتحلها: الحد كان بيتقرا في photo_start وبعدين الصورة بتتحفظ في photo_done من غير ما حد يعدّ تاني. تابين مفتوحين،
-- أو رفعتين ورا بعض، كانوا بيعدّوا الحد سوا. الحل: دالة واحدة بتقفل صف التصميم، بتعدّ الصور الفعّالة، وبتكتب الصورة الجديدة في نفس
-- المعاملة — فالثمانية حد نهائي، والزيادة بترجع «photos» قبل ما الصورة تبقى جزء من التصميم.
--
-- والصورة بقت فعّالة في لحظتها: الصف بيتكتب بـ w/h في نفس الدالة (مش تحديث تاني بعدها)، و«تراجع» بيرجّعها بنفس العدّ.

-- ---------------------------------------------------------------- حد الطلبات: مفتاح photo_done لوحده
-- photo_done كان بيخصم من حد الرفع (photo)، فالرفعة الواحدة كانت بتاكل اتنين. بقى له مفتاحه زي إخواته.
alter table public.design_rate drop constraint if exists design_rate_action_check;
alter table public.design_rate add constraint design_rate_action_check
  check (action in ('start', 'save', 'photo', 'photo_done', 'confirm'));

create or replace function public.design_rate_take(p_key text, p_action text, p_limit integer, p_minutes integer)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_w timestamptz; v_n integer;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_action not in ('start', 'save', 'photo', 'photo_done', 'confirm') then return false; end if;
  if p_limit is null or p_limit < 1 or p_minutes is null or p_minutes < 1 then return false; end if;
  v_w := to_timestamp(floor(extract(epoch from now()) / (p_minutes * 60)) * (p_minutes * 60));
  insert into public.design_rate as r (key, action, window_at, n) values (p_key, p_action, v_w, 1)
  on conflict (key, action, window_at) do update set n = r.n + 1
  returning r.n into v_n;
  return v_n <= p_limit;
end $$;
revoke execute on function public.design_rate_take(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.design_rate_take(text, text, integer, integer) to service_role;

-- ---------------------------------------------------------------- الصورة تبقى فعّالة (أو ترجع) في معاملة واحدة
-- p_on = true: الصورة دي بقت جزء من التصميم (photo_done بيدّي مقاسها، وphoto_restore بيرجّع صورة اتشالت).
-- p_on = false: مش مستخدمة هنا (المسح بيفضل تحديث الصف في الـ function) — سايبينها عشان الدالة تفضل باب واحد.
-- الرد: {ok:true, n} بعدد الصور الفعّالة بعد الكتابة، أو {ok:false, reason} — 'photos' لما الثمانية كاملة.
create or replace function public.design_photo_set(p_id uuid, p_hash text, p_asset uuid, p_w integer, p_h integer, p_on boolean, p_max integer default 8)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d public.designs; n integer;
begin
  if p_id is null or p_hash is null or p_asset is null or p_on is null then
    return jsonb_build_object('ok', false, 'reason', 'args');
  end if;
  if p_max is null or p_max < 1 or p_max > 100 then p_max := 8; end if;
  -- الصف بيتقفل هنا: أي نداء تاني على نفس التصميم بيستنى لحد ما ده يخلص، فالعدّ والكتابة بيشوفوا نفس الحالة
  select * into d from public.designs x where x.id = p_id and x.token_hash = p_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if d.locked_at is not null then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  -- الصورة لازم تكون بتاعة التصميم ده، مش صورة تصميم تاني
  if not exists (select 1 from public.design_assets a where a.id = p_asset and a.design_id = p_id) then
    return jsonb_build_object('ok', false, 'reason', 'photo');
  end if;
  select count(*) into n from public.design_assets a
   where a.design_id = p_id and a.id <> p_asset and a.w is not null and a.removed_at is null;
  if p_on then
    if n >= p_max then return jsonb_build_object('ok', false, 'reason', 'photos', 'n', n); end if;
    update public.design_assets a
       set w = coalesce(p_w, a.w), h = coalesce(p_h, a.h), removed_at = null
     where a.id = p_asset and a.design_id = p_id;
    n := n + 1;
  else
    update public.design_assets a set removed_at = now() where a.id = p_asset and a.design_id = p_id;
  end if;
  -- التصميم نفسه نشيط: المسح بعد المدة مابياخدش تصميم العميل لسه بيرفع فيه
  update public.designs set updated_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
revoke execute on function public.design_photo_set(uuid, text, uuid, integer, integer, boolean, integer) from public, anon, authenticated;
grant execute on function public.design_photo_set(uuid, text, uuid, integer, integer, boolean, integer) to service_role;

-- العدّ بيدور على صور التصميم الفعّالة كل مرة: فهرس جزئي على اللي بيتعدّ بس
create index if not exists design_assets_live_idx on public.design_assets (design_id) where removed_at is null;
