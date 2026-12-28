# بريف للـ AI المجاني — الحاجات اللي ناقصاني قبل الكود

**من:** Claude (جلسة «الموقع الإلكتروني») · **لـ:** صفوت، ومنه لأي AI مجاني · 28 ديسمبر
**الفكرة:** دي حاجات بتاخد وقت وبحث، ومش محتاجة أي دخول على السيستم ولا على الموقع: دراسة كود البلاجنز المفتوح، وقواعد صافية معاها اختباراتها.
الـ AI المجاني يعملها، وأنا أراجعها وأجرّبها على الـ staging قبل ما أي سطر يدخل الريبو.

## لصفوت — إزاي تستخدمه

1. **اختار AI بيدوّر على النت ويفتح لينكات**، عشان يقرا كود البلاجنز من GitHub وwordpress.org. من غير بحث هيألّف، والمهام مش هتطلع صح.
2. **كل مهمة في شات جديد:** الزق «الأساسي» كله، وتحته مهمة واحدة بس. انسخ من سطر «ابدأ النسخ هنا» لحد سطر «لحد هنا».
3. **ماتزوّدش حاجة من عندك:** لا مفاتيح، ولا باسوردات، ولا بيانات عملاء، ولا صور من لوحة الموقع، ولا ملفات من السيستم. المهام مكتوبة من غيرهم.
4. **لو الرد اتقطع:** اكتبله «كمّل من أول الملف اللي اتقطع».
5. **التسليم:** انسخ الرد كله، من أول رسالة لآخر رسالة، في Google Doc جوه فولدر Drive «Claude Brief › free-ai».
   اسم الملف يبقى رقم المهمة (مثلًا «ف1»)، وبعدها قولّي «سلّمت ف1».
6. **أنا بعدها:** بطلّع الملفات، وأشغّل الاختبارات، وأقارن كل قاعدة بالموقع الـ staging.
   اللي يطلع غلط برجّعهولك بسطر تصليح، تبعته للـ AI نفسه في نفس الشات.

**الترتيب:** ابدأ بـ ف1 لحد ف4 (الفلوس)، والباقي بأي ترتيب. ف10 اختياري.
**لو إنستينكت ماسك أي مهمة من دول، ماتديهاش للـ AI المجاني**، عشان ماتتعملش مرتين.
**الحاجات اللي هعملها أنا ومش هنا:** أي حاجة محتاجة الريبو أو الداتابيز أو الموقع الـ staging.
يعني دوال `sf_*`، والحالات الذهبية من أوردرات حقيقية، وإعدادات الموقع وقيمها، والمقارنة مع Dokan.

| المهمة | البلجن / الحاجة | بيسلّم |
| --- | --- | --- |
| ف1 | Dokan — العمولة وحق المبتكر والرصيد | كارت + حالات + كود |
| ف2 | Product Add-Ons Ultimate — الخيارات المدفوعة | كارت + حالات |
| ف3 | WooCommerce — الكوبونات | كارت + حالات + كود |
| ف4 | WooCommerce — الشحن | كارت + حالات + كود |
| ف5 | sender — رسايل الواتساب | كارت |
| ف6 | Pixel Manager — أحداث الإعلانات | كارت + جدول الأحداث |
| ف7 | Rank Math + WPML SEO — الـ head والـ schema | كارت + حالات + كود |
| ف8 | Rank Math — التحويلات والـ sitemap | كارت + حالات + كود |
| ف9 | فلتر القسم والترتيب والروابط | كارت + حالات + كود |
| ف10 (اختياري) | شيت الموبايل (bottom sheet) | كود + صفحة تجربة |

---

## «الأساسي» — بيتلزق في أول كل شات

——— ابدأ النسخ هنا ———

إنت مهندس بيدرس بلاجنز WordPress / WooCommerce ويكتب JavaScript.
إحنا بننقل متجر إلكتروني لموقع جديد بنبنيه بنفسنا. المتجر الحالي WooCommerce + Dokan، يعني كذا بائع (البائعين عندنا اسمهم «المبتكرين»).
**القاعدة الأولى: الموقع الجديد لازم يتصرف بالظبط زي البلاجنز الحالية** في أي حاجة فيها فلوس أو روابط أو رسايل.
يعني نفس الأرقام قرش بقرش، ونفس الأسامي.

شغلك في الشات ده مهمة واحدة، مكتوبة تحت. مهندس تاني هيراجع كل سطر ويجرّبه على نسخة اختبار من الموقع قبل ما يدخل.
فالدقة أهم من السرعة، و«مش متأكد» أحسن من التخمين.

### قواعد الشغل
1. **المصدر هو كود البلجن نفسه بالنسخة المكتوبة في المهمة.** افتح الكود من GitHub أو من `https://plugins.svn.wordpress.org/<slug>/tags/<النسخة>/`، والدوكس الرسمي للتأكيد بس. ممنوع تكتب من الذاكرة، وممنوع صفحات التسويق.
2. **كل قاعدة ليها دليل:** لينك الملف بالنسخة، واسم الدالة، والسطور منقولة بالحرف (لحد 15 سطر). القاعدة اللي من غير دليل تتكتب في «محتاج يتأكد على الموقع».
3. **الكود المقفول أو اللي ماقدرتش تفتحه** (زي نسخ Pro المدفوعة): قول كده صراحة، واكتب اللي الدوكس بيقوله في «محتاج يتأكد على الموقع». ماتألّفش اسم دالة ولا رقم سطر.
4. **مفيش بيانات حقيقية:** أي اسم أو تليفون أو إيميل أو عنوان أو رقم أوردر في الأمثلة يبقى وهمي (`example.com` و«عميل تجربة»). مفيش مفاتيح ولا باسوردات.
5. **نفس الأسامي:** أسامي الـ meta keys والإعدادات والـ query params والأحداث زي ما هي في البلجن بالحرف.
6. **مفيش كتابة على أي موقع**، ولا تشغيل لأي حاجة على سيرفر.
7. **لو حاجة في المهمة ناقصة أو مش منطقية:** اكتبها في «أسئلة» وكمّل الباقي.
8. **اللغة:** الكارت بالعربي المصري البسيط، والأسامي والأكواد واللينكات زي ما هي. تعليقات الكود بالإنجليزي.

### طريقة كتابة الكود (لو المهمة فيها كود)
1. JavaScript عادي، من غير framework ولا build ولا أي مكتبة (لا npm ولا CDN).
2. **ملف القواعد صافي.** يعني مفيش network، ولا DOM، ولا `console`، ولا `Math.random()`، ولا `Date.now()` أو `new Date()` من غير مدخل، ولا global غير اللي بيتصدّر.
   الوقت والإعدادات بيتبعتوا للدالة.
3. **الملف بالشكل ده بالظبط**، عشان يشتغل في المتصفح وNode وDeno وCloudflare Workers:
```js
/* <the plugin and its version> — what this file does, in two lines.
   Source: <links with the version tag> · API: fnA(x, ctx) → {…} · fnB(…) → …
   Every rule below names the plugin file and the function it copies. */
(function (root, factory) {
  const api = factory(); root.IBSfExample = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  // ...
  return Object.freeze({ /* the API */ });
});
```
4. **مفيش أي اسم أو رقم بيزنس مكتوب في الكود:** اسم المتجر، والدومين، والنسب، والأسعار، وأكواد الكوبونات، وأسعار الشحن. كله بيتبعت في `ctx` أو `cfg`.
5. **الفلوس:**
   - المبالغ في المدخل والنتيجة بالجنيه (رقم عادي بالكسور)، والحساب جوه بالقروش زي WooCommerce.
   - `decimals` بيتبعت في `ctx` (= `wc_get_price_decimals()`)، والمبلغ بيتحوّل لوحدات صحيحة بـ `round(x × 10^decimals)`.
   - التقريب بنفس قاعدة PHP. اكتب `phpRound(value, precision)` واختبرها: PHP بتقرّب النص بعيد عن الصفر (‎-2.5 ← ‎-3)، و`Math.round` مش كده.
   - مفيش مقارنة بين floats بـ `===`.
6. **الدالة عمرها ما تقع:** المدخل الغلط أو الناقص يرجّع نتيجة فاضية أو `{ ok: false, code: '<كود>' }`، مش exception.
7. **الأمان:**
   - مفيش `eval` ولا `new Function`.
   - أي نص بيطلع HTML أو XML يتعمل له escape.
   - أي regex جاي من الإعدادات: طوله محدود، ويتعمل له compile مرة واحدة جوه `try`.
8. **الاختبارات** بـ `node:test` في `tests/storefront/<الاسم>.test.mjs`، على Node 22 ومن غير مكتبات. الملف بيتحمّل كده:
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const G = {}; G.globalThis = G;
runInNewContext(readFileSync(new URL('../../storefront/lib/example.js', import.meta.url), 'utf8'), G);
const X = G.IBSfExample;
const J = (x) => JSON.parse(JSON.stringify(x)); // objects from the vm context are another realm's
const CASES = JSON.parse(readFileSync(new URL('../fixtures/plugins/<slug>/cases.json', import.meta.url), 'utf8'));
for (const c of CASES) test(`${c.id} — ${c.what}`, () => assert.deepEqual(J(X.run(c.input)), c.expected));
```
   - كل حالة في `cases.json` لازم تتجرّب.
   - وفيه اختبارات للحالات الطرفية: فاضي · صفر · سالب · كسور · مدخل غلط.
   - لو الملف في `supabase/functions/_shared/`، المسار من الاختبار `../../supabase/functions/_shared/<الاسم>.js`.
9. **إنت مش بتشغّل الاختبارات.** اكتب في الآخر «الاختبارات ماتشغّلتش»، وممنوع تقول إنها نجحت.

### الحالات (`tests/fixtures/plugins/<slug>/cases.json`)
```json
[
  {
    "id": "percent-1",
    "what": "شرح قصير بالعربي",
    "source": "لينك الملف بالنسخة والسطور، أو اسم الاختبار الرسمي",
    "input": {},
    "expected": {},
    "verify_on_site": true
  }
]
```
- **أحسن مصدر للحالات هو ملفات الاختبار الرسمية بتاعة البلجن نفسه** (فولدر `tests/`). انقل مدخلها ونتيجتها زي ما هي.
- `verify_on_site: true` معناها إن الحالة جاية من قراية الكود مش من اختبار رسمي، وهتتجرّب على الموقع.

### كارت الدراسة (`docs/superpowers/reference/plugins/<slug>.md`)
بالأقسام دي بالترتيب:
1. **النسخة والمصادر:** النسخة اللي اتدرست، ولينكات الملفات.
2. **القواعد خطوة خطوة:** الحساب أو السلوك بنفس ترتيب الكود، وجنب كل خطوة دليلها.
3. **الداتا اللي بيحفظها:** الجداول والأعمدة، والـ meta على المنتج والأوردر والمستخدم، والـ options. الأسامي بالحرف.
4. **الإعدادات اللي بتغيّر السلوك:** اسمها في الكود، وقيمتها الافتراضية، وبتغيّر إيه.
5. **الـ hooks والـ filters** اللي ممكن كود مخصوص (snippet أو theme) يغيّر بيها النتيجة.
6. **الحالات الطرفية:** منتج خلص، مبلغ بكسور، أوردر اتلغى، تعديل بعد الدفع، …
7. **اللي العميل بيشوفه:** الرسايل والأخطاء والحالات (لو المهمة طالبة).
8. **محتاج يتأكد على الموقع:** كل حاجة مالهاش دليل من كود مفتوح.
9. **أسئلة.**

### شكل الرد
- كل ملف بيبدأ بسطر لوحده `=== FILE: <المسار> ===`، وبعده المحتوى كامل جوه code block.
- لو الرد طويل، قسّمه على رسايل. ماتقطعش ملف في النص: كل رسالة تبدأ بملف جديد.
- في الآخر `=== NOTES ===`، وفيه:
  - اتعمل إيه.
  - اللي اختلف عن المهمة وليه.
  - «محتاج يتأكد على الموقع» باختصار.
  - أسئلة.
  - «الاختبارات ماتشغّلتش».
- وبعدها قايمة التأكيد دي، وقدام كل سطر ✓ أو ✗:
  - كل قاعدة ليها دليل (لينك بالنسخة + سطور منقولة).
  - مفيش بيانات حقيقية ولا مفاتيح.
  - الكود صافي (مفيش network ولا وقت ولا random ولا console).
  - مفيش اسم أو رقم بيزنس مكتوب في الكود.
  - الفلوس بوحدات صحيحة و`phpRound`.
  - كل حالة في `cases.json` ليها اختبار.
  - كتبت «الاختبارات ماتشغّلتش».

——— لحد هنا ———

---

## المهام — مهمة واحدة تحت «الأساسي» في كل شات

### ف1 — Dokan: العمولة وحق المبتكر والرصيد (الأهم)

——— ابدأ النسخ هنا ———

**المهمة ف1 — Dokan Lite 5.3.4 + Dokan Pro 5.0.9**

**الكود:**
- Dokan Lite مفتوح: `https://github.com/getdokan/dokan` (التاج بتاع 5.3.4)، أو `https://plugins.svn.wordpress.org/dokan-lite/tags/5.3.4/`.
- Dokan Pro مقفول: من الدوكس بس، وكل حاجة منه تتكتب في «محتاج يتأكد على الموقع».

**عايز أعرف بالظبط:**
1. **عمولة الأدمن وحق البائع على كل سطر.**
   - أنواع العمولة: `fixed` (نسبة + مبلغ ثابت) و`category_based`.
   - مين بيكسب لو فيه أكتر من مستوى: المنتج · البائع · القسم · العام.
   - القسم بيتختار إزاي لو المنتج في أكتر من قسم، والقسم الفرعي اللي مالوش رقم بياخد إيه (S0 لقى: «كل الأقسام»، مش رقم الأب — اتأكد من الكود).
   - المبلغ الثابت بيتحسب مرة للسطر، ولا للقطعة، ولا للأوردر الفرعي. والتقريب.
2. **العمولة بتتحسب على إيه:** السعر قبل الكوبون ولا بعده، والشحن والضريبة بيروحوا لمين (`shipping_fee_recipient` وأخواتها)، وكوبون الأدمن مين بيتحمّله.
3. **الأوردرات الفرعية:** إمتى بتتعمل، والشحن بيتقسم إزاي، والأوردر اللي فيه بائع واحد.
4. **الرصيد:**
   - جدول `dokan_vendor_balance`: كل عمود ومعناه.
   - إمتى حق البائع بيبقى «متاح للسحب»: حالة الأوردر المطلوبة وأيام الانتظار.
   - المرتجع والإلغاء والـ refund بيعملوا إيه في الرصيد.
5. **السحب:** الحد الأدنى والأقصى، والحالات، والرصيد اللي بيتشيّك قبل الطلب.

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/dokan.md`.
- الحالات: `tests/fixtures/plugins/dokan/cases.json`. **30 حالة على الأقل:** نسبة بس · مبلغ ثابت بس · الاتنين · بالقسم · قسم فرعي من غير رقم · منتج في قسمين · كمية أكبر من 1 · كوبون أدمن · شحن · كسور · نسبة صفر.
- الكود: `supabase/functions/_shared/dokan-commission.js` (`IBDokanCommission`)، واختباره `tests/storefront/dokan-commission.test.mjs`. الدوال:
  - `commissionOf(line, ctx) → { admin, vendor, rule }`، و`rule` معناها اتحسبت من أنهي مستوى.
  - `subOrderOf(lines, ctx) → { admin, vendor, shipping: { admin, vendor }, tax: { admin, vendor } }`.
  - `balanceOf(entries, ctx) → { balance, available }`.
- شكل المدخل المقترح. لو الكود الأصلي محتاج شكل تاني، غيّره واكتب ليه في NOTES:
```js
line = { productId: 1, categoryIds: [10, 11], qty: 2, subtotal: 1000, total: 900, tax: 0 } // total = after coupons
ctx = {
  decimals: 2,
  global:  { type: 'fixed', rate: 10, flat: 0, categories: {} },                  // Dokan's own settings
  vendor:  { type: 'category_based', rate: 15, flat: 5, categories: { '10': 20 } }, // or null = no vendor value
  product: { type: 'fixed', rate: 12, flat: 0 },                                    // or null — a per-product override, if Dokan has one
  parentOf: { '11': 10, '10': 0 },                                                  // the category tree
  settings: { /* every Dokan option the rules read, by its real name */ },
  now: '2026-12-28T10:00:00+02:00'
}
```

——— لحد هنا ———

### ف2 — الخيارات المدفوعة على المنتج

——— ابدأ النسخ هنا ———

**المهمة ف2 — WooCommerce Product Add-Ons Ultimate (Plugin Republic) 4.5.2**

البلجن ده مدفوع وكوده مش متاح. **اشتغل من الدوكس الرسمي بتاع Plugin Republic بس**، وعلّم كل قاعدة في الكارت «محتاج يتأكد على الموقع». ماتألّفش أسامي meta.

**عايز أعرف:**
1. أنواع الخانات (نص · اختيار · checkbox · رفع ملف · لون · رقم · …)، وإيه اللي بيتحفظ من كل واحدة.
2. أنواع السعر: مبلغ ثابت · نسبة من سعر المنتج · لكل حرف · مضروب في الكمية · المعادلات (calculation fields).
   والسعر بيتضاف قبل الخصم ولا بعده، وبيتعامل مع الكمية إزاي، والتقريب.
3. الشروط (خانة بتظهر لما خانة تانية تتختار)، والخانة الإجبارية.
4. الخيار بيظهر إزاي في السلة والأوردر والإيميل، وبيتحفظ على سطر الأوردر إزاي.
5. الخيارات العامة (Global groups) اللي بتتطبّق على قسم كامل.

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/pewc.md`.
- الحالات: `tests/fixtures/plugins/pewc/cases.json`. **20 حالة على الأقل:** سعر المنتج + الخيارات ← السعر النهائي للقطعة وللسطر، وكلهم `verify_on_site: true`.
- **من غير كود.**

——— لحد هنا ———

### ف3 — WooCommerce: الكوبونات

——— ابدأ النسخ هنا ———

**المهمة ف3 — WooCommerce 11.3.0 — الكوبونات**

**الكود:** `https://github.com/woocommerce/woocommerce`، التاج `11.3.0`، فولدر `plugins/woocommerce`:
- `includes/class-wc-discounts.php`
- `includes/class-wc-coupon.php`
- `includes/class-wc-cart-totals.php`
- `includes/wc-core-functions.php` (`wc_add_number_precision` وأخواتها)
- الحالات من اختبارات WooCommerce الرسمية للخصومات. دوّر على `discounts` جوه `plugins/woocommerce/tests/`.

**عايز:**
1. **التحقق من الكوبون** بنفس ترتيب الكود، وكود الخطأ لكل رفض:
   - موجود · انتهى (بتوقيت المتجر) · حد الاستخدام · حد العميل (بالإيميل وبالـ user).
   - الحد الأدنى والأقصى، ومحسوبين على أنهي subtotal بالظبط.
   - المنتجات والأقسام الداخلة والخارجة · المنتجات اللي عليها خصم · الإيميلات المسموحة.
   - «Individual use» وتأثيره على الكوبونات التانية.
2. **الحساب:**
   - `percent` · `fixed_cart` · `fixed_product`، وترتيب الكوبونات.
   - توزيع `fixed_cart` على السطور، وتوزيع القروش الباقية.
   - `limit_usage_to_x_items`، والخصم المتتالي (`woocommerce_calc_discounts_sequentially`).
   - الخصم عمره ما يعدّي سعر السطر.
3. `free_shipping` على الكوبون.
4. أي شرط زي «أول أوردر بس» **مش موجود في WooCommerce نفسه**. اكتب ده في الكارت وماتخترعوش.

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/woocommerce-coupons.md`.
- الحالات: `tests/fixtures/plugins/woocommerce-coupons/cases.json`. **40 حالة على الأقل**، من الاختبارات الرسمية الأول.
- الكود: `storefront/lib/coupons.js` (`IBSfCoupons`)، واختباره `tests/storefront/coupons.test.mjs`. الدوال:
  - `validate(coupon, cart, ctx) → { ok, code }`
  - `apply(cart, coupons, ctx) → { lines: [{ key, discount }], byCoupon: { <code>: amount }, total, freeShipping, rejected: [{ code, reason }] }`
- الكوبون بنفس أسامي حقول WooCommerce REST: `code` · `discount_type` · `amount` · `individual_use` · `product_ids` · `excluded_product_ids` · `usage_limit` · `usage_limit_per_user` · `limit_usage_to_x_items` · `free_shipping` · `product_categories` · `excluded_product_categories` · `exclude_sale_items` · `minimum_amount` · `maximum_amount` · `email_restrictions` · `date_expires_gmt` · `usage_count` · `used_by`.
- السلة والإعدادات:
```js
cart = { lines: [{ key, productId, variationId, categoryIds, qty, price, regularPrice, onSale }], customer: { email, userId } }
ctx  = { decimals: 2, now: '2026-12-28T10:00:00+02:00', timezone: 'Africa/Cairo', sequential: false, pricesIncludeTax: false }
```
- الضريبة برّه النطاق (مقفولة عندنا). لو قفلها بيغيّر حاجة في الحساب، اكتبها.

——— لحد هنا ———

### ف4 — WooCommerce: الشحن

——— ابدأ النسخ هنا ———

**المهمة ف4 — WooCommerce 11.3.0 + Dokan Lite 5.3.4 — الشحن**

**الكود:** WooCommerce، التاج `11.3.0`، فولدر `plugins/woocommerce`:
- `includes/class-wc-shipping-zones.php` و`includes/class-wc-shipping-zone.php` و`includes/class-wc-shipping.php`
- `includes/shipping/flat-rate/class-wc-shipping-flat-rate.php` و`includes/libraries/class-wc-eval-math.php`
- `includes/shipping/free-shipping/class-wc-shipping-free-shipping.php` و`includes/shipping/local-pickup/`
- وDokan Lite 5.3.4 (`https://github.com/getdokan/dokan`): إمتى بيقسم الشحن على البائعين (package لكل بائع) وإمتى لأ.

**عايز:**
1. **اختيار المنطقة:** الترتيب، والمطابقة بالدولة والمحافظة والرمز البريدي والقارة، وإن أول منطقة بتكسب، و«باقي المناطق».
2. **Flat rate:** معادلة التكلفة (`[qty]` · `[cost]` · `[fee percent="" min_fee="" max_fee=""]`)، وتكلفة الـ shipping classes، و«per class» قصاد «per order».
3. **Free shipping:** `requires` (`coupon` · `min_amount` · `either` · `both`) و`ignore_discounts`.
4. **Dokan:** الشحن لكل بائع. اكتب Dokan Lite بيعمل إيه، و«Vendor Shipping» بتاع Dokan Pro يتعلّم «محتاج يتأكد».

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/woocommerce-shipping.md`.
- الحالات: `tests/fixtures/plugins/woocommerce-shipping/cases.json`. **30 حالة على الأقل.**
- الكود: `storefront/lib/shipping.js` (`IBSfShipping`)، واختباره `tests/storefront/shipping.test.mjs`. الدوال:
  - `zoneFor(destination, zones) → zone | null`
  - `ratesFor(pkg, zone, ctx) → [{ instanceId, methodId, title, cost, available, why }]`
  - `evalCost(expr, vars) → number | null`: parser صغير تكتبه بنفسك بنفس سلوك `WC_Eval_Math`، **من غير eval**.
- المناطق بنفس شكل WooCommerce REST: `/shipping/zones` و`/zones/<id>/locations` و`/zones/<id>/methods` (بالـ `settings`). والـ package:
```js
pkg = { destination: { country, state, postcode, city }, lines: [{ qty, lineTotal, shippingClassId }], coupons: [{ free_shipping, discount }] }
```

——— لحد هنا ———

### ف5 — sender: كل رسالة واتساب بيبعتها

——— ابدأ النسخ هنا ———

**المهمة ف5 — sender – Order Notifications & Messaging 1.1.1**

فولدر البلجن على الموقع اسمه `WPSENDER-whatsapp-woocommerce-otp-notifications-main`، وشكله متنزّل من GitHub.
دوّر على الكود بالاسم ده أو بـ «WPSENDER whatsapp woocommerce otp notifications». **لو مالقيتوش، قول كده ووقّف.** ماتكتبش كارت من الخيال.

**عايز جدول بكل رسالة، وفيه:**
- **إمتى بتطلع:** حالة أوردر · أوردر جديد · ملاحظة · كود دخول (OTP) · سلة متروكة · …
- **لمين:** العميل · الأدمن · البائع.
- **المتغيرات** اللي في الرسالة.
- **القالب محفوظ فين:** اسم الـ option.
- **بتتبعت إزاي:** على API مين، من غير أي مفاتيح.
- بتتعاد لو فشلت ولا لأ، والـ cron والـ hooks.

**ليه:** يوم النقل لازم كل رسالة منهم يبقى ليها بديل عندنا ونقفلها هناك، عشان العميل مايوصلوش رسالتين.

**التسليم:** الكارت بس `docs/superpowers/reference/plugins/sender.md`. **من غير كود.**

——— لحد هنا ———

### ف6 — Pixel Manager: أحداث الإعلانات

——— ابدأ النسخ هنا ———

**المهمة ف6 — Pixel Manager for WooCommerce (Premium) 1.74.3**

**الكود:**
- النسخة المجانية على wordpress.org: `https://plugins.svn.wordpress.org/woocommerce-google-adwords-conversion-tracking-tag/tags/1.74.3/`. لو التاج ده مش موجود، خد أقرب نسخة وقول.
- والدوكس الرسمي بتاع SweetCode.
- حاجات Premium (الإرسال من السيرفر) تتعلّم «محتاج يتأكد على الموقع».

**عايز لكل منصة (Meta · TikTok · GA4):**
- كل حدث بأسمه في المنصة بالحرف (`PageView` · `ViewContent` · `AddToCart` · `InitiateCheckout` · `Purchase` · …).
- بيطلع إمتى، وفي أنهي صفحة.
- الـ parameters:
  - `content_ids` بالـ ID ولا بالـ SKU، وبتاع المنتج ولا الـ variation.
  - `value` فيها الشحن والضريبة ولا لأ، و`currency`.
- `event_id`، ومنع التكرار بين المتصفح والسيرفر.
- `Purchase` مايتكررش لو صفحة الشكر اتفتحت تاني.
- بيقرا `fbclid` · `_fbc` · `_fbp` · `ttclid` · `gclid` · UTM إزاي، وبيحفظ إيه على الأوردر.

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/pixel-manager.md`.
- جدول الأحداث: `tests/fixtures/plugins/pixel-manager/events.json`. صف لكل (منصة × حدث):
```json
{ "platform": "meta", "event": "AddToCart", "page": "product", "when": "…", "params": { "content_ids": "من فين بييجي" }, "server": true, "dedupe": "…" }
```
- **من غير كود.**

——— لحد هنا ———

### ف7 — Rank Math + WPML SEO: الـ head والـ schema

——— ابدأ النسخ هنا ———

**المهمة ف7 — Rank Math SEO 1.0.282 + WPML SEO 2.2.5 — اللي بيطلع في `<head>`**

**الكود:**
- Rank Math: `https://plugins.svn.wordpress.org/seo-by-rank-math/tags/1.0.282/`.
- WPML SEO مدفوع: الدوكس بس للـ hreflang، و«محتاج يتأكد».

**عايز اللي بيطلع في `<head>` لكل نوع صفحة:**
- الأنواع: الهوم · منتج · قسم منتجات · صفحة متجر Dokan (`/store/<slug>/`) · مقالة · صفحة عادية · البحث · صفحة 2 من قسم · قسم عليه فلتر أو ترتيب (`?filter_color=…` · `?orderby=…`).
- التاجات: `title` · `meta description` · `robots` · `canonical` · `og:*` · `twitter:*` · `hreflang` (و`x-default`) · JSON-LD (الـ `@graph` وكل نوع جواه بحقوله).
- المتغيرات دي في القوالب، بالشكل اللي بتطلع بيه وطولها:
  `%title%` · `%sep%` · `%sitename%` · `%sitedesc%` · `%excerpt%` · `%primary_category%` · `%category%` · `%wc_price%` · `%wc_sku%` · `%wc_brand%` · `%currentyear%` · `%currentmonth%` · `%term%` · `%term_description%` · `%page%`.
  ولو فيه متغير مش معروف، بيحصل فيه إيه.
- التقييمات: `AggregateRating` بتظهر من كام تقييم.

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/rank-math-head.md`.
- الحالات: `tests/fixtures/plugins/rank-math-head/cases.json`. لكل نوع صفحة: المدخل ← التاجات المتوقعة.
- الكود: `storefront/lib/head.js` (`IBSfHead`)، واختباره `tests/storefront/head.test.mjs`. الدوال:
  - `render(template, vars) → string`: بيبدّل المتغيرات.
  - `build(page, cfg) → string`: التاجات كلها كنص HTML جاهز. كل قيمة متعملها escape، وفي الـ JSON-LD الـ `<` بيتكتب `\u003c`.
- المدخل:
```js
page = { type: 'product' /* | 'category' | 'store' | 'home' | 'post' | 'page' | 'search' */, lang: 'ar' /* | 'en' */, url,
         alternates: { ar, en }, title, description, image, product: { /* … */ }, breadcrumbs: [{ name, url }],
         rating: { value, count }, paged: 1, filtered: false }
cfg  = { siteName, siteDesc, sep, baseUrl, logo, templates: { product: { title, description } /* , … */ }, socials: [] }
```
- مفيش اسم ولا دومين مكتوب في الكود.

——— لحد هنا ———

### ف8 — Rank Math: التحويلات والـ sitemap

——— ابدأ النسخ هنا ———

**المهمة ف8 — Rank Math SEO 1.0.282 — التحويلات (Redirections) والـ sitemap**

**الكود:** `https://plugins.svn.wordpress.org/seo-by-rank-math/tags/1.0.282/`، موديول `redirections` وموديول `sitemap`.

**عايز:**
1. **التحويلات:**
   - أنواع المطابقة: exact · contains · start · end · regex، و«ignore case».
   - الـ query string: بيتجاهلها، ولا بيقارنها، ولا بيعدّيها للرابط الجديد.
   - أكواد الرد: 301 · 302 · 307 · 410 · 451.
   - الأولوية لو أكتر من قاعدة بتطابق.
   - بيتحفظوا فين: الجدول وأعمدته، وشكل `sources`.
   - الـ slash اللي في آخر الرابط، والحروف العربي بالـ encoding وبغيره.
2. **الـ sitemap:**
   - أسامي الملفات بالظبط (`sitemap_index.xml` · `product-sitemap.xml` · `product-sitemap2.xml` · …).
   - عدد الروابط في الملف افتراضيًا، والصور جوه الـ sitemap، و`lastmod`.
   - العربي ليه ملفات لوحده ولا مع الإنجليزي (مع WPML).
   - `robots.txt`.

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/rank-math-redirects-sitemap.md`.
- الحالات: `tests/fixtures/plugins/rank-math-redirects/cases.json` (**40 حالة على الأقل**) و`tests/fixtures/plugins/rank-math-sitemap/cases.json`.
- الكود، ومعاه اختباراته في `tests/storefront/redirects.test.mjs` و`tests/storefront/sitemap.test.mjs`:
  - `storefront/lib/redirects.js` (`IBSfRedirects`):
    - `compile(rules) → table`.
    - `match(pathWithQuery, table) → { to, status } | null`. الـ regex متحمي (حد أقصى للطول، وجوه `try`، وcompile مرة واحدة). ولو التحويل بيلف على نفسه (loop) بيرجّع `null`.
  - `storefront/lib/sitemap.js` (`IBSfSitemap`):
    - `split(entries, perFile)` · `urlset(entries, cfg) → xml` · `index(files, cfg) → xml`.
    - فيه XML escaping، و`xhtml:link` للغتين، والصور.

——— لحد هنا ———

### ف9 — فلتر القسم والترتيب والروابط

——— ابدأ النسخ هنا ———

**المهمة ف9 — WooCommerce 11.3.0 + Woodmart 8.6.1 — فلتر القسم والترتيب والروابط**

**الكود:**
- WooCommerce، التاج `11.3.0`: `includes/class-wc-query.php` (الترتيب وفلتر السعر والفلتر بالخصائص)، وفلاتر الخصائص (الـ widget القديم `class-wc-widget-layered-nav.php` والبلوكات الجديدة).
- ثيم Woodmart 8.6.1 مدفوع: الدوكس بتاعته بس، و«محتاج يتأكد». فلاتره: الخصائص · السعر · المخزون · `per_page` · `shop_view` · `per_row`.

**عايز:**
1. **أسامي الـ params بالحرف:**
   - `filter_<attribute>` و`query_type_<attribute>` (`and` / `or`).
   - `min_price` و`max_price`.
   - `orderby`: `menu_order` · `popularity` · `rating` · `date` · `price` · `price-desc`.
   - `paged` و`/page/2/`، و`stock_status` بتاع Woodmart.
2. **كل ترتيب بالظبط:** بيرتّب على إيه، ولو اتساووا بيرتّب على إيه. مثلًا سعر المنتج الـ Variable = أقل سعر.
3. **الفلتر بالخصائص:** `and` قصاد `or`، والمنتج الـ Variable بيطلع لو تركيبة واحدة بس فيها اللون ولا لأ، والمنتجات اللي خلصت.
4. **العدد اللي جنب كل اختيار** في الفلتر بيتحسب إزاي.

**التسليم:**
- الكارت: `docs/superpowers/reference/plugins/catalog-filters.md`.
- الحالات: `tests/fixtures/plugins/catalog-filters/cases.json`. **40 حالة على الأقل.**
- الكود: `storefront/lib/catalog-query.js` (`IBSfQuery`)، واختباره `tests/storefront/catalog-query.test.mjs`. الدوال:
  - `parse(url) → state` و`href(baseUrl, state, keep) → url`.
    - **أي param مش بتاعنا (UTM · `fbclid` · `gclid` · `ttclid` · أي حاجة تانية) بيفضل في الرابط زي ما هو**، عشان تتبع الإعلانات مايقعش.
    - نفس الحالة = نفس الرابط بالظبط (الـ params بترتيب ثابت).
  - `apply(products, state) → { items, total, pages }`: نسخة مرجعية هنقارن بيها دالة الداتابيز، ومش هتشتغل على الموقع نفسه.
  - `facets(products, state) → { <attribute>: { <value>: count } }`.
- شكل المنتجات:
```js
products = [{ id, name, type: 'simple' /* | 'variable' */, price, minPrice, maxPrice, regularPrice, onSale, totalSales,
              averageRating, ratingCount, date, menuOrder, stockStatus,
              attrs: { color: ['Black'], size: ['40×60'], style: ['Boho', 'Rustic'] },
              variations: [{ attrs, stockStatus, price }] }]
```

——— لحد هنا ———

### ف10 (اختياري) — شيت الموبايل (bottom sheet)

——— ابدأ النسخ هنا ———

**المهمة ف10 — مكوّن واجهة: شيت الموبايل (bottom sheet)**

مكوّن واحد بنستخدمه على الموبايل للفلتر والترتيب والسلة والقايمة. **مش دراسة بلجن.** «قواعد الشغل» من 1 لـ 3 مش عليه، والباقي عليه.

**القواعد:**
- **الفتح والقفل:** بيطلع من تحت. وبيتقفل بالسحب لتحت، وبـ Back بتاع الموبايل (`history.pushState` وهو بيفتح، و`popstate` بيقفله)، وبـ Esc، وبضغطة برّه.
- **السحب:** مابيبدأش غير بعد 8px حركة، وقبلها الضغطة تشتغل عادي. و`preventDefault` على `touchmove` بعد الـ 8px بس.
- **التركيز:** بيفضل جوه الشيت وهو مفتوح (Tab مايطلعش برّه)، وبيرجع للزرار اللي فتحه بعد ما يتقفل.
- **الصفحة اللي ورا** مابتتمرّرش (`overscroll-behavior: contain`)، ومن غير `overflow: hidden` على `body`.
- **الكيبورد على الموبايل:** الشيت بيقصر على قد `visualViewport`، والخانة اللي العميل بيكتب فيها تفضل باينة.
- **الحركة:** على `transform` و`opacity` بس، بـ `var(--dur-base)` و`var(--ease-out)`، و`prefers-reduced-motion` بيلغيها.
- **الاتجاهين:** RTL وLTR بـ logical properties بس (`inset-inline` · `margin-inline` · `padding-block`).
- **اللمس:** كل حاجة بتتداس 44×44 على الأقل (`var(--tap-min)`)، والمسافة بين أي حاجتين 8px على الأقل.
- **الألوان والمسافات من المتغيرات دي بس:** `--color-bg-container` · `--color-bg-elevated` · `--color-text-primary` · `--color-text-secondary` · `--color-border-subtle` · `--color-brand-default` · `--color-text-on-brand` · `--radius-md` · `--shadow-popover` · `--space-sm` · `--space-md` · `--space-lg` · `--ctl-md` · `--ctl-lg`. مفيش لون مكتوب بالـ hex.
- **accessibility:** `role="dialog"` و`aria-modal="true"` و`aria-labelledby`.
- **النصوص:** مفيش نص جوه المكوّن غير زرار القفل «اقفل». الباقي بييجي من اللي بيستخدمه.

**التسليم:**
- `storefront/ui/sheet.js`: classic script بيعرّف `globalThis.IBSfSheet`، فيه `open(el, { title, onClose })` و`close()` و`isOpen()`.
- `storefront/ui/sheet.css`: كلاسات `.sf-sheet*` بس.
- `storefront/ui/sheet-demo.html`: صفحة تجربة `dir="rtl"` بزرارين (فلتر وسلة).
- `tests/storefront/sheet.spec.mjs`: Playwright على 390×844 باللمس. بيجرّب الفتح · السحب للقفل · Back · Esc · التركيز.

——— لحد هنا ———

---

## إزاي هراجع اللي بيرجع
- بطلّع الملفات من الـ Google Doc لفرع جديد، وأشغّل `npm test`.
- كل قاعدة: بقرا دليلها (اللينك والسطور) وأقارنه بالكود الأصلي.
- الحالات اللي عليها `verify_on_site`: بجرّبها على الـ staging (قراية بس) — سلة، كوبون، شحن، أوردر.
- اللي يطلع غلط: بكتبلك سطر تصليح تبعته للـ AI نفسه في نفس الشات.
- اللي يعدّي: بيدخل الريبو بمراجعة مكتوبة (`2026-12-28-storefront-free-ai-<رقم>-review.md`)، ويبقى أساس حزمته في خطة الموقع.
