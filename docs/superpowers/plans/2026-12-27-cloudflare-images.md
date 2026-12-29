# صور Cloudflare (صفوت 27 ديسمبر) — الحزمة 0321

**الطلب:** محرك صور مجاني جنب Magnific: حساب Cloudflare Workers AI (10,000 neuron في اليوم)، مفتاحه بيتحط مرة واحدة من «الإعدادات › الربط بالمنصات»، ويتختار كأي مزوّد صور تاني.

## اللي اتعمل
- **الكارت والمفتاح:** `app_cloudflare { account_id, token }` في الـVault، و`app_secret_env` بتحوّله لـ`CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN` — ونفسهم بيتشالوا لو الكارت اتوقف مؤقتًا أو اتفصل. `app_secret_name_ok` فيها `cloudflare`.
- **المزوّد:** `supabase/functions/ai-images/providers/cloudflare.ts` — `flux-2-klein-4b` (نص + تعديل بالمراجع) و`flux-1-schnell` (نص بس).
- **الاختبار من الكارت:** `probe()` بيقرا كتالوج موديلات الصور في الحساب — بيتأكد من الحساب والتوكن والصلاحية (Workers AI · Read) من غير ما يصرف neuron.

## القرارات
1. **المزوّد بيتختار من مكان واحد:** `IBImageTools` (الكتالوج اللي الصفحة والسيرفر بيقروا منه) + `toolImage` / `model_prices` / `IMG_PROVIDERS` في `app/js/adapter/settings.js` + `settings_public()`. قبل كده `imagePick` كان بيقرا `ai.providers.image` ومحدش بيكتبه، فـCloudflare كان مستحيل يتختار، وأي قيمة محفوظة كانت بتتقرا «magnific».
2. **الصور المرجعية بتتصغّر على السيرفر قبل الإرسال:** klein شرطه إن كل صورة مرجعية **أقل من 512×512**، وصورة منتج عادية 2000px — فكانت بتروح زي ما هي والطلب بيفشل. `shrinkRef` بيرسمها بـ`createImageBitmap` + `OffscreenCanvas` (متاحين في Deno 2) في مربع 512 وبيعيد ترميزها JPEG. صورة الـruntime مابيعرفش يقراها بتتبعت زي ما هي ورد المزوّد هو اللي بيتقال.
3. **التعديل على `flux-1-schnell` بيترفض بكلام واضح:** الموديل نص بس (سكيما المنشورة مافيهاش صورة)، وكان بياخد الصورة ويطنّشها. دلوقتي `ProviderError('refused')` بتفصيل بيقول اختار `flux-2-klein-4b`، والكتالوج بيدي schnell `refs: 0` فالصفحة ماتعرضهوش لتعديل بمرجع.
4. **`cloudflare` مش أداة فيديو:** السطر اللي كان متضاف في `videoTools()` اتشال — مكانه في أدوات الصور بس.
5. **الكتلة 17 (`17-page-settings.js`):** كارت «Cloudflare (توليد الصور)» في «الربط بالمنصات». `npm run lock` اتعمل، والقفل بيشاور على الـhash الجديد.
6. **نصيب اليوم بكلامه، والتصغير مابيحصلش على الحي** (29 ديسمبر — مع القرار 37 في خطة «تخيّل»، `0432`): نصيب اليوم المجاني خلص (كود 3036 — `dayUsed`) = `credits_low` في كل مكان بيولّد صور، بالساعة اللي بيرجع فيها (`IBImages.dayBack` — 00:00 UTC بتوقيت القاهرة)، والحالة `sync_state` «cloudflare_state» ليوم UTC ده بس فبترجع لوحدها. **والقرار 2 مش شغّال على الحي:** الـ Edge Runtime هناك مافيهوش `OffscreenCanvas` (اتقرا 29 ديسمبر)، فالصور المرجعية بتروح زي ما هي — وklein قبلها: أربع صور منتجات عرضها 1050–1400px عملت صورة يوم 29 ديسمبر. ماحدش يبني على إن الصور بتتصغّر.

## الاختبارات
`npm test` · `deno check` · `deno test` (ai-images) · `db:test` (الميجريشن 0321: `app_secret_name_ok` / `app_secret_env` / `settings_public`) · e2e مستهدف على `images.spec` و`settings` (الكارت والاختيار).
