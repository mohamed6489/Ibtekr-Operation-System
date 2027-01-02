-- 0463 · صور الأوردر لصاحبه: صفحة الشكر بتقراها بالـ hash بتاع التوكن (زي `shop_thanks` بالظبط: نفس الشرط، ونفس
-- الـ 30 يوم)، وصفحة الحساب بتقراها بالجلسة (تحت في `shop_photos_mine`). مفيش توكن ومفيش مسار بيتقال للصفحة.
create or replace function public.shop_photos_thanks(p_order bigint, p_hash text) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_ok boolean;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return null; end if;
  select exists (
    select 1 from public.shop_orders s join public.orders o on o.id = s.order_id
     where s.order_id = p_order and s.token_hash = p_hash
       and o.placed_at > now() - interval '30 days'
  ) into v_ok;
  if not v_ok then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.path, 'path', u.path)
                     order by u.made_at)
      from public.shop_uploads u
     where u.order_id = p_order and u.state = 'ready'), '[]'::jsonb);
end;
$$;

comment on function public.shop_photos_thanks(bigint, text) is
  'صور الأوردر لصفحة الشكر: الـ hash بتاع التوكن، والأوردر أقل من 30 يوم. غلط = null، زي shop_thanks.';
revoke execute on function public.shop_photos_thanks(bigint, text) from public, anon, authenticated;
grant execute on function public.shop_photos_thanks(bigint, text) to service_role;

-- وصفحة الحساب: نفس الصور، بس بالجلسة — الأوردر بتاع الرقم اللي في الجلسة، مش أي أوردر.
create or replace function public.shop_photos_mine(p_session text, p_number text) returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text := public.shop_session_phone(p_session);
  v_order bigint;
begin
  if coalesce(v_phone, '') = '' or coalesce(p_number, '') = '' then return null; end if;
  select o.id into v_order
    from public.orders o
   where o.number = regexp_replace(p_number, '^IB-', '', 'i')
     and o.deleted_at is null
     and public.norm_phone(o.customer_phone) = v_phone
   limit 1;
  if v_order is null then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.path, 'path', u.path)
                     order by u.made_at)
      from public.shop_uploads u
     where u.order_id = v_order and u.state = 'ready'), '[]'::jsonb);
end;
$$;

comment on function public.shop_photos_mine(text, text) is
  'صور أوردر في حساب صاحبه: الجلسة والرقم. مش بتاعه = null، زي shop_my_order.';
revoke execute on function public.shop_photos_mine(text, text) from public, anon, authenticated;
grant execute on function public.shop_photos_mine(text, text) to service_role;
