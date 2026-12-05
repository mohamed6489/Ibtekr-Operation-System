# أداة الفيديو في الكامبين بالاختيار + مواقع توليد جديدة (صفوت 30 نوفمبر)

## الطلب (بكلام صفوت)
> «عايز ابدل ابعت لmagnific ب اني اقدر احدد الtool اللي هستخدمها في انشاء الفيديوهات اللي هي بتبقي مربوطة مسبقا ب api او mcp و كمان قولي علي شوية مواقع كويسة اقدر استخدمها في توليد الفيديوهات عشان اربطها و اسالني عشان نوصل لاحسن نتيجة»

## إجاباته (القرارات)
1. **المكان:** اختيار واحد للكامبين كلها (مش لكل فيديو)، مكان شريط «ابعت لـ Magnific» في «البناء».
2. **Magnific (الـ Space)** يفضل اختيار في القايمة جنب الأدوات التانية (من غير كريدت API — زي دلوقتي).
3. **الأداة بتعمل كل حاجة** لو بتدعمها: الكوادر والمقاطع والصوت والموسيقى.
4. **اللي الأداة مابتعملوش** → السيستم يسأل وقتها (بوب أب: «‹الأداة› مابتعملش ‹كذا› — أعمله بـ …؟») بالأدوات المربوطة اللي بتعمله.
5. **الفلوس:** قبل التوليد يعرض التكلفة التقريبية ويستنى «ولّد»، والصرف على سقف الـ AI الشهري.
6. **الصلاحية:** أي حد بيعمل كامبين (`marketing.create = F`) — من الأدوات اللي الأدمن رابطها وشغّالة بس.
7. **الموديل:** قايمة تانية جنب الأداة بموديلاتها (المدة المسموحة وسعر الثانية).
8. **الصوت:** يتختار في كل كامبين — «صوت الموديل نفسه» أو «تعليق مصري (ElevenLabs)» فوق مقاطع صامتة.
9. **الأنواع:** مفيش نوع غالب (كريتف) — الموديلات بتتعرض كلها بوصف كل واحد بيكسب في إيه (منتج بيلف · المنتج في بيت · شخص بيتكلم · ريل موسيقى ونص).
10. **الفشل:** يقوله ويسيبه يختار (يجرّب تاني / أداة تانية) — مفيش صرف تاني من غير موافقته.
11. **مواقع جديدة بالترتيب، كل واحد PR لوحده ومحتاج مفتاحه للتجربة الحقيقية:** fal.ai الأول، ثم OpenAI Sora 2، ثم Runway، ثم Kling مباشر — **وSora 2 اتشالت** (صفوت 1 ديسمبر: OpenAI قفلتها — تحت «المراحل»).
12. **الأدوات اللي بالكريدت (مش بالدولار)** (صفوت 30 نوفمبر — «سقف كريدت شهري»): سقف كريدت شهري لكل أداة بالكريدت في «الإعدادات › الذكاء الاصطناعي» (`ai.video_credits` — Higgsfield، وMagnific الـ API بنفس الطريقة)؛ قبل «ولّد» السيستم يقول الكريدت التقريبي — من Higgsfield نفسه (`estimate_video_cost`) ومن تقدير Magnific (`VIDEO_RATE`) — ولو هيعدّي السقف يقف. الأدوات اللي بالدولار (Veo والجاية) على سقف الـ AI الشهري زي ما هي.
13. **صور البوستات والكاروسيل زي ما هي** (صفوت 30 نوفمبر): الأداة للفيديوهات بس — صور البوستات بـ «ولّد» على كل قطعة، وشريط «ابعت لـ Magnific» يفضل للصور لو Magnific مربوط (ومقاطع الفيديو في الـ Space بس لما الأداة «Magnific (الـ Space)»).
14. **اختيارين لـ Magnific** (صفوت 30 نوفمبر): «Magnific (الـ Space — من غير كريدت)» و«Magnific (الـ API — بالكريدت)» جنب Higgsfield وVeo.

## المراحل
- **أ — الاختيار** (من غير مواقع جديدة): القايمة على الأدوات المربوطة دلوقتي (Magnific الـ Space · Higgsfield MCP · Google Veo)، الموديل، الصوت، التكلفة والموافقة، وسؤال الناقص والفشل. السيرفر (`ai-images` `video_*`) بياخد الأداة والموديل من الكامبين بدل `videoPick` الافتراضي، ويرفض أداة مش مربوطة / موقوفة.
- **ب — fal.ai:** كارت في «الربط بالمنصات» (مفتاح في Vault) + طبقة `providers/fal.ts` (queue: submit → status → result) + موديلاتها في `VIDEO_PROVIDERS` بأسعارها.
- ~~**ج — Sora 2** (مفتاح OpenAI الموجود)~~ (اتشالت — السطر اللي تحت) · **د — Runway** · **هـ — Kling مباشر** · **و — Higgsfield بمفتاح الـ API بدل الـ MCP** (صفوت 3 ديسمبر — تحت).
- **ج اتشالت من الخطة (صفوت 1 ديسمبر — «نشيلها من الخطة»):** OpenAI قفلت Videos API وموديلات Sora 2 يوم 24 سبتمبر 2026 من غير بديل (صفحة الـ deprecations على developers.openai.com — اتقرت 1 ديسمبر)، فمفيش حاجة تتبني عليها؛ والموديلات القوية (Veo · Kling · Seedance) موجودة خلاص في fal.ai وRunway وKling المباشر.

## المرحلة أ — التنفيذ
- **الكتالوج** (`VIDEO_TOOLS` في `marketing-domain.js` = `_shared/video-tools.js` بالحرف — اختبار بيقارنهم): الأدوات `space` · `magnific` · `higgsfield` · `veo`، لكل أداة وحدتها (`free` / `credits` / `usd`) واللي بتعمله (`does`: المقاطع · التعليق الصوتي · الموسيقى) وموديلاتها — لكل موديل الاسم ووصف بيكسب في إيه (القرار 9) ومدد المقطع (`clip`) وأقصى مدة وهل ليه صوت (`audio` — القرار 8) والسعر للثانية (كريدت أو دولار — القرار 7). الكوادر (صور المشاهد) زي ما هي في «البناء» (القرار 13).
- **في الكامبين** (القرار 1): `w.media.video.tool` و`model` و`voice` (`native` · `eleven`)؛ القطع بتاخد الموديل منها، والكامبين القديمة من غير أداة = اختيار الإعدادات القديم (`videoPick`).
- **السيرفر** (`ai-images`): `video_tools` (الأدوات المربوطة والموقوفة لأي حد بيعمل كامبين + سقف الكريدت واللي اتصرف منه في الشهر)، `video_quote` (التكلفة قبل «ولّد»: Higgsfield من Higgsfield نفسه، Magnific تقدير، Veo بالدولار)، و`video_clip` بأداة الكامبين وموديلها — أداة مش مربوطة أو موقوفة = 503 `not_linked`، و«الـ Space» = 400 (مقاطعها من الـ Space)، والكريدت محجوز قبل النداء على سقفه (`ai_video_credits_start` — `0187`، `ai_runs.tool`)، و`video_voice` بالأداة اللي العضو اختارها (`via`)؛ و`bridge_campaign` بيبعت مقاطع الفيديو للـ Space بس لما الأداة «الـ Space».
- **الصفحة** (`marketing.js`): كارت «أداة الفيديو» في «البناء» مكان شريط Magnific (الأداة · الموديل · الصوت)، و«ولّد المقاطع» بالتكلفة والموافقة (القرار 5)، والناقص بوب أب «‹الأداة› مابتعملش ‹كذا› — أعمله بـ …؟» بالأدوات المربوطة اللي بتعمله (القرار 4)، والفشل بوب أب «جرّب تاني» / «أداة تانية» من غير أي صرف تاني (القرار 10).
- **الإعدادات** (الكتلة 17 بالقرار 12): «سقف كريدت الفيديو الشهري» لـ Higgsfield وMagnific (الـ API).
- **الاختبارات:** `tests/domain/video-tools.test.mjs`، Deno `ai-images`، `supabase/tests/rls_video_credits.sql`، و`tests/e2e/marketing-video.spec.mjs`.


## المرحلة ب — fal.ai (1 ديسمبر)
القرايات من fal.ai نفسه (1 ديسمبر): الـ queue API (`fal.ai/docs` — submit → status → result، والطلب الفاشل `COMPLETED` بـ `error` / `error_type`، والنتيجة محفوظة 90 يوم مع تخزين الطلبات الافتراضي) وصفحة كل موديل (المدخلات والسعر بالحرف).
15. **الأداة `fal`** في الكتالوج (`IBVideoTools` — الصفحة والسيرفر نفس الملف): وحدتها `usd` على سقف الـ AI الشهري، بتعمل المقاطع بس (التعليق والموسيقى زي ما هم — ElevenLabs / Magnific، القرار 4)، وموديلاتها التسعة بأسعار صفحاتها عند 720p: Kling 3.0 Pro · Kling 3.0 · Seedance 2.0 · Seedance 2.0 Fast · Veo 3.1 · Veo 3.1 Fast · Veo 3.1 Lite · Grok Imagine · Kling 2.5 Turbo Pro. **السعر بالصوت:** fal بيسعّر المقطع الصامت أقل (Kling 3 · Veo 3.1)، فالموديل ليه `mute` جنب `rate` و`estimate(…, { audio })` / `rateOf` — المقطع بيتعمل بصوت الموديل بس لما الكامبين «صوت الموديل نفسه» (القرار 8)، وإلا صامت بالسعر الأقل والتعليق المصري فوقه.
16. **السيرفر** (`ai-images`): `providers/fal.ts` — المدخلات لكل عيلة موديل (`falInput`: الكادر بلينك موقّع 6 ساعات، 720p، النسبة `auto` من الكادر، والمدة بشكل كل موديل)، والمفتاح `Authorization: Key …` لـ `queue.fal.run` بس (أي لينك status / result على host تاني بيترفض قبل ما المفتاح يتبعت)، والفيديو من CDN بتاع fal بس (`fal.media` أو `storage.googleapis.com/falserverless/`) من غير مفتاح، وملفات fal بتتمسح بعد أسبوع (`X-Fal-Object-Lifecycle-Preference`)؛ `video_clip` بالـ USD محجوز على سقف الـ AI (`ai_runs.tool = 'fal'`) و`video_poll` بيكمّل المقطع (المرفوض بنوع الخطأ بس — مش نصه)، والمفتاح الموقوف بيسيب المقطع مفتوح لحد ما يرجع.
17. **الربط** (الكتلة 17 بالقرار ده): كارت «fal.ai (فيديو)» في «الربط بالمنصات › الذكاء الاصطناعي» — المفتاح في Vault `app_fal` → `FAL_KEY` (`0188`)، والاختبار قراية أسعار fal (`api.fal.ai/v1/models/pricing` — من غير صرف)، و«إيقاف مؤقت» / «فصل» بمفتاح `fal`؛ وسطره في `CARD_DESC` / `CONN_OF` / `FIELDS_OF` / `KEY_HOWTO` / `PAUSE_KEY`، وفي `PLATFORMS` (الشات) و`systemsOf` («الفيديو والصوت»).
- **الاختبارات:** `tests/domain/video-tools.test.mjs` (الموديلات بأسعارها والصوت)، `tests/functions/settings-link.test.mjs`، Deno `ai-images` (المدخلات والـ hosts والحجز والـ poll)، `supabase/tests/rls_fal_key.sql`، و`tests/e2e/marketing-video.spec.mjs` («video tools B»).
- **التجربة الحقيقية** محتاجة مفتاح fal.ai من صفوت (`fal.ai/dashboard/keys` بنوع API) ورصيد على حسابه — النشر `tools/deploy.md` §2.7.166.

## المرحلة د — Runway (1 ديسمبر)
القرايات من Runway نفسه (1 ديسمبر، `docs.dev.runwayml.com`): دورة المهمة (`POST /v1/image_to_video` → `{ id }` → `GET /v1/tasks/{id}` لحد `SUCCEEDED` بـ `output[]` — لينكات بتنتهي في 24–48 ساعة — أو `FAILED` / `CANCELLED` بـ `failureCode`)، الـ body لكل موديل من `/api.md` و`/openapi.json`، والأسعار من `/guides/pricing.md` (الكريدت بسنت، وKling 4.0 بسعر 1 ديسمبر)، والمفتاح بيتجرّب بـ `GET /v1/organization` (رصيد الكريدت — من غير صرف).
18. **الأداة `runway`** في الكتالوج (`IBVideoTools`): وحدتها `credits` على سقف كريدت شهري زي Higgsfield وMagnific الـ API (القرار 12 — سطرها في `IBVideoCaps.TOOLS`، والحجز `ai_video_credits_start` بـ `ai_runs.tool = 'runway'`)، بتعمل المقاطع بس (التعليق والموسيقى زي ما هم — القرار 4)، وموديلاتها العشرة بأسعار Runway عند 720p (Kling 3.0 Pro 1080p): Gen-4.5 · Gen-4 Turbo · Kling 4.0 · Kling 3.0 Pro · Kling 3.0 · Seedance 2.5 · Seedance 2.5 Flash · Veo 3.1 Fast · Wan 3.0 · Grok Imagine 1.5 Lite. **التقدير لكل مقطع:** سعر الثانية بالصوت أو صامت (`rate` / `mute`) × ثواني الموديل، وأقل تكلفة للمقطع (`min` — Seedance 2.5) وكريدت الكادر (`frame` — Grok Imagine Lite)، ومقرّب لفوق لكريدت كامل (Runway بيقرّب المقطع).
19. **السيرفر** (`ai-images`): `providers/runway.ts` — الـ body لكل موديل من `SPECS` (`runwayInput`: الكادر بلينك موقّع، النسبة الأقرب لمقاس الكامبين من نسب الموديل أو `auto_720p` من الكادر، الثواني في مداه أو أقرب مدة ثابتة، و`audio` بس للموديل اللي ليه المفتاح)، والمفتاح `Authorization: Bearer …` مع `X-Runway-Version: 2024-11-06` لـ `api.dev.runwayml.com` بس، ورقم المهمة بيتشيّك (UUID) قبل أي قراية، والفيديو من CDN بتاع Runway (`*.cloudfront.net` / `*.runwayml.com`) من غير مفتاح؛ `video_clip` بالكريدت محجوز على سقف Runway قبل النداء، و`video_poll` بيكمّل المقطع (الفاشل بـ `failureCode` بس — نص `failure` عمره ما يتحفظ)، والمفتاح الموقوف بيسيب المقطع مفتوح لحد ما يرجع.
20. **الربط** (الكتلة 17 بالقرار ده): كارت «Runway (فيديو)» في «الربط بالمنصات › الذكاء الاصطناعي» — المفتاح في Vault `app_runway` → `RUNWAYML_API_SECRET` (`0189`)، والاختبار قراية المنظمة (`GET /v1/organization` — بيقول رصيد الكريدت)، و«إيقاف مؤقت» / «فصل» بمفتاح `runway`؛ وسطره في `CARD_DESC` / `CONN_OF` / `FIELDS_OF` / `KEY_HOWTO` / `PAUSE_KEY`، وفي `PLATFORMS` (الشات) و`systemsOf` («الفيديو والصوت»)، وسقفه في «سقف كريدت الفيديو الشهري».
- **الاختبارات:** `tests/domain/video-tools.test.mjs` (الموديلات بأسعارها والتقدير بـ `min` / `frame` والتقريب)، `tests/functions/settings-link.test.mjs`، Deno `ai-images` (الـ body والـ hosts والحجز والـ poll)، `supabase/tests/rls_runway_key.sql`، و`tests/e2e/marketing-video.spec.mjs` («video tools D» والسقف في القرار 12) و`tests/e2e/settings.spec.mjs` (الكارت).
- **التجربة الحقيقية** محتاجة مفتاح Runway من صفوت (`dev.runway.com`) وكريدت على الـ project — النشر `tools/deploy.md` §2.7.167.

## المرحلة هـ — Kling مباشر (1 ديسمبر)
القرايات من Kling نفسه (1 ديسمبر، `kling.ai/document-api/*.md` — الوثايق اتنقلت من `app.klingai.com` لـ `kling.ai`، والـ host اتضاف للبيئة): المصادقة (مفتاح API بـ `Authorization: Bearer` — التصميم الجديد لكل الموديلات؛ الـ AK/SK بالـ JWT للـ API القديم بس) على `https://api-singapore.klingai.com`، وأكواد الأخطاء، وقواعد التزامن، وصفحة «Image to Video» لكل موديل، وصفحة الأسعار (`pricing/base/video`)، و`/account/costs` (الباقات واللي فاضل منها — ببلاش).
21. **الأداة `kling`** في الكتالوج (`IBVideoTools`): بتتحاسب بـ **Units** من باقات Kling المدفوعة مقدّم (زي كريدت Runway) فهي أداة بالكريدت على سقف شهري لوحدها (القرار 12 — سطرها في `IBVideoCaps.TOOLS` بكلمة «Unit»، والحجز `ai_video_credits_start` بـ `ai_runs.tool = 'kling'`)، والأداة ليها `word: 'Unit'` (اللي حساب Kling بيسمّي بيه الكريدت — في كارت الأداة والتكلفة قبل «ولّد» والسقف)؛ بتعمل المقاطع بس، وموديلاتها الستة من مصدرها بأسعار صفحة Kling عند 720p: Kling 4.0 (1 Unit/ث) · Kling 4.0 Flash (0.6) · Kling 3.0 Turbo (0.8) — التلاتة بصوتهم دايمًا — · Kling 3.0 (0.9 بصوته، 0.6 صامت) · Kling 2.6 (صامت 0.3 عند 720p، وبصوته 1 عند 1080p — Kling مابيعملش صوته غير بـ 1080p) · Kling 2.5 Turbo (0.3، صامت). **الـ Units بكسور** (5 ث × 0.3 = 1.5) و`ai_runs.credits` رقم صحيح، فتقدير المقطع بيتقرّب لـ Unit كامل لفوق — السقف بيوقف بدري شوية مش متأخر.
22. **السيرفر** (`ai-images`): `providers/kling.ts` — الـ body لكل موديل من `SPECS` (`klingInput`: `contents` = البرومبت + الكادر `first_frame` بلينك موقّع، `settings` = 720p والثواني في مداه أو أقرب مدة ثابتة، و`audio` بس للموديل اللي ليه المفتاح، وKling 3.0 بـ `multi_shot: false` — لقطة واحدة للمشهد، وبعلامة مائية مقفولة)، والمفتاح `Bearer` لـ `api-singapore.klingai.com` بس، وكود Kling بيقول السبب (المفتاح · الباقات خلصت `no_units` · سياسة Kling · مشغول) **ونص رسالته عمره ما يتحفظ**، ورقم المهمة بيتشيّك قبل أي قراية (`GET /tasks?task_ids=`)، والمهمة الفاشلة «failed» بس، والفيديو من CDN بتاع Kling (`*.klingai.com`) من غير مفتاح؛ والكادر لازم JPG / PNG (Kling مابياخدش WebP — الكادر المرفوع WebP بيترفض قبل أي حجز بـ `image_type` ورسالة بتقول يعمل إيه)؛ `video_clip` بالـ Units محجوز على سقف Kling، و`video_poll` بيكمّل المقطع.
23. **الربط** (الكتلة 17 بالقرار ده): كارت «Kling (فيديو)» في «الربط بالمنصات › الذكاء الاصطناعي» — المفتاح في Vault `app_kling` → `KLING_API_KEY` (`0190`)، والاختبار قراية باقات الحساب (`GET /account/costs` — ببلاش، بيقول الـ Units الفاضلة في الباقات الشغّالة)، والبوب أب بيقول المفتاح منين (`kling.ai/dev/api-key`) ومن غير IP allowlist (عناوين سيرفر Supabase بتتغيّر)، و«إيقاف مؤقت» / «فصل» بمفتاح `kling`؛ وسطره في `CARD_DESC` / `CONN_OF` / `FIELDS_OF` / `KEY_HOWTO` / `PAUSE_KEY`، وفي `PLATFORMS` (الشات) و`systemsOf` («الفيديو والصوت»)، وسقفه في «سقف كريدت الفيديو الشهري» بالـ Units. **ومعاها:** رسالة «الأداة مش مربوطة» وسقف الكريدت في الكامبين بقوا يسمّوا fal.ai وRunway وKling صح (`TOOL_NAME` في `IBMarketing` — كانت بتقول «الجسر لـ Magnific» لـ fal.ai وRunway).
- **الاختبارات:** `tests/domain/video-tools.test.mjs` (الموديلات بأسعارها والتقريب وكلمة «Unit»)، `tests/functions/settings-link.test.mjs`، Deno `ai-images` (الـ body لكل موديل والأكواد والـ hosts والحجز والـ WebP والـ poll)، `supabase/tests/rls_kling_key.sql`، و`tests/e2e/marketing-video.spec.mjs` («video tools E» والسقف بالـ Units) و`tests/e2e/settings.spec.mjs` (الكارت).
- **التجربة الحقيقية** محتاجة مفتاح Kling من صفوت (`kling.ai/dev/api-key`) وباقة Units (`kling.ai/dev/pricing`) — النشر `tools/deploy.md` §2.7.168. **أول مقطع حقيقي يتأكد منه:** host الفيديو في `outputs[].url` (الوثايق بتقول «hotlink protection» من غير ما تسمّي الـ host — لو طلع برّه `*.klingai.com` التحميل بيفشل وبيتقال).

## المرحلة و — Higgsfield بمفتاح الـ API بدل الـ MCP (صفوت 3 ديسمبر)
الطلب: «عايز ابدل mcp ب api» وبرومبت تطبيق Higgsfield API و«حطلي موديلات الفيديوهات بس»، والإجابات على 12 سؤال بالاختيارات (3 ديسمبر). اتقرا من Higgsfield نفسه (3 ديسمبر، `docs.higgsfield.ai`): الطلب `POST https://api.higgsfield.ai/<endpoint>` بـ `Authorization: Key <المفتاح>` و`Idempotency-Key` → `request_id`؛ `GET /requests/{id}/status` (queued · in_progress · completed · failed · nsfw · canceled)؛ `POST /requests/{id}/cancel` (202 اتلغى · 400 بدأ · 404)؛ `POST /estimate/<endpoint>` ببلاش (`{ usd }`)؛ `POST /files/generate-upload-url` وبعده PUT بالبايتات بهيدرات الرفع بس من غير المفتاح؛ والفاشل وnsfw والملغي مابيتحسبوش. الموديلات الـ 67 والـ schema بتاع كل واحد في `docs/superpowers/reference/higgsfield-video-models.json` (الاختبار بيقارن الكتالوج بيه).
24. **المفتاح:** خانة واحدة «مفتاح الـ API» في كارت Higgsfield، بيتلزق زي ما هو من open.higgsfield.ai (لو قبله «Key » بيتشال — `drop` في `_shared/settings-link.js`). بيتحفظ في Vault `app_higgsfield` → `HIGGSFIELD_API_KEY` (المسار موجود من `0175` — مفيش migration)، والكارت بيعرض آخر 4 حروف بس، والاختبار `/estimate` لمقطع Seedance 2.5 خمس ثواني 720p ببلاش. زرار الكارت «اربط مفتاح الـ API» (`CONNECT_OF` / `LABEL_OF` في الكتلة 17 — بالقرار ده). الـ MCP بتاع Higgsfield مابقاش بيتنادى للفيديو.
25. **الكتالوج:** كل workflows الفيديو في الـ API — 67 موديل في 22 عيلة، من غير موديلات الصور — في `HF_ROWS` بتاع `IBVideoTools` (`app/js/pages/video-tools.js` = `_shared/video-tools.js` بالحرف):
    - **28 «من صورة»:** بياخدوا كادر المشهد.
    - **25 «من كلام»:** وبيبعتوا صورة المشهد كمان لو الموديل بياخدها.
    - **14 «من فيديو»:** محتاجين فيديو أصلي لكل مشهد.

    لكل موديل `kind` و`co` (الشركة) و`way` و`hf` (خاناته: الصورة · الفيديو · المرجعيات · الجودات · النسب · طول البرومبت · الصوت · الستايل). القايمة «الشركة وبعدين الموديل»، وكل موديل جنبه «من صورة / من كلام / من فيديو» (`companies` / `label`). الافتراضي **MiniMax H3 «من صورة»**. أي id قديم (Magnific أو أيام الـ MCP) بيتقري كموديل الـ API بتاعه بنفس القاعدة في الصفحة والسيرفر (`old` / `canon`)، والكامبين بتكتب الـ id الجديد مع أول توليد.
26. **الجودة والنسبة:** الجودة 720p افتراضي لو الموديل بيديها، وإلا جودته الوحيدة، والعضو بيغيّرها من «الجودة» في الكارت (`quality`). النسبة «auto» لو المقطع ماشي ورا الكادر، وإلا الأقرب لمقاس الكامبين (`shape`).
27. **الفيديو الأصلي** للموديلات «من فيديو»:
    - تحت كل مشهد في «البناء»: «ارفع فيديو (MP4 لحد 50 ميجا)» (بيتحفظ `<الكامبين>/src-….mp4`)، أو «أو فيديو من الكامبين» (المرفوع والمقاطع اللي اتعملت قبل كده — `campaignVideos`).
    - «ولّد» من غير فيديو لكل مشهد = مفيش نداء.
    - الكادر والفيديو بيترفعوا على Higgsfield من السيرفر: `generate-upload-url` ثم PUT من غير المفتاح، والـ `public_url` بيتاخد بعد ما الـ PUT ينجح بس، ولينك الرفع عمره ما يتسجل.
    - **Genjutsu Restyle** بستايل من قايمة Higgsfield نفسها (`video_presets`)، والكامبين بتحفظ الـ id بس (`w.media.video.preset`).
28. **السعر والسقف:**
    - سعر كل مقطع من `/estimate` بتاع Higgsfield نفسه.
    - «ولّد المقاطع» بيقول السعر مع البداية من غير بوب أب سؤال («السعر بس من غير سؤال»).
    - الصرف على **سقف شهري لـ Higgsfield لوحده بالدولار** (`settings.ai.video_usd.higgsfield` — كارت «سقف كريدت الفيديو الشهري»، `IBVideoCaps.USD_TOOLS`). بيتحجز بالسنت: `ai_video_credits_start` بـ `credits` = السنتات و`cost_usd = 0`، فسقف الـ AI والمساعدين مابيتأثروش.
    - لما السقف يخلص الفيديوهات بس بتقف (402 `credit_cap` بـ `unit: 'usd'`).
29. **من غير مرتين:**
    - صف المهمة بيتكتب الأول بمفتاح `Idempotency-Key` والـ body (`hf_idem` / `hf_body` — للسيرفر بس، و`jobView` بيشيلهم).
    - الطلب اللي رده ضاع (timeout · شبكة · 5xx) بيفضل «بيتبعت»، و`video_poll` بيبعته تاني **بنفس المفتاح والـ body** لحد 24 ساعة، وHiggsfield بيرجّع نفس الطلب. عمره ما بيبعت POST جديد.
    - الرفض الأكيد = المهمة فشلت والسنتات رجعت.
30. **المتابعة:** بالـ poll لما حد يفتح الكامبين (مفيش webhooks)، و«في طابور Higgsfield» بتظهر على المقطع.
    - **«إلغاء» حقيقي:** `video_cancel` → `POST /requests/{id}/cancel`.
    - الملغي والفاشل وnsfw بيرجّعوا السنتات على السقف (`hfRefund`).
    - المقطع اللي بدأ = «بدأ يتعمل على Higgsfield خلاص — مايتلغيش» (409 `started`).
31. **الأخطاء بكلامنا** (`HF_WHY` / `HF_SHORT`): المفتاح (401) · الرصيد (403) · الموديل (404) · البيانات (400 / 422) · واقف مؤقتًا (423) · الطابور (429) · Higgsfield مشغول (5xx) · الرفع. نص Higgsfield عمره ما يتسجل ولا يتعرض.
- **الاختبارات:**
  - `tests/domain/video-tools.test.mjs`: الـ 67 قصاد ملف الوثايق، الجودة والنسبة، و`canon`.
  - `tests/domain/video-caps.test.mjs` و`tests/functions/settings-link.test.mjs`.
  - Deno `ai-images`: المدخلات، الرفع، السعر، الحجز بالسنت، الإرسال تاني بنفس المفتاح، الإلغاء، والـ poll. وDeno `settings-admin`.
  - `tests/e2e/marketing-video.spec.mjs`: «video tools A» و«video tools F» ×2. و`tests/e2e/settings.spec.mjs`: «video tools F».
- **التجربة الحقيقية** محتاجة مفتاح Higgsfield API من صفوت (open.higgsfield.ai › API Keys) ورصيد API بالدولار — النشر `tools/deploy.md` §2.7.200. **مااتجرّبش على مفتاح حقيقي** (المفتاح ماتحطش في الجلسة). أول مقطع حقيقي يتأكد فيه من حاجتين:
  - **host الفيديو بعد ما يخلص:** الكود بيقبل `higgsfield.ai` والـ CDN بتاعها و`*.cloudfront.net`. لو طلع host تاني المقطع بيفشل `host:<الاسم>` من غير صرف تاني، والاسم يتضاف في سر `VIDEO_HOSTS`.
  - **شكل المفتاح:** `id:secret` ولا مفتاح واحد — الخانة بتقبل الاتنين.
