# contract-SF · v2 — العقد اللي كل حزم الموقع بتمشي عليه

| الملف | النسخة | الكوميت | التاريخ |
|---|---|---|---|
| عقد حزم SF | **v2** | اللي الملف ده فيه | 2 يناير 2027 |

من: Claude (جلسة الموقع) — لـ: إنستينكت. **كل اسم هنا نهائي** (ملف · دالة · جدول · عمود · خانة · كلمة غلط): حزمتين مكتوبين على نفس الاسم بيركبوا على بعض من غير تعديل.

- **مين يكسب لو اتنين اختلفوا:** الرد على الحزمة (`answer`) ← العقد ← بريف الحزمة ← مواصفة الشاشة (`spec`). وفوقهم جدول «قرارات بتلمس أكتر من حزمة» في `brief-SF-v4.md` §3.
- محتاج اسم مش هنا؟ خد أقرب اسم على نفس النمط، واكتبه في أول الـ `request` تحت «أسامي جديدة». أنا بزوّده هنا وقت المراجعة. **ماتغيّرش اسم موجود.**
- **الملف ده بتاعي، ماتعدّلش فيه.** لقيت فيه غلط؟ سطر في الـ `request` أو ملف `question`.

### اللي اتغيّر عن v1

| # | إيه | فين |
|---|---|---|
| 1 | **دالة الداتابيز ليها نص واحد، في ملفها.** ولا migration للموقع اتطبّقت على الحي، فالتصليح جوه الملف اللي عمل الدالة، مش `create or replace` في ملف جديد | §12 |
| 2 | **المتجر كله على جهازك بقى `tools/storefront/real/`** و`npm run real`، بدل `whole.mjs` | §13 |
| 3 | كل مستند في `shop_docs` غلافه `{ both, en, ar }`، ومنهم `shipping` و`checkout`. والنوع اسمه `shipping` في كل مكان، مش `ship` | §5.2 |
| 4 | المفاتيح المشتقة من دالة واحدة `keyOfJob` في `_shared/store-keys.js`. أي `STORE_…_SECRET` غير `STORE_DOOR_SECRET` بيتشال | §10 |
| 5 | الـ Worker ليه متغيّرين زيادة: `OLD_SITE` و`DESIGN_PAGE`. والدوال بتقرا عنوان الموقع والسيستم من `shop_mode`، مش من متغيّر | §10 |
| 6 | مفتاحين بس للمتجر كله: `settings.store.platform` و`shop_mode.live` | §10 |
| 7 | قرايات جديدة: `sf_codes` · `sf_media` · `sf_collection` · `sf_max_off`، و`sf_preview` عمرها ما ترجّع `null` بمفتاح سليم | §3.1 |
| 8 | مين بيكتب كل مفتاح في `sf_site`، و`waLink` هي لينك الواتساب الوحيد | §3.1 |
| 9 | المتصفح بيكلّم `/api/<الفعل>` من ملف واحد `src/js/ask.js`، و`human` بيتشيك مرة واحدة قبل الفعل | §3.2 |
| 10 | دوال السيرفر الجديدة: `shop_ship_of` · `shop_page_gone` · `shop_ask_count` · `shop_live` · `shop_out_table` · `shop_mail_kinds` · `shop_kit_of` · `mk_withdraw_approve` · `mk_withdraw_refuse` · `mk_collect`، والـ hook بقى `shop_more_<النوع>(p_doc, p_key)` | §5.1 |
| 11 | `shop_catalog_no` عدّاد واحد (sequence) للكتالوج والصفحات | §6 |
| 12 | مدة كل جدول وقسمه في «امسح كل حاجة» مكتوبين جنبه | §5.3 |
| 13 | **الأسامي اللي طلعت من الردود:** دوال السيرفر الجديدة بتوقيعها، وفيوهات `sf_opens` و`sf_stores`، والفعلين `photos` و`my_photos` | §3.2 · §5 · §5.1 |
| 14 | مستند `page`: البلوكات والعنوان والمسار لكل لغة، و`both` فيه النوع والقسم بس. و`menus` خمس مستندات بقايمة مفرودة | §5.2 |
| 15 | أعمدة وأسامي جوجل: `intro` · `below` · `main` · `sf_state` · `sf_head_of` · مستند `seo` | §3.1 · §5 · §5.2 |
| 16 | الملف الجديد رقمه من `0492`، والترتيب هو الخمس دفعات، وSF-044 آخرهم | §12 |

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
| `server/respond.js` | الردود والهيدرز والـ CSP: ‏`pageAnswer(drawn, visit)` بتطلّع كل رد HTML، و`policyOf(env, asks, ids)` بتبني السياسة (§9) | SF-009 |
| `server/pages.js` | نوع الصفحة ← ملفها. والصفحات الخاصة **بالعنوان قبل النوع**: ‏`IBRoute` بيرجّع السلة والمدونة والمفضلة كلهم `kind: 'page'` | SF-009 |
| `server/api.js` · `server/session.js` | باب الكتابة لكل الأفعال اللي في §3.2 · كوكي الجلسة. مفيش باب تاني: `server/quote.js` (حاسبة التجربة) و`server/store-call.js` بيتشالوا | SF-017 |
| `src/js/ask.js` | `ask(action, body)`: الطريق الوحيد من أي صفحة لـ `POST /api/<الفعل>`. بترجّع `{ status, ...الرد }`، ومفيش `fetch('/api…')` في أي ملف تاني | SF-017 |
| `pages/<النوع>.js` | `load(ctx)` بتقول محتاجة أنهي قرايات، و`draw(data, ctx)` بترجّع الصفحة | كل شاشة حزمتها |
| `words/<الشاشة>.js` | الكلام باللغتين | كل شاشة حزمتها |
| `ui/card.js` · `picture.js` · `price.js` | القطع المشتركة | SF-009 |
| `ui/sheet.js` · `crumbs.js` · `src/js/sheet.js` · `src/js/swap.js` | الشيت · مسار الصفحة · تبديل حتة | SF-010 |
| `lib/say.js` · `lib/ad-words.js` · `lib/money.js` | `say(text, values, lang)` (و`ui/say.js` بيصدّرها) · كلام الإعلانات اللي بيتشال من العنوان · `money(amount)`، وSF-016 بتزوّد فيه `depositOf(total, percent)` | SF-009 |
| `src/js/choices.js` · `lib/choose.js` | سكريبت الاختيار · قاعدته `choiceOf` | SF-011 |
| `lib/wa-link.js` | `waLink(number, text)` (§3.1) | SF-011، ونصه في رد SF-013 (013-3) |

شكل الصفحة:

```js
/** What the page reads: the names of the reads and what each is asked. */
export const load = ({ lang, path, id, query }) => ({ page: ['sf_page', { path }] });

/** Only when one read waits for another (the codes of a coupons block, the numbers of a search). */
export const more = (data, visit) => ({ codes: ['sf_codes', { most: 6 }] });

/** The page itself: its head and its main part. `null` = it is not there (404), and `{ to }` = it moved (301). */
export function draw(data, { lang, words, site }) { return { head: {…}, mainHtml, index: true }; }
```

- **`src/js` بياخد من `lib/`** (القواعد الصافية بس). `tools/storefront/assets.mjs` بيلمّ سكريبتات كل نوع صفحة في ملفين ببصمتهم (`every` وملف النوع، من جدول `SCRIPTS`)، وملفات `lib/` بتدخل جواهم (رد SF-009 §1.2). واسم ملف في `lib/` مايتكررش في `src/js/`. والكلام اللي السكريبت محتاجه بييجي من السيرفر في `data-sf-*`.
- **قاعدة محتاجينها في السيستم كمان** بتتكتب IIFE على `globalThis` زي `lib/shipping.js`، من غير `import` ولا `export`، ونسختها في السيستم `app/js/pages/store-lib-<الاسم>.js` بالبايت، وبتتحمّل مع الشاشة اللي بتستعملها (`brief-SF-022-v2.md` §4)، مش في `app/index.html` (L1):

| الملف | الاسم | نسخة السيستم | نسخة `_shared` |
|---|---|---|---|
| `money-rules` · `shipping` · `fields` | `IBMoney` · `IBShipPrice` · `IBFields` | آه | آه |
| `rich` (الرسم والفحص) · `rich-read` (القراية من HTML) | `IBRich` الاتنين | آه | آه |
| `doc-shapes` · `look-css` · `media-path` · `store-mail` | `IBDocShapes` · `IBLookCss` · `IBMediaPath` · `IBStoreMail` | آه | آه |
| `money-coupons` (الكوبونات، مقسومة من `money-rules` وبتتحمّل قبلها) | `IBMoney` هو هو | آه | آه |
| `route` · `search-words` · `bundle-rules` · `form-kinds` · `store-sign` | `IBRoute` · `IBSearchWords` · `IBBundleRules` · `IBFormKinds` · `IBStoreSign` | لأ | آه |
| `ip-key` | `ipKey` (ملف `export` عادي، و`_shared/caller.ts` بيصدّرها) | لأ | آه |

  `style-sheet` و`form-token` بيتشالوا (SF-031 · SF-030). و`search-words` و`search-seek` (‏`IBSearchSeek`، من SF-012) بيبقى ليهم نسخة في السيستم مع «البحث جوه الموقع» (رد SF-030).

  ملفات `_shared` من غير نسخة في `storefront/`: ‏`store-keys.js` · `store-counters.js` · `store-codes.js` · `store-sum.js` (017) · `store-claims.js` (034، ونصه في رد SF-020 §1.4).

  أي ملف جواه `root.IB…` مفيهوش `export`. ونسخة مفيش حد بيحمّلها بتتشال. الأداة مابتعدّش الغلاف اللي برّه دالة، وبتعدّ كل دالة جواه.

## 3. الأبواب

### 3.1 القراية (`sf_*`)

| الدالة | بترجّع | الحزمة |
|---|---|---|
| `sf_links()` · `sf_site(lang)` · `sf_page(path)` · `sf_list(ask)` · `sf_product(id, lang)` · `sf_words(lang)` | زي `brief-SF-006-v1.md` §4 | SF-006، وبتتزوّد في SF-014 |
| `sf_cards(ids, lang)` | كروت بنفس ترتيب الأرقام | SF-014 |
| `sf_posts(ask)` | قايمة المقالات | SF-013 |
| `sf_checkout(lang)` | المحافظات `[{ code, label }]` · الخانات · طرق الدفع · النصوص | SF-017 |
| `sf_areas(state, lang)` | مناطق المحافظة `[{ id, label }]` | SF-017 |
| `sf_preview(token, ask)` | نفس ردود `sf_links` · `sf_site` · `sf_page` · `sf_list` · `sf_product` · `sf_collection` من المسودات. **مالهاش مسودة؟ رد الدالة العادية نفسها**، فمفتاح سليم عمره ما يرجّع `null` لواحدة من الستة. أي قراية تانية بتتنادى باسمها هي | SF-022 |
| `sf_codes(most)` | `[{ code }]`: الأكواد اللي `is_public` وشغّالة دلوقتي وفاضل فيها استعمال. من غير أي كلام للفريق | SF-023 |
| `sf_media(paths)` | مقاسات الصور اللي رفعناها: `{ "<المسار اللي اتسأل>": [{ src, set }] }`، بالمسار الجديد أو القديم (`old_path`) | SF-026 |
| `sf_collection(slug, lang)` | راس المجموعة من غير `items` ولا `count`: الاسم · العنوان ونظيره · الجملة · الصورة · `index`. والمنتجات من `sf_list` | SF-039 |
| `sf_max_off(path)` | أكبر خصم على الصفحة للجملة `{max_off}` | SF-023 |
| `sf_feed(name, page)` · `sf_map(name)` | الفيدز · الـ sitemap | SF-028 · SF-029 |

- كلهم `security definer` · `stable` · `set search_path = public` · `set jit = off` · مفتوحين لـ `anon` و`service_role` بس. اسم كل واحدة في `supabase/tests/rls_security_advisor.sql` وفي قايمة المفتوحين جوه `supabase/tests/sf_reads.sql`.
- أسامي الـ arguments زي ما هي هنا بالحرف (من غير `p_`): الـ Worker بيبعتها بالاسم، والداتابيز بترد 404 على اسم غلط: `read('sf_list', { ask: question })` مش `read('sf_list', question)`. البوابة (`ready.mjs`) بتقارن كل نداء بتوقيع دالته.
- **أول سطر في كل واحدة `if not sf_door() then return null`** (SF-014): مفتاح `anon` بتاعنا معروف للكل، فأي حد يقدر ينادي الداتابيز من ورا الكاش. ‏`sf_door()` بتقبل النداء اللي من جوه الداتابيز، أو اللي معاه هيدر `x-store-read` بصمته في `shop_keys`.
- **`sf_links` و`sf_site` عمرهم ما يرجّعوا `null` لسؤال سليم.** رجعوا `null`؟ يبقى المفتاح غلط والباب مقفول: الـ Worker بيعتبرها «الداتا ماردتش» (آخر نسخة عنده، وإلا 503) ومابيحفظهاش. من غير كده غلطة في المفتاح تخلّي الموقع كله 404 وجوجل يشيل الصفحات.
- سؤال غلط = `null` أو أقرب سؤال صح، عمره ما يبقى error. وكل دالة ليها اختبار بيقارن **كل** مفاتيح الرد بقايمة مكتوبة.
- **مين بيكتب كل مفتاح في `sf_site`:** الافتراضي دايمًا من SF-014. اللي بيغيّره: `list` ← مستند `template` (SF-039، بـ `shop_part_template`) · `popular` و`synonyms` و`pins` ← مستند `search` (SF-030، بـ `shop_part_search`) · ‏`offer` · `nav` · `drawer` · `bottom` · `lists` · `social` · `said` ← مستندات `menus` (SF-038، بـ `shop_part_menus`) · ‏`track` · `ads_label` · `verify` ← مستند `tracking` (SF-028. ‏`track` فاضي في التجربة) · ‏`seo` ← مستند `seo` (SF-029) · `contact` ← مستند `contact` (SF-022). و`contact` أربع مفاتيح بس: `whatsapp · phone · mail · hours` (‏`code_channel` بيفضل في المستند ومابيوصلش هنا). والافتراضي فيه كمان ‏`name` («Ibtekr club» · «ابتكر كلوب») و`name_other` و`logo` و`share`.
- **`sf_list.head`** فيه كمان ‏`heading` · `intro` · `below` · `main` (SF-044). ‏`intro` و`below` = `null` بعد صفحة 1 ومع أي فلتر.
- **`sf_products.attributes[]`** فيها `visible`، وهي اللي بتقول `options[].show` (SF-014).
- **لينك الواتساب من `waLink(number, text)` بس** (`lib/wa-link.js`، فوق `normPhone`)، والرقم من `sf_site.contact.whatsapp`. من غير رقم = `null` = كلام من غير لينك. ومفيش متغيّر اسمه `SHOP_WA`.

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
| `photos` | store-checkout | `{ number, token }` | `{ ok, photos: [{ id, url }] }`: صور الأوردر لصفحة الشكر | SF-020 |
| `my_photos` | store-account | `{ number }` | نفس الرد، لصاحب الجلسة | SF-020 |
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

- **`human` بيتشيك في مكان واحد:** ‏`runActs` في `_shared/store-act.js` بتسأل Cloudflare مرة بالـ `action`، وكل فعل بيستلم `body.human` = `true` أو `false` وعمره ما يشوف الـ token.
- **الفعل بياخد الطلب المتنضّف بس:** `store-shape.js` بترجّع أوبجكت بمفاتيح مكتوبة، ومن بعدها محدش بيقرا `request.body`. ومفيش `...body` رايحة لـ `db.rpc`.

`count` الـ Worker بس اللي بيبعته، موقّع زي الباقي: مع أول زيارة بعد دقيقة من آخر مرة، وبـ `ctx.waitUntil`. ‏`POST /api/count` من المتصفح = 404.

**الأشكال اللي جواهم:**

| الاسم | الشكل |
|---|---|
| `person` | `{ name, phone, email? }`: صاحب الطلب |
| `to` | `{ name?, phone?, state, area, street, mark }`: عنوان التوصيل. الاسم والتليفون بس لو «توصيل لعنوان تاني». **الشحن بيتحسب من `to.state` بس**، و`area` لازم تبقى من مناطقها (وفاضية لو المحافظة مالهاش مناطق في `shop_areas`). المدينة السيرفر بيملاها من المنطقة |
| `source` | بيتخزن `jsonb` في `shop_orders.source`، ومفيش في العمود ده غيره: ‏`utm_source` · `utm_medium` · `utm_campaign` · `utm_content` · `utm_term` · `fbclid` · `gclid` · `ttclid` · `fbp` · `fbc`، كل واحد ≤ 200 حرف، و`ua` (نوع المتصفح) ≤ 300. **عمره ما يرد 400:** مفتاح تاني بيتساب، وكلمة أطول بتتقص (`sourceOf` في `_shared/store-shape.js`) |
| `pay` | فاضي أو `cod` |
| `design` على السطر | `<uuid>.<64 hex>` |
| `me` | `{ phone, name, addresses }` (التليفون مغطّى) |
| `address` | `to` كامل + `id` و`first` (الأساسي) |
| `items` بتاعة `orders` | `{ number, at, status, total, pics }` (3 صور بالكتير) |
| `track` | `{ status, eta, ship: { url } }`، ومفيش حاجة تانية |
| `trap` · `opened` | الفخ المخفي (لازم فاضي) · وقت فتح الصفحة بالمللي |
| `human` | رد Turnstile. بيتشيك مرة لكل طلب، والرد 403 `human` مابيستهلكش مفتاح ولا محاولة ولا كوبون |

**الرد الغلط واحد في كل الأبواب:** `{ ok: false, error, field?, id, wait? }`

| الحالة | `error` |
|---|---|
| 400 | `bad_request` (ومعاها `field`، وغلط المستلم التاني `to.name` و`to.phone`) |
| 401 | `signature` · `signed_out` |
| 403 | `origin` · `off` (مقفولة من اللوحة) · `human` (محتاج Turnstile) |
| 404 | `not_found` |
| 405 · 413 · 415 | `method` · `too_big` · `type` |
| 409 | `changed` (ومعاها `quote`: الحساب بتاع دلوقتي، وفيه السطر اللي خلص أو الكود اللي اتستعمل بكلمته) · `twice` (نفس المفتاح لطلب مختلف). مفيش 409 غير دول |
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
| `thanks` · `orders` · `order` · `me` · `address_save` · `address_drop` · `my_photos` (اسمهم `quiet`) | 300 / 10 دقايق | — | — | — |
| `photo_start` | 5 / ساعة | 40 / ساعة | 300 / ساعة، والمستني كله ≤ 5 جيجا | — |
| `form` | 1 / ساعة | 10 / ساعة | بعد 200 / ساعة الكل `human` | — |
| كوبون `unknown` | 20 / ساعة، وبعدها كل الأكواد `unknown` من غير قراية | — | 2,000 / ساعة = تنبيه | — |

- **بعد الحد الأخير 429 بـ `wait`.** وحد الموقع بيطلّع تنبيه واحد للأدمن في الساعة.
- الترتيب: الجهاز ← `human` ← الموقع ← الحاجة نفسها. اللي وقف في درجة مابيتعدّش في اللي بعدها.
- `shop_rate_take(p_what, p_tag, p_most, p_minutes) → boolean` بيعدّ، و`shop_rate_look(p_what, p_tag, p_minutes) → int` بيبص بس. الـ `p_tag` = ‏HMAC بمفتاح `store-rate` وجواه يوم القاهرة. العدّاد ماردش = 503. والنداء من `countersOf(db, key, nowMs)` في `_shared/store-counters.js` بس (**و31**): قيمة خام عمرها ما توصل للجدول.
- الأرقام في `_shared/store-limits.js` بأسامي، والاختبار بيقارنهم بالجدول ده.

## 4. الأشكال المشتركة

**الفلوس:** جنيه صحيح، رقم مش نص. `null` = مفيش سعر = مايتباعش. الشكل على الشاشة `money(n)` = `2,650 EGP` في `<bdi>`، بأرقام لاتيني في اللغتين.

**الصورة:** `{ src, set }`، و`set` = مقاسها هي الأول وبعده المقاسات اللي جنبها: `"1050x1200 190x217 400x457"`. اسمها `pic` في كل مكان جديد.

**الكلام المنسّق `rich`** (المقالات والصفحات وكل كلام اللوحة — SF-013): مش HTML، قايمة قطع بترسمها `lib/rich.js` بـ `esc()` و`href()`:

```jsonc
// rich = اللي بيتكتب في صندوق الكلام المنسّق بس. جملة من سطر واحد نوعها words وبتترسم بـ esc()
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
              "answers": [{ "field": "name", "label": "Write your name", "value": "Salma", "add": 0 }],
              "unit": 2650, "was": 3690, "sum": 5300, "off": 530, "store": "Maker One", "days": 9,
              "eta": { "from": "…", "to": "…" }, "left": null, "say": null }],
  "sums": { "goods": 5300, "off": 530, "ship": 150, "total": 4920 },
  "coupons": [{ "code": "TEN", "off": 530, "say": null, "least": null, "most": null }],
  "gift": { "min": 10000, "percent": 5, "off": 0, "next": 4700 },
  "ship": { "state": "EG-01", "price": 150, "say": null },
  "eta": { "from": "2027-01-10", "to": "2027-01-17" }, "deposit": 50 }
```

| `say` | معناها |
|---|---|
| على السطر | `gone` (مش موجود · مش منشور · مالوش سعر) · `out` (خلص) · `less` (الكمية اتقللت، و`left` فيها المتاح) · `choose` (اختيار ناقص) · `answer` (خانة ناقصة أو غلط) |
| على الكوبون | `unknown` · `soon` (للي عليه `is_public` بس، وغيره `unknown`) · `old` · `used` · `least` · `most` · `not_these` · `beside` |
| على الشحن | `state` (لسه مااختارش محافظة) · `none` (مفيش شحن للمنطقة دي) · `free` |

- `ready: false` = فيه سطر `say` بتاعه بيمنع الشراء (كله ما عدا `less`)، أو مفيش سطور، أو الشحن `none`.
- **`deposit`** = **نسبة مئوية** (30 يعني 30% من الإجمالي، مش 30 جنيه) من `checkout`: نسبة المخصص لو أي سطر فيه `answers` أو `design` (زي المثال: 50)، وإلا العادية. و`orders.deposit` في السيستم فلوس اتقبضت فعلًا: أوردر الموقع بيتكتب فيه صفر.
- **`left`** رقم على سطر `less` بس، وهو الكمية اللي اتباعت فعلًا. أي سطر تاني `null`: المخزون مابيتقالش لحد.
- **اللي الأوردر محتاجه والزبون مابيشوفوش** (المبتكر · الـ SKU · صاحب المخزون · الأقسام) بيرجع من `shop_facts` في `own` جنب السطر، وبيتكتب في الأوردر منها، عمره ما من المتصفح.
- **الأقسام:** السطر بيبعت أقسامه وآباءهم باللغتين (`sf_ancestors`، SF-015)، والكوبون والخانة بأقسامهم زي ما اتحفظوا.
- **اللي بيتخزن:** ‏`order_items.answers` = ‏`[{ field, label, value, add, words }]` من غير الـ token، و`words` الجملة جاهزة بلغة الأوردر (SF-035). و`shop_orders.sums.lines["<item_id>"]` = ‏`{ name, path, pic, picked, was, store, days, eta }` (SF-034). ‏`order_items.store` عمود الفريق، فمابيتكتبش فيه حاجة من المتجر.
- **أي رد بيختلف بسبب تليفون اتكتب من غير دخول ممنوع:** شروط الكوبون اللي بالتليفون كلمتها `used`، وبتتشيك بعد `human` بس (SF-034).

**خانة التخصيص (`field`)** في `sf_product.fields`:

```jsonc
{ "id": "name", "kind": "text", "label": "اكتب اسمك", "note": "", "required": true, "least": 1, "most": 10,
  "parts": null, "options": null, "price": { "kind": "none | add | area", "amount": 0, "meter": 0 } }
```

`kind` = ‏`text · size · photos · number · choice`. ‏`parts` للمقاس بس: `{ "length": { "label", "least", "most" }, "width": {…} }`، والاتنين مع بعض أو ولا واحد. و`options` للاختيار بس: `["oak", "beech"]`. والخانة بتطلع لمنتج القسم ولكل قسم تحته.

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
| `sf_opens` · `sf_stores` (فيوهين، `security_invoker`، للسيرفر بس) | إيه بيتفتح، بأنهي لغة وعنوان وسعر · المبتكرين المفتوحين. **ده المكان الوحيد للقاعدة:** الطقم المقفول (SF-037) والمبتكر الموقوف والتركيبة المقفولة (SF-040) شروط جواه | SF-006 |
| `sf_term_seed` · `sf_picture_seed` | ألوان وملاحظات الكلمات قبل ما تيجي · `(image, image_set)`: مقاسات صورها بعنوان الصورة | SF-014 |
| `shop_keys` · `shop_mode` | `(name, hash)`، و`read-next` جنب `read` وقت تغيير المفتاح · صف واحد `(one, live, site, ops)`، وعمره ما يتكتب من migration (§10) | SF-014 |
| `sf_reviews` | `id` · `product_id` · `rating` · `words` · `name` · `day` · `hidden_at` · `hidden_by` · `hidden_why` | SF-014 |
| `shop_docs` | `(kind, key)` · `live jsonb` (ممكن فاضي) · `live_at` · `live_by` · `version int default 0` | SF-015، وSF-022 بتزوّد `draft` |
| `shop_fields` | `id` · `kind` · `label_en/ar` · `note_en/ar` · `required` · `rules` · `price` · `products[]` · `categories[]` · `sort` · `is_on` | SF-015 |
| `shop_coupons` · `shop_coupon_uses` | الكوبون بشروطه · `(code, order_id)` · `phone_tag` | SF-015 |
| `shop_rate` · `shop_areas` | `(what, tag, slot)` · `n` — ‏`(state, id text)` · `name_ar` · `name_en` | SF-017 |
| `shop_orders` | `order_id` · `key` فريد · `ask_hash` · `token_hash` فريد · `lang` · `email` · `sums` · `coupons` · `source` · `holds boolean` · `taken jsonb` (عنصر لكل `order_items.id`: ‏`{ item, owner, ids, qty, was, back? }`) · `hub_next` · `terms_at` · `told_at`. ‏`sums` فيها الحساب كله زي ما الزبون وافق عليه، بالعربون والميعاد وكل سطر | SF-034 |
| `shop_codes` · `shop_sessions` | الأكواد، وفيها `word_at` (وقت الرد على كلمة الدخول) · الجلسات | SF-019 |
| `shop_addresses` | العناوين المحفوظة | SF-036 |
| `shop_uploads` | `id` · `token_hash` · `path` · `state` · `order_id` | SF-020 |
| `shop_history` · `shop_previews` · `shop_shapes` · `shop_kinds` | كل نشر · مفاتيح المعاينة (الـ hash) · شكل كل نوع مستند · مين يقرا ومين يكتب كل نوع في التاريخ | SF-022 |
| `shop_words` | كل كلمة على الموقع ومتغيّراتها (بتكتبه الأداة) | SF-038 |
| `shop_media` | الصور المرفوعة، و`old_path` لو بديل لصورة قديمة | SF-026 |
| `shop_collections` | المجموعات | SF-039 |
| `shop_mail_out` · `shop_event_out` | طابور الإيميلات · طابور أحداث الإعلانات | SF-027 · SF-028 |
| `shop_missing` · `shop_form_mark` | عناوين 404 · علامة الفورم اللي اتبعتت | SF-029 · SF-030 |
| `shop_key_holds` | مفتاح التكرار وقت ما الأوردر بيتعمل | SF-034 |
| `shop_upload_rows` | سطور دفعة الرفع وقت ما بدأت، وحالة كل سطر | SF-041 |
| `shop_style_runs` · `shop_twin_orders` | الرجوع من تغيير الستايلات · المقارنة | SF-031 · SF-032 |
| `old_order_notes` · `old_statements` · `shop_move_log` | أرشيف القديم (قراية للأدمن بس) · خطوات يوم النقل | SF-032 · SF-043 |

**أعمدة بتتزاد على الموجود** (إضافة بس):

| الجدول | العمود | الحزمة |
|---|---|---|
| `sf_products.pictures` · `sf_variations.image_set · backorders · is_on` · `sf_terms.image · image_set · note · color` | مقاسات الصور والملحوظة واللون | SF-014 |
| `sf_pages.blocks · picture` / `published · modified · topic` | المحتوى / المقال | SF-014 / SF-013 |
| `sf_pages.intro text check (char_length(intro) <= 200)` · `below jsonb` (`rich`) | كلام أول القايمة وتحتها | SF-040 |
| `sf_pages.main text references sf_pages(path) on update cascade on delete set null` | الصفحة الأساسية لقايمة نسخة منها | SF-044 |
| `sf_products.bundle` | الطقم | SF-006 |
| `mkt_blog_posts.page_no bigint · page_version int` | المقال بيتحدّث بدل ما يتعمل تاني | SF-023 |
| `orders.origin text not null default 'woo' check (origin in ('woo','store'))` | عشان مفيش كود يبعت أوردر الموقع الجديد لـ WooCommerce | SF-034 |
| `order_items.variation_id · unit_price · discount · answers` | الاختيارات والتخصيص يبانوا للفريق والمبتكر | SF-034 |
| `sub_orders.shop_no bigint unique` · `alone boolean` | رقم الأوردر الفرعي (`woo_order_id` بيفضل فاضي) · اتلغى أو اتشال لوحده مش مع الأوردر | SF-034 |
| `mk_withdraws.why text` | سبب رفض السحب. والترقيم في الجدول بيبدأ من 10,000,000: رقم واحد للطلب في الدفتر والمرآة والتسوية وحركة الحساب | SF-042 |

### 5.1 دوال الداتابيز

«سيرفر» = `execute` لـ `service_role` بس. «عضو» = `authenticated`، وأول سطر فيها الصلاحية. وكله `security definer` و`set search_path = public`.

- **دالة بتكتب أو بتجدّد حاجة عمرها ما تبقى `stable`** (‏`shop_my_orders` · `shop_my_order` · `shop_addresses_of` · `shop_photos_mine` بيجدّدوا الجلسة): الـ API بيشغّل الـ `stable` في معاملة قراية بس، فبتقع هناك وبتعدّي عندك.
- **دالة `security definer` مفتوحة لـ `authenticated`** = ‏`has_perm` جوه جسمها هي، حتى لو بتقرا بس. والمبتكر عضو في `authenticated` برضه.

| الدوال | مين | الحزمة |
|---|---|---|
| `sf_door()` | جوه الداتابيز | 014 |
| `sf_ask_of(ask)` · `sf_subtree(p_taxonomy, p_term)` (الكلمة وكل اللي تحتها بأرقام اللغتين) · `sf_children_of(p_kind, p_id, p_lang)` · `sf_list_head(p_kind, p_taxonomy, p_id, p_lang)` · `sf_term_named(p_taxonomy, p_name, p_lang)` · `sf_title_of(p_name, p_lang)` · `sf_stock_word(p_status)` · `sf_num(p_value)` | جوه الداتابيز | 006 |
| `sf_cards_of(p_ids, p_lang)` · `sf_note_of(p_category, p_lang)` | جوه الداتابيز | 014 |
| `sf_ancestors(p_taxonomy, p_terms)` | جوه الداتابيز: الأقسام وآباءهم باللغتين | 015 |
| `sf_state(p_open boolean, p_shown int, p_main text) → text` · `sf_head_of(p_kind text, p_lang text, p_values jsonb) → { title, description }` | جوه الداتابيز: `private · empty · copy · open` · قوالب جوجل متملية | 029 |
| `shop_rate_take` · `shop_rate_look` · `shop_facts(p_lang, p_lines, p_codes)` · `shop_areas_put(p_rows) → int` | سيرفر | 017 |
| `shop_order_of_key(p_key)` · `shop_key_take(p_key)` · `shop_key_free(p_key)` · `shop_coupons_used(p_codes, p_phone, p_tag)` · `shop_numbers(p_subs, p_lines)` · `shop_book_facts(p_vendors, p_products, p_day)` · `shop_place(p)` · `shop_stock_back(p_order, p_items)` · `shop_order_view(p_order)` · `shop_thanks(p_order, p_hash)` · `shop_ship_of(p_order) → { number, url }` (لينك الشحنة من `order_tracking`، ومن هنا بس. نصها في رد SF-036 §1.9، و`p_order` هو `orders.id`) · `shop_book(p)` (العمولة والدفتر، بعد `shop_place`) | سيرفر | 034 |
| `shop_to_wrong(p_state, p_area) → text` · `shop_orders_of(p_phone, p_but) → int` · `shop_coupons_take(p_order, p_codes, p_tag, p_phone)` · `shop_stock_move(p_owner, p_by, p_was) → { ids, qty, was, open }` · `shop_alert(p_kind, p_title, p_body, p_entity, p_entity_id)` (**و30**) · `shop_tell(p_order, p_why)` (تنبيه واحد لنفس الأوردر والسبب) · `shop_order_hidden(p_placed)` (قاعدة الـ 90 يوم، من SF-020) | سيرفر | 034 |
| `shop_line_qty(p_item, p_qty)` · `shop_lines_off(p_order, p_items)` | سيرفر | 035 |
| `shop_session_phone(p_hash)` · `shop_phone_new_owner(p_phone)` · `shop_trial_code(p_phone)` · `shop_code_claim(p_most, p_channel)` · `shop_codes_wa_poke()` (trigger) | سيرفر | 019 |
| `shop_my_orders(p_session, p_page)` · `shop_my_order(p_session, p_number)` · `shop_addresses_of(p_session)` · `shop_address_save(p_session, p)` · `shop_address_drop(p_session, p_id)` · `shop_track(p_number, p_phone)` | سيرفر | 036 |
| `shop_upload_plan(p_limit)` · `shop_upload_done(p_ids)` · `shop_photos_mine(p_session, p_number)` · `shop_photos_thanks(p_order, p_hash)` · `shop_line_photos(p_lines)` | سيرفر | 020 |
| `shop_board()` · `shop_doc(p_kind, p_key)` · `shop_doc_ok(p_kind, p_doc)` · `shop_doc_save(p_kind, p_key, p_draft, p_version)` · `shop_publish(p_kind, p_key, p_version, p_why)` · `shop_history_of(p_kind, p_key)` · `shop_restore(p_history)` · `shop_preview_open()` (ومعاها `site`) | عضو: `store.*` حسب النوع | 022 |
| `shop_doc_bad(p_kind, p_key, p_doc)` · `shop_stale(p_kind, p_key)` · `shop_who(p_by)` · `shop_moved(p_before, p_after)` · `shop_site_part(p_kind, p_doc, p_lang)` · `shop_pic_ok(p_pic)` · `shop_runs_ok(p_runs)` · `shop_rich_ok(p_rich)` (نصهم في رد SF-023) | جوه الداتابيز | 022 |
| `shop_places(p_lang, p_find)` | عضو: `store.view` (الكلمة بتبان فين) | 038 |
| `shop_more_<النوع>(p_doc jsonb, p_key text)` · `shop_part_<النوع>(p_doc jsonb, p_lang text)` · `shop_put_<النوع>(p_key text, p_doc jsonb)` · `shop_tell_<النوع>(p_before jsonb, p_after jsonb)` | جوه الداتابيز: فحص زيادة للنوع · شكله في `sf_site` · كتابته في جدول القراية بتاعه · جملة التنبيه. **التوقيع ده بالحرف:** الدورة بتدوّر عليه، ودالة بتوقيع تاني مابتتناداش من غير كلمة | كل نوع حزمته |
| `shop_page_put(p, p_by, p_publish)` · `shop_page_rows(p_doc, p_key)` · `sf_page_of(p)` · `shop_page_own(p_no)` · `shop_path_taken(p_path, p_no)` · `shop_seo_put(p_path, p_changes, p_by)` | سيرفر (باب العضو هو `shop_doc_save` + `shop_publish` بس). ‏`shop_page_write` و`shop_page_put_job` و`shop_page_no` بيتشالوا | 023 |
| `shop_path_moved(p_old text, p_new text)` | جوه الداتابيز، في ملف `shop_pages`، ونص واحد: أي عنوان بيتنقل (صفحة · مجموعة · قسم · كلمة · متجر · منتج). ومعاه في نفس المعاملة صف `sf_pages` و`other` اللي بيشاور عليه | 023 |
| `shop_page_gone(p_key, p_to)` · `shop_seo_save(p_path, p_title, p_description)` | عضو: `store.edit` | 023 |
| `shop_ask_count(p_ask)` | عضو: `store.view` (كام منتج في سؤال بلوك المنتجات). ومعاه `draft` = صف مجموعة لسه مااتنشرتش (SF-039، بالإعداد `shop.draft` جوه المعاملة بس) | 023 |
| `shop_live()` | جوه الداتابيز: حي ولا تجربة، من `shop_mode`. كل طابور وكل حدث بيسأل منها. النص في `shop_sign_in`، وتوصيلها في الطابورين على SF-027 | 027 |
| `shop_media_alt(p_path, p_alt_ar, p_alt_en)` · `shop_media_drop(p_path)` · `shop_media_heavy(p_most)` | عضو: `store.edit` · `store.edit` · `store.view` | 026 |
| `shop_pics_of(p_ids)` · `shop_media_used()` · `shop_media_social_taken(p)` | سيرفر | 026 |
| `shop_collection_of(p_doc, p_key)` · `shop_layout_of(p_doc, p_category, p_product, p_lang)` | جوه الداتابيز | 039 |
| `shop_kit_of(p_product)` · `sf_kit_price(p_kit)` | سيرفر: الطقم وقطعه من غير نسبة ولا مبتكر · سعره. وفي المتصفح والسيرفر `IBMoney.kitOf` | 037 |
| `shop_both_langs(p_products)` · `shop_cat_family(p_cats)` (للعدّاد بس) · `shop_field_reach(p_row)` · `shop_coupon_bad(p_row)` · `shop_kept(p_kind, p_key, p_log_id, p_was, p_now)` | جوه الداتابيز | 024 |
| `shop_coupon_list(p_ask)` · `shop_coupon_save(p)` · `shop_coupon_close(p_code)` · `shop_coupon_orders(p_code)` · `shop_field_list()` · `shop_field_save(p)` · `shop_try_facts(p_lines, p_codes, p_lang, p_draft)` | عضو: `store.money`. الحفظين بياخدوا `is_new`، والمفاتيح اللي جت بس هي اللي بتتكتب | 024 |
| `shop_product_write(p, p_seen, p_by, p_key, p_bundle)` · `shop_product_put_one(p_norm, p_lang)` · `shop_product_cols(p, p_lang)` · `shop_terms_in(p_terms, p_taxonomy, p_lang)` · `shop_product_doc(p_id)` | سيرفر. المفتاح اللي مش في `p` عموده مابيتلمسش | 025 |
| `shop_product_trash` · `shop_product_restore` · `shop_product_vendor` · `shop_product_duplicate` · `shop_product_pictures_add` · `shop_product_version_back` | سيرفر، وكل واحدة آخر خانة فيها `p_by` | 025 |
| `shop_product_check(p, p_bundle)` · `shop_product_problems(p_page)` (الصفحة `0` = الأرقام والكلمات بس) | عضو: `products.view` | 025 · 041 |
| `shop_term_save(p)` · `shop_terms_merge(p_keep, p_drop)` · `shop_terms_unmerge(p_history)` · `shop_category_move(p_id, p_parent, p_slug)` · `shop_category_order(p_parent, p_ids)` | عضو: `products.add` | 040 |
| `shop_list_words_save(p_path text, p_intro text, p_below jsonb)` | عضو: `store.edit` | 040 |
| `shop_store_taken(p_slug, p_maker)` · `shop_options_in(p_options, p_lang)` · `shop_attrs_site(p_attrs, p_lang)` (في ملف `shop_terms`) | سيرفر | 040 |
| `shop_bundle_publish(p, p_by)` · `shop_stock_apply(p_skus)` · `shop_upload_begin(p_batch, p_by, p_rows)` · `shop_upload_poke(p_batch)` · `sf_html_ok(p_html)` | سيرفر | 041 |
| `shop_preview_product(p_id)` | عضو: `products.view` | 041 |
| `mk_mirror(p_vendors)` · `mk_withdraw_approve(p_id, p_day, p_account, p_by)` · `mk_withdraw_refuse(p_id, p_day, p_why)` · `mk_collect(p_move, p_day)` · `mk_statement(p_vendor, p_from, p_to)` · `mk_opening(p_vendor, p_amount, p_day)` | سيرفر. و`mk_line_back()` trigger على `returns` | 042 |
| `mk_order(p)` | سيرفر. كل أوردر جوه `orders` ممكن ياخد `status` و`status_day`، الاتنين اختياريين | 007 |
| `shop_out_run()` · `shop_out_take(p_what, p_most)` · `shop_out_done(p_what, p_id, p_state, p_why)` · `shop_out_table(p_what)` · `shop_mail_kinds(p_status, p_confirm)` | سيرفر. ‏`p_what` بتختار الجدول (إيميل ولا إعلان)، فـ SF-028 بتزوّد جدولها وtrigger بس، مفيش دوال طابور تانية ولا مهمة مجدولة تانية | 027 |
| `shop_missing_add(p_rows)` · `shop_move_list(p_ask)` · `shop_move_check(p_rows)` · `shop_move_save(p_rows)` | الأولى سيرفر · الباقي عضو: `store.edit` | 029 |
| `shop_missing_list(p_days, p_limit)` · `shop_seo_list(p_ask)` | عضو: `store.view` | 029 |
| `shop_form_take(p_name, p_lang, p_fields, p_mark)` · `shop_reviews(p_ask)` · `shop_review_hide(p_id, p_hide, p_why)` · `shop_search_words(p_lang)` | الأولى سيرفر · عضو: `store.view` · `store.edit` · `store.view` | 030 |
| `shop_style_run_open(p_rows)` · `shop_style_run_of(p_id)` · `shop_style_run_done(p_id, p_undone)` · `shop_style_runs_list()` · `shop_style_write(p_sku, p_en, p_ar, p_was)` | عضو: `products.bulk` | 031 |
| `shop_style_terms(p_names) → { en, ar, unknown, over }` | عضو: `products.view` | 031 |
| `shop_attrs_backfill()` | سيرفر (خطوة 6 يوم النقل) | 031 |
| `shop_move_platform(p_to)` · `shop_move_numbers()` · `shop_move_ledger_reset()` · `shop_move_step(p_step, p_result, p_note)` · `shop_move_done(p_step)` | سيرفر، ومابيسألوش `is_admin()` (G28) | 043 |
| `shop_move_addresses` · `shop_move_coupons` · `shop_move_coupon_uses` · `shop_move_notes` · `shop_move_statements` · `shop_move_withdrawals` (كلهم `p_rows`) · `shop_twin_save(p_order_id, p_woo_id, p_diff, p_ok)` | سيرفر (G28) | 032 |
| `shop_google_step(p_rows jsonb, p_why text) → { changed, back }` | سيرفر: 500 صف بالكتير، كله أو ولا حاجة، وصف في `shop_history` بنوع `google` | 044 |
| `shop_same_titles(p_lang text, p_template text)` | عضو: `store.view` | 044 |

**خطوة 6 يوم النقل أربع نداءات بالترتيب ده:** ‏`shop_move_numbers()` ← ‏`shop_move_platform('system')` ← ‏`shop_attrs_backfill()` ← الفحص. ورصيد البداية (`mk_opening`) قبلها: من غيره `shop_move_platform` بترفض.

### 5.2 المستندات (`shop_docs`)

- **الغلاف واحد لكل الأنواع:** `{ both: {…}, en: {…}, ar: {…} }`. ‏`both` اللي مابيتغيّرش مع اللغة. مفيش مفتاح رابع جنبهم (لا `no` ولا `kind`)، ولا في المزروع.
- **نوع جديد = تلات حاجات في نفس الحزمة:** شكله في `lib/doc-shapes.js`، وصفه في `shop_shapes`، وصفه في `shop_kinds` بمفتاح القراية والكتابة. والاتنين الأخرانيين بتكتبهم `tools/storefront/shapes.mjs` في `0478`، ومفيش migration تانية بتكتب شكل بإيدها. صفوف `shop_kinds` كلها من جدول `KEYS` في `doc-shapes.js`، ومعاهم اللي مالهمش مستند (`coupon` · `field` · `product` · `terms`)، ودول `shop_restore` بترفضهم.
- **لغة الأشكال** فيها كمان ‏`group` (‏`of`: خانات بأساميها) و`map` (مفتاح حر، و`each` شكل القيمة). بيتعملوا في SF-022، والحَكَمين (المتصفح والـ SQL) بيعرفوهم.
- **رد `shop_restore`:** ‏`{ version, draft_at, draft }`. ومسودة مستنية = مفيش كتابة، والرد `{ waiting: true, by, at, version, draft }`. ورد حفظ أو نشر على نسخة قديمة `{ stale: true, by, at, version }`.
- **رقم صفحة أو مجموعة جديدة** ‏`shop_doc_save` بتاخده من `shop_catalog_no` قبل `shop_more_…`، وبيرجع في `key`.
- **`shipping`** = ‏`both: { zones: [{ key, name, states, cost, plain, classes, sum }], free: { open, from, or_coupon, before_discount } }`.
- **`checkout`** = ‏`both: { states: [{ code, ar, en }], fields: [{ id, required }], pays, deposit: { usual, custom }, bundles }`، ولكل لغة `{ methods: [{ key, name, note }], steps, warranty, call }` (الشروط مش هنا: بيتها صفحة «الشروط والأحكام»). المحافظات 28، والزبون بيشوف اللي ليها منطقة شحن بس (27). كود المحافظة صح لو في `states`، مش من regex.
- **`checkout.both.fields`** تسع خانات بترتيبها: `[{ id, required }]`. الترتيب من الصف، ومفيش خانة بتتزوّد من اللوحة: بتتقدّم وتتأخّر، وإجباري ولا لأ.
- **`menus`** خمس مستندات مش واحد: `key` = ‏`offer` · `main` · `drawer` · `bar` · `foot`، والشكل هو اللي `sf_site` بترجّعه لنفس الحتة: ‏`offer { text, code }` · ‏`main` ← `nav` · `drawer` · ‏`bar` ← `bottom` · ‏`foot` ← `lists` و`social` و`said`. القايمة **مفرودة**، وكل سطر عليه `d` من 0 لـ 3 (أربع درجات زي النهارده). و`both.part` = اسم المفتاح، لأن `shop_part_menus` مابتستلمش المفتاح. نشر مفتاح مابيلمسش الباقي.
- **`shop_board()`** نداء واحد لصفحة «المتجر الإلكتروني»: `{ live, today, code, drafts, last, needs, cards }`، وشكله بالحرف في `brief-SF-022-v2.md` §5.2. مفتاح الكارت بيطلع لصاحب صلاحيته بس.
- **`page`** = ‏`both: { kind: 'page' | 'post' | 'home', category? }`، والباقي كله لكل لغة: ‏`{ path, heading, title?, seo_description?, blocks }`. ‏`title` و`seo_description` كلام جوجل ومش إجباريين، والـ `h1` من `heading`. المفتاح هو الرقم، ونوعه في `shop_docs` دايمًا `page`. ‏`both.category` للمقال بس: رقم القسم الإنجليزي اللي بيتعرض منه صف المنتجات في آخره.
- **`seo`** = ‏`both: { returns_days }`، ولكل لغة `{ title, description }` لـ `product · category · brand · color · material · style · size · store · article · topic · collection`. المتغيّرات: ‏`{الاسم} {المقاس} {اللون} {الخامة} {المبتكر} {القسم} {العدد} {أقل سعر} {المتجر} {الجملة}`، وجداول القوالب في `brief-SF-044-v1.md` §3.
- **`look`:** الألوان في `both` بأسامي `brand_default` · `brand_hover` · `mark` · `mark_hover` · `bg_base` · `bg_tint` · `text_primary` · `text_on_brand`، ومعاهم `radius` · `badge` · `logo`، و«صورة المشاركة» واحدة (1200×630).
- **`contact.both`** فيه `code_channel` (الرقم اللي بيبعت كود الدخول): بيتحفظ هنا ومابيوصلش لـ `sf_site`.
- الاتنين الأولانيين `site: false` (ليهم دوالهم)، و`page` كمان: مابيتكتبوش في `sf_site`.
- **المزروع في الـ migrations بيتفتح ويتحفظ ويتنشر من اللوحة من غير أي تعديل، والداتا هي هي بالحرف.** ده اختبار لكل نوع.

### 5.3 مدة كل جدول، وقسمه في «امسح كل حاجة»

السطرين في ملف الحزمة اللي بتعمل الجدول، بعد الـ `create table`. ‏`data_cleanup` و`data_wipe_map` **بيتزوّد عليهم في مكانهم** (`pg_get_functiondef` ← `replace` ← `execute` ← تأكد)، عمرهم ما يتكتبوا من نص منسوخ. المثال الكامل في `answer-SF-022-v1.md`.

| الجدول | بيتمسح لوحده بعد | القسم |
|---|---|---|
| `mk_moves` · `mk_refunds` · `mk_shares` · `mk_withdraws` · `mk_orders` · `old_statements` | — | accounts |
| `sf_reviews` · `shop_upload_rows` · `shop_style_runs` | — | products |
| `shop_orders` · `shop_coupon_uses` · `shop_twin_orders` · `old_order_notes` | — (و`ua · fbp · fbc` من `shop_orders.source` بعد 30 يوم) | orders |
| `shop_mail_out` · `shop_event_out` | 180 يوم | orders |
| `shop_codes` · `shop_sessions` | يوم من نهايته · 180 يوم من نهايتها (قبل كده قاعدة «الشريحة اتباعت» بتقع) | cs |
| `shop_addresses` · `shop_uploads` | 180 يوم من آخر استعمال · 180 يوم من ما الأوردر يقفل | cs |
| `shop_rate` · `shop_key_holds` · `shop_previews` · `shop_missing` · `shop_move_log` | يومين · يوم · نهايته · 90 يوم · — | logs |
| `shop_form_mark` | يومين | tickets |

الأقسام عشرة بس: `orders · vendors · products · accounts · inventory · cs · tickets · marketing · hr · logs`. وجدول إعدادات (من غير بيانات حد) اسمه بيتكتب في قايمة الاختبار `supabase/tests/shop_lives.sql`، فأي جدول جديد مش في ده ولا في ده بيوقّعه.

## 6. الأرقام

| الـ sequence | لـ | بتبدأ من |
|---|---|---|
| `shop_order_no` | `orders.id` = `orders.number`، و`sub_orders.shop_no` | 10,000,000 طول ما القديم شغّال، ويوم النقل بتتظبط على آخر رقم + 1,000 (SF-043) |
| `shop_line_no` | `order_items.id` | 1,000,000,000,000 |
| `shop_catalog_no` | منتجات وتركيبات وأقسام وبراندات وكلمات ومبتكرين السيستم **والصفحات والمقالات** | 100,000,000 (بيدخل في `int`) |

التلاتة sequence على طول (`nextval('public.shop_catalog_no')` جوه الدالة)، من غير دالة غلاف ومن غير `grant` لعضو. أول حزمة بتحتاج واحد بتعمله بـ `if not exists`.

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
| الجلسة: `sf:quote` · `sf:codes` · `sf:list` · `sf:pass` | آخر حساب · أكواد الكوبون اللي الزبون كتبها (5 بالكتير، وبتتبعت مع كل `quote` و`place`) · مكان الرجوع في القايمة · مفتاح صفحة الشكر `{ number, token }` | لحد ما التاب يتقفل |

- ‏`sf:quote` بتشيل `sums` مع أي تغيير في السلة وبتسيب `lines`: اقرا `quote?.sums` مش `quote`.
- كله من ملف واحد `src/js/store.js` بيستحمل نافذة خاصة وجهاز مليان.
- **الكوكي الوحيد `__Host-sf`:** `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=5184000`.
- **الأحداث على الصفحة:** `sf:count` (الإضافة والتغيير هنا) · `sf:cart` و`sf:wish` (اتغيّرت من تاب تاني أو من زرار الرجوع: ارسم تاني) · `sf:quote` · `sf:purchase`.
- **العلامات `data-sf-*`:** ‏`note` (رسالة «اتضاف») · `back` و`next` (أسهم الصف) · `up` (سهم الرجوع جنب العنوان) · `list` و`filters` و`suggest` و`seen` و`cards` (حتت بتتبدّل بـ `swap`) · `buy` (عمود الشراء) · `product` (رقم المنتج وسعره ومخزونه) · `slot` (مكان محجوز) · `css` (§9) · `checkout` (فورم الدفع) · `to-checkout` (لينك «كمّل للدفع») · `group` و`grid` و`end` و`from` و`foot` (حتت القايمة — SF-010) · `api` (عنوان دوال Supabase) · `personal` و`filled` (حتة فيها بيانات الزبون، واللي السكريبت رسمه جواها: بيتفضّوا مع `pagehide`). عمرها ما تبقى أسامي كلاسات.

## 8. الكاش

**Cloudflare مابيقدّمش صفحة قديمة وهو بيجيب الجديدة لو في الهيدر `s-maxage`** (C8 في القواعد). عشان كده هيدرين:

| الرد | `cache-control` (المتصفح) | `cloudflare-cdn-cache-control` (الحافة) |
|---|---|---|
| أي صفحة: هوم · قايمة · فلتر · بحث · منتج · مقال، والقوالب الفاضية (سلة · دفع · شكر · حساب · مفضلة) | `public, max-age=60` | `public, max-age=60, stale-while-revalidate=180, stale-if-error=86400` |
| تحويل 301 | `public, max-age=300` | `public, max-age=3600` |
| `sitemap*.xml` · `robots.txt` | `public, max-age=300` | `public, max-age=3600, stale-if-error=86400` |
| الفيدز | `public, max-age=300` | `public, max-age=21600, stale-if-error=86400` |
| على التجربة: ملفات الـ sitemap (404) · `robots.txt` (نفس الملف بتاع الحي) | `no-store` | — |
| 404 · 503 · `/api/*` · معاينة · `part=suggest` · `seen=` · `ids=` | `no-store` | — |
| `/_sf/*` · الصور من عندنا | سنة و`immutable` | — |

- **البوابة مابتتكاش والصفحات بتتكاش:** الـ `default` بيشيل من العنوان كلام الإعلانات (`utm_*` · `fbclid` · `gclid` · `gbraid` · `wbraid` · `ttclid` · `msclkid` · `srsltid` · `_gl` · `gad_source` · `gad_campaignid`، من `lib/ad-words.js`)، وبيرتّب الباقي، وبينادي `ctx.exports.Pages.fetch()`. من غيرها كل ضغطة إعلان بتعمل نسخة كاش لوحدها. الرد 301؟ بيرجّع الكلام اللي شاله على العنوان الجديد. ومن غير `ctx.exports` (في Node) بينادي `Pages.fetch` على طول.
- `wrangler.toml`: ‏`[cache] enabled = true` · `[exports.default.cache] enabled = false` · `[exports.Pages.cache] enabled = true` (‏Wrangler ‏4.107 وطالع).
- القراية بتتحفظ دقيقة في الذاكرة بحد أقصى للعدد، ولو الداتا وقعت بيقدّم آخر حاجة عنده.
- **يعني النشر بيبان للزوار في خمس دقايق بالكتير.** واللي نشر بيشوفه على طول بمفتاح المعاينة.
- كوكي أو هيدر الزائر عمرهم ما يتقروا في صفحة بتتكاش: الكاش بالعنوان بس.

## 9. الـ CSP

الأساس في `server/respond.js` وبينزل مع **كل** رد HTML (ومنهم الـ 404 والقوالب الفاضية) من `pageAnswer` واحدة. السياسة من `policyOf(env, asks, ids)`: ‏`asks` أسامي من الجدول ده، لكل نوع صفحة في جدول `ASKS`، وكل اسم صف في `MORE` بيرجّع `{ '<التوجيه>': [أماكن] }`. مفيش `replace` على نص السياسة، ومفيش `policyFor`:

| الاسم | بيزوّد | لمين |
|---|---|---|
| (الأساس) | زي SF-008، ومعاه `connect-src 'self'`، و`upgrade-insecure-requests` لما `SITE` تبقى `https` بس (سفاري بيحوّل `http://localhost` والصفحة بتطلع من غير ستايل) | كل الصفحات |
| `human` | `https://challenges.cloudflare.com` في `script-src` و`frame-src` | الدفع · الدخول · حسابي (كارت الدخول جواه) · التتبع · الصفحة اللي عليها فورم · المنتج اللي فيه رفع |
| `media` | عنوان Supabase في `connect-src` و`media-src` و`img-src` | كل صفحات المنتج · تخيّل · حسابي · الشكر |
| `track` | عناوين سكريبتات المنصات **بالمسار مش بالدومين** (القايمة في SF-028) | الصفحات اللي مفيهاش بيانات زبون بس |
| `preview` | `frame-ancestors 'self' <OPS>` ومن غير `x-frame-options` | رد `?preview=` بمفتاح صحيح بس |

- على كل رد: `strict-transport-security: max-age=31536000` · `permissions-policy: camera=(), microphone=(), geolocation=(), payment=()` · `cross-origin-opener-policy: same-origin` · والتلاتة اللي في SF-008.
- **`style-src 'self'` و`blob:` ممنوع في كل مكان.** كود قديم بيكتب `style="…"`: بيتحوّل `data-sf-css` وبيتطبّق بـ `element.style.cssText` (مسموح). والصورة المختارة بتتقري بـ `createImageBitmap(file)` والمعاينة `canvas.toDataURL`.

## 10. الأسامي السرية والإعدادات

- **الـ Worker:** أسرار `STORE_DOOR_SECRET` · `STORE_READ_KEY`. متغيّرات `SITE` · `OPS` (عنوان السيستم) · `SUPABASE_URL` · `SUPABASE_ANON_KEY` · `TURNSTILE_SITE_KEY` · `OLD_SITE` (طول ما الصور القديمة لسه بتتنقل، وبعدها بيتشال) · `DESIGN_PAGE` (صفحة التصميم، نفس اسم وقيمة متغيّر دالة `design`). ربط `ASSETS`، وبعدين `PICTURES` (R2).
- **الدوال:** `STORE_DOOR_SECRET` (نفس القيمة) · `STORE_PEPPER` · `TURNSTILE_SECRET` الموجود. **مفيش غيرهم.** عنوان الموقع والسيستم من `shop_mode.site` و`shop_mode.ops`، وbucket صور السوشيال `marketing` مكتوب ثابت.
- **متغيّر مش في القايمتين دول مابيتقراش.** محتاج واحد؟ اكتبه في أول الـ `request` تحت «أسامي جديدة» ومعاه ليه.
- **`STORE_PEPPER`** ‏32 بايت عشوائي (base64) وعمره ما بيتستعمل على طول: لكل شغلانة مفتاحها ‏`HMAC-SHA256(STORE_PEPPER, "<الشغلانة>.v1")`. الشغلانات: ‏`store-code` · `store-seal` · `store-phone` (الـ `phone_tag`) · `store-thanks` · `store-rate` · `store-design` · `store-form` (علامة الفورم اللي اتبعتت). من دالة واحدة `keyOfJob(pepper, job)` في `_shared/store-keys.js` (الناتج hex، و`pepper` بيتاخد نص زي ما هو). سر فاضي أو شغلانة مش في القايمة = الدالة بترمي أول ما تبدأ، مش في نص الأوردر. الاستثناء ‏`cs-wa` و`design`: شغّالين قبل المتجر، فمن غير السر بيكمّلوا من غير الحتة دي (**و7**).
- **تجربة ولا حي:** مصدر واحد `shop_mode.live`، و`sf_site` بترجّعه في `live`. مفيش صف أو `false` = تجربة: كل صفحة `noindex` وفوقها شريط «نسخة تجربة»، والتتبع مقفول، ومفيش إيميل ولا واتساب ولا حدث بيطلع (الصف بيتعلّم `trial`). مفيش متغيّر ولا زرار بيغيّره. الكود بيسأل `shop_live()` جوه الداتابيز.
- **صف `shop_mode` بيتكتب بالإيد يوم التشغيل** (`one = true` · `live` · `site` · `ops`) بـ `insert … on conflict (one) do update`. الجدول فاضي بعد كل الـ migrations، ومفيش migration بتكتب فيه: ‏`update` لوحدها بترد صفر صفوف. والسطر في خطوات التشغيل في الـ `request` (SF-026 للتجربة، SF-043 للحي). ومن غير صف `store-catalog` بترد 503 `not_ready`.
- **المتجر فيه مفتاحين بس:** ‏`settings.store.platform` (مين بيدير الأوردر والمنتج والمدونة: `woo` ولا `system`، وبيتقري بـ `readStore(db)`)، و`shop_mode.live`. مفيش تالت من غير ما تسأل.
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
- **`store-catalog`** هي الوحيدة اللي المتصفح بيناديها على طول (G4): الـ CORS على كل رد منها (SF-026)، وكل فعل ليه سطر في جدول `RIGHTS` في `handle.js` (SF-025 بتعمله، والباقي بيزوّدوا سطورهم)، وسطر مش موجود = 403.
- **`maker_book_again`** ‏`{ order_id }` في `woo-sync`، في مجموعة أفعال الدفتر وبصلاحية `withdraw_approve` (SF-042): بيعيد `shop_book` على أوردر المتجر من صفوفه بعد ما النسبة الناقصة تتكتب. ‏`{ result: 'ok', written, kept }` أو `{ result: 'skipped', reason: 'no_rate', vendors }`.
- **`woo-sync` على `system`:** أفعال المنتجات كلها مجموعة واحدة `catalog` في `_shared/store/acts.js`، وبترد 409 `moved` على العضو. والمهام المجدولة بتكمّل على جداولنا من جدول `JOBS` في `_shared/catalog-run.js` (`exec_tick` من SF-025، و`stock_push` من SF-041).
- **أول ملف في مكان جديد** (`supabase/functions/store-*/` · `app/js/pages/store-*.js` · migrations `045…` → `049…`): مساره بيتزوّد في أول `.claude/rules/storefront.md` في نفس الحزمة. مسار مالوش ملف بيوقّع اختبار، فماتزوّدش قبلها.

## 12. الترتيب

نفس الخمس دفعات في `brief-SF-v4.md` §2:

| الدفعة | الحزم بالترتيب |
|---|---|
| أ | SF-006 ← SF-007 ← SF-014 ← SF-009 ← SF-010 ← SF-011 ← SF-012 ← SF-013 |
| ب | SF-015 ← SF-017 ← SF-016 ← SF-034 ← SF-018 ← SF-035 |
| ج | SF-019 ← SF-036 ← SF-020 ← SF-021 ← SF-037 |
| د | SF-022 ← SF-038 ← SF-026 ← SF-023 ← SF-039 ← SF-024 ← SF-025 ← SF-040 ← SF-041 ← SF-031 |
| هـ | SF-042 ← SF-027 ← SF-028 ← SF-029 ← SF-030 ← SF-032 ← SF-043 ← SF-044 |

‏SF-044 هي حزمة جوجل (`brief-SF-044-v1.md`). أي «SF-044» تانية مكتوبة في نص قديم ملغية.

**أرقام الـ migrations:** كل ملف بيفضل باسمه ورقمه اللي على الفرع. أنا بنقل الأرقام مرة واحدة وقت الدمج، ومعاهم أي حاجة بتذكرهم، فـ**اذكر الملف باسمه من غير رقمه** في أي تعليق أو اختبار (`shop_board` مش `0470`).

- **ولا ملف منهم اتطبّق على الحي، فكل دالة ليها نص واحد في ملفها.** محتاج تغيّر دالة؟ افتح ملفها وغيّرها هناك، حتى لو الملف بتاع حزمة تانية، وقول ده في الـ `request`. `create or replace` لنفس الدالة في ملف تاني = البوابة بترفضه: كان فيه 26 دالة مكتوبين مرتين وتلاتة وخمسة، والأخيرة بس شغّالة، فأي تصليح في الأولى كان هيضيع.
- عمود جديد في جدول من جداول الموقع = في `create table` بتاعه.
- **دالة أو جدول موجودين في السيستم قبل الموقع** (`data_wipe_map` · `data_cleanup` · `store_cfg` · `orders_screen` · `app_secret_env` · `app_secret_name_ok` · `maker_collect_due` · `design_page_rules` · `wa_poke` · `alerts_rule_of` · `orders_v`): بيتزوّد عليهم في مكانهم من النص الحي (§5.3)، عمرهم ما يتكتبوا من نص منسوخ.
- ملف جديد فعلًا (جدول مالوش مكان)؟ ملفات المتجر على الفرع من `0450` لـ `0491`، فالجديد من `0492` وطالع بالترتيب. القايمة القديمة (أرقام قبل `0450`) ملغية. اكتب الرقم في أول الـ `request`.
- **ملفات بتكتبها أداة بس:** `0453` · `0455` (وفيه داتا الصفحات نفسها) · `0478` (كل `shop_shapes` و`shop_blocks` و`shop_kinds`، ومحتوى `0483` بيدخل فيه) · `0480`. الأربعة دول بأرقامهم عشان الأداة بتكتب باسم الملف. بتتولد تاني مع كل تغيير في أصلها، ومابتتعدّلش بالإيد، ومفيش ملف تاني بيكتب في نفس الجداول. ومفيش SQL بيتشغّل بعد الـ migrations من برّه (`supabase/seed` بيتشال).

كل حزمة بتتبني فوق اللي قبلها. وSF-033 (Paymob) واقفة لحد ما صفوت يقول.

- **الجداول الجديدة مابتدخلش `MUST`** بتاعة `tools/backup/plan.mjs` (النسخة اليومية بتقع لو الجدول مش على الحي): اكتب أساميها في الـ `request`، وأنا بزوّدها يوم التطبيق.

## 13. المتجر الحقيقي على جهازك

**`npm run real`** بيشغّل المتجر بالأجزاء اللي هتشتغل يوم النقل، من غير ما أي حاجة تخرج من جهازك: الـ Worker زي ما هو ← دوال `store-*` بـ `index.ts` بتاعتها في Deno ← قاعدة Postgres عليها كل الـ migrations، ووراهم متجر صغير متألّف (`tools/storefront/real/catalog.sql`). و`node tools/storefront/real/shop.mjs` بيفتحه لك في المتصفح.

| الملف | بيعمل إيه |
|---|---|
| `real/rest.mjs` | باب الداتابيز زي Supabase بالحرف: الأسامي بالاسم · دور المفتاح · الـ `stable` قراية بس · وقت كل دور |
| `real/functions.mjs` · `function.ts` | كل دالة في Deno لوحدها، بالمتغيّرات اللي في §10 بس |
| `real/worker.mjs` | الـ Worker باللي Cloudflare بتدّيهوله بس: مفيش `Buffer` ولا `process` |
| `real/storage.mjs` | التخزين بحدود الـ buckets ولينكات بتخلص، وبيمضي ملف أو قايمة |
| `real/knock.sql` | ‏`net` و`vault` زي الحي: اللي الداتابيز بتبعته بيتسجل في `net.sent` (`url` · `headers` · `body`)، و`shop.knock(name, body, headers)` بتوصّله لدالته. ماتعملش واحد تاني منهم |
| `real/host.mjs` | العالم اللي برّه: ‏`shop.outside` فيها كل اللي خرج، وكل منصة بترد بكلامها هي (ميتا `events_received` · تيك توك `code: 0`) |
| `tests/real/*.real.mjs` | رحلات الزبون: **اختبار القبول، مابيتعدّلش.** لقيت رحلة غلط؟ قولها في الـ `request`. ورحلاتك في ملفات جديدة جنبهم: ده مسموح، ومنهم `trial.real.mjs` (SF-009) · `today.real.mjs` (SF-013) · `copies.real.mjs` (SF-044) |

- **بديل مكتوب بالإيد لدالة أو لداتابيز = مش اختبار.** ‏`whole.mjs` مابيتستعملش من SF-017 وطالع: كل حزمة بتنقل اختباراتها هنا (`realShop()` و`visitor(shop)`).
- محتاج Deno وPlaywright: ‏`npx --yes deno@2` بينزّله، أو `tool-SF-deno-here-v1.mjs`.
- كود الدخول في التجربة من جدول `shop_trial_codes(phone, code)`: موجود في قاعدة التجربة بس، **ومالوش migration**، والدالة بتبص عليه بـ `to_regclass`. الكود عمره ما بيرجع في رد.
- **اللي محتاج حاجة برّه جهازك** (الموقع القديم · الـ staging · برامج البريد · لينك التجربة · أسبوعين مقارنة) مكتوب في البريف «عند Claude»، ومش عليك.
