-- 0328 — Instinct's final WhatsApp keyword file (Ibtekr-WhatsApp-keywords-FINAL-v2, 27 Dec), keywords only (Safwat 28 Dec: «طبّق الكلمات»).
-- Same way as 0308: no reply text, no setting, no keyword removed, no new row. Each intent of the file went to the live row that answers it
-- (32 rows); «محدش رد عليا» stays on its own row, not on the complaint; his intents with no row here (what is Ibtekr, language, commission, pause, offboarding, team escalations …) are left out.
-- A one-word keyword is left out (it steals other replies) except greetings and thanks. A keyword any row of the same audience already
-- has is skipped, and a customer list keeps room for the team (56 at most — rls_ar_customer_words). Re-runnable: a word is added once.

with add(id, f, keys) as (values
  ('a2230000-0000-4000-8000-000000000035'::uuid, 'keys', '["سلام عليكم", "ازيكم", "مرحبتين", "هالو", "اهلين", "يجماعه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000035'::uuid, 'keysEn', '["hey", "hii", "good morning", "good evening", "salam", "ahlan", "marhaba", "bonjour"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000058'::uuid, 'keys', '["سلام عليكم", "ازيك", "ازيكم", "مرحبا", "مرحبتين", "هالو", "اهلين", "يجماعه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000058'::uuid, 'keysEn', '["hey", "hii", "good morning", "good evening", "salam", "ahlan", "marhaba", "bonjour"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000001'::uuid, 'keys', '["مرحبتين", "اهلين", "يجماعه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000001'::uuid, 'keysEn', '["salam", "ahlan", "marhaba", "bonjour"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000011'::uuid, 'keys', '["عايز اكلم حد", "عايز موظف", "كلمني مع حد", "حد بشري", "مش عايز بوت", "في حد من الفريق", "تحويل لموظف", "عايز اتكلم مع مسئول", "خدمه العملاء"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000011'::uuid, 'keysEn', '["talk to human", "real person", "human please", "customer service", "support agent", "customer support", "3ayz akalem had"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000078'::uuid, 'keys', '["الشغل امتي", "الجمعه شغالين", "بتردوا امتي", "وقت الرد", "مواعيد الدعم"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000078'::uuid, 'keysEn', '["when do you work", "support hours", "when do you reply"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000002'::uuid, 'keys', '["تسلم ايدك", "تمام كده", "الله يكرمك", "شكرا جزيلا", "خلاص كده"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000002'::uuid, 'keysEn', '["shukran", "merci", "ok thanks", "bye bye"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000036'::uuid, 'keys', '["تسلم ايدك", "تمام كده", "الله يكرمك", "شكرا جزيلا", "خلاص كده"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000036'::uuid, 'keysEn', '["thx", "shukran", "merci", "ok thanks", "bye bye"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000188'::uuid, 'keys', '["تسلم ايدك", "تمام كده", "الله يكرمك", "شكرا جزيلا", "خلاص كده"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000188'::uuid, 'keysEn', '["thx", "shukran", "merci", "ok thanks", "bye bye"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000004'::uuid, 'keys', '["عندي شكوي", "عايز اشتكي", "مش راضيه", "خدمه وحشه", "هعمل بوست", "حاجه زفته", "مش هشتري تاني", "خدمتكم وحشه", "مش راضي عن التعامل", "تجربه سيئه"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["i want to complain", "i will complain", "i will post about this", "too slow", "bad experience"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000088'::uuid, 'keys', '["عندي شكوي", "عايز اشتكي", "مش راضي", "مش راضيه", "خدمه وحشه", "مش عاجبني", "هعمل بوست", "حاجه زفته", "مش هشتري تاني", "العميل بيشتكي من منتجي", "في شكوي عليا", "المنتج وصل غلط", "العميل مش راضي عن الشغل", "في مشكله في منتجي", "العميل رجع المنتج", "شكوي علي المبتكر", "عندي مشكله مع ابتكر", "متاخرين في فلوسي", "مش راضي عن التعامل", "شكوي علي الشركه", "حرام عليكم", "مش عادل"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000088'::uuid, 'keysEn', '["i want to complain", "i will complain", "bad service", "i will post about this", "not happy", "customer complained about my product", "complaint against me", "wrong item delivered", "customer unhappy with my work", "complaint about ibtekr", "late payment", "unhappy with the platform"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000003'::uuid, 'keys', '["عايز ابيع", "عاوز ابيع", "عايز ابيع شغلي", "ازاي ابيع عندكم", "ازاي ابيع معاكم", "عايز ابقي مبتكر", "ابقي مبتكره", "اسجل مبتكر", "عايز اسجل", "عايز انضم ليكم", "عايز اعرض منتجاتي", "عندي شغل ايد", "عندي منتجات هاند ميد", "بعت شغل ايد"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000003'::uuid, 'keysEn', '["how to sell", "sell with us", "sell on ibtekr", "become a maker", "join as a maker", "register as maker", "vendor signup", "i want to sell my products", "handmade seller", "3ayz abee3", "ezay abee3", "asagel mubtaker", "abee3 3andko"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000028'::uuid, 'keys', '["امتي هقبض", "فلوسي امتي", "التحويل امتي", "حسابي وصل", "مفيش فلوس وصلت", "الدفع كام يوم", "امتي استلم حقي", "متي استلم مستحقاتي", "حسابي امتي"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000028'::uuid, 'keysEn', '["when do i get paid", "transfer date", "payment schedule", "when do i get my money", "emta ha2b0"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000031'::uuid, 'keys', '["ازاي اضيف منتج", "اضيف منتج جديد", "مش عارف اكتب الوصف", "وصف المنتج", "عنوان المنتج", "السعر اكتبه ازاي", "اضافه منتج", "اكتب ايه في الوصف", "بيانات المنتج"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000031'::uuid, 'keysEn', '["how do i add a product", "new listing", "product description help", "title help", "add product", "what do i write", "product details", "listing fields"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000032'::uuid, 'keys', '["اغير السعر", "اعدل سعر منتج", "المخزون خلص", "احدث الكميه", "منتج خلص", "اقفل منتج مؤقت", "اغير الصوره", "تعديل منتج", "ازود الكميه", "السعر غلط عندي"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000032'::uuid, 'keysEn', '["update stock", "product sold out", "edit listing", "change photo", "update quantity", "out of stock"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000095'::uuid, 'keys', '["حاله الاوردر", "الاوردر فين", "الاوردر اتشحن", "العميل بيسال عن اوردر", "اتابع اوردر", "الاوردر وصل ولا لا", "ستاتس الاوردر", "فين الشحنه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000095'::uuid, 'keysEn', '["order status", "where is order", "has it shipped", "customer asking about order", "check order", "order update", "track this order"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000057'::uuid, 'keys', '["عايز بيانات العملاء", "عايز تقرير مبيعات", "عايز ارقام المبيعات"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000057'::uuid, 'keysEn', '["customer data", "data request", "order report"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000004'::uuid, 'keys', '["بكام ده", "السعر كام", "عايز اعرف سعر", "بكام المنتج", "سعره كام", "فيه تخفيض"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["se3ro kam"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000080'::uuid, 'keys', '["التوصيل بياخد كام يوم", "مده التوصيل", "امتي هيوصلني", "هيوصل بعد كام يوم", "التوصيل سريع"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000080'::uuid, 'keysEn', '["how long does delivery take", "shipping time", "fast delivery"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000001'::uuid, 'keys', '["فيه شحن مجاني"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000001'::uuid, 'keysEn', '["delivery fee", "is shipping free", "how much is delivery", "shipping fee"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000008'::uuid, 'keys', '["بتوصلوا اسكندريه", "بتشحنوا ل الصعيد", "توصلوا لمحافظتي", "بتوصلوا كل مصر", "بتوصلوا القاهره", "بتشحنوا فين"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000008'::uuid, 'keysEn', '["ship to my city", "which governorates", "all of egypt", "deliver to alexandria"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000004'::uuid, 'keys', '["ينفع ارجع المنتج", "مش عاجبني المنتج", "عايز اغير المقاس", "ارجع ازاي", "عايز ارجعه"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["return an item"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000011'::uuid, 'keys', '["عايز اتابع", "اتشحن ولا لا", "متابع الشحنه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000011'::uuid, 'keysEn', '["order not arrived", "parcel status"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000003'::uuid, 'keys', '["بتدفعوا ازاي", "محفظه موبايل", "كاش عند الباب", "ادفع لما يوصل", "من غير فيزا", "فلوس مع المندوب", "الدفع كاش"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000003'::uuid, 'keysEn', '["mobile wallet", "pay when it arrives", "pay at the door", "no card"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000013'::uuid, 'keys', '["ينفع احط صوره", "كتابه اسم", "تغليف مجاني", "اكتب رساله", "صوره علي المنتج"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000013'::uuid, 'keysEn', '["photo on product", "name on it", "gift wrapping", "free wrapping", "add a message"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000005'::uuid, 'keys', '["الشغل المخصوص بياخد قد ايه", "اوردر خاص بياخد كام يوم", "علي الطلب", "بيتعمل لي", "بياخد وقت"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000005'::uuid, 'keysEn', '["how long for a custom order", "made to order lead time", "custom piece time", "bespoke timing"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000005'::uuid, 'keys', '["فلوسي رجعت امتي", "الاسترجاع امتي", "متي يرجع المبلغ", "رجعت الفلوس ولا لا", "مستني الاسترداد", "فلوسي لسه مجتش"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000005'::uuid, 'keysEn', '["when do i get my refund", "money not returned", "refund pending", "where is my refund"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000021'::uuid, 'keys', '["المنتج وصل مكسور", "وصل تالف", "وصل غلط", "ناقص قطعه", "مش زي الصوره", "مش نفس اللون"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000021'::uuid, 'keysEn', '["damaged item", "missing part", "not like the photo"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000018'::uuid, 'keys', '["عايز الغي الاوردر", "مش عايزه خلاص", "بطلت الشراء", "الغي الطلب"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000018'::uuid, 'keysEn', '["cancel my order", "i don''t want it", "stop the order"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000004'::uuid, 'keys', '["شركه عايزه تشتري", "اسعار الجمله"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["trade price", "big order"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000006'::uuid, 'keys', '["عندكم فرع", "اقدر اشوف المنتج", "عايز ازور", "في مكان اشوف فيه"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000006'::uuid, 'keysEn', '["shop address", "can i see the products"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000016'::uuid, 'keys', '["ازاي اشتري", "ازاي اعمل اوردر", "مش عارف اشتري", "اضيف للسله", "اكمل الطلب", "طلب من الموقع"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000016'::uuid, 'keysEn', '["how do i order", "how to buy", "add to cart", "buy from the site"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000010'::uuid, 'keys', '["المنتج متوفر", "في منه", "خلص ولا لا", "عايز اتنين منه", "في كميه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000010'::uuid, 'keysEn', '["is it in stock", "is it available", "do you have more", "quantity left"]'::jsonb)
), fresh as (
  select a.id, a.f, jsonb_agg(e.k order by e.o) as ks
    from add a join public.ar_items i on i.id = a.id
    cross join lateral jsonb_array_elements_text(a.keys) with ordinality as e (k, o)
   where not exists (select 1 from public.ar_items j where j.aud = i.aud
                      and (coalesce(j.spec->'keys', '[]'::jsonb) ? e.k or coalesce(j.spec->'keysEn', '[]'::jsonb) ? e.k))
   group by a.id, a.f
), capped as (
  select f.id, f.f, (select coalesce(jsonb_agg(x order by n), '[]'::jsonb) from jsonb_array_elements(f.ks) with ordinality as t (x, n)
                      where n <= (case when i.aud = 'customers' and f.f = 'keys' then 56 else 60 end)
                                 - jsonb_array_length(coalesce(i.spec->f.f, '[]'::jsonb))) as ks
    from fresh f join public.ar_items i on i.id = f.id
)
update public.ar_items i
   set spec = jsonb_set(i.spec, array[c.f], coalesce(i.spec->c.f, '[]'::jsonb) || c.ks)
  from capped c where c.id = i.id and c.f = 'keys' and jsonb_array_length(c.ks) > 0;

with add(id, f, keys) as (values
  ('a2230000-0000-4000-8000-000000000035'::uuid, 'keys', '["سلام عليكم", "ازيكم", "مرحبتين", "هالو", "اهلين", "يجماعه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000035'::uuid, 'keysEn', '["hey", "hii", "good morning", "good evening", "salam", "ahlan", "marhaba", "bonjour"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000058'::uuid, 'keys', '["سلام عليكم", "ازيك", "ازيكم", "مرحبا", "مرحبتين", "هالو", "اهلين", "يجماعه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000058'::uuid, 'keysEn', '["hey", "hii", "good morning", "good evening", "salam", "ahlan", "marhaba", "bonjour"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000001'::uuid, 'keys', '["مرحبتين", "اهلين", "يجماعه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000001'::uuid, 'keysEn', '["salam", "ahlan", "marhaba", "bonjour"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000011'::uuid, 'keys', '["عايز اكلم حد", "عايز موظف", "كلمني مع حد", "حد بشري", "مش عايز بوت", "في حد من الفريق", "تحويل لموظف", "عايز اتكلم مع مسئول", "خدمه العملاء"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000011'::uuid, 'keysEn', '["talk to human", "real person", "human please", "customer service", "support agent", "customer support", "3ayz akalem had"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000078'::uuid, 'keys', '["الشغل امتي", "الجمعه شغالين", "بتردوا امتي", "وقت الرد", "مواعيد الدعم"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000078'::uuid, 'keysEn', '["when do you work", "support hours", "when do you reply"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000002'::uuid, 'keys', '["تسلم ايدك", "تمام كده", "الله يكرمك", "شكرا جزيلا", "خلاص كده"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000002'::uuid, 'keysEn', '["shukran", "merci", "ok thanks", "bye bye"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000036'::uuid, 'keys', '["تسلم ايدك", "تمام كده", "الله يكرمك", "شكرا جزيلا", "خلاص كده"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000036'::uuid, 'keysEn', '["thx", "shukran", "merci", "ok thanks", "bye bye"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000188'::uuid, 'keys', '["تسلم ايدك", "تمام كده", "الله يكرمك", "شكرا جزيلا", "خلاص كده"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000188'::uuid, 'keysEn', '["thx", "shukran", "merci", "ok thanks", "bye bye"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000004'::uuid, 'keys', '["عندي شكوي", "عايز اشتكي", "مش راضيه", "خدمه وحشه", "هعمل بوست", "حاجه زفته", "مش هشتري تاني", "خدمتكم وحشه", "مش راضي عن التعامل", "تجربه سيئه"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["i want to complain", "i will complain", "i will post about this", "too slow", "bad experience"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000088'::uuid, 'keys', '["عندي شكوي", "عايز اشتكي", "مش راضي", "مش راضيه", "خدمه وحشه", "مش عاجبني", "هعمل بوست", "حاجه زفته", "مش هشتري تاني", "العميل بيشتكي من منتجي", "في شكوي عليا", "المنتج وصل غلط", "العميل مش راضي عن الشغل", "في مشكله في منتجي", "العميل رجع المنتج", "شكوي علي المبتكر", "عندي مشكله مع ابتكر", "متاخرين في فلوسي", "مش راضي عن التعامل", "شكوي علي الشركه", "حرام عليكم", "مش عادل"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000088'::uuid, 'keysEn', '["i want to complain", "i will complain", "bad service", "i will post about this", "not happy", "customer complained about my product", "complaint against me", "wrong item delivered", "customer unhappy with my work", "complaint about ibtekr", "late payment", "unhappy with the platform"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000003'::uuid, 'keys', '["عايز ابيع", "عاوز ابيع", "عايز ابيع شغلي", "ازاي ابيع عندكم", "ازاي ابيع معاكم", "عايز ابقي مبتكر", "ابقي مبتكره", "اسجل مبتكر", "عايز اسجل", "عايز انضم ليكم", "عايز اعرض منتجاتي", "عندي شغل ايد", "عندي منتجات هاند ميد", "بعت شغل ايد"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000003'::uuid, 'keysEn', '["how to sell", "sell with us", "sell on ibtekr", "become a maker", "join as a maker", "register as maker", "vendor signup", "i want to sell my products", "handmade seller", "3ayz abee3", "ezay abee3", "asagel mubtaker", "abee3 3andko"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000028'::uuid, 'keys', '["امتي هقبض", "فلوسي امتي", "التحويل امتي", "حسابي وصل", "مفيش فلوس وصلت", "الدفع كام يوم", "امتي استلم حقي", "متي استلم مستحقاتي", "حسابي امتي"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000028'::uuid, 'keysEn', '["when do i get paid", "transfer date", "payment schedule", "when do i get my money", "emta ha2b0"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000031'::uuid, 'keys', '["ازاي اضيف منتج", "اضيف منتج جديد", "مش عارف اكتب الوصف", "وصف المنتج", "عنوان المنتج", "السعر اكتبه ازاي", "اضافه منتج", "اكتب ايه في الوصف", "بيانات المنتج"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000031'::uuid, 'keysEn', '["how do i add a product", "new listing", "product description help", "title help", "add product", "what do i write", "product details", "listing fields"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000032'::uuid, 'keys', '["اغير السعر", "اعدل سعر منتج", "المخزون خلص", "احدث الكميه", "منتج خلص", "اقفل منتج مؤقت", "اغير الصوره", "تعديل منتج", "ازود الكميه", "السعر غلط عندي"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000032'::uuid, 'keysEn', '["update stock", "product sold out", "edit listing", "change photo", "update quantity", "out of stock"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000095'::uuid, 'keys', '["حاله الاوردر", "الاوردر فين", "الاوردر اتشحن", "العميل بيسال عن اوردر", "اتابع اوردر", "الاوردر وصل ولا لا", "ستاتس الاوردر", "فين الشحنه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000095'::uuid, 'keysEn', '["order status", "where is order", "has it shipped", "customer asking about order", "check order", "order update", "track this order"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000057'::uuid, 'keys', '["عايز بيانات العملاء", "عايز تقرير مبيعات", "عايز ارقام المبيعات"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000057'::uuid, 'keysEn', '["customer data", "data request", "order report"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000004'::uuid, 'keys', '["بكام ده", "السعر كام", "عايز اعرف سعر", "بكام المنتج", "سعره كام", "فيه تخفيض"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["se3ro kam"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000080'::uuid, 'keys', '["التوصيل بياخد كام يوم", "مده التوصيل", "امتي هيوصلني", "هيوصل بعد كام يوم", "التوصيل سريع"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000080'::uuid, 'keysEn', '["how long does delivery take", "shipping time", "fast delivery"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000001'::uuid, 'keys', '["فيه شحن مجاني"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000001'::uuid, 'keysEn', '["delivery fee", "is shipping free", "how much is delivery", "shipping fee"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000008'::uuid, 'keys', '["بتوصلوا اسكندريه", "بتشحنوا ل الصعيد", "توصلوا لمحافظتي", "بتوصلوا كل مصر", "بتوصلوا القاهره", "بتشحنوا فين"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000008'::uuid, 'keysEn', '["ship to my city", "which governorates", "all of egypt", "deliver to alexandria"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000004'::uuid, 'keys', '["ينفع ارجع المنتج", "مش عاجبني المنتج", "عايز اغير المقاس", "ارجع ازاي", "عايز ارجعه"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["return an item"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000011'::uuid, 'keys', '["عايز اتابع", "اتشحن ولا لا", "متابع الشحنه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000011'::uuid, 'keysEn', '["order not arrived", "parcel status"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000003'::uuid, 'keys', '["بتدفعوا ازاي", "محفظه موبايل", "كاش عند الباب", "ادفع لما يوصل", "من غير فيزا", "فلوس مع المندوب", "الدفع كاش"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000003'::uuid, 'keysEn', '["mobile wallet", "pay when it arrives", "pay at the door", "no card"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000013'::uuid, 'keys', '["ينفع احط صوره", "كتابه اسم", "تغليف مجاني", "اكتب رساله", "صوره علي المنتج"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000013'::uuid, 'keysEn', '["photo on product", "name on it", "gift wrapping", "free wrapping", "add a message"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000005'::uuid, 'keys', '["الشغل المخصوص بياخد قد ايه", "اوردر خاص بياخد كام يوم", "علي الطلب", "بيتعمل لي", "بياخد وقت"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000005'::uuid, 'keysEn', '["how long for a custom order", "made to order lead time", "custom piece time", "bespoke timing"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000005'::uuid, 'keys', '["فلوسي رجعت امتي", "الاسترجاع امتي", "متي يرجع المبلغ", "رجعت الفلوس ولا لا", "مستني الاسترداد", "فلوسي لسه مجتش"]'::jsonb),
  ('a3080000-0000-4000-8000-000000000005'::uuid, 'keysEn', '["when do i get my refund", "money not returned", "refund pending", "where is my refund"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000021'::uuid, 'keys', '["المنتج وصل مكسور", "وصل تالف", "وصل غلط", "ناقص قطعه", "مش زي الصوره", "مش نفس اللون"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000021'::uuid, 'keysEn', '["damaged item", "missing part", "not like the photo"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000018'::uuid, 'keys', '["عايز الغي الاوردر", "مش عايزه خلاص", "بطلت الشراء", "الغي الطلب"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000018'::uuid, 'keysEn', '["cancel my order", "i don''t want it", "stop the order"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000004'::uuid, 'keys', '["شركه عايزه تشتري", "اسعار الجمله"]'::jsonb),
  ('a2980000-0000-4000-8000-000000000004'::uuid, 'keysEn', '["trade price", "big order"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000006'::uuid, 'keys', '["عندكم فرع", "اقدر اشوف المنتج", "عايز ازور", "في مكان اشوف فيه"]'::jsonb),
  ('a2960000-0000-4000-8000-000000000006'::uuid, 'keysEn', '["shop address", "can i see the products"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000016'::uuid, 'keys', '["ازاي اشتري", "ازاي اعمل اوردر", "مش عارف اشتري", "اضيف للسله", "اكمل الطلب", "طلب من الموقع"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000016'::uuid, 'keysEn', '["how do i order", "how to buy", "add to cart", "buy from the site"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000010'::uuid, 'keys', '["المنتج متوفر", "في منه", "خلص ولا لا", "عايز اتنين منه", "في كميه"]'::jsonb),
  ('a2230000-0000-4000-8000-000000000010'::uuid, 'keysEn', '["is it in stock", "is it available", "do you have more", "quantity left"]'::jsonb)
), fresh as (
  select a.id, a.f, jsonb_agg(e.k order by e.o) as ks
    from add a join public.ar_items i on i.id = a.id
    cross join lateral jsonb_array_elements_text(a.keys) with ordinality as e (k, o)
   where not exists (select 1 from public.ar_items j where j.aud = i.aud
                      and (coalesce(j.spec->'keys', '[]'::jsonb) ? e.k or coalesce(j.spec->'keysEn', '[]'::jsonb) ? e.k))
   group by a.id, a.f
), capped as (
  select f.id, f.f, (select coalesce(jsonb_agg(x order by n), '[]'::jsonb) from jsonb_array_elements(f.ks) with ordinality as t (x, n)
                      where n <= 60 - jsonb_array_length(coalesce(i.spec->f.f, '[]'::jsonb))) as ks
    from fresh f join public.ar_items i on i.id = f.id
)
update public.ar_items i
   set spec = jsonb_set(i.spec, array[c.f], coalesce(i.spec->c.f, '[]'::jsonb) || c.ks)
  from capped c where c.id = i.id and c.f = 'keysEn' and jsonb_array_length(c.ks) > 0;
