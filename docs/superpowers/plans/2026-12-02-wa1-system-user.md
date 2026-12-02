# واتساب 1 — الربط بتوكن System User (2 ديسمبر)

**الطلب (صاحب المشروع):** رقم خدمة العملاء `+20 10 40353675` على Coexistence يتربط من السيستم بتوكن System User دايم، من غير ما يدوّر على أرقام تعريف في Meta، ومع طلب المحادثات القديمة وجهات الاتصال.

**اللي حصل على Meta (1–2 ديسمبر):** Embedded Signup عدّى `#3441073` (الرقم كان على صندوق Meta Business Suite) و`#3441106` (Automatic Events)، ووقف عند **`#3441128`** — حساب WhatsApp في نفس الـ Business Portfolio بتاع التطبيق «ibtekr Ops»، فـ Meta مش هترجّع كود للسيستم أبدًا. الرقم Connected في WhatsApp Manager، والـ System User «ibtekr ops» اتدّاله الحساب بـ Everything وتوكن Never بالصلاحيات `whatsapp_business_messaging` / `whatsapp_business_management` / `business_management` (+ الإعلانات).

## القرارات
1. **`connect_token` ياخد التوكن لوحده** — الـ WABA من `debug_token` (توكن التطبيق، وإلا التوكن نفسه): صلاحيات WhatsApp وإلا حسابات الـ Portfolio اللي في `business_management` (`owned_` / `client_whatsapp_business_accounts` — قراية بس)؛ توكن ميت = `bad_token`، ومفيش حساب = `no_account`.
2. **الرقم:** المكتوب بالإيد، أو الوحيد، أو الوحيد على تطبيق WhatsApp Business؛ غير كده `{ result: 'choose', numbers }` (الرقم والاسم والـ WABA بس) والصفحة بتسأل وتبعت نفس التوكن تاني بالرقم — التوكن في الذاكرة بس لحد الاختيار، والخانة بتتفضى بعد أول نداء.
3. **رقم على التطبيق (`is_on_biz_app`)** بيطلب جهات الاتصال ثم المحادثات القديمة زي `connect_callback`؛ الرفض (بعد 24 ساعة من الربط على Meta) بيتسجل بكوده في `cs_channels.wa1.meta` وبيتقال في الصفحة، والربط بيفضل. الرقم التجريبي من غير طلب.
4. **الصفحة** `wa-connect.html`: «ربط بتوكن System User» بالخطوات وخانة التوكن بس، والرقمين تحت «متقدّم»؛ القسم بيظهر حتى لو Embedded Signup مش متظبط على السيرفر.
5. **مفيش كتلة اتعدّلت** — زرار «اطلب المحادثات القديمة تاني» (الكتلة 20) وكارت «الربط بالمنصات» (الكتلة 17) شغّالين للربط ده زي ما هم. واتساب 2 و`wa3` والجسر مااتلمسوش.

## الملفات
`supabase/functions/_shared/cs-whatsapp.js` (`businessIdsOf` / `tokenValidOf` / `idsOf` / `pickNumber` / `waPath.businessWabas`)، `supabase/functions/cs-whatsapp/index.ts` (`wabasOfToken` / `connectToken`)، `app/wa-connect.html`، `app/js/pages/wa-connect.js`.

## الاختبارات
Deno `cs-whatsapp/index_test.ts` (التوكن لوحده · الـ Portfolio · `choose` · `bad_token` / `no_account` · الطلب ورفضه · `sync`)، `tests/functions/cs-whatsapp.test.mjs`، و`tests/e2e/cs.spec.mjs` («2 Dec (#3441128)»).

## النشر
`tools/deploy.md` §2.7.18 — `cs-whatsapp` بس والواجهة بالدمج؛ مافيش migration ولا أسرار.
