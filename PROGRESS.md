# PROGRESS — from 8e99d2e7 to FINAL-try1

Resume here after an interrupted session. Each item is a commit; a commit's message carries the numbers of that version.

## أ. سطور السلة (9 نقاط) — خلصت كلها
- [x] 1. صف لكل نسخة مربوط بـ`variant_key` — 425416de (0911 + `design_cart_rows`).
- [x] 2. كل ضغطة تحدّث `doc` لكل صف — نفس الـRPC.
- [x] 3. النسخة الممسوحة تخرج من السلة — نفس الـRPC (`delete … where variant_group = g`).
- [x] 4. صف النسخة الأولى فيه نسخته بس — اتأكد في نفس الاختبار: كل صف مستنده فيه نسخة واحدة وهي نسخته.
- [x] 5. الصور لكل صف — `groupIds` + `photosOf`/`assetsOf` على الجروب، و`usedByOthers` بيمنع مسح صورة صف تاني (اختبار «a photo another line still uses»).
- [x] 6. «عدّل التصميم» — لينك لكل صف (`edit`، شهر، يتفتح أكتر من مرة)، و`open_link` بيرجّع التصميم بتوكن جديد، والصفحة بتقرا `?edit=` وتفتح نسخته (`design/js/main.js`).
- [x] 7. متغير وسعر لكل سطر — السعر على السيرفر + توقيع `lineSign`، والمتغير من اختيارات السطر في PHP.
- [x] 8. RPC واحدة بقفل — `for update` على صف التصميم.
- [x] 9. PHP: السطر اللي ماتضافش يتقال أنهي وليه (`$skipped` + الرسالة).

## ب. التصميم (4 نقاط)
> نقطة 4: `seed-sql.mjs` بقى بيقرا `*.page.json`، و`card_mm` للعبة الذاكرة بس — خلصت.
- [x] 1. قوالب الكانفاس بمقاس كل اتجاه — `build-page-seed.mjs` بيعمل نسخة لكل وش مختلف المقاس (كانفاس 3 اتجاهات 21 قالب، هودي ضهره 7)، والـseed 197 قالب. الاختبار: «the canvas is drawn per direction at its own size, and the hood's back at the back's» + **شافها بعينه** في `test-results/shots/canvas-{p,l,q}-{1440,390}.png`.
- [ ] 2. نسبة ورقة cal و desk في المعاينة (الأصغر من العرض المتاح و(الارتفاع × النسبة)).
- [x] 3. مفيش «عاين» ولا سلة قبل البوابة والأسئلة — السيرفر بيرفض `confirm`/`to_cart`، والصفحة بتمنع «عاين» وبترجّع العميل للبوابة/الأسئلة من زرار السلة. **design-page 71/71**. (تصحيح: التشخيص الأول «أحمر قبل شغلي» كان غلط — `git stash push` على ملف متسجّل ما stashش حاجة. السبب الحقيقي كان `drawPreview()` بتنادي `drawAll()` جوه نفسها.)
- [x] 4. `seed-sql.mjs` على `*.page.json`، و`card_mm` للذاكرة بس.

## تشغيل الـe2e (كل جولة)
```
(setsid nohup npm run serve > /tmp/serve.log 2>&1 < /dev/null &)   # 4173 — أي restart للصندوق بيمسحه
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4173/    # لازم 200
npx playwright test -c tests/playwright.config.mjs tests/e2e/design-page.spec.mjs --workers=3   # ~3.7 دقيقة، 71 اختبار
```
الـbash cap 120 ثانية: شغّله في الخلفية واقرا اللوج.

## ج. P5
- [x] جملة التأكيد بتثبّت نسخة، وأي تعديل بعدها يلغيها — `71892dcc` («the sentence fixes a version, and an edit after it cancels it»).
- [ ] التنبيهات الخمسة بدرجاتهم و«صلّحها»، لكل واحد اختبار وعكسه.
  - **الوضع:** `NOTE_KINDS = ['weak','empty','untouched','cut','unreadable']` في `supabase/functions/_shared/design-doc.js` وبتتحفظ مع التأكيد، بس **مفيش تنبيه بيتولد في الصفحة** (مفيش ذكر ليهم في `design/js/`). الشغل كله لسه: كشف الحالة + نص + «صلّحها» + درجة + اختبار وعكسه.
- [ ] صورة التصميم في السلة والأوردر والإيميل لكل سطر بنسخته.
- [ ] المج 3D وبديله 2D، وحفر الكوبايات على صورة المنتج.
- [ ] معاينة الذكاء الاصطناعي مقفولة (403 off) من غير أي نداء.
- [ ] زيادة المكان التاني: كود الموقع بياخدها من السيرفر.

## د. P6 → P9
- [ ] P6: صفحة «اعمل تصميمك» في السيستم، teach-map وui-rhythm، والصلاحية من السيرفر.
- [ ] P7: المراجعة وملفات الطباعة (PDF/PNG/SVG/ورقة مواصفات)، المقاس بالبكسل، وعينة من كل نوع.
- [ ] P8: بوابة المبتكر وDokan، والرسايل fakes.
- [ ] P9: الرحلة كاملة، والمراجعة الأمنية سطر سطر.

## التسليم
- [ ] FINAL-try1: bundle (من 368377e7) + REPORT.md + QUESTIONS.md + logs/ + shots/ + samples/ + DONE.txt آخر ملف.
