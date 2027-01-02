# Ibtekr Operation System — سياق أي جلسة Claude

نظام التشغيل الداخلي لابتكر: واجهة عربي RTL (JavaScript عادي تحت `app/`) وباك إند Supabase.

**لغة الرد (صاحب المشروع، 28 أكتوبر):** كل رد لصاحب المشروع **بالعربي المصري دايمًا وملخّص** — من غير استثناء، حتى بعد ضغط المحادثة أو تقارير الوكلاء. أسماء الملفات والأكواد والأوامر تفضل زي ما هي.

**الملف ده خفيف بقصد.** كل جلسة بتقراه كامل مع كل خطوة، فالزيادة فيه بتتدفع آلاف المرات في اليوم. القواعد التفصيلية كلها في `.claude/rules/<الموضوع>.md`، والجلسة بتاخد اللي محتاجاه بس.

## قبل ما تلمس أي كود

1. لاقي موضوع شغلك في الجدول، واقرا ملفه كامل قبل أول تعديل. بيتحمّل لوحده لما تفتح ملف كود من موضوعه **بأداة Read أو Edit**؛ بـ `cat` و`grep` و`sed` مابيتحمّلش، فاقراه بنفسك.
2. شغلك بيلمس موضوعين؟ اقرا الاتنين (أول كل ملف فيه «اقرا معاه»). وبعد ضغط المحادثة اقرا ملف موضوعك تاني.
3. القرارات بأرقامها في `docs/superpowers/plans/`: افتح القسم اللي محتاجه بس، مش الخطة كلها.

| شغلك في | اقرا | الكود |
|---|---|---|
| صفحة الأوردرات، الكارت والدرج، الأرشيف، الحالات، التأخير | `orders.md` | الكتل 29 و22 و12 · `adapter/orders.js` |
| أي كتابة أو سحب من الموقع (WooCommerce / Dokan) | `site-writes.md` | `woo-sync` · `woo-webhook` · `_shared/woo-*` |
| التتبع، بوسطة، البيك أب، الشحن اليدوي وفلوسه | `shipping.md` | `pages/tracking.js` · `pages/bosta.js` · `_shared/bosta*` |
| المبتكرين: بياناتهم، براندات، نسبة، بنك، عناوين، حدود التنفيذ | `makers.md` | الكتلة 06 · `adapter/vendors.js` |
| بوابة المبتكر | `portal.md` | `app/portal/` · `pages/portal-v2/` · دالة `portal` |
| المبيعات، المصروفات، الاشتراكات، حسابات المبتكرين، السحب | `accounts.md` | الكتلة 02 · `adapter/accounts.js` |
| المنتجات، الأقسام، المخزون، الأسعار، البحث بالصورة | `products.md` | `pages/products*.js` · `adapter/products.js` |
| استوديو المنتجات والصور بالـ AI | `studio-images.md` | `pages/products-flow.js` · دالة `ai-images` |
| الكامبين: صوره وفيديوهاته وموسيقته ووضع الاختبار | `campaign-video.md` | `pages/video-*.js` · `_shared/video-tools.js` |
| التسويق: النشر، الإعلانات، التريندات، المنافسين | `marketing.md` | `pages/marketing.js` · `mkt-publish` · `mkt-ads` |
| المدونة ومساعد المحتوى والـ SEO | `blog-seo.md` | دالة `blog-publish` · `_shared/seo-*` · `tools/wordpress/` |
| شات المساعدين: الخطوات والاختيارات واختصاص كل مساعد | `assistants-chat.md` | `pages/chat-flow.js` · `pages/agent-*.js` |
| مخ المساعدين: الموديلات، الموافقة على البيانات، القواعد | `assistants-engine.md` | دالة `ai-content` · `pages/system-brain.js` |
| «المعلم الذكي» و«إزاي…» وخريطة السيستم | `teacher.md` | `pages/tour*.js` · `pages/teach*.js` · `pages/how-to.js` |
| الجرس، بوب أب التنبيه، كتالوج وصفحة التنبيهات | `alerts-bell.md` | `pages/alert-popup.js` · `pages/notif-*.js` |
| محرّك التنبيهات والمستلمين والإرسال والأعطال | `alerts-engine.md` | دالة `notify` · `_shared/notif-*` |
| خدمة العملاء: الصندوق، ملف العميل، التعليقات، Meta | `cs-inbox.md` | الكتلتين 19 و20 · `adapter/cs.js` · `cs-channel` |
| أرقام الواتساب والجسر | `whatsapp-numbers.md` | `cs-wa` · `cs-whatsapp` · `services/wa-bridge/` |
| فلاتر العملاء والشرايح والحملات | `customers-campaigns.md` | `pages/cs-campaigns.js` · `pages/customer-filters.js` |
| الرد الآلي | `autoreply.md` | `pages/autoreply.js` · `_shared/ar-*` · `cs-auto` |
| الموارد البشرية، الفريق، الأدوار والصلاحيات | `hr.md` | الكتل 15 و18 و21 · `adapter/hr.js` · `team-admin` |
| طلبات الفريق | `tickets.md` | الكتلة 05 · `adapter/tickets.js` |
| الإعدادات، القوائم والحالات، الربط بالمنصات، البيانات | `settings.md` | الكتلة 17 · `settings-admin` |
| المخزن والجرد | `inventory.md` | الكتلة 16 · `adapter/inventory.js` |
| التقارير، التقارير المختصرة، الفترة والمقارنة، «مشاركة» | `reports.md` | الكتلة 04 · `pages/reports-engine.js` · `pages/share.js` |
| لوحة التحكم | `dashboard.md` | الكتلتين 24 و25 |
| الكيت، المقاسات، الموبايل والتابلت، الطبقات، الجداول | `ui-kit.md` | الكتلتين 10 و14 · `app.css` · `mobile.css` |
| المزامنة اللحظية، المهام المجدولة، الاستهلاك، النسخ، النشر | `sync-usage.md` | `adapter/live.js` · `tools/backup/` · `.github/` |
| الـ migrations والـ RLS وسجل النشاط والمسح | `database.md` | `supabase/migrations/` · `supabase/tests/` |
| «اعمل تصميمك» (محرر التصميم) | `design-editor.md` | `pages/design-*.js` · `app/js/design/` · دالة `design` |
| «الطرف التالت» (أمازون · نون · جوميا · Etsy) | `third-party.md` | `pages/thirdparty*.js` · `adapter/thirdparty.js` · `_shared/tp-auth.js` |
| «تخيّل مع ابتكر» و«البائع الذكي» | `imagine-seller.md` | `pages/imagine/` · `pages/seller*.js` · `imagine` · `seller-voice` |
| الموقع الجديد (ibtekr.club جوه السيستم): اللينكات، الشكل، البحث، الشحن، الدفتر | `storefront.md` | `tools/storefront/` · `tests/fixtures/*-2026-12.*` |

**الكتلة 28 (`28-app.js`) فيها كذا موضوع:** المبتكرين `makers.md` · الحسابات والمبيعات والاشتراكات `accounts.md` · طلبات الفريق `tickets.md` · الجرس `alerts-bell.md` · المساعد اللي في الهيدر `assistants-chat.md` و`assistants-engine.md` · الفترة والمقارنة والتقارير `reports.md` · القايمة الجانبية `settings.md`.

## قواعد بتمشي على أي شغل

الملخص بس؛ التفاصيل والأسباب في ملف الموضوع.

**الموقع والبيانات**
- مفيش كتابة جديدة على الموقع أو Dokan من غير قرار مكتوب من صاحب المشروع. الموجود كله ورا `WOO_PUSH_ENABLED`.
- الأوردر الأساسي اللي ليه أوردرات فرعية عمره ما يتكتب على الموقع (Dokan بيمسح الفرعية ويعملها بأرقام جديدة)، والمنتج عمره ما يتمسح بـ `force`.
- أي محرك بيتصرف على الأوردرات (تنبيه · رد آلي · رسالة · رقم مساعد) يقرا من `LIVE_FROM` بس.
- Airtable قراية بس، ولو اتعارض مع السيستم قيمته هي اللي بتكسب (الخانة الفاضية هناك مش قيمة).
- مفيش تليفون ولا عنوان ولا حساب بنكي ولا نص رسالة في `activity_log` ولا `alerts` ولا أي log.
- المخ الخارجي بياخد الأنواع الحساسة (الفلوس والفريق والعملاء) بموافقة على السؤال ده بس.
- قيمة أي سر مابترجعش للصفحة ومابتتكتبش في كود ولا log. الأسرار في Vault أو أسرار Supabase، والريبو ده **عام**: مفيش بيانات حقيقية ولا نسخ ولا صور فيها عملاء.
- رقم مصدره لسه مااشتغلش أو ماتقراش = `null` ويتعرض «—»، مش صفر.

**الصلاحيات والكلام**
- الدور بالـ id (`roleKey` · `isAdminM` · `roleId`)، مش باسم الفريق. والصلاحية بتتشيك على السيرفر؛ إخفاء الزرار مش حماية.
- «طلب» مش «تذكرة»، «المبتكر» مش «المورد»، «تخصيص التقارير» مش «تخصيص اللوحة».
- اسم أي حالة أو نوع من `IBSettings.statusLabel(kind, value)`، والقيمة المحفوظة ثابتة وبيها المقارنة. وأي نص بيقول قاعدة أو رقم من الإعدادات يتقري منها.
- يوم القاهرة دايمًا، و«النهارده» دالة بتتقري وقت الحاجة مش ثابت وقت تحميل الصفحة. الساعة بـ `IBKit.t12`.

**الكود**
- ملف ليه نسخة في `supabase/functions/_shared/` (الكتالوج · المطابق · الفلاتر · قواعد الأدوات …) يتعدّل في الاتنين بالحرف. اختبارات بتقارنهم.
- الكتابة على صف ممكن عضوين يعدّلوه تعدّي على `IBLive.guarded`، والصف «اتعمل» لما السيرفر يرد ok.
- مفيش سؤال دوري جديد ولا مهمة مجدولة من غير ما تقرا `sync-usage.md`: إشارة تغيير بدل السؤال، طلب واحد بدل صف صف، واكتب المتغيّر بس.
- كل صفحة أو تاب أو كارت أو زرار جديد، أو اسم اتغيّر: سطره في `teach-map-data.js`، ولو فيه فعل شرحه في `TOURS` (`teacher.md`).
- المقاسات والألوان من متغيرات الكيت. وقبل الدمج على 1440 و820 و390: `ui-rhythm` · `touch-targets` · `layer-keys`.

**قاعدة البيانات والنشر**
- رقم الـ migration من `docs/superpowers/migration-numbers.md`، مش أول رقم فاضي: كذا جلسة شغّالة مع بعض.
- تعديل دالة موجودة (`settings_public` · `data_wipe_map` · `data_cleanup` · `orders_v` …) يبدأ من آخر تعريف على الحي. و`DELETE` / `UPDATE` جوه دالة ليهم `WHERE` دايمًا.
- جدول بيانات جديد: قسمه في `data_wipe_map()`، وإشارته (`0104`) لو بيتعرض لحظي، و`MUST` في `tools/backup/plan.mjs` لو أساسي، ومدته في `data_cleanup` لو سجل مؤقت.
- الدوال بتتنشر من `main` بس وبالـ workflow «Deploy functions». `force` بعد ما تقول لصاحب المشروع بس.

## المراجع
- **قواعد البناء** لأي كود أو باكدج من برّه الجلسة (إنستينكت وغيره): `docs/superpowers/build-rules.md`. المراجعة بتشاور على رقم القاعدة، وأي غلطة جديدة رجّعت باكدج تتضاف هناك وفي نسخة Drive. اتعارض مع الملف ده؟ الملف ده اللي بيكسب.
- الوثيقة: `docs/superpowers/specs/2026-10-22-ibtekr-operation-system-design.md`
- الخطط: `docs/superpowers/plans/` (المرحلة صفر: `2026-10-22-phase-0-foundation.md`)
- سجل التنفيذ: `.superpowers/sdd/<plan>/progress.md` — لو هتكمّل خطة، اقراه الأول قبل أي حاجة.
- مشاكل معروفة مستنية مرحلتها (اللي فيها لحد دلوقتي اتحلت في المرحلة 10): `docs/superpowers/known-issues.md` — اقراه قبل ما تبدأ مرحلة.
- النشر الحي خطوة خطوة: `tools/deploy.md` (اقرا قسم الخطوة اللي محتاجها بس).
- سجل تعديلات الكتل: `docs/superpowers/blocks-log.md`. أرقام الـ migrations المحجوزة: `docs/superpowers/migration-numbers.md`. ملاحظات قديمة عن ترتيب البناء: `docs/superpowers/notes-old.md`.
- مشروع Supabase: `fsynculhaupcktzkfkdd` (eu-central-1). `app/config.js` فيه مفتاح الـ anon العام بس.

## القواعد العشر
1. الواجهة JavaScript عادي، من غير إطار عمل ومن غير build.
2. الكتل تحت `app/js/blocks/` ماتتعدلش غير بقرار مكتوب في الخطة، وبعد التعديل شغّل `npm run lock` واكتب سطر في `docs/superpowers/blocks-log.md` (الكتلة · التاريخ · الخطة وقرارها · إيه اتغيّر). `EDITED` في `tests/split.test.mjs` مع `tools/blocks.lock.json` بيمسكوا أي تعديل برّه القايمة.
3. أي كتابة بيانات لازم تعدّي على adapter (`app/js/adapter/`).
4. RLS على كل جدول، والصلاحيات بتتشيك بـ `has_perm`. وكل جدول جديد لازم له `grant` صريح لـ `authenticated`/`service_role` في الـ migration (المشروع الحي مابيمنح DML تلقائيًا؛ شوف `0004_grants.sql`، و`0006_dashboard.sql` — `alert_reads` واخد `select, insert` بس بالقصد — وآخر مثال `0007_orders.sql` بـ grants بقايمة أعمدة). وأي view في `public` بـ `with (security_invoker = true)`، وأي دالة `security definer` جديدة `revoke execute … from public, anon` + grant صريح لـ `authenticated`/`service_role`، وأي دالة بـ `set search_path` (Security Advisor — `0050` واختبار `rls_security_advisor` بيمسكوا ده؛ `email_for_identifier` و`login_gate` / `login_failed` (0102 — شاشة الدخول) بس لـ anon بالقصد).
5. مافيش أسرار في الكود (لا service key ولا باسوردات) — الأسرار في `.env` أو GitHub Secrets.
6. عربي RTL ولهجة مصرية في نصوص الواجهة زي البروتوتايب.
7. كل قاعدة عمل ليها اختبار.
8. قبل الرفع: `npm test` + `npm run e2e` + semgrep + مراجعة أمنية.
9. commit لكل مهمة.
10. ترتيب البناء = ترتيب القائمة الجانبية.

ملحوظة (صاحب المشروع، 26 أكتوبر): المهام تتنفذ **بالتوالي** — مهمة تخلص وبعدها اللي بعدها — ومن غير وكلاء متوازيين، والاقتصاد في استخدام Fable (التعديلات الصغيرة تتعمل في الجلسة نفسها من غير وكلاء منفّذين ولا مراجعين). **والقوة على قد الشغلانة** (صاحب المشروع، 26 ديسمبر — «رتّب القوة على حسب الحاجة اللي بتعملها عشان الرصيد ميخلص بسرعة»): الشغل الصغير في الجلسة نفسها من غير وكلاء، والوكيل لو لازم بموديل أخف (Haiku للبحث، Sonnet للشغل العادي) وأقوى موديل للمراجعة الكبيرة اللي صاحب المشروع يطلبها بس، والاختبارات اللي تخص التعديل محليًا والباقي على GitHub من غير ما المخرجات الطويلة تتقري.

**الشغل بيتقسم (صاحب المشروع، 28 ديسمبر):** إنستينكت (AI برّه Claude) بيكتب الكود الكبير باختباراته وصوره. والجلسات هنا بتراجع، وتصلّح الصغير، وتدمج، وتطبّق الـ migrations، وتنشر. تاسك كبيرة = سطر في قايمة الشغل وبريف كامل على Drive («Claude Brief» › «كلود فايلز»، وبيقراهم كل 10 دقايق)، وحزمه بتنزل في «إنستكت فايلز». **وأي طلب ليه بالقالب `docs/superpowers/brief-template.md`** (صاحب المشروع، 2 يناير: «لازم يكون لها جايد لاينز واضحة، سواء ديزاين أو كود»): المطلوب · الشكل · الكود · الاختبارات · برّه الطلب · خلصت لما. وأول خطوة في مراجعة أي حزمة `node tools/package-check.mjs --diff <الملف>`.

**كل حزمة من إنستينكت ليها ID ثابت، والنسخة في اسم الملف** (صاحب المشروع، 28 ديسمبر): الطلب `request-SF-004-v1.md` ومعاه `changes-SF-004-v1.diff`، والرد `answer-SF-004-v1.md`، وجوه كل ملف الـ ID والنسخة والكوميت اللي اتبنى عليه والتاريخ. قبل أي حزمة بص على `status.md` في «كلود فايلز»: اسم مش مطابق أو من غير ID = ماتبدأش واسأله. والنسخ القديمة في «أرشيف» جوه نفس الفولدر.

## إزاي تضيف قاعدة

- في ملف موضوعها، سطرين تلاتة: القاعدة نفسها («أي … جديد …») واسم الدالة أو الملف. القصة والتاريخ والأرقام في الخطة.
- هنا بس لو بتمشي على كل المواضيع.
- فرعك مفتوح من قبل 28 ديسمبر واتعارض في الملف ده؟ خد نسخة `main`، وانقل سطورك لملف موضوعها. الأوامر في `docs/superpowers/plans/2026-12-28-rules-light.md`.
- `tests/tools/rules-files.test.mjs` بيقف لو الملف ده عدّى 30 كيلوبايت أو 200 سطر، أو ملف موضوع عدّى 64 كيلوبايت، أو مسار في ملف موضوع مابقاش موجود. الملف كبر؟ اختصر القديم في سطره، أو اقسم الموضوع.

## أوامر التشغيل
```bash
npm install        # مرة واحدة
npm run serve      # الواجهة على http://localhost:4173
npm run demo       # «نسخة التعليقات»: نسخة للـ Artifact على الباك إند التجريبي → dist/demo (الملحوظة فوق)
npm test           # اختبارات node:test
npm run e2e        # Playwright على Supabase متقلّد (mock)؛ E2E_SUPABASE_LIVE=1 + E2E_* للمشروع الحقيقي
                   # الساعة في الـ e2e المتقلّد متحرّكة بأسابيع كاملة لأيام 11–21 من الشهر (tests/e2e/clock.mjs — «هذا الشهر» أول الشهر يوم واحد، وأقدم صف فيه عمره 10 أيام)
                   # الأيام في الـ e2e بتوقيت القاهرة في أي ساعة: صفحة الاختبار timezoneId = Africa/Cairo، وأي «النهارده / من N يوم / الساعة كذا»
                   # في الـ mock أو الـ spec من tests/e2e/cairo.mjs (cairoDay · cairoDayOf · cairoAt · cairoStamp · addDays) — مش toISOString().slice(0, 10)
                   # ولا setUTCHours ولا +2 ثابتة ولا توقيت الجهاز (tests/tools/e2e-days.test.mjs بيمسكها)
E2E_NOW=2026-11-30T23:30:00Z npm run e2e   # التشغيلة تبدأ من اللحظة دي بدل ساعة الجهاز (إعادة إنتاج فشل ساعة أو تاريخ معيّن — clock.mjs)
npm run db:test    # الـ migrations والـ RLS tests على Postgres محلي (DATABASE_URL)
npm run lock       # بعد أي تعديل معتمد في الكتل
npm run deno:check # type check لـ Edge Functions (Deno 2؛ في الـ sandbox السحابي: DENO_CERT=/root/.ccr/ca-bundle.crt)
npm run deno:test  # اختبارات woo-webhook / woo-sync (Woo وSupabase وهميين)
npm run names      # أي اسم محدش عرّفه في الواجهة أو الجسر (محتاج Deno على الـ PATH)
npm run semgrep    # نفس بوابة CI (p/javascript + p/secrets، ERROR)
```
`npm run split -- --force` بس لو قاصد تعيد توليد الكتل من البروتوتايب (بيمسح تعديلات `app/js/blocks/`).

## الفروع
`main` هو فرع الدمج؛ الجلسات السحابية بترفع على الفرع المحدد ليها.
