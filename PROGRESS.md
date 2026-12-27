# PROGRESS — from 8e99d2e7 to FINAL-try1

Resume here after an interrupted session. Each item is a commit; a commit's message carries the numbers of that version.
Branch `instinct/p3try1`, from `8e99d2e7`, no amend and no rebase.

## أ. سطور السلة (9 نقاط) — خلصت كلها
- [x] 1. صف لكل نسخة مربوط بـ`variant_key` — `425416de` (0911 + `design_cart_rows`).
- [x] 2. كل ضغطة تحدّث `doc` لكل صف — نفس الـRPC.
- [x] 3. النسخة الممسوحة تخرج من السلة — نفس الـRPC (`delete … where variant_group = g`).
- [x] 4. صف النسخة الأولى فيه نسخته بس — `3ea239d2` (اختبار الثلاث نسخ بيتأكد إن كل صف فيه نسخة واحدة).
- [x] 5. الصور لكل صف — `3ea239d2`: `groupIds` + `photosOf`/`assetsOf` على الجروب، و`usedByOthers` بيمنع مسح صورة صف تاني.
- [x] 6. «عدّل التصميم» — `c247853c`: لينك `edit` لكل صف، `open_link` بيرجّع التصميم بتوكن جديد، والصفحة بتقرا `?edit=`.
- [x] 7. متغير وسعر لكل سطر — `425416de`: السعر على السيرفر + توقيع `lineSign`، والمتغير من اختيارات السطر في PHP.
- [x] 8. RPC واحدة بقفل — `for update` على صف التصميم.
- [x] 9. PHP: السطر اللي ماتضافش يتقال أنهي وليه (`$skipped` + الرسالة).

## ب. التصميم (4 نقاط) — خلصت كلها
- [x] 1. قوالب الكانفاس بمقاس كل اتجاه — `48621ee7`: نسخة لكل وش مختلف المقاس (كانفاس 21 قالب، هودي ضهره 7)، والـseed 197 قالب. الاختبار «the canvas is drawn per direction at its own size, and the hood's back at the back's» + **شافها بعينه**: `test-results/shots/canvas-{p,l,q}-{1440,390}.png` (`a6d4e876`).
- [x] 2. نسبة cal و desk في المعاينة — `15a09794`: `--pv-ar` + `width:min(100%, calc(var(--pv-h) * var(--pv-ar)))` و`height:auto`؛ الاختبار فشل على الـCSS القديم ونجح على الجديد.
- [x] 3. مفيش «عاين» ولا سلة قبل البوابة والأسئلة — `2777eee2`: السيرفر بيرفض `confirm`/`to_cart`، والصفحة بتمنع «عاين» وبترجّع العميل للبوابة/الأسئلة من زرار السلة. **design-page 71/71**.
  - تصحيح مكتوب للأمانة: التشخيص الأول «أحمر قبل شغلي» كان غلط (`git stash push` على ملف متسجّل ما stashش حاجة). السبب الحقيقي: `drawPreview()` كانت بتنادي `drawAll()` جوه نفسها → الصفحة تفضل فاضية.
- [x] 4. `seed-sql.mjs` على `*.page.json` — `deeb8004`، و`card_mm` للعبة الذاكرة بس (نفس الـcommit).

## ج. P5
- [x] جملة التأكيد بتثبّت نسخة، وأي تعديل بعدها يلغيها — `71892dcc` («the sentence fixes a version, and an edit after it cancels it»).
- [x] التنبيهات الخمسة (weak, empty, untouched, cut, unreadable) — `b64de793` (الموديول + 12 اختبار: كل واحد بيقوم لما صح وبيقف لما مش صح) و`9b7f280b` (في شاشة المعاينة + «صلّحها» بتعمل اللي بتقوله).
  - **مااتجرّبش:** إن التنبيه يختفي بعد ما العميل يكتب كلمة — الاختبار اللي حاول ماشافش الكلمة توصل للورقة في الوقت، فاتساب للجولة الجاية بدل ما يتظبط بزيادة وقت.
- [ ] صورة التصميم في السلة والأوردر والإيميل لكل سطر بنسخته.
- [ ] المج 3D وبديله 2D، وحفر الكوبايات على صورة المنتج.
- [ ] معاينة الذكاء الاصطناعي مقفولة (403 off) من غير أي نداء.
- [ ] زيادة المكان التاني: كود الموقع بياخدها من السيرفر.

## د. P6 → P9
- [ ] P6: صفحة «اعمل تصميمك» في السيستم، teach-map وui-rhythm، والصلاحية من السيرفر.
- [ ] P7: المراجعة وملفات الطباعة (PDF/PNG/SVG/ورقة مواصفات)، المقاس بالبكسل، وعينة من كل نوع.
- [ ] P8: بوابة المبتكر وDokan، والرسايل fakes.
- [ ] P9: الرحلة كاملة، والمراجعة الأمنية سطر سطر.

## تشغيل الـe2e (كل جولة)
```
(setsid nohup npm run serve > /tmp/serve.log 2>&1 < /dev/null &)   # 4173 — أي restart للصندوق بيمسحه
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4173/    # لازم 200
npx playwright test -c tests/playwright.config.mjs tests/e2e/design-page.spec.mjs --workers=3   # ~3.7 دقيقة، 72 اختبار
```
الـbash cap 120 ثانية: شغّله في الخلفية واقرا اللوج.

## التسليم
- [ ] FINAL-try1: bundle (من 368377e7) + REPORT.md + QUESTIONS.md + logs/ + shots/ + samples/ + DONE.txt آخر ملف.
