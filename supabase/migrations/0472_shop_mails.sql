-- 0472 — إيميلات الأوردر: طابور، وأخد، وتريجر، والمهمة اللي بتبعت (brief-SF-027 §3).
-- الصف من غير إيميل ومن غير اسم: الرقم والنوع والحالة وبس. اللي بيتبعت بيتقرا وقت الإرسال من الأوردر.
-- التريجر بيكتب جوه `exception`: غلطة هنا عمرها ما توقّف أوردر ولا حالة (نفس قاعدة notify_poke في 0276).

create table if not exists public.shop_mail_out (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  kind text not null check (kind in ('placed', 'confirmed', 'shipped', 'done', 'cancelled', 'refunded')),
  state text not null default 'waiting' check (state in ('waiting', 'sending', 'sent', 'dropped', 'failed', 'trial')),
  tries integer not null default 0 check (tries >= 0),
  next_at timestamptz not null default now(),
  sent_at timestamptz,
  why text check (why is null or char_length(why) <= 200),
  created_at timestamptz not null default now(),
  unique (order_id, kind)
);
create index if not exists shop_mail_out_due_idx on public.shop_mail_out (state, next_at) where state = 'waiting';

-- العنوان مش من عندنا: `shop_orders.email` موجودة من 0458 (سطر 169)، والدفع بيكتبها من فورم الأوردر
-- (`person.email`، اختياري — `address.js`: «فاضي مسموح»)، فالقارئ تحت بيقراها من مكانها بدل عمود جديد.

/**
 * الحالة اللي بقت كده → نوع الإيميل. «جاهز للشحن» و«جاري التنفيذ» مالهمش إيميل (brief §7).
 * @param p_status حالة الأوردر بالعربي.
 * @returns النوع، أو null لو الحالة مالهاش إيميل.
 */
create or replace function public.shop_mail_kind(p_status text) returns text
language sql immutable as $$
  select case p_status
           when 'مؤكد بعربون' then 'confirmed'
           when 'مؤكد بدون عربون' then 'confirmed'
           when 'قيد الشحن' then 'shipped'
           when 'مكتمل' then 'done'
           when 'ملغي' then 'cancelled'
           when 'استرجاع' then 'refunded'
         end;
$$;

/**
 * كل اللي الرسالة محتاجاه عن أوردر واحد، وقت الإرسال — قراية واحدة بدل ما الـ JS يخمّن أعمدة.
 * العنوان من `shop_orders.email`، واللغة من `shop_orders.lang`، والمفتاح من `shop_orders.key` (زرار «تابع طلبك»).
 * `order` من `shop_order_view` (المحافظة والمنطقة بس — مفيش شارع ولا تليفون)، ومنها `first` للأول اسم.
 * @param p_order رقم الأوردر.
 * @returns الكائن، أو null لو الأوردر مش موجود.
 */
create or replace function public.shop_mail_book(p_order bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'number', o.number,
    'email', s.email,
    'status', o.status,                                  -- نفس الحقل اللي التريجر بيقراه، مش تعبير تاني
    'mail_kind', public.shop_mail_kind(o.status),         -- والنوع من نفس الدالة اللي التريجر بيناديها
    'key', s.key,
    'lang', coalesce(s.lang, 'ar'),
    'first', split_part(coalesce(o.customer_name, ''), ' ', 1),
    'tracking', null,                                  -- رقم البوليصة: بيتكتب في SF-029، ووقتها بيتقرا من هنا
    -- المحافظة والمنطقة بس: الشارع والتليفون والاسم الكامل بيتشالوا هنا، مش في الإيميل
    'order', (public.shop_order_view(s.order_id) #- '{to,street}' #- '{to,phone}' #- '{to,name}'))
  from public.shop_orders s join public.orders o on o.id = s.order_id
  where s.order_id = p_order;
$$;
revoke execute on function public.shop_mail_book(bigint) from public, anon, authenticated;
grant execute on function public.shop_mail_book(bigint) to service_role;


/**
 * الأوردر اتسجل أو حالته اتغيّرت: صف في الطابور. `placed` على طول، والباقي بعد 5 دقايق
 * (عشان ضغطة غلط من الفريق ماتوصلش للزبون)، والحالة لو رجعت لنوعه القديم الصف بيتقفل `dropped`.
 * @returns null دايماً — تريجر after، وأي غلطة جوّه مابتطلعش للكتابة اللي سببته.
 */
create or replace function public.shop_mail_touch() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kind text;
  v_old text;
begin
  begin
    -- الطابور ده بتاع أوردرات المتجر بس: أي أوردر من منصة تانية (origin <> 'store') أو من غير سطر
    -- shop_orders مابيدخلش الطابور ومابيتبعتش عنه ولا نداء (brief §2 · 27.q7)
    -- أوردر المتجر بس (`origin = 'store'`). سطر `shop_orders` بيتكتب بعد الأوردر في `store_place`،
    -- فمش ممكن يتشرط هنا؛ والأوردر اللي بلا إيميل بيتقفل وقت الإرسال بـ`no_email`.
    if coalesce(new.origin, 'woo') <> 'store' then return null; end if;
    if tg_op = 'INSERT' then
      insert into public.shop_mail_out (order_id, kind, state, next_at)
      values (new.id, 'placed', 'waiting', now())
      on conflict (order_id, kind) do nothing;
      return null;
    end if;
    if new.status is not distinct from old.status then return null; end if;
    v_kind := public.shop_mail_kind(new.status);
    v_old := public.shop_mail_kind(old.status);
    -- الحالة رجعت لنوعها القديم قبل ما الإيميل يطلع: الصف اللي مستني بيتقفل بدل ما يتبعت
    if v_old is not null and v_old = v_kind then
      update public.shop_mail_out set state = 'dropped', why = 'back'
       where order_id = new.id and kind = v_kind and state = 'waiting';
      return null;
    end if;
    -- الحالة الجديدة مالهاش إيميل (رجعت لـ«جاري التنفيذ» مثلاً): اللي مستني من الحالة اللي قبلها بيتقفل
    if v_kind is null then
      if v_old is not null then
        update public.shop_mail_out set state = 'dropped', why = 'back'
         where order_id = new.id and kind = v_old and state = 'waiting';
      end if;
      return null;
    end if;
    insert into public.shop_mail_out (order_id, kind, state, next_at)
    values (new.id, v_kind, 'waiting', now() + interval '5 minutes')
    on conflict (order_id, kind) do update
      set state = 'waiting', next_at = now() + interval '5 minutes', why = null
      where public.shop_mail_out.state in ('waiting', 'dropped');
  exception when others then
    return null; -- مشكلة في الطابور عمرها ما توقّف أوردر
  end;
  return null;
end $$;
revoke execute on function public.shop_mail_touch() from public, anon, authenticated;
drop trigger if exists shop_mail_orders on public.orders;
create trigger shop_mail_orders after insert or update of status on public.orders
  for each row execute function public.shop_mail_touch();

/**
 * أخد شغل للبعت: بيعلّم `sending` وبيزوّد `tries` وبيأجّل `next_at` 10 دقايق — لو الدالة ماتت في النص
 * الصف بيرجع لوحده بدل ما يعلّق. `for update skip locked` فاتنين ماياخدوش نفس الصف.
 * @param p_what `placed` (اللي على طول) أو `later` (اللي استنى 5 دقايق).
 * @param p_most أقصى عدد صفوف في النداء الواحد.
 * @returns الصفوف اللي اتاخدت.
 */
create or replace function public.shop_out_take(p_what text, p_most integer default 20)
returns setof public.shop_mail_out
language plpgsql volatile security definer set search_path = public as $$
declare
  v_live boolean;
  v_ids bigint[];
begin
  if p_what is null or p_what not in ('mail', 'ad') then raise exception 'invalid: what' using errcode = '22023'; end if;
  select coalesce((s.data ->> 'live')::boolean, false) into v_live from public.settings s where s.section = 'shop_mode';
  select array_agg(x.id) into v_ids from (
    select m.id from public.shop_mail_out m
     where m.state = 'waiting' and m.next_at <= now()
       and p_what = 'mail'                              -- طابور الإيميلات؛ 'ad' هيتخدم في SF-028 (بريف §3)
     order by m.next_at, m.id
     limit greatest(1, least(coalesce(p_most, 20), 100))
     for update skip locked) x;
  if v_ids is null then return; end if;
  if not coalesce(v_live, false) then
    -- تجربة: مفيش نداء بيطلع، والصفوف بتتقفل `trial` (brief §3)
    update public.shop_mail_out set state = 'trial', why = 'trial', sent_at = now() where id = any(v_ids);
    return query select * from public.shop_mail_out where id = any(v_ids);
    return;
  end if;
  update public.shop_mail_out m
     set state = 'sending', tries = m.tries + 1, next_at = now() + interval '10 minutes'
   where m.id = any(v_ids);
  return query select * from public.shop_mail_out where id = any(v_ids);
end $$;
revoke execute on function public.shop_out_take(text, integer) from public, anon, authenticated;
grant execute on function public.shop_out_take(text, integer) to service_role;

-- الطابور التاني (الإيميلات، 0472) بيقرا من نفس السياسة: مفيش سلمين يفترقوا
create or replace function public.shop_out_done(p_id bigint, p_state text, p_why text default null)
returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_tries integer;
begin
  if p_state is null or p_state not in ('sent', 'failed', 'dropped') then
    raise exception 'invalid: state' using errcode = '22023';
  end if;
  select tries into v_tries from public.shop_mail_out where id = p_id;
  if not found then return 0; end if;
  if p_state = 'failed' then
    update public.shop_mail_out
       set state = case when public.shop_out_gave_up(v_tries) then 'failed' else 'waiting' end,
           next_at = now() + public.shop_out_next(v_tries), why = left(coalesce(p_why, 'failed'), 200)
     where id = p_id;
    if public.shop_out_gave_up(v_tries) then
      insert into public.alerts (kind, title, body, entity, entity_id)
      values ('shop_mail', 'إيميل أوردر ماطلعش', 'صف ' || p_id, 'shop_mail_out', p_id::text);
    end if;
  else
    update public.shop_mail_out set state = p_state, sent_at = case when p_state = 'sent' then now() end,
           why = left(p_why, 200) where id = p_id;
  end if;
  return 1;
end $$;
revoke execute on function public.shop_out_done(bigint, text, text) from public, anon, authenticated;
grant execute on function public.shop_out_done(bigint, text, text) to service_role;

/**
 * نداء الدالة عشان تبعت اللي استنى: زي `notify_poke` بالظبط — السر من Vault، وجوّه `exception`.
 * @param p_what `placed` أو `later`.
 */
create or replace function public.shop_out_poke(p_what text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_secret text;
begin
  if p_what is null or p_what not in ('mail', 'ad') then return; end if;
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return; end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sync_secret';
  if v_secret is null or v_secret = '' then return; end if;
  perform net.http_post(
    url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/store-events',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Sync-Secret', v_secret),
    body := jsonb_build_object('action', 'mail', 'what', p_what),
    timeout_milliseconds := 60000);
exception when others then return;
end $$;
revoke execute on function public.shop_out_poke(text) from public, anon, authenticated;
grant execute on function public.shop_out_poke(text) to service_role;

/**
 * المهمة اللي كل دقيقة: لو فيه صف مستني وقته جه بتضرب الدالة، ولو مفيش **مابتضربش حاجة خالص** (brief §3 · 27.7).
 * الفحص على الفهرس الجزئي `shop_mail_out_due_idx` — استعلام واحد رخيص، مش نداء فاضي كل دقيقة.
 * @returns عدد الصفوف المستنية (اللي اتبعتلها النداء)، أو 0.
 */
create or replace function public.shop_out_due() returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::integer from public.shop_mail_out where state = 'waiting' and next_at <= now();
$$;
revoke execute on function public.shop_out_due() from public, anon, authenticated;
grant execute on function public.shop_out_due() to service_role;

create or replace function public.shop_out_run() returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_due integer;
begin
  v_due := public.shop_out_due();
  if v_due = 0 then return 0; end if;
  begin
    perform public.shop_out_poke('mail');
  exception when others then null;                       -- النداء وقع؟ العدد اللي شافه يفضل ظاهر
  end;
  return v_due;
end $$;
revoke execute on function public.shop_out_run() from public, anon, authenticated;
grant execute on function public.shop_out_run() to service_role;

-- المهمة كل دقيقة: نفس نمط notify-tick في 0056 — لو pg_cron مش موجود مابنعملش حاجة (PGlite والتستات)
do $$
begin
  if to_regnamespace('cron') is null then
    raise notice '0472: pg_cron is not here — shop-out-run is not scheduled';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 'shop-out-run') then perform cron.unschedule('shop-out-run'); end if;
  perform cron.schedule('shop-out-run', '* * * * *', 'select public.shop_out_run()');
end $$;

-- الأوردر الجديد بينادي على طول (اللي بعده بياخده الدور كل دقيقة)
create or replace function public.shop_mail_placed_poke() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.shop_out_poke('mail'); return null; end $$;
revoke execute on function public.shop_mail_placed_poke() from public, anon, authenticated;
drop trigger if exists shop_mail_placed on public.orders;
-- صفّي بشرط `origin = 'store'`: أوردر من منصة تانية مابيعملش نداء خالص
create trigger shop_mail_placed after insert on public.orders
  for each row when (new.origin = 'store') execute function public.shop_mail_placed_poke();

-- ---------------------------------------------------------------- شكل مستند «إيميلات الأوردر» (0478 بيقرا shop_shapes)
insert into public.shop_shapes (kind, shape, money, site, tell) values
  ('mails', '{"en":{"placed_subject":{"t":"words","label":"Subject — placed","max":150,"req":true},"placed_lead":{"t":"words","label":"First line — placed","max":300,"req":true},"placed_cta":{"t":"words","label":"Button — placed","max":60,"req":true},"placed_on":{"t":"bool","label":"Send it — placed","req":true},"confirmed_subject":{"t":"words","label":"Subject — confirmed","max":150,"req":true},"confirmed_lead":{"t":"words","label":"First line — confirmed","max":300,"req":true},"confirmed_cta":{"t":"words","label":"Button — confirmed","max":60,"req":true},"confirmed_on":{"t":"bool","label":"Send it — confirmed","req":true},"shipped_subject":{"t":"words","label":"Subject — shipped","max":150,"req":true},"shipped_lead":{"t":"words","label":"First line — shipped","max":300,"req":true},"shipped_cta":{"t":"words","label":"Button — shipped","max":60,"req":true},"shipped_on":{"t":"bool","label":"Send it — shipped","req":true},"done_subject":{"t":"words","label":"Subject — done","max":150,"req":true},"done_lead":{"t":"words","label":"First line — done","max":300,"req":true},"done_cta":{"t":"words","label":"Button — done","max":60,"req":true},"done_on":{"t":"bool","label":"Send it — done","req":true},"cancelled_subject":{"t":"words","label":"Subject — cancelled","max":150,"req":true},"cancelled_lead":{"t":"words","label":"First line — cancelled","max":300,"req":true},"cancelled_cta":{"t":"words","label":"Button — cancelled","max":60,"req":true},"cancelled_on":{"t":"bool","label":"Send it — cancelled","req":true},"refunded_subject":{"t":"words","label":"Subject — refunded","max":150,"req":true},"refunded_lead":{"t":"words","label":"First line — refunded","max":300,"req":true},"refunded_cta":{"t":"words","label":"Button — refunded","max":60,"req":true},"refunded_on":{"t":"bool","label":"Send it — refunded","req":true}},"ar":{"placed_subject":{"t":"words","label":"الموضوع — placed","max":150,"req":true},"placed_lead":{"t":"words","label":"الجملة الأولى — placed","max":300,"req":true},"placed_cta":{"t":"words","label":"الزرار — placed","max":60,"req":true},"placed_on":{"t":"bool","label":"شغّال — placed","req":true},"confirmed_subject":{"t":"words","label":"الموضوع — confirmed","max":150,"req":true},"confirmed_lead":{"t":"words","label":"الجملة الأولى — confirmed","max":300,"req":true},"confirmed_cta":{"t":"words","label":"الزرار — confirmed","max":60,"req":true},"confirmed_on":{"t":"bool","label":"شغّال — confirmed","req":true},"shipped_subject":{"t":"words","label":"الموضوع — shipped","max":150,"req":true},"shipped_lead":{"t":"words","label":"الجملة الأولى — shipped","max":300,"req":true},"shipped_cta":{"t":"words","label":"الزرار — shipped","max":60,"req":true},"shipped_on":{"t":"bool","label":"شغّال — shipped","req":true},"done_subject":{"t":"words","label":"الموضوع — done","max":150,"req":true},"done_lead":{"t":"words","label":"الجملة الأولى — done","max":300,"req":true},"done_cta":{"t":"words","label":"الزرار — done","max":60,"req":true},"done_on":{"t":"bool","label":"شغّال — done","req":true},"cancelled_subject":{"t":"words","label":"الموضوع — cancelled","max":150,"req":true},"cancelled_lead":{"t":"words","label":"الجملة الأولى — cancelled","max":300,"req":true},"cancelled_cta":{"t":"words","label":"الزرار — cancelled","max":60,"req":true},"cancelled_on":{"t":"bool","label":"شغّال — cancelled","req":true},"refunded_subject":{"t":"words","label":"الموضوع — refunded","max":150,"req":true},"refunded_lead":{"t":"words","label":"الجملة الأولى — refunded","max":300,"req":true},"refunded_cta":{"t":"words","label":"الزرار — refunded","max":60,"req":true},"refunded_on":{"t":"bool","label":"شغّال — refunded","req":true}}}'::jsonb, false, true, false)
on conflict (kind) do update
  set shape = excluded.shape, money = excluded.money, site = excluded.site, tell = excluded.tell;
