-- 0460 · SF-019 · v1 · 3c62fdc94e49 · 31 ديسمبر 2026
-- الدخول بكود واتساب: الكود والجلسة. الكود عمره ما بيتخزن زي ما هو: المتخزن HMAC على رقم الصف والكود، والمشفّر
-- (sealed) بيتقري مرة واحدة في الجسر وبيتمسح. والجلسة زيها: SHA-256 بتاعها هو اللي في الجدول.
-- العقد §3.2 و§3.3. البريف §2.

create table if not exists public.shop_codes (
  id uuid primary key default gen_random_uuid(),
  ticket_hash text not null unique,
  word_hash text unique,
  phone text,
  phone_tag text,
  code_hash text,
  sealed text,
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  made_at timestamptz not null default now(),
  ends_at timestamptz not null,
  tries int not null default 0 check (tries >= 0),
  used_at timestamptz,
  state text not null default 'waiting'
    check (state in ('waiting', 'claimed', 'sent', 'failed', 'asked', 'trial')),
  claimed_at timestamptz,
  channel text
);

comment on table public.shop_codes is
  'كود الدخول: صف لكل طلب. مفيش الكود نفسه في أي عمود — HMAC على (رقم الصف:الكود)، والمشفر بيتقري مرة وبيتمسح.';
comment on column public.shop_codes.ticket_hash is
  'SHA-256 بتاع التكت اللي الجهاز شاله: المحاولات والإبطال على التكت، فجهاز تاني مايقفلش على صاحب الرقم.';
comment on column public.shop_codes.word_hash is
  'HMAC للكلمة اللي الزبون بيبعتها في «دخول …»: الكلمة مش متخزنة، والمقارنة على الهاش.';
comment on column public.shop_codes.sealed is
  'الكود مشفّر AES-256-GCM ورقم الصف معاه كـ additional data: بيتفتح مرة واحدة في الجسر وبيتمسح.';
comment on column public.shop_codes.state is
  'waiting (مستني الجسر) · claimed (الجسر شاله) · sent · failed · asked (مفيش كود، الزبون بيبعتلنا) · trial.';

alter table public.shop_codes enable row level security;
revoke all on table public.shop_codes from public, anon, authenticated;
grant select, insert, update, delete on table public.shop_codes to service_role;

create table if not exists public.shop_sessions (
  token_hash text primary key,
  phone text not null,
  phone_tag text,
  made_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  ends_at timestamptz not null,
  gone_at timestamptz
);

comment on table public.shop_sessions is
  'جلسة الدخول: SHA-256 بتاع التوكن هو المفتاح، والتوكن نفسه مابيتخزنش. 60 يوم وبتتجدّد مرة في اليوم، وآخرها 180 من يوم الدخول.';
comment on column public.shop_sessions.ends_at is
  'آخر الجلسة: بتتجدّد مع الاستعمال، وبسقف made_at + 180 يوم مهما اتجدّدت.';
comment on column public.shop_sessions.gone_at is
  'الخروج أو الموت: الصف بيفضل للتاريخ، والجلسة مش شغالة.';

alter table public.shop_sessions enable row level security;
revoke all on table public.shop_sessions from public, anon, authenticated;
grant select, insert, update, delete on table public.shop_sessions to service_role;

create index if not exists shop_codes_due_idx on public.shop_codes (state, ends_at);
create index if not exists shop_sessions_phone_idx on public.shop_sessions (phone);

-- كود جديد: صف واحد للتكت، والكود مش متخزن زي ما هو
create or replace function public.shop_code_new(p jsonb) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_id uuid;
begin
  if coalesce(p->>'ticket_hash', '') = '' then
    return null;
  end if;
  -- صف «asked» مالوش كود: الزبون بيبعتلنا الكلمة، والكود بييجي بعدها
  if (p->>'state') is distinct from 'asked' and coalesce(p->>'code_hash', '') = '' then
    return null;
  end if;
  -- الصف بيعرف رقمه قبل ما يتكتب: الـ HMAC والقفل الاتنين على رقم الصف، فالرقم بييجي من برة
  insert into public.shop_codes (id, ticket_hash, word_hash, phone, phone_tag, code_hash, sealed, lang, ends_at, state)
  values (coalesce((p->>'id')::uuid, gen_random_uuid()), p->>'ticket_hash', nullif(p->>'word_hash', ''),
          nullif(p->>'phone', ''),
          nullif(p->>'phone_tag', ''), nullif(p->>'code_hash', ''), nullif(p->>'sealed', ''),
          case when p->>'lang' = 'en' then 'en' else 'ar' end,
          now() + make_interval(mins => greatest(1, coalesce((p->>'minutes')::int, 10))),
          case when p->>'state' in ('asked', 'trial') then p->>'state' else 'waiting' end)
  on conflict (ticket_hash) do update
     set word_hash = excluded.word_hash, phone = excluded.phone, phone_tag = excluded.phone_tag,
         code_hash = excluded.code_hash, sealed = excluded.sealed, lang = excluded.lang,
         ends_at = excluded.ends_at, tries = 0, used_at = null, state = excluded.state, claimed_at = null
   where public.shop_codes.used_at is null and public.shop_codes.ends_at > now()
  returning id into v_id;
  return v_id;
end;
$$;

comment on function public.shop_code_new(jsonb) is
  'كود جديد للتكت: صف واحد، والكود متخزن HMAC ومشفر. نفس التكت بكود جديد بيستبدل القديم لو لسه شغال.';

-- الموقع حي ولا تجربة؟ مفيش صف = تجربة (العقد §10)
create or replace function public.shop_live() returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select coalesce((select m.live from public.shop_mode m limit 1), false)
$$;

comment on function public.shop_live() is
  'مصدر واحد للتجربة: shop_mode.live. مفيش صف = false، يعني النسخة تجربة.';

revoke execute on function public.shop_live() from public, anon, authenticated;
grant execute on function public.shop_live() to service_role;

-- الرقم اللي الكود بيطلع منه: رقم العملاء اللي على الجسر ومتصل. مش متصل = مفيش رقم، والصفحة بتقول «الدخول واقف»
-- (تفضيل shop_docs نوع contact بييجي مع SF-022؛ لحد ساعتها wa1 المتصل، وإلا أول رقم عملاء متصل)
create or replace function public.shop_code_number() returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select jsonb_build_object('id', c.id, 'status', c.status)
    from public.cs_channels c
   where c.kind = 'qr'
     and c.status = 'connected'
     and (c.audience = 'customers' or c.id = 'wa1')
   order by (c.id = 'wa1') desc, c.id
   limit 1
$$;

comment on function public.shop_code_number() is
  'رقم الكود: رقم عملاء QR متصل. مفيش صف = مفيش خط، وcode_send بيرد say: down.';

revoke execute on function public.shop_code_number() from public, anon, authenticated;
grant execute on function public.shop_code_number() to service_role;

-- الصف اللي الكلمة بتسأل عنه: «دخول <الكلمة>» من نفس الرقم = كود جديد لنفس الصف (والباقي بيتحسب برة)
create or replace function public.shop_code_asked(p_word_hash text) returns jsonb
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select jsonb_build_object('id', c.id, 'phone', c.phone, 'phone_tag', c.phone_tag, 'lang', c.lang)
    from public.shop_codes c
   where c.word_hash = p_word_hash and c.state = 'asked' and c.used_at is null
   limit 1
$$;

comment on function public.shop_code_asked(text) is
  'صف «asked» بكلمة الواتساب: رقمه للـ HMAC، والتليفون اللي بيتقارن بالمرسل قبل أي كود جديد.';

revoke execute on function public.shop_code_asked(text) from public, anon, authenticated;
grant execute on function public.shop_code_asked(text) to service_role;

-- الصف اللي التكت بيسأل عنه: رقمه بس (والـ HMAC بيتحسب برة، لأن المفتاح مش في الداتابيز)
create or replace function public.shop_code_row(p_ticket_hash text) returns jsonb
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select jsonb_build_object('id', c.id, 'phone', c.phone, 'phone_tag', c.phone_tag, 'lang', c.lang,
    'state', c.state, 'tries', c.tries)
    from public.shop_codes c
   where c.ticket_hash = p_ticket_hash and c.used_at is null and c.tries < 5 and c.ends_at > now()
$$;

comment on function public.shop_code_row(text) is
  'صف التكت لو لسه شغال: رقمه للـ HMAC، والتليفون اللي هيعمل جلسة. مفيش صف = code_old.';

revoke execute on function public.shop_code_row(text) from public, anon, authenticated;
grant execute on function public.shop_code_row(text) to service_role;

-- المحاولة والعدّ والاستعمال في جملة واحدة: 50 محاولة مع بعض = 5 بالظبط
create or replace function public.shop_code_take(p_ticket_hash text, p_code_hash text) returns jsonb
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with taken as (
    update public.shop_codes c
       set tries = c.tries + 1,
           used_at = case when c.code_hash = p_code_hash then now() else c.used_at end
     where c.ticket_hash = p_ticket_hash
       and c.used_at is null
       and c.tries < 5
       and c.ends_at > now()
       and c.state in ('waiting', 'claimed', 'sent', 'trial')
    returning c.id, (c.code_hash = p_code_hash) as ok, c.phone, c.phone_tag, c.lang, c.tries
  )
  select case when exists (select 1 from taken) then
           jsonb_build_object('ok', (select ok from taken), 'id', (select id from taken),
             'phone', (select phone from taken), 'phone_tag', (select phone_tag from taken),
             'lang', (select lang from taken), 'tries', (select tries from taken))
         else null end
$$;

comment on function public.shop_code_take(text, text) is
  'بتعد محاولة وتقول صح ولا غلط في جملة واحدة: مفيش صف = الكود خلص أو استعمل أو عدّى المحاولات (code_old).';

-- الكلمة: «دخول …» بتعمل كود جديد لنفس الصف، مرة واحدة للكلمة، وبس لو مفيش كود شغال
create or replace function public.shop_code_word(p_word_hash text, p_code_hash text, p_sealed text, p_minutes int)
returns uuid
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with moved as (
    update public.shop_codes c
       set code_hash = p_code_hash, sealed = p_sealed, ends_at = now() + make_interval(mins => greatest(1, p_minutes)),
           tries = 0, used_at = null, state = 'waiting', word_hash = null, claimed_at = null
     where c.word_hash = p_word_hash
       and c.state = 'asked'
       and c.used_at is null
    returning c.id
  )
  select id from moved
$$;

comment on function public.shop_code_word(text, text, text, int) is
  '«دخول <الكلمة>»: كود جديد لنفس الصف، مرة واحدة للكلمة، وبس لو الصف مستني (asked).';

-- الجسر: بياخد صف مستني ويعلّمه claimed، ويرجّع المشفر عشان يفتحه ويبعته
create or replace function public.shop_code_claim(p_most int) returns jsonb
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with due as (
    select c.id from public.shop_codes c
     where c.state = 'waiting' and c.ends_at > now() and c.used_at is null
     order by c.made_at
     limit greatest(1, least(coalesce(p_most, 10), 50))
     for update skip locked
  ), claimed as (
    update public.shop_codes c
       set state = 'claimed', claimed_at = now()
      from due
     where c.id = due.id
    returning c.id, c.phone, c.sealed, c.lang
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'phone', phone, 'sealed', sealed, 'lang', lang)), '[]'::jsonb)
    from claimed
$$;

comment on function public.shop_code_claim(int) is
  'الجسر بياخد اللي مستني (for update skip locked) ويعلّمه claimed: كود واحد لكل صف، ومفيش كودين لبعض.';

-- الجسر بعد ما يبعت: sent أو failed، والمشفر بيتمسح في الحالتين
create or replace function public.shop_code_sent(p_id uuid, p_ok boolean, p_channel text) returns boolean
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with done as (
    update public.shop_codes c
       set state = case when p_ok then 'sent' else 'failed' end, sealed = null, channel = p_channel
     where c.id = p_id
    returning 1
  )
  select exists (select 1 from done)
$$;

comment on function public.shop_code_sent(uuid, boolean, text) is
  'بعد الإرسال: sent أو failed، والمشفر بيتمسح — الكود مايفضلش في أي عمود بعد ما يطلع.';

-- آخر نشاط على الرقم: جلسة اتعملت أو اتستعملت، أو أوردر على نفس البصمة. مفيش حاجة = null
create or replace function public.shop_phone_seen(p_phone text, p_tag text) returns timestamptz
language sql
stable
security definer
set search_path = public, pg_temp
set jit = off
as $$
  select greatest(
    (select max(greatest(coalesce(s.made_at, 'epoch'), coalesce(s.seen_at, 'epoch')))
       from public.shop_sessions s where s.phone = p_phone),
    (select max(o.key_at) from public.shop_orders o
      where p_tag is not null and o.phone_tag = p_tag)
  )
$$;

comment on function public.shop_phone_seen(text, text) is
  'آخر نشاط على الرقم (جلسة أو أوردر ببصمته): قاعدة الـ 90 يوم بتقرأ منه. مفيش حاجة = null.';

revoke execute on function public.shop_phone_seen(text, text) from public, anon, authenticated;
grant execute on function public.shop_phone_seen(text, text) to service_role;

-- الجلسة: صف جديد، وأكتر من 10 لنفس الرقم = الأقدم بيموت
create or replace function public.shop_session_new(p jsonb) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text := public.norm_phone(p->>'phone');
  v_days int := greatest(1, coalesce((p->>'days')::int, 60));
  v_ends timestamptz;
  v_seen timestamptz;
begin
  if coalesce(p->>'token_hash', '') = '' or coalesce(v_phone, '') = '' then
    return null;
  end if;
  -- قاعدة الـ 90 يوم: رقم مالوش جلسة ولا أوردر من 90 يوم = صاحب شريحة جديد، وكل الجلسات القديمة بتموت
  v_seen := public.shop_phone_seen(v_phone, nullif(p->>'phone_tag', ''));
  if v_seen is not null and v_seen < now() - interval '90 days' then
    perform public.shop_phone_new_owner(v_phone);
  end if;
  v_ends := now() + make_interval(days => v_days);
  insert into public.shop_sessions (token_hash, phone, phone_tag, ends_at)
  values (p->>'token_hash', v_phone, nullif(p->>'phone_tag', ''), v_ends);
  -- عشرة لكل رقم: الأقدم بيموت لما التاني عشر ييجي
  update public.shop_sessions s
     set gone_at = now()
   where s.phone = v_phone and s.gone_at is null
     and s.token_hash not in (
       select t.token_hash from public.shop_sessions t
        where t.phone = v_phone and t.gone_at is null
        order by t.made_at desc limit 10);
  return jsonb_build_object('phone', v_phone, 'ends_at', v_ends);
end;
$$;

comment on function public.shop_session_new(jsonb) is
  'جلسة جديدة برقم بعد norm_phone. عشرة لكل رقم، والأقدم بيموت لما الحد يتعدّى.';

-- مين صاحب الجلسة: بيتجدّد مرة في اليوم، وبسقف 180 يوم من يوم الدخول
create or replace function public.shop_session_phone(p_hash text) returns text
language sql
security definer
set search_path = public, pg_temp
set jit = off
as $$
  with renewed as (
    update public.shop_sessions s
       set seen_at = now(),
           ends_at = least(s.made_at + interval '180 days', greatest(s.ends_at, now() + interval '60 days'))
     where s.token_hash = p_hash and s.gone_at is null and s.ends_at > now()
       and s.seen_at < now() - interval '1 day'
    returning s.phone
  ), live as (
    select s.phone from public.shop_sessions s
     where s.token_hash = p_hash and s.gone_at is null and s.ends_at > now()
  )
  select coalesce((select phone from renewed), (select phone from live))
$$;

comment on function public.shop_session_phone(text) is
  'رقم صاحب الجلسة أو null: كل فعل محتاج جلسة بيسألها. التجديد مرة في اليوم، وآخر الجلسة 180 يوم من الدخول.';

-- الخروج: جلسة واحدة، أو كل جلسات الرقم
create or replace function public.shop_session_end(p_hash text, p_all boolean) returns int
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text;
  v_gone int;
begin
  if p_all then
    select s.phone into v_phone from public.shop_sessions s where s.token_hash = p_hash;
    if v_phone is null then
      return 0;
    end if;
    update public.shop_sessions s set gone_at = now()
     where s.phone = v_phone and s.gone_at is null;
    get diagnostics v_gone = row_count;
    return v_gone;
  end if;
  update public.shop_sessions s set gone_at = now()
   where s.token_hash = p_hash and s.gone_at is null;
  get diagnostics v_gone = row_count;
  return v_gone;
end;
$$;

comment on function public.shop_session_end(text, boolean) is
  'الخروج: جلسة واحدة، أو كل جلسات الرقم بـ all. بيتمسح على السيرفر، مش في الكوكي بس.';

-- ---------------------------------------------------------------- ملكية شريحة قديمة

-- صاحب شريحة جديد (قاعدة الـ 90 يوم في 0460): الجلسات بتموت، والعناوين المحفوظة كمان — العنوان بيخص اللي ساكنه
create or replace function public.shop_phone_new_owner(p_phone text) returns int
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text := public.norm_phone(p_phone);
  v_gone int;
begin
  if coalesce(v_phone, '') = '' then
    return 0;
  end if;
  update public.shop_sessions s set gone_at = now()
   where s.phone = v_phone and s.gone_at is null;
  get diagnostics v_gone = row_count;
  delete from public.shop_addresses a where a.phone = v_phone;
  return v_gone;
end;
$$;

comment on function public.shop_phone_new_owner(text) is
  'صاحب شريحة جديد: كل الجلسات القديمة والعناوين المحفوظة بتموت. قاعدة الـ 90 يوم بتنده عليها.';

-- كود التجربة: جدول مش موجود في الحي، والـ live بيقفل الباب في الحالتين
create or replace function public.shop_trial_code(p_phone text) returns text
language plpgsql
security definer
set search_path = public, pg_temp
set jit = off
as $$
declare
  v_phone text := public.norm_phone(p_phone);
  v_code text;
begin
  if exists (select 1 from public.shop_mode m where m.live) then
    return null;
  end if;
  if to_regclass('public.shop_trial_codes') is null then
    return null;
  end if;
  execute 'select t.code from public.shop_trial_codes t where t.phone = $1' into v_code using v_phone;
  return v_code;
end;
$$;

comment on function public.shop_trial_code(text) is
  'كود التجربة من shop_trial_codes لو الجدول موجود والموقع مش live. مفيش جدول أو live = null، والكود مايرجعش في أي رد.';

revoke execute on function public.shop_code_new(jsonb) from public, anon, authenticated;
revoke execute on function public.shop_code_take(text, text) from public, anon, authenticated;
revoke execute on function public.shop_code_word(text, text, text, int) from public, anon, authenticated;
revoke execute on function public.shop_code_claim(int) from public, anon, authenticated;
revoke execute on function public.shop_code_sent(uuid, boolean, text) from public, anon, authenticated;
revoke execute on function public.shop_session_new(jsonb) from public, anon, authenticated;
revoke execute on function public.shop_session_phone(text) from public, anon, authenticated;
revoke execute on function public.shop_session_end(text, boolean) from public, anon, authenticated;
revoke execute on function public.shop_phone_new_owner(text) from public, anon, authenticated;
revoke execute on function public.shop_trial_code(text) from public, anon, authenticated;

grant execute on function public.shop_code_new(jsonb) to service_role;
grant execute on function public.shop_code_take(text, text) to service_role;
grant execute on function public.shop_code_word(text, text, text, int) to service_role;
grant execute on function public.shop_code_claim(int) to service_role;
grant execute on function public.shop_code_sent(uuid, boolean, text) to service_role;
grant execute on function public.shop_session_new(jsonb) to service_role;
grant execute on function public.shop_session_phone(text) to service_role;
grant execute on function public.shop_session_end(text, boolean) to service_role;
grant execute on function public.shop_phone_new_owner(text) to service_role;
grant execute on function public.shop_trial_code(text) to service_role;
