-- 0454 — SF-014 · v1 · 3c62fdc94e49 · 30 ديسمبر 2026 — اللي شاشات التصفّح ناقصاها مرة واحدة، وباب القراية المقفول.
-- بريف SF-014 v1. القفل (`sf_door` · `shop_keys` · `shop_mode`) · الأعمدة الجديدة · `sf_reviews` · بذرة الكلمات
-- (`sf_term_seed` و trigger) · وبعدهم الدوال الست و`sf_cards` بالزيادة اللي في §4.
-- Re-runnable: `if not exists` · `add column if not exists` · `create or replace` · `drop trigger if exists`.

-- ============ 1. القفل: مفاتيح الباب، وحالة الموقع ============
-- مفتاح anon في الريبو العام: من غير القفل ده أي حد ينادي الدوال من ورا الكاش. الصف بيتكتب وقت النشر، مش هنا.
create table if not exists public.shop_keys (
  name text primary key,
  hash text not null,
  at timestamptz not null default now()
);

comment on table public.shop_keys is 'مفاتيح باب القراية: اسم الشغلانة و SHA-256 (hex) للمفتاح — بيتكتب وقت النشر، مش في الـ migration.';
comment on column public.shop_keys.hash is 'بصمة المفتاح اللي الـ Worker بيبعتها في الهيدر x-store-read. القيمة نفسها عمرها ما تتخزن.';

-- تجربة ولا حي: مصدر واحد، وصف واحد، و service_role بس اللي بيكتبه.
-- `only` كلمة محجوزة في Postgres، فالعمود اسمه `one`: صف واحد بس هو اللي بيمسك الحالة
create table if not exists public.shop_mode (
  one boolean primary key default true check (one),
  live boolean not null default false,
  site text,
  ops text
);

comment on table public.shop_mode is 'حالة الموقع الجديد: صف واحد. مفيش صف أو live = false يعني تجربة (العقد §10).';

alter table public.shop_keys enable row level security;
alter table public.shop_mode enable row level security;
revoke all on public.shop_keys from anon, authenticated;
revoke all on public.shop_mode from anon, authenticated;
grant all on public.shop_keys to service_role;
grant all on public.shop_mode to service_role;

-- بصمة المفتاح: SHA-256 على Supabase (pgcrypto)، والـ md5 لو الداتابيز مالهاش pgcrypto (بيئة الاختبار المحلية).
-- اللي بيكتب الصف في shop_keys بيحسب البصمة بنفس الطريقة، فالباب واحد في الحالتين.
do $seed$
declare crypto_schema text;
begin
  select n.nspname into crypto_schema
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where p.proname = 'sha256' and p.proargtypes = '17'::oidvector
   order by (n.nspname = 'extensions') desc limit 1;
  if crypto_schema is not null then
    execute format($f$
      -- the key's fingerprint: the hex of its SHA-256, the one the deploy writes into shop_keys
      create or replace function public.sf_sha(p_text text) returns text
      language sql immutable set search_path = public, %I as $body$
        select encode(sha256(convert_to($1, 'UTF8')), 'hex')
      $body$;
    $f$, crypto_schema);
  else
    raise notice '0454: no pgcrypto here — sf_sha falls back to md5 (the local harness only)';
    execute $f$
      -- the key's fingerprint where the database has no pgcrypto: md5, the same on both sides of the door
      create or replace function public.sf_sha(p_text text) returns text
      language sql immutable set search_path = public as $body$
        select md5($1)
      $body$;
    $f$;
  end if;
end $seed$;

revoke execute on function public.sf_sha(text) from public, anon, authenticated;
grant execute on function public.sf_sha(text) to service_role;

-- الباب: نداء من جوه الداتابيز بيعدّي، واللي من برّه لازم معاه بصمة مفتاح في shop_keys. أي حاجة تانية = false.
create or replace function public.sf_door() returns boolean
language plpgsql stable security definer set search_path = public as $door$
declare
  headers text;
  given text;
begin
  headers := current_setting('request.headers', true);
  if headers is null or btrim(headers) = '' then
    return true; -- نداء من جوه الداتابيز: مفيش هيدرز أصلًا
  end if;
  begin
    given := (headers::jsonb) ->> 'x-store-read';
  exception when others then
    return false; -- هيدرز مش JSON: مش نداء من الـ Worker
  end;
  if given is null or btrim(given) = '' then
    return false;
  end if;
  return exists (select 1 from public.shop_keys k where k.name = 'read' and k.hash = public.sf_sha(given));
end $door$;

comment on function public.sf_door() is 'باب القراية (SF-014 §2): أول سطر في كل sf_* — من جوه الداتابيز أو بمفتاح، وإلا false.';
revoke execute on function public.sf_door() from public, anon, authenticated;

-- ============ 2. الأعمدة اللي الشاشات محتاجاها ============
alter table public.sf_products add column if not exists pictures jsonb;
alter table public.sf_terms add column if not exists image text;
alter table public.sf_terms add column if not exists image_set text;
alter table public.sf_terms add column if not exists note text;
alter table public.sf_terms add column if not exists color text;
alter table public.sf_pages add column if not exists blocks jsonb;
alter table public.sf_pages add column if not exists picture jsonb;

comment on column public.sf_products.pictures is 'معرض المنتج [{ src, set, alt }] بترتيبه: set أوله مقاس الصورة وبعده كل مقاس جنبها.';
comment on column public.sf_variations.is_on is 'تركيبة مقفولة في ووكومرس = false، ومابتطلعش في أي رد.';
comment on column public.sf_terms.color is 'لون الكلمة (سواتش الفلتر) من sf_term_seed أو من اللوحة.';

-- ============ 3. التقييمات ============
create table if not exists public.sf_reviews (
  id bigint primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  words text check (words is null or length(words) <= 2000),
  name text check (name is null or length(name) <= 40),
  day date,
  hidden_at timestamptz,
  hidden_by text,
  hidden_why text,
  updated_at timestamptz not null default now()
);

create index if not exists sf_reviews_product_idx on public.sf_reviews (product_id, day desc);

comment on table public.sf_reviews is 'تقييمات المنتجات المقبولة: الاسم الأول بس، والكلام من غير تاجات، ومفيش إيميل (SF-014 §3).';

alter table public.sf_reviews enable row level security;
revoke all on public.sf_reviews from anon, authenticated;
grant all on public.sf_reviews to service_role;

-- ============ 4. بذرة الكلمات: اللون والملحوظة ومقاسات الصورة قبل ما ووكومرس يبعتهم ============
create table if not exists public.sf_term_seed (
  taxonomy text not null,
  slug text not null,
  lang text not null check (lang in ('ar', 'en')),
  color text,
  note text,
  image_set text,
  primary key (taxonomy, slug, lang)
);

comment on table public.sf_term_seed is 'بذرة الكلمات: الخانة اللي ووكومرس مابيبعتهاش، والـ trigger بيملا الفاضي منها بس (SF-014 §5).';

alter table public.sf_term_seed enable row level security;
revoke all on public.sf_term_seed from anon, authenticated;
grant all on public.sf_term_seed to service_role;

-- الكلمة اللي بتدخل بعد الـ migration بتاخد لونها وملحوظتها ومقاسات صورتها، واللي حد كتبه مابتتلمسش
create or replace function public.terms_seeded() returns trigger
language plpgsql security definer set search_path = public as $seeded$
declare
  seed public.sf_term_seed;
begin
  select * into seed
    from public.sf_term_seed s
   where s.taxonomy = new.taxonomy and s.slug = new.slug and s.lang = new.lang;
  if not found then
    return new;
  end if;
  new.color := coalesce(new.color, seed.color);
  new.note := coalesce(new.note, seed.note);
  new.image_set := coalesce(new.image_set, seed.image_set);
  return new;
end $seeded$;

revoke execute on function public.terms_seeded() from public, anon, authenticated;

drop trigger if exists sf_terms_seeded on public.sf_terms;
create trigger sf_terms_seeded before insert or update on public.sf_terms
for each row execute function public.terms_seeded();

-- الصفوف اللي كانت موجودة قبل البذرة
update public.sf_terms t
   set color = coalesce(t.color, s.color),
       note = coalesce(t.note, s.note),
       image_set = coalesce(t.image_set, s.image_set)
  from public.sf_term_seed s
 where s.taxonomy = t.taxonomy and s.slug = t.slug and s.lang = t.lang;

-- ألوان الفلتر: الـslug بقاعدة ووكومرس (الاسم صغير، والمسافة شرطة)، والأسامي والدرجات من spec-SF-010 §5
insert into public.sf_term_seed (taxonomy, slug, lang, color) values
  ('pa_color', 'beige', 'en', '#D2C3A4'),
  ('pa_color', 'beige', 'ar', '#D2C3A4'),
  ('pa_color', 'black', 'en', '#000000'),
  ('pa_color', 'black', 'ar', '#000000'),
  ('pa_color', 'blue', 'en', '#1E73BE'),
  ('pa_color', 'blue', 'ar', '#1E73BE'),
  ('pa_color', 'brown', 'en', '#68502E'),
  ('pa_color', 'brown', 'ar', '#5C4A3C'),
  ('pa_color', 'yellow', 'en', '#EEEE22'),
  ('pa_color', 'yellow', 'ar', '#EEEE22'),
  ('pa_color', 'baby-blue', 'en', '#1FB6C1'),
  ('pa_color', 'baby-blue', 'ar', '#87CEEB'),
  ('pa_color', 'gold', 'en', '#E6BA65'),
  ('pa_color', 'gold', 'ar', '#E6BA65'),
  ('pa_color', 'gray', 'en', '#727C71'),
  ('pa_color', 'gray', 'ar', '#727C71'),
  ('pa_color', 'green', 'en', '#008000'),
  ('pa_color', 'green', 'ar', '#81D742'),
  ('pa_color', 'off-white', 'en', '#FAF9F6'),
  ('pa_color', 'off-white', 'ar', '#FAF9F6'),
  ('pa_color', 'orange', 'en', '#FFA500'),
  ('pa_color', 'orange', 'ar', '#FFA500'),
  ('pa_color', 'pink', 'en', '#FFC0CB'),
  ('pa_color', 'pink', 'ar', '#FFC0CB'),
  ('pa_color', 'purple', 'en', '#8224E3'),
  ('pa_color', 'purple', 'ar', '#8224E3'),
  ('pa_color', 'red', 'en', '#DD3333'),
  ('pa_color', 'red', 'ar', '#DD3333'),
  ('pa_color', 'terracotta', 'en', '#E35336'),
  ('pa_color', 'terracotta', 'ar', '#E35336'),
  ('pa_color', 'multicolor', 'en', '/wp-content/uploads/2024/11/multi-color.svg'),
  ('pa_color', 'multicolor', 'ar', '/wp-content/uploads/2024/11/multi-color.svg')
on conflict (taxonomy, slug, lang) do update set color = coalesce(public.sf_term_seed.color, excluded.color);


-- بلوكات الهوم من `home-2026-12.json`: بلوك المنتجات بيحمل السؤال (`ask`) مش المنتجات، والدالة بتملا `items` وقت النداء.
update public.sf_pages set blocks = (
    '[{"kind":"banner","slides":[{"to":"/product-category/decor/","label":"Decor, up to 70% off. Shop now","wide":{'
    '"src":"https://ibtekr.club/wp-content/uploads/2026/05/decor.webp","set":"1800x770 190x81 400x171 768x329 877x3'
    '75 1300x556 1536x657"},"phone":{"src":"https://ibtekr.club/wp-content/uploads/2026/04/Frame-4858.webp","set":"'
    '900x390 64x28 190x82 400x173 768x333 877x380"}}]},{"kind":"tiles","kicker":"Special collections for you","titl'
    'e":"Popular categories","tiles":[{"label":"Best Seller","to":"/product-category/best-seller/","pic":{"src":"ht'
    'tps://ibtekr.club/wp-content/uploads/2026/09/S-8-1.webp","set":"270x250"}},{"label":"Furniture","to":"/product'
    '-category/furniture/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-1-1-1.webp","set":"270x25'
    '0"}},{"label":"Textiles","to":"/product-category/textiles/","pic":{"src":"https://ibtekr.club/wp-content/uploa'
    'ds/2026/09/S-2-1-1.webp","set":"270x250"}},{"label":"Fashion","to":"/product-category/fashion/","pic":{"src":"'
    'https://ibtekr.club/wp-content/uploads/2026/09/S-3-1-1.webp","set":"270x250"}},{"label":"Decor","to":"/product'
    '-category/decor/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-4-1-1.webp","set":"270x250"}}'
    ',{"label":"Lighting","to":"/product-category/lighting/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2'
    '026/09/S-5-1-1.webp","set":"270x250"}},{"label":"Kitchenware","to":"/product-category/kitchen-ware/","pic":{"s'
    'rc":"https://ibtekr.club/wp-content/uploads/2026/09/S-6-1-1.webp","set":"270x250"}},{"label":"Kids","to":"/pro'
    'duct-category/kids/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-7-1-1.webp","set":"270x250'
    '"}}],"was":{"kicker":"Special Collections For You","title":"popular CATEGORIES"}},{"kind":"make","cards":[{"ti'
    'tle":"One photo\nA thousand feelings","words":"The people you love. A place you miss. That moment you wish you'
    ' could keep. Bring your favourite photo to a product that feels like you","button":"Start now","to":"/product-'
    'category/personalization/custom-photos/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/12/Handcraf'
    'ted-Portraits-in-Warm-Sunlight-1.webp","set":"908x600 64x42 190x126 400x264 768x507 877x580"},"was":{"button":'
    '"Start Now"}},{"title":"A name makes it yours\nA message makes it matter","words":"Some words are worth keepin'
    'g. Add your name, a special date, or a message that only the two of you understand","button":"Start now","to":'
    '"/product-category/personalization/custom-text/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/12/'
    'Handcrafted-Portraits-in-Warm-Sunlight-1-1.webp","set":"908x600 64x42 190x126 400x264 768x507 877x580"},"was":'
    '{"button":"Start Now"}}]},{"kind":"products","kicker":"Because of your choice","title":"Best sellers","lists":'
    '[{"label":"Wall decoration","ask":{"kind":"category","id":4151,"sort":"popular","per":8},"to":"/product-catego'
    'ry/best-seller/decor-summer/"},{"label":"Lighting","ask":{"kind":"category","id":4143,"sort":"popular","per":8'
    '},"to":"/product-category/best-seller/lighting-summer/","was":{"label":"LIGHTING"}},{"label":"Home","ask":{"ki'
    'nd":"category","id":4123,"sort":"popular","per":8},"to":"/product-category/best-seller/textiles-summer/"},{"la'
    'bel":"Accessories","ask":{"kind":"category","id":4325,"sort":"popular","per":8},"to":"/product-category/best-s'
    'eller/fashion-summer/","was":{"label":"ACCESSORIES"}}],"was":{"kicker":"Because Of Your Choice","title":"BEST '
    'SELLERS"}},{"kind":"brands","kicker":"Unique handmade style, crafted with care","title":"Our Creative Brands",'
    '"logos":[{"label":"Home Accessories","to":"/brand/home-accessories/","pic":{"src":"https://ibtekr.club/wp-cont'
    'ent/uploads/2025/11/Container-14.png","set":"248x150 64x39 190x115"}},{"label":"Swingora","to":"/brand/swingor'
    'a/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-11.png","set":"248x150 64x39 190x11'
    '5"}},{"label":"Zigara","to":"/brand/zigara/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Cont'
    'ainer-13.png","set":"248x150 64x39 190x115"}},{"label":"Antikiano","to":"/brand/antikiano/","pic":{"src":"http'
    's://ibtekr.club/wp-content/uploads/2025/11/Container-1.png","set":"248x150 64x39 190x115"}},{"label":"FOFZ","t'
    'o":"/brand/fofz/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-6.png","set":"248x150'
    ' 64x39 190x115"}},{"label":"Decoro","to":"/brand/decoro/","pic":{"src":"https://ibtekr.club/wp-content/uploads'
    '/2025/11/Container-8.png","set":"248x150 64x39 190x115"}},{"label":"Sugar Crafts","to":"/brand/sugar-crafts/",'
    '"pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-7.png","set":"248x150 64x39 190x115"}},'
    '{"label":"Lamsa","to":"/brand/lamsa/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container.p'
    'ng","set":"248x150 64x39 190x115"}},{"label":"Vanilla Handcrafts","to":"/brand/vanilla-handecrafts/","pic":{"s'
    'rc":"https://ibtekr.club/wp-content/uploads/2025/11/Picture-→-brand-witra-100x56-1.png.webp-2-1.png","set":"18'
    '8x90 64x31"}},{"label":"Khoyot","to":"/brand/khoyot/","pic":{"src":"https://ibtekr.club/wp-content/uploads/202'
    '5/11/Picture-→-brand-witra-100x56-1.png.webp-9-1.png","set":"188x90 64x31"}},{"label":"Shababik","to":"/brand/'
    'shababik/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Picture-→-brand-witra-100x56-1.png.web'
    'p-12-1.png","set":"188x90 64x31"}},{"label":"Jungle","to":"/brand/jungle/","pic":{"src":"https://ibtekr.club/w'
    'p-content/uploads/2025/11/Picture-→-brand-witra-100x56-1.png.webp-10-1.png","set":"188x90 64x31"}}]},{"kind":"'
    'story","kicker":"Passion translated into creativity that inspires","title":"True success story","heading":"Ant'
    'ikiano success story","words":["We established Antikiano in 2017 to be a leader in the field of handicrafts an'
    'd macrame in the Middle East. Through hard work and a team of talented artists, this dream has now become a re'
    'ality. They offer a variety of handcrafted products, including over 600 unique macrame designs.","We have part'
    'nered with Ibtekr to bring our artwork to a wider audience. Together, we aim to empower young creatives and sp'
    'read the love of crafts. As every piece has a story to tell, our dedicated team continues to grow, enriching t'
    'he Arab art scene and striving to achieve our big dream with the Ibtekr Club."],"button":"Shop Antikiano","to"'
    ':"/antikano-mini-store/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2024/05/Group-3623.webp","set":"'
    '749x795 64x68 190x202 400x425"},"was":{"kicker":"Passion Translated Into Creativity That Inspires","title":"TR'
    'UE SUCCESS STORY","button":"SHOP Antikiano"}},{"kind":"products","title":"Antikiano top products","button":"Sh'
    'ow all","to":"/brand/antikiano/","lists":[{"ask":{"kind":"brand","id":4347,"sort":"popular","per":8},"to":"/br'
    'and/antikiano/"}],"was":{"title":"ANTIKANO TOP PRODUCTS","button":"Show All"}},{"kind":"club","lines":[[{"text'
    '":"Explore"},{"text":"Ibtekr","gold":true},{"pic":{"src":"https://ibtekr.club/wp-content/uploads/2024/06/pic-1'
    '1-3.png.webp","set":"393x156"}},{"text":"community"}],[{"text":"Strongest","gold":true},{"text":"handmade"},{"'
    'pic":{"src":"https://ibtekr.club/wp-content/uploads/2024/06/pic-6-2.png.webp","set":"393x156"}},{"text":"club"'
    ',"gold":true}],[{"pic":{"src":"https://ibtekr.club/wp-content/uploads/2024/06/pic-3-1.png.webp","set":"393x157'
    '"}},{"text":"in the"},{"text":"Middle East","gold":true}]],"quote":"Handcrafts are not just products, they are'
    ' stories we tell in every piece we make.","name":"Safwat Kamal","role":"Ibtekr Founder","face":{"src":"https:/'
    '/ibtekr.club/wp-content/uploads/2026/05/image-9.webp","set":"95x95 64x64"},"button":"Join our club","to":"/mem'
    'bership/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/05/Rectangle-486.webp","set":"826x528 64x4'
    '1 190x121 400x256 768x491"},"was":{"quote":"Handcrafts are not just products, they are stories we tell In ever'
    'y piece we make.","button":"Join our Club"}},{"kind":"posts","title":"Learn more and earn more","count":3,"but'
    'ton":"Continue reading","items":[{"name":"How to Style Your Living Room with Macramé Wall Decor","path":"/how-'
    'to-style-your-living-room-with-macrame-wall-decor/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/'
    '04/1.-How-to-Style-Your-Living-Room-with-Macrame-Wall-Decor.webp","set":"1482x1045 64x45 190x134 400x282 768x5'
    '41 877x617 1137x800"},"date":"2026-04-28","topic":{"label":"Decoration","to":"/category/decoration/"}},{"name"'
    ':"Bohemian Home Decor Guide: The Best Handmade Pieces for a Boho Look","path":"/bohemian-home-decor-guide-the-'
    'best-handmade-pieces-for-a-boho-look/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/04/2.-Bohemia'
    'n-Home-Decor-Guide_-The-Best-Handmade-Pieces-for-a-Boho-Look.webp","set":"1482x1045 64x45 190x134 400x282 768x'
    '541 877x617 1137x800"},"date":"2026-04-28","topic":{"label":"Decoration","to":"/category/decoration/"}},{"name'
    '":"Rustic vs. Minimalist vs. Vintage: Which Home Style Suits You?","path":"/rustic-vs-minimalist-vs-vintage-wh'
    'ich-home-style-suits-you/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/04/3.-Rustic-vs.-Minimali'
    'st-vs.-Vintage_-Which-Home-Style-Suits-You_.webp","set":"1482x1045 64x45 190x134 400x282 768x541 877x617 1137x'
    '800"},"date":"2026-04-28","topic":{"label":"Decoration","to":"/category/decoration/"}}],"was":{"title":"LEARN '
    'MORE AND EARN MORE"}},{"kind":"photos","on":"wide","title":"View our Instagram","to":"https://www.instagram.co'
    'm/ibtekr.club/","pics":[{"src":"https://ibtekr.club/wp-content/uploads/2024/10/Cushions-En.webp","set":"2345x2'
    '346 64x64 150x150 190x190 300x300 400x400 768x768 800x800 877x877 1536x1536 2048x2048"},{"src":"https://ibtekr'
    '.club/wp-content/uploads/2024/10/Lighting-En.webp","set":"2345x2345 64x64 150x150 190x190 300x300 400x400 768x'
    '768 800x800 877x877 1536x1536 2048x2048"},{"src":"https://ibtekr.club/wp-content/uploads/2024/10/Macrame-En.we'
    'bp","set":"2345x2345 64x64 150x150 190x190 300x300 400x400 768x768 800x800 877x877 1536x1536 2048x2048"},{"src'
    '":"https://ibtekr.club/wp-content/uploads/2024/10/Wood-Art-En-1.webp","set":"2345x2345 64x64 150x150 190x190 3'
    '00x300 400x400 768x768 800x800 877x877 1536x1536 2048x2048"},{"src":"https://ibtekr.club/wp-content/uploads/20'
    '24/10/stringArt-En.webp","set":"2345x2345 64x64 150x150 190x190 300x300 400x400 768x768 800x800 877x877 1536x1'
    '536 2048x2048"},{"src":"https://ibtekr.club/wp-content/uploads/2024/10/Difference-En.webp","set":"2345x2345 64'
    'x64 150x150 190x190 300x300 400x400 768x768 800x800 877x877 1536x1536 2048x2048"}],"was":{"title":"View our in'
    'stagram"}}]'
  )::jsonb where path = '/';
update public.sf_pages set blocks = (
    '[{"kind":"banner","slides":[{"to":"/ar/product-category/decor-ar/","label":"ديكور يدوي، خصم لغاية 70%. تسوّق ا'
    'لآن","wide":{"src":"https://ibtekr.club/wp-content/uploads/2026/05/decor-ar.webp","set":"1800x770 190x81 400x1'
    '71 768x329 877x375 1300x556 1536x657"},"phone":{"src":"https://ibtekr.club/wp-content/uploads/2026/04/Frame-48'
    '6.webp","set":"900x390 64x28 190x82 400x173 768x333 877x380"}}]},{"kind":"tiles","kicker":"مجموعات خصيصاً لك",'
    '"title":"الأقسام الأشهر","tiles":[{"label":"الأكثر مبيعاً","to":"/ar/product-category/best-seller/","pic":{"sr'
    'c":"https://ibtekr.club/wp-content/uploads/2026/09/S-9.webp","set":"270x250"}},{"label":"الأثاث","to":"/ar/pro'
    'duct-category/furniture-ar/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-1-2.webp","set":"2'
    '70x250"},"was":{"label":"أثاث"}},{"label":"مفروشات","to":"/ar/product-category/textiles/","pic":{"src":"https:'
    '//ibtekr.club/wp-content/uploads/2026/09/S-2-2.webp","set":"270x250"},"was":{"label":"منسوجات"}},{"label":"فاش'
    'ون","to":"/ar/product-category/fashion-ar/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-3-2'
    '.webp","set":"270x250"},"was":{"label":"موضة"}},{"label":"ديكور","to":"/ar/product-category/decor-ar/","pic":{'
    '"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-4-2.webp","set":"270x250"}},{"label":"الإضاءة","to":"/'
    'ar/product-category/lighting-ar/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-5-2.webp","se'
    't":"270x250"},"was":{"label":"إضاءة"}},{"label":"أدوات مطبخ","to":"/ar/product-category/%d8%a7%d8%af%d9%88%d8%'
    'a7%d8%aa-%d9%85%d8%b7%d8%a8%d8%ae/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/09/S-6-2.webp","'
    'set":"270x250"}},{"label":"أطفال","to":"/ar/product-category/kids/","pic":{"src":"https://ibtekr.club/wp-conte'
    'nt/uploads/2026/09/S-7-2.webp","set":"270x250"}}]},{"kind":"make","cards":[{"title":"صورة واحدة\nوإحساس مالوش '
    'آخر","words":"ناس بتحبهم، مكان واحشك، أو لحظة نفسك تفضل معاك. اختار صورتك المفضلة وخلّيها على قطعة تحكي حكايتك'
    '","button":"ابدأ الآن","to":"/ar/product-category/%d9%85%d9%86%d8%aa%d8%ac%d8%a7%d8%aa-%d8%a8%d8%a7%d9%84%d8%a'
    'a%d8%ae%d8%b5%d9%8a%d8%b5/custom-photos/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/12/Handcra'
    'fted-Portraits-in-Warm-Sunlight-1.webp","set":"908x600 64x42 190x126 400x264 768x507 877x580"},"was":{"button"'
    ':"ابدأ الأن","title":"صورة واحدة\nوإحساس ملوش اخر"}},{"title":"اسمك يخليها ليك وكلمتك تديها معنى","words":"في '
    'كلمات تستاهل تفضل. ضيف اسمك، تاريخ مهم، أو رسالة محدش يفهم حكايتها غيركم","button":"ابدأ الآن","to":"/ar/produ'
    'ct-category/%d9%85%d9%86%d8%aa%d8%ac%d8%a7%d8%aa-%d8%a8%d8%a7%d9%84%d8%aa%d8%ae%d8%b5%d9%8a%d8%b5/custom-text/'
    '","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/12/Handcrafted-Portraits-in-Warm-Sunlight-1-1.webp'
    '","set":"908x600 64x42 190x126 400x264 768x507 877x580"},"was":{"button":"ابدأ الأن"}}]},{"kind":"products","k'
    'icker":"من اختياراتكم","title":"الأكثر مبيعاً","lists":[{"label":"ديكور حائط","ask":{"kind":"category","id":41'
    '52,"sort":"popular","per":8},"to":"/ar/product-category/best-seller/decor-summer/"},{"label":"الإضاءة","ask":{'
    '"kind":"category","id":4145,"sort":"popular","per":8},"to":"/ar/product-category/best-seller/lighting-summer/"'
    '},{"label":"مستلزمات المنزل","ask":{"kind":"category","id":4124,"sort":"popular","per":8},"to":"/ar/product-ca'
    'tegory/best-seller/textiles-summer-ar/","was":{"label":"مستلزمات منزل"}},{"label":"الإكسسوارات","ask":{"kind":'
    '"category","id":4326,"sort":"popular","per":8},"to":"/ar/product-category/best-seller/fashion-summer/"}],"was"'
    ':{"kicker":"مجموعات خصيصاً لك"}},{"kind":"brands","kicker":"ستايل هاند ميد بتفاصيل تعكس الإبداع","title":"بران'
    'داتنا المميزة","logos":[{"label":"Home Accessories","to":"/ar/brand/home-accessories/","pic":{"src":"https://i'
    'btekr.club/wp-content/uploads/2025/11/Container-14.png","set":"248x150 64x39 190x115"}},{"label":"Swingora","t'
    'o":"/ar/brand/swingora/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-11.png","set":'
    '"248x150 64x39 190x115"}},{"label":"Zigara","to":"/ar/brand/zigara/","pic":{"src":"https://ibtekr.club/wp-cont'
    'ent/uploads/2025/11/Container-13.png","set":"248x150 64x39 190x115"}},{"label":"Antikiano","to":"/ar/brand/ant'
    'ikiano/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-1.png","set":"248x150 64x39 19'
    '0x115"}},{"label":"FOFZ","to":"/ar/brand/fofz/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/C'
    'ontainer-6.png","set":"248x150 64x39 190x115"}},{"label":"Decoro","to":"/ar/brand/decoro/","pic":{"src":"https'
    '://ibtekr.club/wp-content/uploads/2025/11/Container-8.png","set":"248x150 64x39 190x115"}},{"label":"Sugar Cra'
    'fts","to":"/ar/brand/sugar-crafts/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-7.p'
    'ng","set":"248x150 64x39 190x115"}},{"label":"Lamsa","to":"/ar/brand/lamsa/","pic":{"src":"https://ibtekr.club'
    '/wp-content/uploads/2025/11/Container.png","set":"248x150 64x39 190x115"}},{"label":"Vanilla Handcrafts","to":'
    '"/ar/brand/vanilla-handecrafts/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-2.png"'
    ',"set":"248x150 64x39 190x115"}},{"label":"Shababik","to":"/ar/brand/shababik/","pic":{"src":"https://ibtekr.c'
    'lub/wp-content/uploads/2025/11/Container-12.png","set":"248x150 64x39 190x115"}},{"label":"Jungle","to":"/ar/b'
    'rand/jungle/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2025/11/Container-10.png","set":"248x150 64'
    'x39 190x115"}}],"was":{"title":"براندتنا المميزة"}},{"kind":"story","kicker":"الشغف يترجم إلى إبداع ملهم","tit'
    'le":"قصة نجاح حقيقية","heading":"قصة نجاح أنتيكيانو","words":["قمنا بتأسيس أنتيكيانو عام 2017 لنكون شركة رائدة'
    ' في مجال الحرف اليدوية والمكرمية في الشرق الأوسط. ومن خلال العمل الجاد وفريق من الفنانين الموهوبين، أصبح هذا ا'
    'لحلم حقيقة الآن. إنها توفر مجموعة متنوعة من المنتجات المصنوعة يدويًا، بما في ذلك أكثر من 600 تصميم فريد من نوع'
    'ه من المكرمية.","لقد عقدنا شراكة مع ابتكر لتقديم أعمالنا الفنية إلى جمهور أوسع معًا، نهدف إلى تمكين المبدعين ا'
    'لشباب ونشر حب الحرف اليدوية. وبما أن كل قطعة لها قصة ترويها، يواصل فريقنا المبدع النمو، لإثراء المشهد الفني ال'
    'عربي والسعي لتحقيق حلمنا الكبير مع ابتكر كلوب."],"button":"تسوق أنتيكيانو","to":"/ar/antikiano-mini-store/","p'
    'ic":{"src":"https://ibtekr.club/wp-content/uploads/2024/05/صبري.webp","set":"749x796 64x68 190x202 282x300 400'
    'x425 700x744"},"was":{"kicker":"الشغف يتـرجم إلى إبداع ملهم"}},{"kind":"products","title":"أشهر منتجات أنتيكيا'
    'نو","button":"شاهد الكل","to":"/ar/brand/antikiano/","lists":[{"ask":{"kind":"brand","id":4347,"sort":"popular'
    '","per":8},"to":"/ar/brand/antikiano/"}],"was":{"title":"أشهر منتجات انتيكيانو"}},{"kind":"club","lines":[[{"t'
    'ext":"اكتشف"},{"text":"مجتمع","gold":true},{"pic":{"src":"https://ibtekr.club/wp-content/uploads/2024/06/pic-1'
    '1-1-1.png.webp","set":"130x52"}},{"text":"ابتكر"}],[{"text":"النادي","gold":true},{"text":"الأقوى"},{"pic":{"s'
    'rc":"https://ibtekr.club/wp-content/uploads/2024/06/pic-6.png.webp","set":"130x52"}},{"text":"من نوعه","gold":'
    'true}],[{"pic":{"src":"https://ibtekr.club/wp-content/uploads/2024/06/pic-4.png.webp","set":"130x53"}},{"text"'
    ':"في"},{"text":"الشرق الأوسط","gold":true}]],"quote":"الحرف اليدوية ليست مجرد منتجات، بل هي قصص نرويها في كل ق'
    'طعة نصنعها.","name":"صفوت كمال","role":"مؤسس ابتكر","face":{"src":"https://ibtekr.club/wp-content/uploads/2026'
    '/05/image-9.webp","set":"95x95 64x64"},"button":"انضم إلينا","to":"/ar/%d8%a7%d9%84%d8%b9%d8%b6%d9%88%d9%8a%d8'
    '%a9/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/05/Rectangle-486.webp","set":"826x528 64x41 19'
    '0x121 400x256 768x491"},"was":{"quote":"الحرف اليدوية ليست مجرد منتجات، بل هى قصص نرويها فى كل قطعة نصنعها."}}'
    ',{"kind":"posts","title":"تعلّم أكثر، واربح أكثر","count":3,"button":"أكمل القراءة","items":[{"name":"كيف تزيّ'
    'ني صالونك بالماكراميه: دليلك الشامل لاختيار أجمل قطع الحائط","path":"/ar/%d9%83%d9%8a%d9%81-%d8%aa%d8%b2%d9%8a'
    '%d9%91%d9%86%d9%8a-%d8%b5%d8%a7%d9%84%d9%88%d9%86%d9%83-%d8%a8%d8%a7%d9%84%d9%85%d8%a7%d9%83%d8%b1%d8%a7%d9%85'
    '%d9%8a%d9%87-%d8%af%d9%84%d9%8a%d9%84%d9%83-%d8%a7/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026'
    '/04/1.-How-to-Style-Your-Living-Room-with-Macrame-Wall-Decor.webp","set":"1482x1043 64x45 190x134 400x282 768x'
    '541 877x617 1137x800"},"date":"2026-04-29","topic":{"label":"ديكور","to":"/ar/category/%d8%af%d9%8a%d9%83%d9%8'
    '8%d8%b1/"}},{"name":"دليل الديكور البوهيمي: أجمل قطع الهاندميد لتحقيق الإطلالة البوهو في بيتك","path":"/ar/%d8'
    '%af%d9%84%d9%8a%d9%84-%d8%a7%d9%84%d8%af%d9%8a%d9%83%d9%88%d8%b1-%d8%a7%d9%84%d8%a8%d9%88%d9%87%d9%8a%d9%85%d9'
    '%8a-%d8%a3%d8%ac%d9%85%d9%84-%d9%82%d8%b7%d8%b9-%d8%a7%d9%84%d9%87%d8%a7%d9%86%d8%af/","pic":{"src":"https://i'
    'btekr.club/wp-content/uploads/2026/04/2.-Bohemian-Home-Decor-Guide_-The-Best-Handmade-Pieces-for-a-Boho-Look.w'
    'ebp","set":"1482x1043 64x45 190x134 400x282 768x541 877x617 1137x800"},"date":"2026-04-29","topic":{"label":"د'
    'يكور","to":"/ar/category/%d8%af%d9%8a%d9%83%d9%88%d8%b1/"}},{"name":"روستيك أم مينيماليست أم فينتاج؟ اكتشف أسل'
    'وب الديكور المناسب لشخصيتك","path":"/ar/%d8%b1%d9%88%d8%b3%d8%aa%d9%8a%d9%83-%d8%a3%d9%85-%d9%85%d9%8a%d9%86%d'
    '9%8a%d9%85%d8%a7%d9%84%d9%8a%d8%b3%d8%aa-%d8%a3%d9%85-%d9%81%d9%8a%d9%86%d8%aa%d8%a7%d8%ac%d8%9f-%d8%a7%d9%83%'
    'd8%aa%d8%b4%d9%81/","pic":{"src":"https://ibtekr.club/wp-content/uploads/2026/04/3.-Rustic-vs.-Minimalist-vs.-'
    'Vintage_-Which-Home-Style-Suits-You_.webp","set":"1482x1043 64x45 190x134 400x282 768x541 877x617 1137x800"},"'
    'date":"2026-04-29","topic":{"label":"ديكور","to":"/ar/category/%d8%af%d9%8a%d9%83%d9%88%d8%b1/"}}],"was":{"tit'
    'le":"تعلم اكثـر، واربح اكثـر"}},{"kind":"photos","on":"wide","title":"شاهد الإنستجرام الخاص بنا","to":"https:/'
    '/www.instagram.com/ibtekr.club/","pics":[{"src":"https://ibtekr.club/wp-content/uploads/2024/10/Cushions-Ar-30'
    '0x300.webp","set":"300x300"},{"src":"https://ibtekr.club/wp-content/uploads/2024/10/Lighting-Ar-300x300.webp",'
    '"set":"300x300"},{"src":"https://ibtekr.club/wp-content/uploads/2024/10/Macrame-Ar-300x300.webp","set":"300x30'
    '0"},{"src":"https://ibtekr.club/wp-content/uploads/2024/10/Wood-Art-Ar-300x300.webp","set":"300x300"},{"src":"'
    'https://ibtekr.club/wp-content/uploads/2024/10/stringArt-Ar-1-300x300.webp","set":"300x300"},{"src":"https://i'
    'btekr.club/wp-content/uploads/2024/10/Difference-Ar-300x300.webp","set":"300x300"}],"was":{"title":"شاهد الانس'
    'تجرام الخاص بنا"}}]'
  )::jsonb where path = '/ar/';

-- ============ 4.5 القيمتين اللي بمعنى واحد، في جدول بدل ما تتصلّح في كل صف ============
-- `sf_site.data->'same'` هو المصدر (شكله في العقد §5)، والجدول ده نسخة مقروءة للدوال: صف واحد لكل قيمة،
-- عشان `sf_list` تعدّ «Grey» و«gray» مرة واحدة من غير ما تلمس حلقة القيم.
create table if not exists public.sf_same (
  lang text not null,
  taxonomy text not null,
  slug text not null,
  canon text not null,
  primary key (lang, taxonomy, slug)
);
comment on table public.sf_same is 'القيم اللي بمعنى واحد: كل صف بيقول القيمة الشكل اللي بتتعد بيه (SF-014 §4).';
alter table public.sf_same enable row level security;
revoke all on public.sf_same from anon, authenticated;
grant all on public.sf_same to service_role;

-- بيملا `sf_same` من إعدادات الموقع كل ما الصف بتاع اللغة دي يتكتب.
create or replace function public.sf_same_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.sf_same where lang = new.lang;
  insert into public.sf_same (lang, taxonomy, slug, canon)
  select new.lang,
         coalesce((select f->>'taxonomy' from jsonb_array_elements(coalesce(new.data->'facets', '[]'::jsonb)) f
                    where f->>'key' = k.key limit 1), 'pa_' || k.key),
         lower(y.key), lower(y.value)
    from jsonb_each(coalesce(new.data->'same', '{}'::jsonb)) k(key, pairs)
    cross join lateral jsonb_each_text(k.pairs) y(key, value)
  on conflict (lang, taxonomy, slug) do update set canon = excluded.canon;
  return new;
end $$;
revoke execute on function public.sf_same_fill() from public, anon, authenticated;

drop trigger if exists sf_site_same on public.sf_site;
create trigger sf_site_same after insert or update of data on public.sf_site
  for each row execute function public.sf_same_fill();

-- ومليها مرة للصف اللي موجود
insert into public.sf_same (lang, taxonomy, slug, canon)
select d.lang, d.taxonomy, d.slug, d.canon
  from (select st.lang, coalesce((select f->>'taxonomy' from jsonb_array_elements(coalesce(st.data->'facets', '[]'::jsonb)) f
                          where f->>'key' = k.key limit 1), 'pa_' || k.key) as taxonomy,
               lower(y.key) as slug, lower(y.value) as canon
          from public.sf_site st
          cross join lateral jsonb_each(coalesce(st.data->'same', '{}'::jsonb)) k(key, pairs)
          cross join lateral jsonb_each_text(k.pairs) y(key, value)) d
on conflict (lang, taxonomy, slug) do update set canon = excluded.canon;

-- ============ 5. بذرة إعدادات الموقع اللي شاشات التصفّح بتقراها ============
-- من الملفات: الأقسام الشائعة (8 لكل لغة) من `home-2026-12.json`، ومجموعات الكلمات المتقاربة من `search-2026-12.json`
-- ومعاها الخمسة الإنجليزية. المفاتيح اللي بتتحسب وقت النداء (`live` · `swatches` · `eta`) مش هنا.
update public.sf_site set data = data || (
    '{"facets":[{"key":"color","taxonomy":"pa_color","label":"Color"},{"key":"style","taxonomy":"pa_style","label":'
    '"Style"},{"key":"product_brand","taxonomy":"product_brand","label":"Brand"}],"same":{"color":{"grey":"gray","m'
    'ulti color":"multicolor"}},"popular":[{"label":"Best Seller","to":"/product-category/best-seller/","pic":"http'
    's://ibtekr.club/wp-content/uploads/2026/09/S-8-1.webp"},{"label":"Furniture","to":"/product-category/furniture'
    '/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-1-1-1.webp"},{"label":"Textiles","to":"/product-cat'
    'egory/textiles/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-2-1-1.webp"},{"label":"Fashion","to":'
    '"/product-category/fashion/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-3-1-1.webp"},{"label":"De'
    'cor","to":"/product-category/decor/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-4-1-1.webp"},{"la'
    'bel":"Lighting","to":"/product-category/lighting/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-5-1'
    '-1.webp"},{"label":"Kitchenware","to":"/product-category/kitchen-ware/","pic":"https://ibtekr.club/wp-content/'
    'uploads/2026/09/S-6-1-1.webp"},{"label":"Kids","to":"/product-category/kids/","pic":"https://ibtekr.club/wp-co'
    'ntent/uploads/2026/09/S-7-1-1.webp"}],"contact":{"whatsapp":null,"phone":null,"mail":null,"hours":null},"list"'
    ':{"variant":"side","columns":3,"phone":2,"per":24,"was":true,"quick":true},"banner":null,"synonyms":[{"words":'
    '["مكرمية","مكرميه","ماكرامي","ماكراميه","مكرامي","ميكرمية","macrame"]},{"words":["أباجورة","اباجورة","اباجوره"'
    ',"أباجورات","اباجورات"]},{"words":["مصباح حائط","أبليج","أبليك","ابليك","أباليك","اباليك"]},{"words":["نجفة","'
    'نجفه","نجف","ثريا"]},{"words":["وسادة","وساده","مخدة","مخده","مخدات","خدادية","خداديات","كوشن","كوشون"]},{"wor'
    'ds":["بوف","باف","بوفات"]},{"words":["كرسي","كرسى","كراسي","كراسى"]},{"words":["ترابيزة","ترابيزه","تربيزة","ط'
    'رابيزة","طاولة","طاوله","طاولات"]},{"words":["مراية","مرايه","مرايا","مرآة","مراة"]},{"words":["سجادة","سجاده"'
    ',"سجاد"]},{"words":["مزهرية","فازة","فازه","فازات","فاظة","زهرية"]},{"words":["لوحة","لوحه","لوحات","تابلوه","'
    'تابلوهات"]},{"words":["رف","رفوف","أرفف","ارفف","شيلف"]},{"words":["صينية","صينيه","صنية","صواني"]},{"words":['
    '"أرجوحة","ارجوحة","مرجيحة","مرجيحه"]},{"words":["دريم كاتشر","صائد الأحلام","صائد الاحلام"]},{"words":["مج","م'
    'جات","ماج","كوب","أكواب","اكواب"]},{"words":["ستارة","ستاره","ستائر","ستاير"]},{"words":["شنطة","شنطه","شنط","'
    'حقيبة","حقيبه"]},{"words":["كنبة","كنبه","كنب","أريكة","اريكة"]},{"words":["lamp","light","lighting"]},{"words'
    '":["rug","carpet"]},{"words":["cushion","pillow"]},{"words":["sofa","couch"]},{"words":["macrame","makrame"]}]'
    '}'
  )::jsonb, updated_at = now() where lang = 'en';

update public.sf_site set data = data || (
    '{"facets":[{"key":"color","taxonomy":"pa_color","label":"اللون"},{"key":"style","taxonomy":"pa_style","label":'
    '"الستايل"},{"key":"product_brand","taxonomy":"product_brand","label":"البراند"}],"same":{"color":{"رمادى":"رما'
    'دي","ابيض":"أبيض","اخضر":"أخضر","برتقالى":"برتقالي","خشب طبيعى":"خشب طبيعي","خشبي طبيعى":"خشب طبيعي","متعدد ال'
    'الوان":"متعدد الألوان"}},"popular":[{"label":"الأكثر مبيعاً","to":"/ar/product-category/best-seller/","pic":"h'
    'ttps://ibtekr.club/wp-content/uploads/2026/09/S-9.webp"},{"label":"الأثاث","to":"/ar/product-category/furnitur'
    'e-ar/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-1-2.webp"},{"label":"مفروشات","to":"/ar/product'
    '-category/textiles/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-2-2.webp"},{"label":"فاشون","to":'
    '"/ar/product-category/fashion-ar/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-3-2.webp"},{"label"'
    ':"ديكور","to":"/ar/product-category/decor-ar/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-4-2.web'
    'p"},{"label":"الإضاءة","to":"/ar/product-category/lighting-ar/","pic":"https://ibtekr.club/wp-content/uploads/'
    '2026/09/S-5-2.webp"},{"label":"أدوات مطبخ","to":"/ar/product-category/%d8%a7%d8%af%d9%88%d8%a7%d8%aa-%d9%85%d8'
    '%b7%d8%a8%d8%ae/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-6-2.webp"},{"label":"أطفال","to":"/a'
    'r/product-category/kids/","pic":"https://ibtekr.club/wp-content/uploads/2026/09/S-7-2.webp"}],"contact":{"what'
    'sapp":null,"phone":null,"mail":null,"hours":null},"list":{"variant":"side","columns":3,"phone":2,"per":24,"was'
    '":true,"quick":true},"banner":null,"synonyms":[{"words":["مكرمية","مكرميه","ماكرامي","ماكراميه","مكرامي","ميكر'
    'مية","macrame"]},{"words":["أباجورة","اباجورة","اباجوره","أباجورات","اباجورات"]},{"words":["مصباح حائط","أبليج'
    '","أبليك","ابليك","أباليك","اباليك"]},{"words":["نجفة","نجفه","نجف","ثريا"]},{"words":["وسادة","وساده","مخدة",'
    '"مخده","مخدات","خدادية","خداديات","كوشن","كوشون"]},{"words":["بوف","باف","بوفات"]},{"words":["كرسي","كرسى","كر'
    'اسي","كراسى"]},{"words":["ترابيزة","ترابيزه","تربيزة","طرابيزة","طاولة","طاوله","طاولات"]},{"words":["مراية","'
    'مرايه","مرايا","مرآة","مراة"]},{"words":["سجادة","سجاده","سجاد"]},{"words":["مزهرية","فازة","فازه","فازات","فا'
    'ظة","زهرية"]},{"words":["لوحة","لوحه","لوحات","تابلوه","تابلوهات"]},{"words":["رف","رفوف","أرفف","ارفف","شيلف"'
    ']},{"words":["صينية","صينيه","صنية","صواني"]},{"words":["أرجوحة","ارجوحة","مرجيحة","مرجيحه"]},{"words":["دريم '
    'كاتشر","صائد الأحلام","صائد الاحلام"]},{"words":["مج","مجات","ماج","كوب","أكواب","اكواب"]},{"words":["ستارة","'
    'ستاره","ستائر","ستاير"]},{"words":["شنطة","شنطه","شنط","حقيبة","حقيبه"]},{"words":["كنبة","كنبه","كنب","أريكة"'
    ',"اريكة"]},{"words":["lamp","light","lighting"]},{"words":["rug","carpet"]},{"words":["cushion","pillow"]},{"w'
    'ords":["sofa","couch"]},{"words":["macrame","makrame"]}]}'
  )::jsonb, updated_at = now() where lang = 'ar';
revoke execute on function public.sf_page(path text) from public, anon, authenticated;
grant execute on function public.sf_page(path text) to anon, service_role;

-- الوصف كلام: من غير وسوم ولا مسافات زيادة، وقصير على قد الكارت.
create or replace function public.sf_plain(p_text text) returns text
language sql immutable set search_path = public as $$
  select nullif(btrim(regexp_replace(regexp_replace(coalesce(p_text, ''), '<[^>]*>', ' ', 'g'), '\s+', ' ', 'g')), '')
$$;
revoke execute on function public.sf_plain(text) from public, anon, authenticated;
grant execute on function public.sf_plain(text) to service_role;
revoke execute on function public.sf_words(lang text) from public, anon, authenticated;
grant execute on function public.sf_words(lang text) to anon, service_role;
grant execute on function public.sf_cards(bigint[], text) to anon, service_role;
