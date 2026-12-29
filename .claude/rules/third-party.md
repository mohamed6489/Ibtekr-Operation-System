---
paths:
  - "app/js/pages/thirdparty*.js"
  - "app/js/adapter/thirdparty.js"
  - "app/css/thirdparty.css"
  - "app/thirdparty-callback.html"
  - "supabase/functions/_shared/thirdparty-*.js"
  - "supabase/functions/_shared/tp-*.js"
  - "supabase/functions/thirdparty/**"
  - "supabase/functions/_test/jumia.ts"
  - "supabase/migrations/0329_thirdparty.sql"
  - "supabase/migrations/0353_tp_pull_state.sql"
  - "supabase/tests/rls_thirdparty.sql"
  - "supabase/tests/rls_tp_*.sql"
  - "tests/**/thirdparty*.mjs"
  - "tests/**/tp-*.mjs"
---

# الطرف التالت — أمازون · نون · جوميا · Etsy

**اقرا معاه لو شغلك وصل له:** كروت الربط في `settings.md` · صفحة الأوردرات في `orders.md` · الأسعار والنسب في `accounts.md`.

القرارات وتفاصيل الحزم: `docs/superpowers/plans/2026-12-28-third-party.md` (T1 = `0329_thirdparty` · T2 = `0353_tp_pull_state` · T1b من غير migration).

- **الصفحة والمتاجر الأربعة** (T1، صفوت 28 ديسمبر — `0329`): كل كتابة من `IBThirdParty` (`app/js/adapter/thirdparty.js`) على RPCs `tp_*` بصلاحية `thirdparty.manage`، والمفاتيح من «الإعدادات › الربط بالمنصات» بس. سعر المتجر والهامش بيكتبهم المدير (`tp_price_set`) — **سحب المتجر عمره ما يكتبهم**.
- **سحب منتجات جوميا ومطابقتها** (T2، صفوت 28 ديسمبر — `0353`): الدالة `thirdparty` بتقرا كتالوج المتجر (قراية بس) وبتطابقه بـ `IBThirdPartyRules.matchOf` (SKU ← باركود ← اسم؛ الاسم لوحده «محتاجة مراجعة»)، والصفحة كلها بتتكتب بجملة واحدة `tp_pull_write` **الداتابيز هي اللي بتقرر فيها**: صف الأدمن أكّده أو ربطه بإيده (`confirmed_at`) أو رفضه (`link_refused`) السحب بيحدّث اسمه وصورته بس. الدورة ممكن تاخد كذا ضغطة (`tp_pull_state.cycle_at`)، واللي ماظهرش في الدورة كلها «اتشال من المتجر» (`tp_pull_gone`) من غير مسح. **أي سحب متجر جديد يكتب بـ `tp_pull_write` (مش `upsert` من الدالة)، وأي قرار جديد لعضو على صف متجر ياخد شرطه جوه نفس الجملة، وأي عمود المدير بيكتبه بإيده يفضل برّه السحب.**
- **الربط بإيده** (`tp_product_link_ref`): سجل من `products` بس (مش تركيبة ولا ممسوح ولا النسخة العربي لمنتج إنجليزي)، والتركيبة تركيبة المنتج ده — والسيرفر بيتشيّك. البحث في البوب أب `IBProductFind`، والتركيبات من `tp_product_variations` (المتصفح مابيقراش `raw`). «فك» صف متسحوب بـ `tp_product_unlink_ref` — `tp_product_unlink` للصفوف اليدوية بس.
- **«المتجر» على الأوردر** (T1b، صفوت 28 ديسمبر — الكتلة 29): الاسم من `soldOnLabel(o.soldOn)` بس، واللي مااتقراش «—» مش «الموقع». وعناصر ⋮ لأوردر المنصة من `actionsOf` بأسبابها، واللينك صف واحد من `IBThirdParty.orderRef` لما ⋮ تتفتح. **أي منصة نبدأ نبعتلها حالة الأوردر: مفتاحها يدخل `STATUS_SENT` (النسختين) مع دالة الإرسال بتاعتها، مش قبلها.**
- **شروحات المعلم لسه ناقصة:** `tp.*` في `IBTeacher.GROUPS` من غير شرح في `TOURS` — حزمة لوحدها.

النشر: `0353` قبل الدمج، ثم `thirdparty` من `main`.
