# مساعد المحتوى والـSEO (صفوت 27 ديسمبر) — الحزمة 0324

**الطلب:** مساعد واحد بيكتب البوست والمقال وبيانات المنتج من نفس الأساس (كلماته وأهدافه والتريندات)، وبعدها يفحص اللي كتبه على الموقع — وأي تغيير على الموقع بيمشي بموافقته.

## اللي اتعمل
- **الكتابة على الموقع من شخص، مش من الـcron:** `seoApply()` ونداءها اتشالوا من `notify`، والكتابة بقت في `settings-admin` → `proposal_apply`: الأدمن أو عضو عنده `marketing.publish` = F، بمفاتيح الـVault، وبعد `WOO_PUSH_ENABLED` والإيقاف المؤقت. الصف لازم يكون `approved`، واللي بيرجع من الموقع بيتحفظ على الصف بـ`ai_proposal_applied`.
- **المفاتيح من الـVault:** `withVault(realDeps())` في `settings-admin` زي `seller-voice`؛ مفيش مفتاح في صف `settings`.
- **Search Console:** `gsc` في `app_secret_name_ok` و`app_secret_env` (`app_gsc { sa_json, site }` → `GSC_SA_JSON` / `GSC_SITE`)، والقرض `webmasters.readonly`.
- **الجداول الجديدة** (`ai_proposals`, `content_keywords`, `content_patterns`, `content_winners`, `seo_*`) دخلت `data_wipe_map()`.
- **الـ15 كلمة** اللي وافق عليها: صفوف في `content_keywords` (default) — والجدول هو الإعداد، أي صف بيتضاف أو يتعدّل أو يتوقف (`active = false`) هو اللي كل حاجة بتقراه بعد كده.
- **الفريق:** `ai_agents.role = 'marketing'` للمساعد، فـ`access_default` بتاعه = «التسويق» عند «مدير».
- **اسم إنجليزي ناقص = اقتراح لوحده:** `translationOf` في `content-base.js`.
- **«موافق» بيفتح البوب أب متملّي ومابيكتبش:** `IBAgentProposals.previewOf` بيقرا كلام التغيير من الصف، و`decide` بيسجّل الموافقة بس — والكتابة في `apply` لوحدها.

## القرارات
1. **الكتابة عمرها ما تبقى من الـcron** — حتى لو الطلب موافق عليه: الموافقة بتسجّل الصف، و«طبّق» هو اللي بيكتب. اللي بيمنع: `push_off` (السماح بالكتابة مقفول)، `not_linked` (الكارت متوقف أو مفصول فمفيش مفاتيح)، `not_approved`.
2. **الكتلة 17 (`17-page-settings.js`):** `gsc: ['sa_json', 'site']` في `FIELDS_OF`. `npm run lock` اتعمل، والقفل بيشاور على الـhash الجديد.

## الاختبارات
`npm test` · `deno check` · `deno test` · `db:test` (الميجريشن 0324) · e2e مستهدف على `settings-link` و`agent-proposals` وصفحة المساعد.
