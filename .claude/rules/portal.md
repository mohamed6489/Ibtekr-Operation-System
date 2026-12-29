---
paths:
  - "app/portal/**"
  - "app/portal.html"
  - "app/js/pages/portal*.js"
  - "app/js/pages/portal-v2/**"
  - "app/css/portal*.css"
  - "app/js/adapter/portal-requests.js"
  - "supabase/functions/portal/**"
  - "supabase/functions/_shared/portal.js"
  - "supabase/functions/_shared/portal-welcome.js"
---

# بوابة المبتكر

**مفيش تغيير في البوابة من غير ما تسأل صاحب المشروع الأول** (قراره، ديسمبر 2026).

**اقرا معاه لو شغلك وصل له:** دخول المبتكر (`vendor_logins`) في `makers.md`.

- **بوابة المبتكر — النسخة التانية (الشاشات الست) وصفحة «بوابة المبتكرين»** (صفوت 23 ديسمبر — `0287` · `0288` · `0289`): الخطة `docs/superpowers/plans/2026-12-23-maker-portal-v2.md` (القرارات 1–16). البوابة `app/portal/index.html` (لينكها `…/portal/` من غير `.html`، و`portal.html` القديمة بتحوّل عليها بكل اللي بعد `#` ومابتتشالش — القرار 16): الدخول `portal.js` ثم الشاشات `app/js/pages/portal-v2/` (`data.js` = ردود الـ Edge Function `portal` بشكل الشاشات، `app.js` = الشاشات — هو المصدر دلوقتي، مفيش build)؛ وصفحة الفريق `app/js/pages/portal-admin.js` (`IBPages.register('portal')` — الطلبات · المستخدمين · الإعدادات، والقرار `portal_request_decide` للي في «مين يوافق»). **مفيش أي بيانات عميل في البوابة غير المحافظة، ولا نسبة ولا عمولة** («سعر المبتكر» من `makerPriceOf` على السيرفر)؛ **وأي تغيير من المبتكر = طلب** (`request_create` — `requestInput` / `requestNote` بيرفضوا الأرقام الطويلة) غير حالة السطر والباسورد. **أي حالة سطر جديدة المبتكر يشوفها تعدّي على `IBPortalData.statusOf` ولونها في `IB.STATUS_TONE`، وأي حالة يقدر يحطها = `MAKER_SET` / `MAKER_FROM` + `lineStatusOk` على السيرفر + `ST_DD` في `app.js`؛ وأي نوع طلب جديد = `REQ_KINDS` + `requestInput` + `RQ` (`app.js`) + `KINDS` (`portal-admin.js`) + `PREQ_KIND` (`agent-ready.js`) + `KIND` (`notify/rules.ts` — `makers.portal`)؛ والهيدر فوق أي شريط ثابت في البوابة (`z-index` 30 — الشرايط تحت 30).** **و`ui-rhythm.spec.mjs` مابيمشيش على البوابة (صفحة لوحدها): أي شاشة أو شريط جديد فيها يعدّي على `tests/e2e/portal-rhythm.spec.mjs` — محتوى الشريط الثابت على حافة عنوان كارته (`--edge`)، والصفحة هي اللي بتنزل مش قايمة جوه بوكس؛ وأي كلاس جديد فيها مايكونش مستخدم في `app.css` لحاجة تانية (القرار 14).** **ومفيش تاريخ ولا شهر ولا ساعة مكتوبين في شاشاتها: كله وقت العرض، واللحظة بيوم القاهرة (`cairoDay` / `day`)، والأوردرات من `ordersFrom` (الشهر الحالي والخمسة اللي قبله — القرار 15).** النشر: `tools/deploy.md` مش فيه — الخطوات في آخر الخطة.

**T4 — بوابة المبتكر:** `app/portal/index.html` (كانت `app/portal.html`) + `js/pages/portal.js` (الكتلة 32 بتاعة الـ v6) على Edge Function `portal` (`verify_jwt = false`) — المبتكر **مش** عضو Supabase Auth: الدخول عبر `vendor_login_check` (مقارنة بالـ digest، 5 محاولات = قفل 15 دقيقة، مجهول/غلط/موقوف/من غير باسورد كلهم «wrong»)، توكن HS256 بتاع البوابة (Vault `app_portal_jwt`، 12 ساعة، الهيدر `x-portal-token`، بيموت مع تغيير الباسورد أو إيقاف الحساب)، أول دخول بيجبر باسورد جديد (`vendor_login_set_own` → `own_password` و`vendor_login_reveal` بترجّع null للفريق)، «نسيت الباسورد» بإيميل Resend ولينك `#portal-reset/<token>` (hash بس، 30 دقيقة، مرة واحدة)، واللي بيشوفه: بياناته والبراندات والبنك مطموس، سطور أوردراته (90 يوم بقاعدة التأخير) من غير أي بيانات عميل، حسابه («الصافي» من Dokan والحركات) وآخر 3 طلبات سحب، وطلب تعديل البنك = تذكرة لـ «الحسابات» باسم «بوابة المبتكر». لينك البوابة في درج المبتكر («بيانات الدخول»). **T5:** CLAUDE.md اتنضّف من «قريبًا» القديمة (قرار 12).

- **طلب السحب من البوابة = طلب سحب على Dokan مستني** (صفوت 29 ديسمبر): `request_create` ← `withdrawOnDokan` ← `dokanWithdraw`، وطلب البوابة بيتقفل «اتنفّذ» برقمه، واللي وقّفه بيسيبه مستني للفريق. الخطة `docs/superpowers/plans/2026-12-29-maker-balance-after-push.md` القرار 2.
- **رسالة الدخول على الواتساب (PW-001 · `0410`، 29 ديسمبر — `docs/superpowers/plans/2026-12-29-portal-welcome.md`):** أي باسورد مؤقت بيعدّي على `vendor_login_set_password`، وهي اللي بتعلّم `welcome_due` (`new` / `reset`)، و`notify/welcome.ts` هو اللي بيبعتها من رقم المبتكرين في الدقيقة (على الـ poke `fast: 'portal'`، وبتعويض في اللفة الكاملة). الزرار اليدوي `vendor_login_welcome_request` بيعلّم الصف بنفسه، فبيشتغل حتى لو مفتاح النوع مقفول. **الباسورد مابيطلعش غير في الرسالة نفسها** (`vendor_login_temp_for_send` لـ `service_role` بس) — ممنوع في log أو `activity_log` أو `sync_state` أو رد أي دالة تانية. **النصوص في `IBPortalWelcome`** (نسختين بالحرف: `app/js/pages/portal-welcome.js` و`supabase/functions/_shared/portal-welcome.js`، وبيتقارنوا في `tests/domain/portal-welcome.test.mjs`)، والنتيجة بترجع على الصف من تريجر `cs_messages_welcome_result`.
