# P9 · مراجعة الحماية سطر بسطر — PLAN القسم 14

كل سطر من الجدول، ومعاه **الاختبار اللي بيثبته** أو «مااتجرّبش» وسببه. الاختبارات اللي هنا اتشغّلت في اللفة الأخيرة: `npm test` 2260 ·
2258 · 0 فشل · 2 skip · `deno test` 942/942 · وe2e البوابة والتصميم. أي سطر اختباره «نص الـSQL» مكتوب صريح إنه مااتجرّبش على قاعدة
(Supabase حقيقية مش موجودة على الجهاز).

| # | المطلوب (نص الخطة) | الاختبار اللي بيثبته | الحالة |
|---|---|---|---|
| 1 | عميل تاني مايفتحش التصميم — توكن عشوائي وبصمته بس عندنا، ورقم التصميم لوحده مايفتحش | `supabase/functions/design/index_test.ts` · «it opens with its id and its token together, never with one of them» (سبع حالات: التوكن بتاع تصميم تاني، توكن مخترع، id لوحده، توكن لوحده، null، و`id` فيه `or 1=1`) | ✅ |
| 2 | مبتكر تاني مايفتحش التصميم — قراية بمبتكر السطر على السيرفر، وبعد الموافقة والعربون بس | `tests/functions/portal.test.mjs` · «makerDesigns: his own line's designs only, and the row carries no customer field at all» + `tests/functions/portal.test.mjs` · «designReady: approved, and the deposit in» + e2e `tests/e2e/portal-design.spec.mjs` (سطر تصميم متوافق عليه يظهر، وتصميم في المراجعة مفيش له صف) | ✅ |
| 3 | لينك التعديل — تصميم واحد، بمدة، ولينك واحد شغّال في المرة، والجديد بيقفل القديم | `tests/tools/design-approve-link.test.mjs` (نوع تالت `approve`، والبصمة بس، والرفض لما الطبعة مش موجودة) + `design/index_test.ts` · «to the cart and back — the number works once, for ten minutes» (اللينك بيموت بعد 10 دقايق، والاستعمال التاني 404) | ✅ |
| 4 | البوب أب — الصفحة بتفتح جوه مواقعنا بس (`frame-ancestors`) وبترد على رسايلهم هما بس | `tests/tools/design-popup.test.mjs` · «the pages that may frame it: Ibtekr's own addresses, https, and nothing else» + «the popup: the page's own origin in both directions, never a wildcard» | ✅ |
| 5 | Turnstile وحد الطلبات — البداية وحد ضيق على التصميم وحد أوسع على بصمة الشبكة، والعنوان مابيتخزنش | `tests/functions/design-turnstile.test.mjs` (التحقق، والتجديد، والفشل المقفول) + `design/index_test.ts` · «a limit that cannot be read answers 503 — it is not «allowed»» + «a locked design keeps its photos, and each photo call has its own limit» | ✅ |
| 6 | نوع الملف وحجمه وعدد الصور — من بايتات الملف مش من اسمه، SVG مرفوض، HEIC بيتحوّل عند العميل | `tests/functions/design-image.test.mjs` · «each picture is read from its own header» · «an SVG is refused however it is named» · «a picture too big to be real is refused» + `tests/functions/design-doc.test.mjs` (سقف عدد الصور `MAX_PHOTOS`) | ✅ |
| 7 | الخطوط — الفريق بس بيضيفها، والسيرفر بيتأكد من بايتاتها، وخط جوجل بينزل نسخة ثابتة مرة واحدة | `tests/design/font-paths.test.mjs` + `tests/design/wordpaths.test.mjs` + `tests/functions/design-page.test.mjs` · «every file the page asks for is there, and the fonts come with their licence» | ⚠️ جزئي: مفيش اختبار بيرفع خط ويقيس «خط ولا لأ» من بايته — الحماية دي مالهاش اختبار |
| 8 | ملفات SVG — بتتعمل عندنا وبتنزل كملف ومابتتفتحش جوه السيستم | `tests/design/printfiles.test.mjs` (SVG للحفر بمسارات، مفيش `<text>` ولا `<image>`) + `tests/tools/design-render.test.mjs` · «a drawing handed in cannot act: scripts, handlers and foreign objects are gone» | ✅ |
| 9 | CORS — دومينات إبتكر بس | `design/index_test.ts` · «only our own pages from a browser, and never a wildcard» + `tests/functions/design-page.test.mjs` · «one door out: the function's address, and the same host in the page's policy» | ✅ |
| 10 | السعر — مفيش سعر بييجي من صفحة التصميم للسلة | `design/index_test.ts` · «to the cart and back» (السعر من السيرفر + `priceSig`، والـ`cart_take` بيرفض توكن مش موقّع) + `tests/tools/design-approve.test.mjs` (المقاس بالبكسل من صف المنتج) | ✅ |
| 11 | المسح — اللي مااتطلبش بيتمسح بصوره، واللي في سلة عايشة بيتجدد، واللي بقى أوردر عمره ما يدخل في المسح | `tests/tools/design-files-cleanup.test.mjs` (0917: الصور 30 يوم، ملف الطباعة لتصميم مش موجود، والمسودة 90 يوم بعد إعادة الفحص) + `tests/tools/design-portal-guard.test.mjs` (0916: تصميم بقى أوردر مايتمسحش) | ⚠️ **نص الـSQL — مااتجرّبش على قاعدة** |
| 12 | المكتبات — نسخ ثابتة جوه المشروع، مش من CDN | `tests/tools/design-no-third-party.test.mjs` (جديد): الصفحة مابتطلبش غير ملفاتها، ومفيش CDN، ومفيش bundle مكتبة في `design/js`. **ملاحظة:** الصفحة اتبنت من غير Fabric.js ولا Three.js خالص — الرسم كود المشروع نفسه (`render.js` · `raster.js` · `pdf.js`)، فالخطر اللي السطر ده اتكتب عشانه مش موجود أصلًا | ✅ |
| 13 | قبل كل دمج: الاختبارات كلها + semgrep + مراجعة أمنية + فحص إيقاع الواجهة | `npm test` 2260/2258/0/2 · `deno test` 942/942 · `tests/e2e/ui-rhythm.spec.mjs` على الشاشات الجديدة | ⚠️ **semgrep مااتجرّبش** — مش متسطّب على الجهاز |
| 14 | «حد الطلبات» للتجربة (`DESIGN_TRIAL`) — الصفحة مقفولة بره نسخة التجربة | `design/index_test.ts` · «a product with sizes or colours needs one chosen» + «closed anywhere but the trial copy» | ✅ |

## اللي بيقف عند المراجع

1. **سطر 7 (الخطوط)** و**سطر 11 (المسح)**: التاني متأكد من نص الـSQL بس، والأول مالهوش اختبار خالص. الاتنين محتاجين قاعدة حقيقية: للمسح
   `insert` لصورة في `designs` مفيش تصميم بيسميها ثم `select public.design_files_plan()`؛ وللخط رفع ملف مش خط والتأكد إن السيرفر بيرفضه.
2. **semgrep** مطلوب في السطر 13 ومش متسطّب هنا.
3. **الفيك داتابيز** (`supabase/functions/_test/fakes.ts`) كانت ناقصة أعمدة `designs` اللي 0913/0914 ضافوها — اتصلحت في P8، والاختبارات
   بقت 942/942. ده كان هيضرب عند المراجع في وشه، فمتسجل هنا.
