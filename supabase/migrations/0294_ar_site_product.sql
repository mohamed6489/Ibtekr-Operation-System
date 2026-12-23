-- «الرد الآلي» for the customers, stage 1 (docs/superpowers/plans/2026-12-23-autoreply-customers.md decision 3 — Safwat 23 Dec): the site's
-- WhatsApp button writes «أود الاستفسار عن هذا المنتج: … + its link», and the only thing that matched it was «استفسار عام» (the team). One
-- inquiry more: everything the site says about the product — no mode picked = all six (the page's own meaning). It is an ordinary row: the
-- page edits it, stops it and deletes it. Re-runnable; a row the team already changed or deleted here is not written over by a second run
-- of the same id, and a customers' inquiry of the same place made by hand stays the one.
insert into public.ar_items (id, aud, kind, name, spec, active, sort)
select 'a2940000-0000-4000-8000-000000000001', 'customers', 'ask', 'بيانات منتج من الموقع', jsonb_build_object(
    'el', 'products', 'd', 'details', 'modes', '[]'::jsonb,
    'keys', jsonb_build_array('تفاصيل المنتج', 'بيانات المنتج', 'تفاصيل عن المنتج', 'معلومات عن المنتج', 'الاستفسار عن هذا المنتج'),
    'keysEn', jsonb_build_array('product details', 'about this product', 'details of the product'),
    'text', E'أهلًا بحضرتك 👋 ده «{المنتج}»\nالسعر: {السعر}\nالمقاسات: {المقاسات}\nالألوان: {الألوان}\nالخامة: {الخامة}\n\nتحب تعرف حاجة تانية عنه؟ اكتبلي هنا 🙏',
    'textEn', E'Hello 👋 this is «{المنتج}»\nPrice: {السعر}\nSizes: {المقاسات}\nColours: {الألوان}\nMaterial: {الخامة}\n\nAnything else you would like to know? Just write here 🙏',
    'choices', '[]'::jsonb, 'first', false, 'gen', false, 'file', false, 'how', 'both', 'mgr', true, 'team', '',
    'after', jsonb_build_object('act', 'none', 'team', 'ops', 'tk', 'مشكلة عميل'),
    'timing', jsonb_build_object('mode', 'instant', 'n', 30, 'unit', 'm'),
    'approval', jsonb_build_object('on', false, 'roles', '[]'::jsonb, 'level', 'manager', 'timeout', 15, 'after', '[]'::jsonb, 'channels', '[]'::jsonb)),
  true, 1000
where not exists (select 1 from public.ar_items where aud = 'customers' and kind = 'ask' and spec ->> 'el' = 'products' and spec ->> 'd' = 'details'
  and coalesce(spec -> 'gen', 'false'::jsonb) <> 'true'::jsonb and coalesce(jsonb_array_length(spec -> 'modes'), 0) = 0)
on conflict (id) do nothing;
