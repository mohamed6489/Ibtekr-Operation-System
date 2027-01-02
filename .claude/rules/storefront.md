---
paths:
  - "supabase/functions/store-forms/**"
  - "supabase/migrations/0474_shop_google.sql"
  - "storefront/server/maps.js"
  - "storefront/server/seen.js"
  - "storefront/lib/ld.js"
  - "app/js/pages/store-google.js"
  - "app/js/pages/store-moves.js"
  - "tools/storefront/**"
  - "tests/tools/storefront*.mjs"
  - "tests/fixtures/*-2026-12.*"
  - "tests/fixtures/urls-2026-12-out.txt"
  - "tests/fixtures/ledger/**"
  - "supabase/functions/_shared/route.js"
  - "supabase/functions/_shared/search-words.js"
  - "supabase/functions/_shared/shipping.js"
  - "supabase/migrations/038*.sql"
  - "supabase/tests/sf_*.sql"
  - "supabase/functions/woo-sync/mirror_test.ts"
  - "storefront/**"
  - "tests/storefront/**"
  - "tests/e2e/storefront*.mjs"
---

# الموقع الجديد — ibtekr.club جوه السيستم

**اقرا معاه لو شغلك وصل له:** أي كتابة أو سحب من الموقع القديم في `site-writes.md` · المنتجات والبحث في `products.md` · رصيد المبتكر في `accounts.md`.

- **الخطة والبريف:** `docs/superpowers/plans/2026-12-28-storefront-0.md` (الجرد، وقواعد العناوين في القسم 1) و`docs/superpowers/plans/2026-12-28-storefront-brief.md` (الحزم والمعمار). الحزم IDs ثابتة SF-001 … SF-043 (الخطة §7، والترتيب في العقد §12)، وحالتها في `status.md` على Drive.
- **القواعد والعقد** (صفوت 29 ديسمبر): `docs/superpowers/plans/2026-12-29-storefront-rules.md` (شكل الكود O/F، والأمان G، والاختبار Q) و`docs/superpowers/plans/2026-12-29-storefront-contract.md` (كل اسم: باب · دالة · جدول · شكل رد · حد · كاش). **أي كود للموقع يعدّي `node tools/storefront/check.mjs --base <الكوميت>` بصفر**؛ والقديم متعدّد في `tools/storefront/check/known.json` والعدد مايزيدش (`tests/tools/storefront-check.test.mjs`). نضّفت ملف قديم؟ `node --expose-internals tools/storefront/check/run.mjs --write-known`. **أي اسم جديد (فعل `/api` · جدول `shop_*` · دالة `sf_*` · كلمة غلط) يتكتب في العقد الأول.**
- **الدمج بالأجزاء** (ق11 — صفوت 29 ديسمبر): خمس أجزاء (الخطة §7)، وكل جزء بيتدمج على `main` مرة واحدة لما كل حزمه تعدّي واختباراته تخضر. الدمج مش نشر: أي migration على الحي أو نشر دالة أو الموقع بموافقة لوحدها.
- **الموقع القديم شغّال زي ما هو** لحد ما بديله يتبني ويتجرّب: مفيش حاجة بتتشال ولا بتقف قبل كده، ومفيش كتابة عليه من شغل الموقع الجديد.
- **كل حزمة بتتحاكم على ملفات الجرد وبأدواتها** (`tools/storefront/` — بتقرا الموقع بس، ما عدا `guest.mjs`: سلة زائر وأوردر تجربة على نسخة التجربة بس وبموافقة كل مرة، وبترفض الموقع الحي):
  - **اللينكات** `tests/fixtures/urls-2026-12.txt`: 7,178 لينك، مش الـ sitemap بس (ومعاه صفحات اللون والبراند والخامة والستايل اللي جوجل بياخدها). كل واحد يفتح بنفس الرد واللغة والـ canonical والاسم — `links.mjs check --base <العنوان>`. الـ 301 المسموح بس في `redirects-2026-12.txt` وقواعد العناوين، واللي مابيتنقلش مكتوب بسببه في `urls-2026-12-out.txt`.
  - **الشكل** `docs/storefront/old-site/`: 42 شاشة (السلة والدفع والشكر من نسخة التجربة)؛ `shots.mjs --base` بيطلّع نفس الشاشة بنفس الاسم. **والسرعة** `tests/fixtures/perf-2026-12.json` (`perf.mjs`).
  - **البحث** `tests/fixtures/search-2026-12.json`: 100 كلمة في 20 مجموعة بمعنى واحد (`search.mjs`). أي كلمة في المجموعة تلاقي كل المنتجات اللي اسمها فيه كلمة منها (`named`)، وأول صفحة من غير حاجة مالهاش علاقة. رقم البحث القديم مش مقياس: بيرجّع كلام شبه الكلمة في الحروف. والتاجات بتتنقل كلام بحث مش صفحات.
  - **الشحن** `tests/fixtures/shipping-2026-12.json`: 120 سعر من كود ووكومرس نفسه، مرة واحدة للسلة كلها مهما كان عدد المبتكرين. `heavy` و`furniture` في الملف أسامي مختصرة: السلة والمنطقة بيتكتبوا بالـ slug اللي على المنتج نفسه (`shipping_class` — واحد في اللغتين ورقمه مختلف). اسم مش مطابق = بيتشحن بسعر العادي من غير غلط يبان.
  - **الكوبونات** `tests/fixtures/coupons-2026-12.json` (`tools/storefront/coupons/`): 429 سلة من كود ووكومرس نفسه، الخصم على كل سطر وسبب كل رفض. **أكواد الكوبونات الحقيقية عمرها ما تتكتب في الريبو.** و**خانات التخصيص** `fields-2026-12.json` (32 سجادة سعرها بالمتر · الاسم · الصور) و**مقاسات صور الأقسام والبراندات** `pictures-2026-12.json` (`pictures.mjs`).
  - **الفلوس** `tests/fixtures/ledger/dokan.json`: 83 حالة من كود Dokan نفسه. الدفتر يطلّع نفس الرقم في 77، وفي الستة اللي عليهم `ours` (أوردر «استرجاع» أو «ملغي») المبتكر مالوش حاجة: Dokan بيسيبله نصيبه لما الحالة هي اللي اتغيّرت.
  - **الأوصاف** `tests/fixtures/descriptions-2026-12.json`: عيّنة من كل شكل الأوصاف بتيجي بيه، بكلام متبدّل.
  - **القوايم والـ `<head>`** `tests/fixtures/shell-2026-12.json` (`shell.mjs`): قوايم اللغتين وكل لينك بعنوانه في الموقع الجديد (`was` = اللي اتصلّح من القديم)، و`<head>` صفحة من كل نوع. أي قايمة أو صفحة جديدة لينكاتها عناوين الملف، مش العناوين القديمة.
  - **عناوين جوجل** `tests/fixtures/titles-2026-12.txt` (`titles.mjs`): عنوان ووصف 1,039 صفحة مش منتج، وعدد المنتجات في كل قايمة. الـ 282 المكتوبين بالإيد مش عندنا في أي جدول. قايمة فاضية = 200 و`noindex` وبرّه المنيو.
  - **الصفحة ونظيرها** `tests/fixtures/twins-2026-12.txt` (`twins.mjs`): 108 صفحة ومقال وموضوع باللغتين، لزرار اللغة والـ hreflang. المنتج والقسم والبراند واللون نظيرهم في المرآة.
  - **الهوم** `tests/fixtures/home-2026-12.json` (`home.mjs`): العشر بلوكات باللغتين بكلامهم ولينكاتهم وصورهم زي ما الموقع الجديد هيعرضهم، والغلط اللي اتصلّح مكتوب قديمه في `was`. الصورة `{ src, set }`: مقاسها هي الأول وبعده المقاسات اللي ووردبريس حافظها جنبها («1800x770 400x171»)، وتابات «الأكثر مبيعاً» من أقسام «Best Seller» الحقيقية.
- **القواعد الجاهزة** (الجزء الأول — كود إنستينكت، ومفيش حاجة شغّالة بتناديها لسه): `storefront/lib/route.js` (`IBRoute` — أي عنوان بيفتح إيه) · `storefront/lib/shipping.js` (`IBShipPrice` — `quoteOf`) · `storefront/lib/search-words.js` (`IBSearchWords` — `indexOf` مرة و`find` مع كل بحث)، وكل واحد نسخته في `supabase/functions/_shared/` بنفس البايتات · و`_shared/maker-ledger.js` (`IBMakerLedger` — `lineShare` · `orderShares` · `availableOf`). رقم أو كلمة مكتوبين غلط في الدفتر = `throw`، مش صفر.
- **المرآة** (SF-005 — `0450`، لسه ماتطبّقتش على الحي): `sf_products` (صف لكل منتج برقمه، كل لغة منتج) · `sf_variations` · `sf_terms` (مفتاحها التصنيف والرقم **واللغة**: البراند رقمه واحد في اللغتين). بتتكتب مع المنتج نفسه من `writeProducts` ومن الـ webhook، وعمرها ما توقّفهم؛ والناقص بيكمّل مع سحبة المنتجات (`mirrorBackfill` 300 في المرة) والتركيبات والكلمات مرة في اليوم، وكله جوه ميزانية واحدة 60 ثانية (`SF_BUDGET_MS`). مفيش قراية ليها من العميل: السيرفر بس. الأسامي متخزنة بحروفها (`lettersOf`): ووكومرس بيبعت «WOOD &amp; ROPE». **أي حقل جديد في المرآة يتكتب في `mirrorRowsOf` وفي عمود الـ migration وفي `COLUMNS` بتاعة `_test/fakes.ts`، والتركيبات بتتقرا للمنتج اللي نوعه `variable` بس** (منتج بقى بسيط بتفضل تركيباته القديمة مكانها). **والتركيبات بتتسأل بلغة المنتج نفسه** (`mirrorVariationsOfProduct` بـ `products.lang`): ووكومرس من غير `lang` بيرجّع قايمة فاضية للمنتج العربي، و`lang=all` بيرجّع اسم اللون باللغة الأساسية. ومنتج كاتب أرقام تركيباته والقايمة رجعت فاضية = خطأ بيتعاد، مش «مالوش تركيبات».
- **دوال القراية** (SF-006 — `0451` و`0453`، لسه ماتطبّقوش): ست دوال `security definer` بمفتاح `anon` بس: `sf_links` · `sf_site` · `sf_page` · `sf_list` · `sf_product` · `sf_words`، كلها `stable` و`set search_path` و`jit = off`، ومفيش جدول `sf_*` بيتقري من برّه. **`sf_list` بيقرا المنتجات مرة واحدة** في `cand` materialized، وكل حاجة بعدها (الفلاتر والأرقام والسعر والترتيب والكروت) من نفس القراية: قايمة 6,000 منتج ≈ 230–510 مللي. و`0453` بتكتبه `tools/storefront/site-words.mjs` من ملفات الجرد الخمسة — ماتكتبهاش بالإيد، وشغّله بعد أي تغيير فيهم.
- **باب الكتابة** (SF-017): `storefront/server/api.js` (الفحوص الستة وبناء الرد من الصفر) · `storefront/server/session.js` (الكوكي) · `storefront/server/quote.js` (محاكي `/api/quote` للاختبارات) · `storefront/lib/store-sign.js` ونسخته `supabase/functions/_shared/store-sign.js` بنفس البايتات · و`supabase/functions/_shared/store-door.js` · `store-shape.js` · `store-limits.js` · `store-facts.js` · `design-turnstile.js` · و`supabase/functions/store-checkout/` (`index.ts` · `handle.js` · `acts/quote.js`). التوقيع على الفعل والجلسة والعنوان والجسم، والوقت ±دقيقتين، والرد مبني من الصفر.
- **الخانات والصور** (SF-020 — `0462`، لسه ماتطبّقتش): `storefront/lib/fields.js` ونسخته `supabase/functions/_shared/fields.js` بنفس البايتات (`IBFields`: `lengthOf` بالحرف اللي العين بتشوفه، و`whyOf` بسبب كل رفض بكلمته) · `storefront/ui/product/fields.js` (الخمس أنواع في `data-sf-slot="fields"`) · `storefront/words/fields.js` · `storefront/src/js/fields-live.js` (العدّ والسعر) · `storefront/src/js/photos.js` (القراية والتصغير والرفع) · `supabase/functions/store-upload/` (`index.ts` · `handle.js` · `acts/photo-*.js`) · `supabase/functions/store-photos/` (`order_photos`: توكن البوابة للمبتكر، وJWT مع `orders.view` للفريق، ولينك ساعة `download` لكل صورة) · `supabase/migrations/0462_shop_uploads.sql` (`shop_uploads` والـ bucket الخاص، و`shop_facts` بقت فوق `shop_facts_base`) · `supabase/tests/shop_uploads.sql`. اللينك الموقّع بيدخل الرفع على طول، و`photo_done` بيسأل السيرفر يقرا أول الملف بنفسه.
- **الصور** (SF-026 — `0481`، لسه ماتطبّقتش): `storefront/lib/media-path.js` ونسخته `supabase/functions/_shared/media-path.js` بنفس البايتات (`IBMediaPath`: تلات أشكال مسموحة بس · `withSize` · `mimeOf` من أول بايت مش من الاسم · توقيع `ibtekr-media.v1` على المسار والحجم والنوع والوقت) · `storefront/server/media.js` (تقديم `/wp-content/uploads/…` و`/media/…` من `PICTURES` سنة و`immutable`، والأصل `-full` 404 للزائر، و`PUT /media-up/…` — استثناء G4 الوحيد) · `supabase/functions/store-catalog/` (`picture_start` · `picture_done` · `social_keep`) · `app/js/adapter/media.js` · `app/js/pages/store-picture.js` · `tools/storefront/media-move.mjs` · `wrangler.toml` (`PICTURES` و`OLD_SITE`).
- **الهيكل** (SF-008 — كود إنستينكت، لسه مااتنشرش): `storefront/worker.js` بيرد على كل صفحة كاملة من السيرفر، واللي حوالين الصفحة في `storefront/ui/`. البيانات من تلات أسامي بس (`sf_links` · `sf_site` · `sf_page`) ومحفوظة دقيقة، و`tools/storefront/serve.mjs` بيشغّله محليًا على ملفات الجرد.
  - **الألوان والخطوط والملفات:** المصدر في `storefront/src/`، واللي بيتقدّم في `storefront/public/_sf/` بأسامي فيها بصمة المحتوى. الألوان من `:root` في `app/css/app.css`. **أي تعديل في واحد منهم بعده `node tools/storefront/assets.mjs`** (`tests/storefront/assets.test.mjs` بيمسك اللي اتنسى). وأي حرف جديد مش في خط الموقع يتضاف لملف الخط، مش يتساب لخط الجهاز.
  - **أي لينك جاي من البيانات بـ `href()`** (`ui/escape.js`: عنوان من الموقع أو http أو tel أو mailto، وغير كده `#`)، وأي كلام بـ `esc()`. والصفحة بتشغّل ملفات الموقع بس (`POLICY` — مفيش `style=` ولا `onclick` ولا سكريبت مكتوب جوه الصفحة).
  - **نوع صفحة جديد** (`BUILT` في `worker.js`) بيتقري بعنوانه الأصلي مش باللي اتكتب: `/my-account/orders/` بيقرا `/my-account/` مرة واحدة.
  - **على الموبايل:** القايمة اللي بتتمرّر مابتبقاش flex column (بتضغط اللي جواها فوق بعضه)، والهيدر `sticky` فمفيش رقم مكتوب لارتفاعه، ومفيش `scroll-padding` على `html` (بيحرّك الصفحة ورا القايمة المفتوحة). `tests/e2e/storefront-shell.spec.mjs` بيمسك أي حاجتين فوق بعض، وأي سهم بالعكس، على 390 و820 و1440 باللغتين: أي شاشة جديدة تاخد نفس الفحصين (`over` و`arrows`).
  - **الكاش على Cloudflare:** ملفات `_sf` هيدرها من `storefront/public/_headers` (بتتقدّم من غير ما الـ Worker يتسأل)، ومفيش حاجة بتتحفظ قدام الـ Worker من غير `[cache] enabled = true` في `wrangler.toml`. الصفحة عليها هيدرين (`cache-control` للمتصفح و`cloudflare-cdn-cache-control` للحافة) و**عمرها ما تاخد `s-maxage`**: بيمنع تقديم الصفحة القديمة وهي بتتجدد وطول ما الداتا واقعة.
- **قواعد Dokan:** العمولة بالقسم مابتتورّثش من القسم الأب (رقم قسم المنتج نفسه وإلا «كل الأقسام»)، والتقريب لجنيه صحيح على كل سطر والمبتكر بياخد الباقي، ومدة الانتظار من يوم الأوردر. والموافقة على سحب بتحسب الرصيد تاني ساعتها، ومرة واحدة، وطلب مستني واحد لكل مبتكر (`tools/storefront/dokan/README.md` بند 5).
- **الريبو عام:** أي ملف عن الموقع القديم من غير قايمة إصدارات البلجنز (في Drive «Claude Brief») ولا نسبة مبتكر ولا رقم أوردر ولا تليفون. `tests/tools/storefront-old-site.test.mjs` بيمسك التليفون والإيميل والمفتاح: أي ملف جرد جديد يدخل القايمة اللي بيفحصها.
- **أرقام الـ migrations** `0450`–`0399` و`0411`–`0486` (`docs/superpowers/migration-numbers.md`)، ورقم كل حزمة في العقد §12.
