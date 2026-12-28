---
paths:
  - "supabase/migrations/**"
  - "supabase/tests/**"
  - "tools/db-test.sh"
  - "tools/rls-live.sh"
  - "app/js/adapter/activity.js"
---

# قاعدة البيانات — الأعمدة المقفولة، سجل النشاط، والمسح الكامل

**اقرا معاه لو شغلك وصل له:** القاعدة 4 في `CLAUDE.md` هي الأساس · التنضيف التلقائي والنسخة الاحتياطية في `sync-usage.md` · أرقام الـ migrations في `docs/superpowers/migration-numbers.md`.

ملحوظة: `IBActivity.LOGGED_PREFIXES` في `app/js/adapter/activity.js` هي اللي بتحدد أنهي أحداث `K.logEvent` توصل `activity_log` (بادئات: `auth.` و`dashboard.` و`profile.2fa.` و`vendor.` و`accounts.` و`product.` و`cs.` و`inventory.` و`ticket.` و`hr.` و`mkt.`؛ وأحداث بالاسم بالظبط في `LOGGED_ACTIONS`: `order.status`, `order.confirm`, `order.patch`, `suborder.status`, `suborder.waybill`, `suborder.pulled`, `order.rating`, `order.delete` — عشان أحداث الكتلة 22 التجريبية ماتوصلش — و`suborder.delete` (قرار 54 في المرحلة 13) و`profile.password` / `profile.edit` (تغيير كلمة المرور / بياناتي، بالاسم بس))؛ كل مرحلة بتربط صفحة ببيانات حقيقية بتضيف البادئة بتاعتها هناك.

ملحوظة: أعمدة `raw` في `orders`/`order_items`/`sub_orders` لـ `service_role` بس، و`customer_phone` بيتقرا مطموس عبر `orders_v` بس؛ الواجهة بتطلب أعمدتها بالاسم (`select=*` على الجداول دي بيترفض). المزامنة (Edge Functions) بتكتب الجداول مباشرة بـ service_role.

ملحوظة («امسح كل حاجة» بالفريق والملفات — 18 نوفمبر، `0134` / `0135` / `0136`؛ النشر `tools/deploy.md` §2.7.117 خطوة 4 — صاحب المشروع: «التصفير يبقي فيه كل حاجة ف السيستم ك بيانات حتي الادوار و اعضاء الفريق ك ايميلات و بياناتهم و ملفاتهم انما الادوار الثابتة ف هيا زي ما هيا»، والإعدادات والربط «تفضل زي ما هي»): `team_wipe(p_confirm, p_dry)` (الأدمن aal2 بنفس الجملة) بيمسح كل الأعضاء من `auth.users` ما عدا اللي بيمسح والأونر `M01` — أي عمود FK لـ `profiles` مش cascade بيتفضّى (أو صفه بيتمسح لو `not null`؛ عمود قاعدة جدوله ماسكاه = الصف بيتمسح بدل ما يتفضّى، وصف مايتمسحش — زي كشف مرتبات مقفول — = `blocked` من غير ما حد يتمسح؛ ومستندات الموظفين `hr_documents` كلها بتتمسح مع الفريق، فالبيانات قبل الفريق)، والأدوار `is_system = false` بتتمسح (الأعضاء الفاضلين عليها بيروحوا «مشاهد»، وقواعدها وطلباتها ومساعدها للإدارة)، والأدوار الثابتة بتفضل؛ والملفات عبر team-admin `files_wipe` (Storage API على `wipe_files_plan` — buckets البيانات `wipe_file_buckets()`؛ `settings` و`company-docs` و`marketing/templates/` بيفضلوا). **أي bucket بيانات جديد يتضاف لـ `wipe_file_buckets()` في migration جديد.** **وأي `DELETE` / `UPDATE` في دالة لازم يبقى فيه `WHERE` (`where true` للجدول كله)** — طلبات الـ API شغّالة بـ `pg_safeupdate` وبيرفضه حتى جوه الدالة (`0137` — «امسح كل حاجة» وقف بسببه؛ `tests/tools/safeupdate.test.mjs` بيمسكه). **وتنبيهات المساعدين (`ai_agent_notes`) في قسم «السجلات» (`0138`)** — أي جدول جديد بيظهر في الجرس أو الشاشة كبيانات يتضاف لقسمه في `data_wipe_map()` عشان السيستم يبان جديد بعد المسح. **والموقع المربوط بأسرار Supabase (من قبل صفحة الإعدادات) بيبان «متصل» في «الربط بالمنصات» و«فصل» عليه = `integrations.off.woo` (`0139`) — من غيره المزامنة كل 15 دقيقة بترجّع بيانات الموقع بعد المسح؛ والـ cron وهو مفصول `skipped/not_linked` من غير صف خطأ (woo-sync)، و`notify` مابيكتبش تذكير مرتبات من غير موظفين — أي تذكير جديد في المحرك يستنى إن فيه بيانات يتكلم عنها (قرار 9 في خطة data-real). وwoo-webhook بيتجاهل إرسالية `X-WC-Webhook-Source` بتاعتها موقع غير المربوط (`sameSite` — قرار 10) فالـ staging مابيدخلش بيانات بعد الربط بالموقع الحقيقي.** الاختبار `supabase/tests/rls_team_wipe.sql` وDeno team-admin و`tests/e2e/data-page.spec.mjs`.
