# الطرف التالت (28 ديسمبر) — الحزمة 0329 · T1

**الطلب:** البريف `brief-bundles-thirdparty-seller-28-dec.md` (كلود) البند T1: أربع منصات بيع جنب الموقع (أمازون · نون · جوميا · Etsy) — الربط من «الإعدادات › الربط بالمنصات»، وصفحة «الطرف التالت» بتقول حالة كل متجر، وبتطابق منتجاتنا بمنتجات المنصة، وبتحسب سعر المنصة من عمولة المنصة ونسبة المبتكر، وبتحوّل الأوردر لحالته على المنصة، وبتحمّل شيت كل متجر. القرارات الملزِمة: خريطة الكود `bundles-thirdparty-code-map.md`، وردود كلود `ردود كلود — العروض المجمعة والطرف التالت (28 ديسمبر)`.

## اللي اتعمل
- **الميجريشن `0329_thirdparty.sql`:** عمود `orders.sold_on` (+ `orders_sold_on_chk`: `site` أو أحد المفاتيح الأربعة أو `null`) في `orders` و`orders_v` و`orders_screen` (التلات قوايم)، وست جداول `tp_stores` · `tp_rates` · `tp_products` · `tp_prices` · `tp_orders` · `tp_pushes`، وتمانين دالة: `tp_state` · `tp_store` · `tp_products_list` · `tp_rate_set` · `tp_product_link` · `tp_product_unlink` · `tp_price_set` · `tp_status_push`، وترجرز `live_changed('thirdparty')` على الست، و`app_secret_name_ok` بقت بتقبل `amazon`/`noon`/`jumia`/`etsy`، و`data_wipe_map` عرفت الجداول الجديدة.
- **القواعد في ملف واحد:** `app/js/pages/thirdparty-rules.js` = `supabase/functions/_shared/thirdparty-rules.js` (نفس البايتات): `PLATFORM_KEYS` · `SOLD_ON_LABELS` · `TP_STATES` · `STATUS_MAP` · `isPlatform` · `tpStateLabel` · `soldOnLabel` · `toPlatformStatus` · `fromPlatformStatus` · `actionsOf` · `matchName` · `matchOf` · `bestMatch` · `rateOf` · `platformPrice` · `platformPriceFromSite` · `marginOf` · `imageSpec` · `imageFault` · `sheetHeaders` · `sheetRow` · `dedupeKey`.
- **الأدابتر والصفجة:** `app/js/adapter/thirdparty.js` (`IBThirdParty` — قراية تحت RLS، وكتابة بالـRPC بس)، `app/js/pages/thirdparty.js` (تبويبات: منتجات · أوردرات · تقرير؛ كارت الحالة، كارت النسبة، حوار السعر، شيبس المراجعة، وزرارَي «مزامنة المنتجات»/«اسحب الأوردرات» مقفولين بسبب مكتوب)، `app/css/thirdparty.css` (بادئة `thp-`، توكِنز بس).
- **Etsy OAuth:** `app/thirdparty-callback.html` + `app/js/pages/thirdparty-callback.js` + `etsy_start`/`etsy_callback` في `settings-admin` (state + PKCE، 10 دقايق صلاحية، والتوكنات بتتكتب في الـVault).
- **مفاتيح الأربعة على السيرفر:** `supabase/functions/_shared/tp-auth.js` (Amazon LWA · Jumia token · noon JWT بالـRS256 · Etsy PKCE/refresh) + كارات وأربع اختبارات اتصال في `settings-link.js`.
- **الكتل:** 10 (أيقونة `store`)، 17 (أربع كارات في «الربط بالمنصات»: أمازون · نون · جوميا · Etsy — و`sa_json` كخانة سر، وزرار «اربط Etsy»)، 28 (صف القائمة و`PAGE_PERM.thirdparty`). و`npm run lock` اتعمل.

## القرارات
1. **`sold_on` مش عمود `store`** (خريطة الكود §9): `store` اسمه محجوز لسطر الأوردر في المنصة. القيمة `site` للأوردر اللي جاي من موقعنا، وأسماء المفاتيح للأربعة، و`null` لسه مااتعرفش.
2. **بادئة الكلاسات `thp-` مش `tp-`** (رد كلود C2): `.tp-edit` / `.tp-prev` / `.tp-cols` / `.tp-list` بتاعة محرر قوالب خدمة العملاء.
3. **الربط من الإعدادات، والصفحة بتقرا الحالة بس** (صفوت 14 نوفمبر — `0099`): «الطرف التالت» فيها كارت حالة وزرار «الربط من الإعدادات»، مش خانات مفاتيح.
4. **مفيش نداء على أي منصة من المتصفح:** المفاتيح في الـVault، والسحب/الدفع على السيرفر. `pushStatus` بيطابور في `tp_pushes` والمنصة هي اللي بترد.
5. **مفيش تخمين في الأسماء:** `toPlatformStatus` بترجع `null` لو المنصة مالهاش كلمة للحالة (نون لحد دلوقتي) — والزرار بيقول السبب بدل ما يبعت كلمة غلط.
6. **اسم المنتج لوحده = «محتاجة مراجعة»**، مش ربط تلقائي: `matchOf` بترجع `review` لأي مطابقة بالاسم، والربط التلقائي بالـSKU أو الباركود بس.
7. **السعر بيتقرب لفوق** (`platformPrice`) عشان نسبة المبتكر ماتنزلش تحت المطلوب ولو بقرش.
8. **`0324`/`0325`/`0326` قبل أي نشر** (كلود): `notify` و`ai-content` و`settings-admin` مينتشروش من `main` قبل ما الميجريشنز دي تتطبق على الحي. و`0329` نفسها تتنشر معاهم بالترتيب.

## الحاجات اللي لسه محتاجة قرار (أسئلة لكلود/صفوت)
1. **صف الصلاحيات:** `thirdparty.view`/`thirdparty.manage` = «الإدارة» + «العمليات والشحن» (اقتراح T1) — صفوت يقرر لو عايز دور تالت.
2. **نون FBPI لحساب مصر:** لسه مستنيين تأكيد نون؛ الاختبار بيعمل تسجيل دخول بس.
3. **جوميا:** شكل `/token` و`/shops` من خريطة الكود (صفحة توثيق vendorcenter رجعت فاضية) — «لسه هيتأكد» في `notes.md`.
4. **Etsy:** البائع في مصر محتاج Payoneer — يتقال في الكارت، مش مفروض.

## الاختبارات
`npm test` (2362: 2361 نجحوا، 1 متخطّى، 0 فشل) · `node --check` على كل ملف اتلمس · `tests/tools/orders-screen-cols.test.mjs` (كل عمود في `COLS.order`/`COLS.item` لازم يكون في `orders_screen` التلات قوايم — الاختبار اللي كان هيمسك غلطة `store`) · `tests/domain/thirdparty-rules.test.mjs` (الملفين متطابقين + القواعد) · `tests/adapter/thirdparty.test.mjs` (أسماء وسائط الـRPC والرفض) · `tests/domain/thirdparty-wiring.test.mjs` (الربط من `index.html` لحد خريطة السيستم) · `supabase/tests/rls_thirdparty.sql` (الرفض من السيرفر). `npm run names` و`deno check` محتاجين Deno — مش متاح في البيئة اللي اشتغلت فيها، ومكتوب في `test-run.txt`.

## T2 — سحب منتجات جوميا ومطابقتها (`0353`، 29 ديسمبر)

المراجعات والردود على Drive «كلود فايلز»: `answer-T2-v1.md` · `answer-T2-v2.md` (+ `T2-v2-proof.sql`) · `answer-T2-v3.md`.

1. **المطابقة:** SKU ← باركود = «مطابق»، والاسم لوحده «محتاجة مراجعة»، ومفيش = «مش لاقيينه». المرشحين سجلاتنا بس (`recordsOf`)، والتركيبة من صفوف `products` اللي `type = 'variation'` بأبوها `raw.parent_id`. والفهرس بمفاتيح القاعدة نفسها (`matchKey` / `matchName`).
2. **السحب** 100 صف في الصفحة و10 صفحات في الضغطة (أو 100 ثانية)، والـ cursor في `tp_pull_state` بيكمّل الضغطة الجاية. الدورة ليها بداية (`cycle_at`)، و«اتشال من المتجر» بيتحسب بيها مش بالضغطة.
3. **قرار الأدمن بيعيش بعد السحب:** `tp_pull_write` جملة واحدة بتكتب خانات المتجر دايمًا، وخانات الربط لو محدش قرر. السعر والهامش (`tp_price_set`) برّه السحب.
4. **الأفعال على صف متسحوب بمرجعه (`channel_ref`):** `tp_product_confirm` · `tp_product_link_ref` · `tp_product_unlink_ref`. و`tp_product_unlink` بتاع 0329 بقى للصفوف اليدوية بس.
5. **مفيش أي كتابة على جوميا:** قراية الكتالوج بس.

## T1b — «المتجر» على كارت الأوردر و⋮ (الكتلة 29، 29 ديسمبر، من غير migration)

البريف §2.3 (صفوت 28 ديسمبر). شغل كلود، بعد T2.

1. **`soldOn(o)` بتقرا `orders.sold_on`** من `IBThirdPartyRules.soldOnLabel`: خانة «المتجر» على الكارت وشريط الدرج. القيمة اللي ماوصلتش «—»، مش «الموقع» (C4).
2. **عنصرين في ⋮ لأوردر اتباع على منصة بس** (`tpItems` من `actionsOf`)، على الكارت وفي الدرج. أوردر الموقع زي ما هو.
3. **«افتح على المنصة»:** لينك حقيقي بيفتح تاب جديد. العنوان صف واحد من `tp_orders` بيتقري لما ⋮ تتفتح (`IBThirdParty.orderRef`)، مش الجدول كله زي `orderRefs` القديمة: القراية بتقف عند 1000 صف، فالأوردر اللي بعدهم كان هيبان من غير لينك. العنصر بيستنى في مكانه، فمفيش زرار بيتحرك تحت صباعك.
4. **من غير لينك = مقفول وبيقول «مفيش لينك للأوردر ده»**، مش مستخبي زي ما البريف كان كاتب: قاعدة صفوت 1 ديسمبر «الإجراء يظهر مقفول ومكتوب جنبه». والقراية اللي فشلت بتقول إنها ماتقرتش.
5. **«غيّر الحالة على المنصة» مقفول لحد T4**، وسببه «لسه بتتغيّر من لوحة أمازون نفسها» (باسم المنصة). اللي بيفتحه `STATUS_SENT` في ملف القواعد: مفتاح المنصة بيدخل القايمة مع دالة الإرسال بتاعتها.
6. **مفيش أي تعديل تاني** في الكارت ولا الدرج.
