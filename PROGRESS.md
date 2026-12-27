# PROGRESS — from 8e99d2e7 to FINAL-try1

Resume here after an interrupted session. Each item is a commit; a commit's message carries the numbers of that version.

## أ. سطور السلة (9 نقاط) — عليه الدور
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
- [ ] 1. قوالب الكانفاس بمقاس كل اتجاه (p/l/q) زي `make(a)`، ومراجعة أي منتج أوجهه مختلفة (ضهر الهودي).
- [x] 2. نسبة ورقة cal و desk في المعاينة — `--pv-ar` من الورقة + `width:min(100%, calc(var(--pv-h) * var(--pv-ar)))` و`height:auto`؛ اختبار «the month products' preview keeps the paper's own proportion at 1440 and at 390» (فشل على الـCSS القديم، نجح على الجديد).
- [x] 3. مفيش «عاين» ولا سلة قبل البوابة والأسئلة — السيرفر جاهز (`confirm` و`to_cart` بيرفضوا)، والصفحة اتعدلت (`unanswered()` + `gateShut()` على «عاين» وعلى شاشة المعاينة). **design-page e2e: 69/69 نجحوا** على التغيير ده بعد إصلاحه. أول تشخيص كان غلط: قلت «أحمر قبل شغلي» لأن `git stash push` على ملف متسجّل ما stashش حاجة، فالاختبار اشتغل بتغييري فعلًا. السبب الحقيقي: `drawPreview()` كانت بتنادي `drawAll()` جوه نفسها (البوابة مقفولة → إعادة رسم → تكرار) فالصفحة كانت بتفضل فاضية. اتصلح: الحارس اتنقل على زرار «أضف للسلة» (`go.onclick`)، والـ`gateNeed`/`shutGate` اترفعوا فوق شريط الأدوات عشان «عاين» يسألهم قبل ما القسم يوصل.

## تشغيل الـe2e (كل جولة)
```
cd /workspace/repo2
(setsid nohup npm run serve > /tmp/serve.log 2>&1 < /dev/null &)   # سيرفر على 4173 — أي restart للصندوق بيمسحه
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4173/    # لازم 200 قبل ما playwright يبدأ
npx playwright test -c tests/playwright.config.mjs tests/e2e/design-page.spec.mjs --workers=3   # ~3.6 دقيقة، 70 اختبار
```
من غير السيرفر: `Error: Timed out waiting 60000ms from config.webServer`. الـbash cap 120 ثانية، فشغّله في الخلفية (`setsid nohup … > /tmp/e2e.log`) واقرا اللوج.

## ب. التصميم — نقطة 1 (لسه، والتحليل جاهز)
- **الداتا جاهزة:** منتج `canvas` عنده 3 مساحات بمقاسات مختلفة (`p` 300×400، `l` 434.78×313.04، `q` 373.91×373.91)، كل واحدة عليها `opt: 'dir'` و`opt_value`، والصفحة بتفتح مساحة الاتجاه المختار بس (`design/js/editor.js:1193`).
- **الناقص:** القوالب اتولدت مرة واحدة بمقاس 300×400 (`canvas-cv-full` … كلهم `w: 300, h: 400`)، والرسم بـ`preserveAspectRatio="xMidYMid meet"` (`design/js/render.js` → `artEl`) فبيطلع صغير في النص على مساحة العرضي، بدل ما ياخد نصف اللوحة العرضي والباقي أبيض — وده اللي في المراجعة.
- **الحل المقترح:** `build-page-seed.mjs` يولّد نسخة من كل قالب كانفاس لكل اتجاه بمقاس مساحته (زي `make(a)`: `page/range.js:43` `G.full('cv-full')` بيتنادى بالمقاس)، ويتربط بمساحته بـ`first_template`.
- **يتشيك كمان:** ضهر الهودي (`hood`) — أوجه مختلفة بنفس المشكلة.
