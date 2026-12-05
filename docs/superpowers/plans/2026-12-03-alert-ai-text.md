# «نص التنبيه» و«رسالة المبتكر» بالذكاء الاصطناعي (صفوت 3 ديسمبر — مافيش migration)

## الطلب (بنص صفوت)

> «حطلي امكانية كتابة نص التبية بالذكاء الاصطناعي»

## القرارات

1. **زرار «اكتب بالذكاء الاصطناعي»** جنب خانة «نص التنبيه» في فورم التنبيه (`IBNotifSettings.ruleForm` — قسم «قالب الرسالة»)، وجنب
   «رسالة المبتكر» لما «المبتكرين» في «المستلم» (`0213`). الضغطة بتفتح بوب أب التعليمات بتاع السيستم (`IBAIAsk` — «ابدأ التوليد» /
   «إغلاق»؛ زي أي كتابة بالذكاء الاصطناعي في السيستم)، والنتيجة بتتحط في الخانة نفسها — **مفيش حفظ لوحده**: الأدمن بيراجع ويدوس «حفظ».
2. **الخانة فيها كلام = إعادة كتابة** بنفس المعنى والمتغيرات اللي لسه مناسبة؛ **فاضية = كتابة من الأول** من اسم التنبيه والعنصر › النوع
   › الوضع (وأجزاؤه التانية لو «أكتر من عنصر»).
3. **المتغيرات من الكتالوج على السيرفر بس** (`IBNotifCatalog.varsOf(rule)` للفريق، و`MAKER_MSG_VARS` لرسالة المبتكر — من غير عميل ولا
   تليفون أبدًا): أي `{…}` تاني في رد الموديل بيتشال، ومفيش `< >`، و« · » بين أجزاء السطر، ولحد 6 سطور وحد الخانة (500 للفريق / 600
   للمبتكر — بيتقص على آخر سطر كامل). رسالة المبتكر لتنبيه عن مبتكر واحد في «فردي» بس (`makersFit`).
4. **`ai-content` action `alert`** — الأدمن بس (الافتراضي في `authorize`)، أمر خفيف `alert` في `COMMANDS` (الموديل الضعيف بتاع الشركة —
   `IBAIRouting` بنسخته)، وصف `ai_runs` بـ `assistant` / `template` وlabel «alert · ‹team | maker›» على سقف المحتوى الشهري؛ والمسودة
   والرد عمرهم ما يدخلوا log، والتعليمات زي أي تعليمات عضو (`memberNotes` — ≤ 500 من غير `<>`). «صرف الشهر» بيعدّه تحت «نص التنبيه».

## الملفات

- `supabase/functions/_shared/alert-write.js` (`parseAlertWrite` / `alertWriteRequest` / `cleanAlertWrite` / `MEAN`)
- `supabase/functions/ai-content/index.ts` (`alertWrite`) · `supabase/functions/_shared/ai-routing.js` + `app/js/pages/ai-routing.js` (`alert`)
- `app/js/adapter/ai.js` (`IBAI.alertText` — سطر `activity_log` `assistant.alert` بالنوع بس) · `app/js/pages/notif-settings.js` (الزرارين `[data-nr-ai]`) ·
  `app/css/settings.css` (`.nr-ai-row`)

## الاختبارات

`tests/functions/alert-write.test.mjs` · `tests/functions/ai-routing.test.mjs` (15 أمر) · Deno `ai-content` (`alert`: الأدمن بس، الموديل الخفيف،
المتغيرات من الكتالوج، صف `ai_runs` من غير المسودة) · `tests/e2e/alert-ai-text.spec.mjs` (الزرار → التعليمات → الخانة اتملت من غير حفظ ثم
«حفظ»؛ رسالة المبتكر؛ سقف الـ AI) · `tests/e2e/ai-routing.spec.mjs`.

## النشر

`tools/deploy.md` §2.7.201 — `ai-content` بس (الصفحة مع `main`).
