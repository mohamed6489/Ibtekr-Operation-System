# contract-SF · v1 — العقد اللي كل حزم الموقع بتمشي عليه

| الملف | النسخة | الكوميت | التاريخ |
|---|---|---|---|
| عقد حزم SF | **v1** | اللي الملف ده فيه | 29 ديسمبر 2026 |

من: Claude (جلسة الموقع) — لـ: إنستينكت. **كل اسم هنا نهائي** (ملف · دالة · جدول · عمود · خانة · كلمة غلط): حزمتين مكتوبين على نفس الاسم بيركبوا على بعض من غير تعديل.

- **مين يكسب لو اتنين اختلفوا:** بريف الحزمة ← العقد ← مواصفة الشاشة (`spec`) ← `brief-SF-v3.md`.
- محتاج اسم مش هنا؟ خد أقرب اسم على نفس النمط، واكتبه في أول الـ `request` تحت «أسامي جديدة». أنا بزوّده هنا وقت المراجعة. **ماتغيّرش اسم موجود.**

---

## 1. الصورة كلها

```
المتصفح ──GET──► Worker (storefront/) ──► sf_*        قراية: بيانات عامة بس
   │                  │
   └─POST /api/…──────┴──موقّع──► store-checkout · store-account · store-upload · store-forms
                                        │ rpc بس
                                        ▼
                                  Supabase (نفس داتا السيستم)
                                        ▲
السيستم (app/) ── adapter/storefront.js ──► دوال shop_* (has_perm) · store-catalog
```

- **القراية:** أي صفحة HTML جاهزة من السيرفر، ومفيهاش أي حاجة عن الزائر.
- **الكتابة:** من باب واحد `POST /api/<الفعل>`.
- **الإدارة:** من السيستم نفسه بصلاحيات `store.*`.
- **المتجر = السيستم.** مفيش WooCommerce ولا ووردبريس في أي خطوة. ووكومرس بيتساب شغّال ورا لحد يوم النقل، وكود الموقع الجديد مابيناديش عليه.

## 2. ملفات الـ Worker

| الملف | بيعمل إيه | الحزمة |
|---|---|---|
| `storefront/worker.js` | مدخلين: ‏`export default` = البوابة (بتشتغل مع كل طلب)، و`export const Pages = { fetch }` = الصفحات (بتتكاش — §8) | SF-009 |
| `server/gate.js` | البوابة: ملف · `/api` · طلب مابيتكاشش · صفحة | SF-009 |
| `server/router.js` | العنوان ← الصفحة · تحويل · 404 | SF-009 |
| `server/door.js` | باب القراية: `sf_*` والذاكرة | SF-009 |
| `server/links.js` | جداول `sf_links` مرة واحدة لكل قراية | SF-009 |
| `server/respond.js` | الردود والهيدرز والـ CSP | SF-009 |
| `server/pages.js` | نوع الصفحة ← ملفها. والصفحات الخاصة **بالعنوان قبل النوع**: ‏`IBRoute` بيرجّع السلة والمدونة والمفضلة كلهم `kind: 'page'` | SF-009 |
| `server/api.js` · `server/session.js` | باب الكتابة · كوكي الجلسة | SF-017 |
| `pages/<النوع>.js` | `load(ctx)` بتقول محتاجة أنهي قرايات، و`draw(data, ctx)` بترجّع الصفحة | كل شاشة حزمتها |
| `words/<الشاشة>.js` | الكلام باللغتين | كل شاشة حزمتها |
| `ui/card.js` · `picture.js` · `price.js` | القطع المشتركة | SF-009 |
| `ui/sheet.js` · `crumbs.js` · `src/js/sheet.js` · `src/js/swap.js` | الشيت · مسار الصفحة · تبديل حتة | SF-010 |

شكل الصفحة:

```js
/** What the page reads: the names of the reads and what each is asked. */
export const load = ({ lang, path, id, query }) => ({ page: ['sf_page', { path }] });

/** The page itself: its head and its main part. `null` = it is not there (404). */
export function draw(data, { lang, words, site }) { return { head: {…}, mainHtml, index: true }; }
```

- **`src/js` بياخد من `lib/`** (القواعد الصافية بس). `tools/storefront/assets.mjs` بينشر ملفات `lib/` اللي السكريبتات بتستوردها في `/_sf/` ببصمتها، وبيكتب أساميها الجديدة جوه الـ `import`. والكلام اللي السكريبت محتاجه بييجي من السيرفر في `data-sf-*`.
- **قاعدة محتاجينها في السيستم كمان** بتتكتب IIFE على `globalThis` زي `lib/shipping.js`، من غير `import` ولا `export`، ونسختها في السيستم `app/js/pages/store-lib-<الاسم>.js` بالبايت: ‏`money-rules` (‏`IBMoney`) · `shipping` (‏`IBShipPrice`) · `fields` (‏`IBFields`) · `rich` (‏`IBRich`) · `doc-shapes` (‏`IBDocShapes`) · `store-mail` (‏`IBStoreMail`). و`form-kinds` (‏`IBFormKinds`) بنفس الشكل. وأي قاعدة السيرفر محتاجها: نسخة في `_shared` بنفس الاسم وبالبايت.

## 3. الأبواب

### 3.1 القراية (`sf_*`)

| الدالة | بترجّع | الحزمة |
|---|---|---|
| `sf_links()` · `sf_site(lang)` · `sf_page(path)` · `sf_list(ask)` · `sf_product(id, lang)` · `sf_words(lang)` | زي `brief-SF-006-v1.md` §4 | SF-006، وبتتزوّد في SF-014 |
| `sf_cards(ids, lang)` | كروت بنفس ترتيب الأرقام | SF-014 |
| `sf_posts(ask)` | قايمة المقالات | SF-013 |
| `sf_checkout(lang)` | المحافظات `[{ code, label }]` · الخانات · طرق الدفع · النصوص | SF-017 |
| `sf_areas(state, lang)` | مناطق المحافظة `[{ id, label }]` | SF-017 |
| `sf_preview(token, ask)` | نفس ردود `sf_links` · `sf_site` · `sf_page` · `sf_list` · `sf_product` بس من المسودات | SF-022 |
| `sf_feed(name, page)` · `sf_map(name)` | الفيدز · الـ sitemap | SF-028 · SF-029 |

- كلهم `security definer` · `stable` · `set search_path = public` · `set jit = off` · مفتوحين لـ `anon` و`service_role` بس. اسم كل واحدة في `supabase/tests/rls_security_advisor.sql` وفي قايمة المفتوحين جوه `supabase/tests/sf_reads.sql`.
- أسامي الـ arguments زي ما هي هنا بالحرف (من غير `p_`): الـ Worker بيبعتها بالاسم.
- **أول سطر في كل واحدة `if not sf_door() then return null`** (SF-014): مفتاح `anon` بتاعنا معروف للكل، فأي حد يقدر ينادي الداتابيز من ورا الكاش. ‏`sf_door()` بتقبل النداء اللي من جوه الداتابيز، أو اللي معاه هيدر `x-store-read` بصمته في `shop_keys`.
- **`sf_links` و`sf_site` عمرهم ما يرجّعوا `null` لسؤال سليم.** رجعوا `null`؟ يبقى المفتاح غلط والباب مقفول: الـ Worker بيعتبرها «الداتا ماردتش» (آخر نسخة عنده، وإلا 503) ومابيحفظهاش. من غير كده غلطة في المفتاح تخلّي الموقع كله 404 وجوجل يشيل الصفحات.
- سؤال غلط = `null` أو أقرب سؤال صح، عمره ما يبقى error. وكل دالة ليها اختبار بيقارن **كل** مفاتيح الرد بقايمة مكتوبة.

### 3.2 الكتابة: `POST /api/<الفعل>`

**اللي الـ Worker بيعمله بالترتيب** (`server/api.js`):

| # | الفحص | لو وقع |
|---|---|---|
| 1 | الطريقة `POST` | 405 `method` |
| 2 | `Origin` = ‏`SITE` بالحرف. مش موجود؟ `Sec-Fetch-Site: same-origin`. ‏`null` مرفوض | 403 `origin` |
| 3 | `content-type: application/json` | 415 `type` |
| 4 | الحجم: `content-length` موجود و≤ 32 كيلو، والقراية نفسها بتقف عند الحد | 413 `too_big` |
| 5 | الفعل في الجدول اللي تحت (الفعل الداخلي مش فيه) | 404 `not_found` |
| 6 | بيوقّع وبيبعت، بحد 20 ثانية | 503 `busy` |

**النداء:** `POST <SUPABASE_URL>/functions/v1/<الدالة>` بنفس الجسم والهيدرز دي (`lib/store-sign.js` ونسخته في `_shared`):

```
x-store-action  الفعل
x-store-time    ثواني (unix)
x-store-id      رقم الطلب (uuid) — بيرجع للزبون مع أي غلط
x-store-ip      ipKey(عنوان الزائر)  ← من caller.ts، IPv6 لحد /64
x-store-session الجلسة من الكوكي، أو فاضي
x-store-sign    HMAC-SHA256 hex(STORE_DOOR_SECRET,
                "ibtekr-store.v1\n" + time + "\n" + id + "\n" + action + "\n" + ip + "\n"
                + sha256(session) + "\n" + sha256(body))
```

الدالة بترفض (401 `signature`) لو: السر مش موجود · التوقيع غلط (مقارنة بوقت ثابت) · الوقت بعيد أكتر من دقيقتين. وده أول سطر فيها، قبل أي قراية (`_shared/store-door.js`).

**الرد:** الـ Worker **بيبني هيدرز الرد من الصفر** (`content-type` · `cache-control: no-store` · `x-content-type-options: nosniff` · `set-cookie` لو فيه)، ومابينسخش ولا هيدر من رد الدالة. ‏`x-store-session` في رد الدالة بيتقبل من `code_check` و`logout` بس: 43 حرف base64url = كوكي جديد، و`-` = امسح الكوكي. مفيش أي هيدر CORS.

**الأفعال:**

| الفعل | الدالة | بياخد | بيرجّع | الحزمة |
|---|---|---|---|---|
| `quote` | store-checkout | `{ lang, lines, state?, coupons }` | `{ ok, quote }` | SF-017 |
| `place` | store-checkout | `{ key, lang, lines, coupons, seen, person, to, pay, note?, terms, source?, trap, opened, human? }` | `{ ok, order: { number, token } }` أو 409 `changed` ومعاه `quote` | SF-034 |
| `thanks` | store-checkout | `{ number, token }` | `{ ok, order, fresh }` (‏`fresh` صح أول مرة بس) | SF-018 |
| `code_send` | store-account | `{ lang, phone, human }` | `{ ok, ticket, word, wait, say }` | SF-019 |
| `code_check` | store-account | `{ ticket, code, human? }` | `{ ok, me }` + كوكي | SF-019 |
| `me` · `logout` | store-account | `{}` · `{ all? }` | `{ ok, me }` · `{ ok }` | SF-019 |
| `orders` · `order` | store-account | `{ page }` · `{ number }` | `{ ok, items, pages }` · `{ ok, order }` | SF-036 |
| `address_save` · `address_drop` | store-account | `{ address }` · `{ id }` | `{ ok, addresses }` | SF-036 |
| `track` | store-account | `{ number, phone, human? }` | `{ ok, track }` | SF-036 |
| `photo_start` · `photo_done` · `photo_drop` | store-upload | `{ product, field, type, bytes, human? }` · `{ id, token }` · `{ id, token }` | `{ ok, id, token, url }` · `{ ok }` · `{ ok }` | SF-020 |
| `design_take` | store-checkout | `{ token }` | `{ ok, lines }` | SF-037 |
| `form` | store-forms | `{ name, lang, fields, trap, opened, human? }` | `{ ok }` | SF-030 |
| **`count`** (داخلي) | store-forms | `{ missing: [{ path, n }] }`، 200 سطر بالكتير | `{ ok }` | SF-029 |

`say` بتاعة `code_send` حالة الموقع مش الرقم: ‏`null` (الكود في الطريق) · `ask_us` («ابعتلنا إنت») · `down` (الدخول واقف). والرد واحد لكل الأرقام.

`count` الـ Worker بس اللي بيبعته، موقّع زي الباقي: مع أول زيارة بعد دقيقة من آخر مرة، وبـ `ctx.waitUntil`. ‏`POST /api/count` من المتصفح = 404.

**الأشكال اللي جواهم:**

| الاسم | الشكل |
|---|---|
| `person` | `{ name, phone, email? }`: صاحب الطلب |
| `to` | `{ name?, phone?, state, area, street, mark }`: عنوان التوصيل. الاسم والتليفون بس لو «توصيل لعنوان تاني». **الشحن بيتحسب من `to.state` بس**، و`area` لازم تبقى من مناطقها (وفاضية لو المحافظة مالهاش مناطق في `shop_areas`). المدينة السيرفر بيملاها من المنطقة |
| `source` | `utm_source` · `utm_medium` · `utm_campaign` · `utm_content` · `utm_term` · `fbclid` · `gclid` · `ttclid` · `fbp` · `fbc`، كل واحد ≤ 200 حرف، و`ua` (نوع المتصفح) ≤ 300 |
| `me` | `{ phone, name, addresses }` (التليفون مغطّى) |
| `address` | `to` كامل + `id` و`first` (الأساسي) |
| `items` بتاعة `orders` | `{ number, at, status, total, pics }` (3 صور بالكتير) |
| `track` | `{ status, eta, ship: { url } }`، ومفيش حاجة تانية |
| `trap` · `opened` | الفخ المخفي (لازم فاضي) · وقت فتح الصفحة بالمللي |
| `human` | رد Turnstile. بيتشيك مرة لكل طلب، والرد 403 `human` مابيستهلكش مفتاح ولا محاولة ولا كوبون |

**الرد الغلط واحد في كل الأبواب:** `{ ok: false, error, field?, id, wait? }`

| الحالة | `error` |
|---|---|
| 400 | `bad_request` (ومعاها `field`) |
| 401 | `signature` · `signed_out` |
| 403 | `origin` · `off` (مقفولة من اللوحة) · `human` (محتاج Turnstile) |
| 404 | `not_found` |
| 405 · 413 · 415 | `method` · `too_big` · `type` |
| 409 | `changed` (ومعاها `quote`) · `twice` (نفس المفتاح لطلب مختلف) |
| 422 | `code_wrong` · `code_old` · `photo` |
| 429 | `too_many` (ومعاها `wait` بالثواني) |
| 500 · 503 | `failed` · `busy` |

### 3.3 الحدود

**القاعدة: الحد بيطلب `human` الأول، مش بيقفل.** شبكات الموبايل بتدّي عنوان واحد لآلاف الناس، فقفل بالعنوان لوحده بيضيّع زباين.

| الفعل | للجهاز من غير `human` | ومعاه لحد | للموقع كله | للحاجة نفسها |
|---|---|---|---|---|
| `quote` | 600 / 10 دقايق | — | — | — |
| `place` | 3 / ساعة | 200 / ساعة | بعد 600 / ساعة الكل `human` | التليفون 8 أوردرات **اتعملوا** / يوم |
| `code_send` | صفر (لازم من أول مرة) | 200 / ساعة | 60 رسالة / ساعة، وبعدها `say: 'ask_us'` للكل | التليفون 1 / دقيقة و5 / يوم **اتبعتوا**، وبعدها `say: 'ask_us'` من غير إرسال |
| `code_check` | 60 / ساعة | 200 / ساعة | بعد 300 غلط / ساعة الكل `human` | الـ `ticket` 5 محاولات · التليفون بعد 10 غلط / يوم `human` وتنبيه، **من غير قفل** |
| `track` | 5 / ساعة | 60 / ساعة | بعد 2,000 / ساعة الكل `human` | الأوردر 10 غلط / ساعة · التليفون 10 غلط / يوم (والرد 404 عادي) |
| `thanks` · `orders` · `order` · `me` | 300 / 10 دقايق | — | — | — |
| `photo_start` | 5 / ساعة | 40 / ساعة | 300 / ساعة، والمستني كله ≤ 5 جيجا | — |
| `form` | 1 / ساعة | 10 / ساعة | بعد 200 / ساعة الكل `human` | — |
| كوبون `unknown` | 20 / ساعة، وبعدها كل الأكواد `unknown` من غير قراية | — | 2,000 / ساعة = تنبيه | — |

- **بعد الحد الأخير 429 بـ `wait`.** وحد الموقع بيطلّع تنبيه واحد للأدمن في الساعة.
- الترتيب: الجهاز ← `human` ← الموقع ← الحاجة نفسها. اللي وقف في درجة مابيتعدّش في اللي بعدها.
- `shop_rate_take(p_what, p_tag, p_most, p_minutes) → boolean` بيعدّ، و`shop_rate_look(p_what, p_tag, p_minutes) → int` بيبص بس. الـ `p_tag` = ‏HMAC بمفتاح `store-rate` وجواه يوم القاهرة. العدّاد ماردش = 503.
- الأرقام في `_shared/store-limits.js` بأسامي، والاختبار بيقارنهم بالجدول ده.

## 4. الأشكال المشتركة

**الفلوس:** جنيه صحيح، رقم مش نص. `null` = مفيش سعر = مايتباعش. الشكل على الشاشة `money(n)` = `2,650 EGP` في `<bdi>`، بأرقام لاتيني في اللغتين.

**الصورة:** `{ src, set }`، و`set` = مقاسها هي الأول وبعده المقاسات اللي جنبها: `"1050x1200 190x217 400x457"`. اسمها `pic` في كل مكان جديد.

**الكلام المنسّق `rich`** (المقالات والصفحات وكل كلام اللوحة — SF-013): مش HTML، قايمة قطع بترسمها `lib/rich.js` بـ `esc()` و`href()`:

```jsonc
[{ "h": 2, "of": ["عنوان"] },
 { "p": ["كلام ", { "t": "غامق", "b": true }, { "t": "لينك", "to": "/shop/" }] },
 { "list": "ul", "items": [["أول"], ["تاني"]] }, { "pic": { "src": "…", "set": "…" }, "alt": "…" },
 { "table": [[["خانة"], ["خانة"]]] }, { "quote": ["…"] }]
```

**وصف المنتج** بيفضل HTML متنضّف **وقت الحفظ** بالمنضّف الواحد `cleanHtml` (الموجود في `_shared/woo-products.js`، وبيتنقل لـ `lib/clean-html.js` في SF-011).

**سطر السلة** (على الجهاز، وفي `quote` و`place` بالحرف):

```jsonc
{ "id": 105, "variation": 1051, "qty": 2, "options": { "pa_color": "beige" },
  "answers": [{ "field": "name", "value": "سلمى" }], "design": "<uuid>.<توقيع>" }
```

- مفيش تركيبة = `variation: null` و`options: null`. ‏`answers` و`design` **مابيتكتبوش** لو فاضيين.
- قيمة الإجابة: نص · رقم · مقاس `{ "length": 100, "width": 150 }` بالسنتي · صور `["<uuid>.<token>"]`. الـ `token` بيتشال قبل ما الإجابة تتكتب في أي جدول.
- 60 سطر بالكتير · الكمية 1–50 · سطرين متساويين في كل حاجة ما عدا الكمية = سطر واحد.
- **مفيش سعر ولا اسم في السطر.** لو جم بيتسابوا.

**الحساب (`quote`)** — السيرفر بس اللي بيعمله:

```jsonc
{ "ready": true,
  "lines": [{ "at": 0, "id": 105, "variation": 1051, "qty": 2, "name": "Lamp", "path": "/product/lamp/",
              "pic": { "src": "…", "set": "…" }, "picked": [{ "label": "Color", "value": "Beige" }],
              "answers": [{ "label": "Write your name", "value": "Salma", "add": 0 }],
              "unit": 2650, "was": 3690, "sum": 5300, "off": 530, "store": "Maker One", "days": 9,
              "eta": { "from": "…", "to": "…" }, "left": null, "say": null }],
  "sums": { "goods": 5300, "off": 530, "ship": 150, "total": 4920 },
  "coupons": [{ "code": "TEN", "off": 530, "say": null, "least": null, "most": null }],
  "gift": { "min": 10000, "percent": 5, "off": 0, "next": 4700 },
  "ship": { "state": "EG-01", "price": 150, "say": null },
  "eta": { "from": "2027-01-10", "to": "2027-01-17" }, "deposit": 30 }
```

| `say` | معناها |
|---|---|
| على السطر | `gone` (مش موجود · مش منشور · مالوش سعر) · `out` (خلص) · `less` (الكمية اتقللت، و`left` فيها المتاح) · `choose` (اختيار ناقص) · `answer` (خانة ناقصة أو غلط) |
| على الكوبون | `unknown` · `soon` (للي عليه `is_public` بس، وغيره `unknown`) · `old` · `used` · `least` · `most` · `not_these` · `beside` |
| على الشحن | `state` (لسه مااختارش محافظة) · `none` (مفيش شحن للمنطقة دي) · `free` |

- `ready: false` = فيه سطر `say` بتاعه بيمنع الشراء (كله ما عدا `less`)، أو مفيش سطور، أو الشحن `none`.
- **`deposit`** = نسبة مئوية من `checkout`: نسبة المخصص لو أي سطر فيه `answers` أو `design`، وإلا العادية.
- **أي رد بيختلف بسبب تليفون اتكتب من غير دخول ممنوع:** شروط الكوبون اللي بالتليفون كلمتها `used`، وبتتشيك بعد `human` بس (SF-034).

**خانة التخصيص (`field`)** في `sf_product.fields`:

```jsonc
{ "id": "name", "kind": "text", "label": "اكتب اسمك", "note": "", "required": true, "least": 1, "most": 10,
  "parts": null, "price": { "kind": "none | add | area", "amount": 0, "meter": 0 } }
```

`kind` = ‏`text · size · photos · number · choice`. ‏`parts` للمقاس بس: `{ "length": { "label", "least", "most" }, "width": {…} }`.

**الأوردر للزبون (`order`):**

```jsonc
{ "number": "231045", "first": "سلمى", "at": "2027-01-02T14:05:00Z", "status": "processing", "pay": { "kind": "cod", "words": "…" },
  "lines": [ /* زي سطر الحساب، بالاسم والسعر المختومين */ ], "sums": { … }, "deposit": 30,
  "to": { "name": "سلمى م.", "phone": "01•••••1234", "state": "EG-01", "city": "…", "street": "12 شارع …" },
  "eta": { … }, "parts": [{ "store": "Maker One", "status": "processing" }], "ship": { "url": "…" } }
```

`first` = الاسم الأول لصاحب الطلب (`to` اللي هيستلم)، و`null` لأوردر عمره أكتر من 90 يوم. ‏`status` = كلمة من التسعة: `pending · processing · on-hold · ready-shipping · in-shipping · completed · refunded · cancelled · failed`. كلامها للزبون في `words/status.js`.

## 5. الجداول الجديدة

كلهم للسيرفر بس (RLS من غير policy، و`grant` لـ `service_role`)، إلا اللي مكتوب جنبه غير كده. وأي حاجة تخص زبون بتدخل `data_wipe_map()`، وأي حاجة مؤقتة ليها مدة في `data_cleanup`.

| الجدول | المفتاح والأعمدة المهمة | الحزمة |
|---|---|---|
| `sf_term_seed` | ألوان وملاحظات ومقاسات صور الكلمات قبل ما تيجي | SF-014 |
| `shop_keys` · `shop_mode` | `(name, hash)` · صف واحد `(live, site, ops)` بيكتبه `service_role` بإيد بس | SF-014 |
| `sf_reviews` | `id` · `product_id` · `rating` · `words` · `name` · `day` · `hidden_at` · `hidden_by` · `hidden_why` | SF-014 |
| `shop_docs` | `(kind, key)` · `live jsonb` (ممكن فاضي) · `live_at` · `live_by` · `version int default 0` | SF-015، وSF-022 بتزوّد `draft` |
| `shop_fields` | `id` · `kind` · `label_en/ar` · `note_en/ar` · `required` · `rules` · `price` · `products[]` · `categories[]` · `sort` · `is_on` | SF-015 |
| `shop_coupons` · `shop_coupon_uses` | الكوبون بشروطه · `(code, order_id)` · `phone_tag` | SF-015 |
| `shop_rate` · `shop_areas` | `(what, tag, slot)` · `n` — ‏`(state, id text)` · `name_ar` · `name_en` | SF-017 |
| `shop_orders` | `order_id` · `key` فريد · `ask_hash` · `token_hash` فريد · `lang` · `email` · `sums` · `coupons` · `source` · `holds boolean` · `taken jsonb` · `hub_next` · `terms_at` · `told_at`. ‏`sums` فيها الحساب كله زي ما الزبون وافق عليه، بالعربون والميعاد وكل سطر | SF-034 |
| `shop_codes` · `shop_sessions` | الأكواد · الجلسات | SF-019 |
| `shop_addresses` | العناوين المحفوظة | SF-036 |
| `shop_uploads` | `id` · `token_hash` · `path` · `state` · `order_id` | SF-020 |
| `shop_history` · `shop_previews` · `shop_shapes` · `shop_kinds` | كل نشر · مفاتيح المعاينة (الـ hash) · شكل كل نوع مستند · مين يقرا ومين يكتب كل نوع في التاريخ | SF-022 |
| `shop_words` | كل كلمة على الموقع ومتغيّراتها (بتكتبه الأداة) | SF-038 |
| `shop_media` | الصور المرفوعة | SF-026 |
| `shop_collections` | المجموعات | SF-039 |
| `shop_mail_out` · `shop_event_out` | طابور الإيميلات · طابور أحداث الإعلانات | SF-027 · SF-028 |
| `shop_missing` · `shop_form_in` | عناوين 404 · اللي جه من الفورمز | SF-029 · SF-030 |
| `shop_upload_rows` | سطور دفعة الرفع وقت ما بدأت، وحالة كل سطر | SF-041 |
| `shop_style_runs` · `shop_twin_orders` | الرجوع من تغيير الستايلات · المقارنة | SF-031 · SF-032 |
| `old_order_notes` · `old_statements` · `shop_move_log` | أرشيف القديم (قراية للأدمن بس) · خطوات يوم النقل | SF-032 · SF-043 |

**أعمدة بتتزاد على الموجود** (إضافة بس):

| الجدول | العمود | الحزمة |
|---|---|---|
| `sf_products.pictures` · `sf_variations.image_set · backorders · is_on` · `sf_terms.image · image_set · note · color` | مقاسات الصور والملحوظة واللون | SF-014 |
| `sf_pages.blocks · picture` / `published · modified · topic` | المحتوى / المقال | SF-014 / SF-013 |
| `orders.origin text not null default 'woo' check (origin in ('woo','store'))` | عشان مفيش كود يبعت أوردر الموقع الجديد لـ WooCommerce | SF-034 |
| `order_items.variation_id · unit_price · discount · answers` | الاختيارات والتخصيص يبانوا للفريق والمبتكر | SF-034 |
| `sub_orders.shop_no bigint unique` · `alone boolean` | رقم الأوردر الفرعي (`woo_order_id` بيفضل فاضي) · اتلغى أو اتشال لوحده مش مع الأوردر | SF-034 |

### 5.1 دوال الداتابيز

«سيرفر» = `execute` لـ `service_role` بس. «عضو» = `authenticated`، وأول سطر فيها الصلاحية. وكله `security definer` و`set search_path = public`.

| الدوال | مين | الحزمة |
|---|---|---|
| `sf_door()` | جوه الداتابيز | 014 |
| `shop_rate_take` · `shop_rate_look` · `shop_facts(p_lang, p_lines, p_codes)` | سيرفر | 017 |
| `shop_order_of_key(p_key)` · `shop_key_take(p_key)` · `shop_key_free(p_key)` · `shop_coupons_used(p_codes, p_phone, p_tag)` · `shop_numbers(p_subs, p_lines)` · `shop_book_facts(p_vendors, p_products, p_day)` · `shop_place(p)` · `shop_stock_back(p_order, p_items)` · `shop_order_view(p_order)` · `shop_thanks(p_order, p_hash)` | سيرفر | 034 |
| `shop_line_qty(p_item, p_qty)` · `shop_lines_off(p_order, p_items)` | سيرفر | 035 |
| `shop_session_phone(p_hash)` · `shop_phone_new_owner(p_phone)` · `shop_trial_code(p_phone)` | سيرفر | 019 |
| `shop_my_orders(p_session, p_page)` · `shop_my_order(p_session, p_number)` · `shop_addresses_of(p_session)` · `shop_address_save(p_session, p)` · `shop_address_drop(p_session, p_id)` · `shop_track(p_number, p_phone)` | سيرفر | 036 |
| `shop_upload_plan(p_limit)` · `shop_upload_done(p_ids)` | سيرفر | 020 |
| `shop_board()` · `shop_doc(p_kind, p_key)` · `shop_doc_ok(p_kind, p_doc)` · `shop_doc_save(p_kind, p_key, p_draft, p_version)` · `shop_publish(p_kind, p_key, p_version, p_why)` · `shop_history_of(p_kind, p_key)` · `shop_restore(p_history)` · `shop_preview_open()` | عضو: `store.*` حسب النوع | 022 |
| `shop_more_<النوع>(p_doc)` · `shop_part_<النوع>(p_doc, p_lang)` · `shop_put_<النوع>(p_key, p_doc)` | جوه الداتابيز: فحص زيادة للنوع · شكله في `sf_site` · كتابته في جدول القراية بتاعه (SF-022 §2) | كل نوع حزمته |
| `shop_page_put(p, p_by)` | سيرفر | 023 |
| `shop_coupon_list(p_ask)` · `shop_coupon_save(p)` · `shop_coupon_close(p_code)` · `shop_coupon_orders(p_code)` · `shop_field_list()` · `shop_field_save(p)` · `shop_try_facts(p_lines, p_codes)` | عضو: `store.money` | 024 |
| `shop_product_write(p, p_seen)` | سيرفر | 025 |
| `shop_product_check(p)` · `shop_product_problems(p_page)` | عضو: `products.view` | 025 |
| `shop_term_save(p)` · `shop_terms_merge(p_keep, p_drop)` · `shop_terms_unmerge(p_history)` | عضو: `products.add` | 040 |
| `shop_preview_product(p_id)` | عضو: `products.view` | 041 |
| `mk_mirror(p_vendors)` | سيرفر | 042 |
| `shop_out_run()` · `shop_out_take(p_what, p_most)` · `shop_out_done(p_what, p_id, p_state, p_why)` | سيرفر | 027 |
| `shop_missing_add(p_rows)` · `shop_move_list(p_ask)` · `shop_move_check(p_rows)` · `shop_move_save(p_rows)` · `shop_seo_save(p_path, p_title, p_description)` | الأولى سيرفر · الباقي عضو: `store.edit` | 029 |
| `shop_form_take(p_name, p_lang, p_fields, p_mark)` · `shop_reviews(p_ask)` · `shop_review_hide(p_id, p_hide, p_why)` | الأولى سيرفر · عضو: `store.view` · `store.edit` | 030 |
| `shop_style_run_open(p_rows)` · `shop_style_run_of(p_id)` · `shop_style_run_done(p_id, p_undone)` | عضو: `products.bulk` | 031 |
| `shop_move_platform(p_to)` · `shop_move_numbers()` · `shop_move_ledger_reset()` | سيرفر | 043 |

## 6. الأرقام

| الـ sequence | لـ | بتبدأ من |
|---|---|---|
| `shop_order_no` | `orders.id` = `orders.number`، و`sub_orders.shop_no` | 10,000,000 طول ما القديم شغّال، ويوم النقل بتتظبط على آخر رقم + 1,000 (SF-043) |
| `shop_line_no` | `order_items.id` | 1,000,000,000,000 |
| `shop_catalog_no` | منتجات وتركيبات وأقسام وبراندات وكلمات ومبتكرين السيستم | 100,000,000 (بيدخل في `int`) |

رقم الزبون = نفس `IB-<الرقم>` بتاع النهارده.

## 7. الزائر على جهازه

| المفتاح | فيه إيه | المدة |
|---|---|---|
| `sf:cart` · `sf:cart:at` | مصفوفة سطور السلة · وقت آخر تغيير | 30 يوم |
| `sf:wish` · `sf:seen` | أرقام منتجات | من غير · آخر 20 |
| `sf:recent:<lang>` | آخر 5 كلمات بحث | لحد ما يتمسحوا |
| `sf:to` | آخر محافظة ومنطقة (مش العنوان ولا التليفون) | 90 يوم |
| `sf:from` | مصدر الزيارة | 30 يوم |
| `sf:key` | مفتاح التكرار بتاع الدفع الجاري | لحد ما الأوردر يتعمل |
| الجلسة: `sf:quote` · `sf:codes` · `sf:list` · `sf:pass` | آخر حساب · أكواد الكوبون اللي الزبون كتبها (5 بالكتير، وبتتبعت مع كل `quote` و`place`) · مكان الرجوع في القايمة · مفتاح صفحة الشكر | لحد ما التاب يتقفل |

- كله من ملف واحد `src/js/store.js` بيستحمل نافذة خاصة وجهاز مليان.
- **الكوكي الوحيد `__Host-sf`:** `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=5184000`.
- **الأحداث على الصفحة:** `sf:cart` · `sf:wish` · `sf:count` · `sf:quote`.
- **العلامات `data-sf-*`:** ‏`note` (رسالة «اتضاف») · `back` و`next` (أسهم الصف) · `up` (سهم الرجوع جنب العنوان) · `list` و`filters` و`suggest` و`seen` و`cards` (حتت بتتبدّل بـ `swap`) · `buy` (عمود الشراء) · `product` (رقم المنتج وسعره ومخزونه) · `slot` (مكان محجوز) · `css` (§9). عمرها ما تبقى أسامي كلاسات.

## 8. الكاش

**Cloudflare مابيقدّمش صفحة قديمة وهو بيجيب الجديدة لو في الهيدر `s-maxage`** (C8 في القواعد). عشان كده هيدرين:

| الرد | `cache-control` (المتصفح) | `cloudflare-cdn-cache-control` (الحافة) |
|---|---|---|
| أي صفحة: هوم · قايمة · فلتر · بحث · منتج · مقال، والقوالب الفاضية (سلة · دفع · شكر · حساب · مفضلة) | `public, max-age=60` | `public, max-age=60, stale-while-revalidate=180, stale-if-error=86400` |
| تحويل 301 | `public, max-age=300` | `public, max-age=3600` |
| `sitemap*.xml` · `robots.txt` | `public, max-age=300` | `public, max-age=3600, stale-if-error=86400` |
| الفيدز | `public, max-age=300` | `public, max-age=21600, stale-if-error=86400` |
| 404 · 503 · `/api/*` · معاينة · `part=suggest` · `seen=` · `ids=` | `no-store` | — |
| `/_sf/*` · الصور من عندنا | سنة و`immutable` | — |

- **البوابة مابتتكاش والصفحات بتتكاش:** الـ `default` بيشيل من العنوان كلام الإعلانات (`utm_*` · `fbclid` · `gclid` · `gbraid` · `wbraid` · `ttclid` · `msclkid` · `srsltid` · `_gl`)، وبيرتّب الباقي، وبينادي `ctx.exports.Pages.fetch()`. من غيرها كل ضغطة إعلان بتعمل نسخة كاش لوحدها. الرد 301؟ بيرجّع الكلام اللي شاله على العنوان الجديد. ومن غير `ctx.exports` (في Node) بينادي `Pages.fetch` على طول.
- `wrangler.toml`: ‏`[cache] enabled = true` · `[exports.default.cache] enabled = false` · `[exports.Pages.cache] enabled = true` (‏Wrangler ‏4.107 وطالع).
- القراية بتتحفظ دقيقة في الذاكرة بحد أقصى للعدد، ولو الداتا وقعت بيقدّم آخر حاجة عنده.
- **يعني النشر بيبان للزوار في خمس دقايق بالكتير.** واللي نشر بيشوفه على طول بمفتاح المعاينة.
- كوكي أو هيدر الزائر عمرهم ما يتقروا في صفحة بتتكاش: الكاش بالعنوان بس.

## 9. الـ CSP

الأساس في `server/respond.js`، والصفحة بتطلب زيادة بالاسم من قايمة مقفولة:

| الاسم | بيزوّد | لمين |
|---|---|---|
| (الأساس) | زي SF-008، ومعاه `connect-src 'self'` و`upgrade-insecure-requests` | كل الصفحات |
| `human` | `https://challenges.cloudflare.com` في `script-src` و`frame-src` | الدفع · الدخول · التتبع · الفورمز · المنتج اللي فيه رفع |
| `media` | عنوان Supabase في `connect-src` و`media-src` و`img-src` | كل صفحات المنتج · تخيّل · حسابي |
| `track` | عناوين سكريبتات المنصات **بالمسار مش بالدومين** (القايمة في SF-028) | الصفحات اللي مفيهاش بيانات زبون بس |
| `preview` | `frame-ancestors 'self' <OPS>` ومن غير `x-frame-options` | رد `?preview=` بمفتاح صحيح بس |

- على كل رد: `strict-transport-security: max-age=31536000` · `permissions-policy: camera=(), microphone=(), geolocation=(), payment=()` · `cross-origin-opener-policy: same-origin` · والتلاتة اللي في SF-008.
- **`style-src 'self'` و`blob:` ممنوع في كل مكان.** كود قديم بيكتب `style="…"`: بيتحوّل `data-sf-css` وبيتطبّق بـ `element.style.cssText` (مسموح). والصورة المختارة بتتقري بـ `createImageBitmap(file)` والمعاينة `canvas.toDataURL`.

## 10. الأسامي السرية والإعدادات

- **الـ Worker:** أسرار `STORE_DOOR_SECRET` · `STORE_READ_KEY`. متغيّرات `SITE` · `OPS` (عنوان السيستم) · `SUPABASE_URL` · `SUPABASE_ANON_KEY` · `TURNSTILE_SITE_KEY`. ربط `ASSETS`، وبعدين `PICTURES` (R2).
- **الدوال:** `STORE_DOOR_SECRET` (نفس القيمة) · `STORE_PEPPER` · `TURNSTILE_SECRET` الموجود.
- **`STORE_PEPPER`** ‏32 بايت عشوائي (base64) وعمره ما بيتستعمل على طول: لكل شغلانة مفتاحها ‏`HMAC-SHA256(STORE_PEPPER, "<الشغلانة>.v1")`. الشغلانات: ‏`store-code` · `store-seal` · `store-phone` (الـ `phone_tag`) · `store-thanks` · `store-rate` · `store-design`.
- **تجربة ولا حي:** مصدر واحد `shop_mode.live`، و`sf_site` بترجّعه في `live`. مفيش صف أو `false` = تجربة: كل صفحة `noindex` وفوقها شريط «نسخة تجربة»، والتتبع مقفول، ومفيش إيميل ولا واتساب ولا حدث بيطلع (الصف بيتعلّم `trial`). مفيش متغيّر ولا زرار بيغيّره.
- **أنواع `shop_docs`:** ‏`checkout` · `shipping` · `contact` (الثلاثة دول **فلوس**: `store.money`، ومعاهم الكوبونات وأسعار الخانات) · `look` · `menus` · `texts` · `search` · `tracking` · `feeds` · `mails` · `forms` · `seo` · `page` · `collection` · `template`. وشرايح هدية السلة مكانها إعدادات «تخيّل» زي ما هي.
- **الصلاحيات:** `store.view` · `store.edit` · `store.money`. الأدمن `F` في التلاتة، والباقي `N` لحد ما صفوت يدّي.
- **مفاتيح الإعلانات** في «الربط بالمنصات» زي أي ربط (`settings-admin` · `_shared/settings-link.js` · ‏`FIELDS_OF` في الكتلة 17).

## 11. الدوال الجديدة

| الدالة | مين بيناديها | الحزمة |
|---|---|---|
| `store-checkout` · `store-account` · `store-upload` · `store-forms` | الـ Worker بالتوقيع | 017 · 019 · 020 · 029 |
| `store-catalog` | عضو بالـ JWT: ‏`picture_start` · `picture_done` · `social_keep` (026)، ثم نفس أفعال `woo-sync` بتاعة المنتجات (025 · 040 · 041). و`social_keep` وتكملة الدفعة بسر المزامنة | 026 |
| `store-events` | الداتابيز بسر المزامنة الموجود (`sync_secret_matches`): الإيميلات (027) وأحداث الإعلانات (028) | 027 |

- **`index.ts` ‏20 سطر:** ‏`Deno.serve` والـ `deps` الحقيقية. **و`handle.js` فيه الشغل:** ‏`handle(request, { db, env, now, fetch, after })`، وبيشتغل في Node زي ما هو.
- **الأربع دوال اللي الزبون بيوصلهم بيكلموا الداتابيز بـ `db.rpc()` بس** (G22): دالة SQL باسمها ورد مفاتيحه مكتوبة. مفيش `db.from()`.
- كل دالة جديدة = سطر في خمس أماكن في نفس الحزمة: `supabase/config.toml` (`verify_jwt = false`) · قايمة الاختيارات و`ALL_FUNCTIONS` في `.github/workflows/deploy-functions.yml` · `deno:check` في `package.json` · `app/js/adapter/busy.js` لو عضو بيناديها.
- **أول ملف في مكان جديد** (`supabase/functions/store-*/` · `app/js/pages/store-*.js` · migrations `039…` و`041…`): مساره بيتزوّد في أول `.claude/rules/storefront.md` في نفس الحزمة. مسار مالوش ملف بيوقّع اختبار، فماتزوّدش قبلها.

## 12. الترتيب

| الجزء | الحزم بالترتيب |
|---|---|
| 2 | SF-006 ← SF-007 |
| 3 | SF-009 ← SF-014 ← SF-010 ← SF-011 ← SF-012 ← SF-013 |
| 4 | SF-015 ← SF-016 ← SF-017 ← SF-034 ← SF-035 ← SF-018 ← SF-019 ← SF-036 ← SF-020 ← SF-021 ← SF-037 |
| 5 | SF-022 ← SF-038 ← SF-026 ← SF-023 ← SF-039 ← SF-024 ← SF-025 ← SF-040 ← SF-041 ← SF-042 ← SF-027 ← SF-028 ← SF-029 ← SF-030 ← SF-031 ← SF-032 ← SF-043 |

**أرقام الـ migrations بنفس الترتيب:** ‏`0381` `0383` (006) · `0382` (007) · `0384` (014) · `0385` (013) · `0386` (015) · `0387` (017) · `0388` (034) · `0389` (035) · `0390` (019) · `0391` (036) · `0392` (020) · `0393` (037) · `0394` (022) · `0395` (026) · `0396` (023) · `0397` (039) · `0398` (024) · `0399` (025) · `0411` (040) · `0412` (041) · `0413` (042) · `0414` (027) · `0415` (028) · `0416` (029) · `0417` (030) · `0418` (031) · `0419` (032) · `0420` (043) · `0421` أشكال المستندات (بتكتبه الأداة من SF-022 وطالع) · `0422` (038) · `0423` كلام الموقع (بتكتبه الأداة من SF-038 وطالع). (‏`0400`–`0410` لشغل تاني، و`0424`–`0429` محجوزين للموقع.) **التلاتة الأخرانيين رقمهم أكبر من ترتيبهم، فمافيهمش غير صفوف ودوال جديدة: عمرهم ما يعيدوا دالة موجودة.**

كل حزمة بتتبني فوق اللي قبلها. وSF-033 (Paymob) واقفة لحد ما صفوت يقول.

- **ملف migration بتاع حزمة خلصت مابيتعدّلش في حزمة بعدها.** محتاج تغيّر دالة؟ `create or replace` في ملفك إنت، من آخر نص ليها. الاستثناء: الملفات اللي بتكتبها أداة (`0383` · `0385` · `0421` · `0423`)، بتتولد تاني. كلها `upsert` بتتشغّل أكتر من مرة، وحزمة غيّرت واحد منها تقول ده في الـ `request`: رقم migration اتطبّق مابيتعادش لوحده، فأنا بعيد تنفيذه بإيدي.
- **الجداول الجديدة مابتدخلش `MUST`** بتاعة `tools/backup/plan.mjs` (النسخة اليومية بتقع لو الجدول مش على الحي): اكتب أساميها في الـ `request`، وأنا بزوّدها يوم التطبيق.

## 13. المتجر كله على جهازك

**`node tools/storefront/whole.mjs`** (بيتعمل في SF-017): قاعدة Postgres حقيقية جوه Node (`@electric-sql/pglite`، ‏`devDependency` مسموحة للأداة دي بس) + كل الـ migrations + كتالوج صغير متألّف (`tests/fixtures/catalog-2026-12.json`) + الـ Worker + دوال `store-*` بـ `handle.js`. واتساب والإيميل وTurnstile وبوسطة وهميين وبيسجّلوا اللي جالهم.

- **دالتين `design` و`imagine` والتخزين (Storage) بدايل وهمية** بنفس شكل الرد، وبديل التخزين بيطبّق حد الحجم والنوع. الدالة الحقيقية بتتجرّب في `deno:test`.
- أي اختبار شاشة من السلة وطالع بيشتغل عليها: أوردر من المتصفح لحد الصف في الداتابيز.
- كود الدخول في التجربة من جدول `shop_trial_codes(phone, code)`: موجود في قاعدة التجربة بس، **ومالوش migration**، والدالة بتبص عليه بـ `to_regclass`. الكود عمره ما بيرجع في رد.
- **اللي محتاج حاجة برّه جهازك** (الموقع القديم · الـ staging · برامج البريد · لينك التجربة · أسبوعين مقارنة) مكتوب في البريف «عند Claude»، ومش عليك.
