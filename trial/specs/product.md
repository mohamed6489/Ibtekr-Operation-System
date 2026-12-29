# Screen: product page (PDP) — spec for the brief

Source of every claim: `docs/storefront/old-site/product-{en,ar}-{390,820,1440}[-full].webp` (all 12, taken 28 Dec) and pages saved 29 Dec in `./pages/` (plain GET, 35 requests, none refused).

Saved pages by kind: variable `var-en/ar` (fiberglass-pendant-light-a108) · variable with price range `range-en/ar` (saladins-shield) · variable with colour `color-en/ar` (macrame-wall-hanging-leaves-20) · simple `simple-en/ar` (macrame-wall-decor-43) · text option `text1-en/ar` (cloud-frame), `text2-en`, `p-cushion-cover-26`, `p-boho-walls-set-21`, `p-frame-quilling-10` · upload option `photo1-en/ar`, `photo2-en`, `p-*-copy` · out of stock `oos-en/ar` (macrame-wall-leaves) · backorder `bo-en/ar` (storage-basket-3) · long description `long-en/ar` (plant-hanger-8).

Two things the task assumed that the pages do not show:
- **No paid option was found.** Every add-ons field on the personalised pages opened (11 English products, 2 Arabic twins) has price 0: one required text or one required upload. boho-walls-set-24, listed under custom photos, has no field. Not all 42 products with fields were opened.
- **No description table exists.** `tests/fixtures/descriptions-2026-12.json` covers every tag in the 6,431 descriptions and has no `<table>`. The only table is "Additional information".

Notation: `P.x` = field `x` of `sf_product(id, lang)`. "1440/820/390" = widths.

## 1. Elements, top to bottom (order of the old phone page)

### 1. Shell (offer bar, header, footer, bottom bar)
`sf_site` — already built (`storefront/ui/shell.js`). Keep. The language switch uses `P.other`.

### 2. Previous / back to shop / next arrows
Old: three icons; hover card with the neighbour's picture, name, price; middle one "Back to products" → /shop/. 1440: own row above the content with a line under it, inline-start side. 390: same row as the breadcrumb (AR wraps under it). Source: **missing** (no neighbour in `sf_product`). Keep (copy); drop hover card on touch.

### 3. Breadcrumb
Home / category chain / product name. Source `P.up[{label,to}]` + `P.name`; "Home" fixed word. 1440 shows the product name; 390 and 820 do not. Keep. Note: today's chain often starts at "Best Seller" and varies in depth (2–4 levels); `up` follows Dokan's chosen category and may differ — compare in data check.

### 4. Main picture
One picture per slide, own ratio (877×1002, 877×766, 700×800 seen — not a fixed 7:8). alt "{name} - Image N" / "{name} - الصورة N". `fetchpriority=high`, preloaded. Source `P.images[]` (URL only: no width/height/sizes). 390/820: full width; 820 AR: half width beside the box. 1440: ~440px beside a vertical thumbnail strip. Keep + fix: reserve the ratio (needs w/h), add swipe dots (plan أ.4), ≤120 KB.

### 5. Badge on the picture
"-28%" round, inline-end top (EN right, AR left). Out of stock adds a second badge "Sold out" (English also on AR). Source `P.off`, `P.stock=='out'`. Keep; translate "Sold out".

### 6. Full-screen button and viewer
Round button, inline-start bottom; opens a lightbox (PhotoSwipe) with the 1050×1200 originals. No hover zoom (`zoom_enable: no`). "Click to enlarge" (English on AR). Source `P.images`. Keep; pinch-zoom and Back closes it (plan); no third-party library (plan §6 forbids swiper etc.).

### 7. Thumbnails
190×217 files. 1440: vertical strip at inline-start of the main picture, 3 visible. 820: row under, 4 visible. 390: row under, 3 visible. Active one is faded. Choosing a variation jumps the main picture to `variations[].image`. A108 has 9 pictures; others 3–4. Source `P.images` (**no thumbnail size**). Keep; mark active with a border, not fading.

### 8. Brand logo
Image ~126×70, link to /brand/<slug>/. 390/820: above/inline-start of the title and price. 1440: opposite the title (inline-end). Source `P.brand{name,to}`; **logo missing**. Keep; show the name as a chip when no logo.

### 9. Title
H1 = name. Source `P.name`. Keep. Fix: 820 EN pushes it to the far right of the logo.

### 10. Price
Struck old price then current price: "3,690 EGP  2,650 EGP" (Latin digits, "EGP" both languages). Different variation prices: "1,500 EGP – 2,440 EGP", nothing struck. When a variation is selected the price becomes that variation's (`single_product_variations_price: yes`). Hidden words: "Original price was: … / Current price is: …", "Price range: … through …". Source `P.price`, `P.was`, `P.to`, `P.variations[].price/was`. Keep; when `to` is set show the range without `was`.

### 11. Short description
Plain paragraph(s) under the price. Source `P.short` (HTML; fixtures hold h1–h6, lists, junk attributes, unclosed tags). Keep. Fix: demote headings (one H1), strip `style/class/data-*/dir`.

### 12. Size and material lines (new)
Plan أ.4 (ب): two lines under the price. Source `P.options` where key `pa_size` / `pa_material` (label and values). Fix: today buried in the last paragraph / tab.

### 13. Variation choice
Table of label + control. Colour = round swatches (colour fill, image for "Multicolor", text chip when no colour set, e.g. White), name in a tooltip, check mark on the chosen one. Size = `<select>` "Choose an option" / "حدد خيارًا". "Clear" / "إزالة" link. EN preselects the default (A108: brown + size); range product preselects 24*11. AR A108 preselects nothing. Source `P.options[choose=true]{key,label,values[{slug,label}]}`, `P.first`, `P.variations[{id,price,was,stock,image,options}]`; a missing key in `variations[].options` = any value. **Swatch colour/image missing.** Changes on choice: price, main picture, SKU, stock/button. Keep the look (swatches for colour, list for size); fix the faults F1–F3.

### 14. Messages of the choice
From the page's own settings (EN/AR, see texts): no match, choose options first, unavailable, selection reset. Keep, but beside the control (plan), not as an alert.

### 15. Option field: text (add-ons plugin)
Label "Write your name" / "اكتب اسمك" + red "*"; text input, min 1, max 10 characters; under it "A 50% deposit is required to confirm the order." (EN only) + "Min: 1 characters" "Max: 10 characters" / "حد ادنى: 1 حروف" "حد اقصى: 10 حروف". No price text, total unchanged. Sits above quantity. Source: **missing** (`P.custom` is a boolean only). Keep; required error beside the field; counter.

### 16. Option field: image upload
Label "Upload your image" / "ارفع الصور" + "*"; drop zone "Drop files here to upload" (English on AR); "Up to 5 images" / "حد اقصى 5 صور"; "Max file size: 2 MB"; "Permitted file types: jpg jpeg jpe png" (both English on AR); "The file is too big", "You cannot upload files of this type", "You cannot upload any more files."; Add to cart is disabled while uploading (`disable_button_uploads: yes`). Price 0. Source: **missing**. Keep; translate; the upload storage belongs to the buying part (SF part 4).

### 17. Quantity
"-  1  +", min 1, no max; same row as the button (AR mirrored). aria "{name} quantity" / "{name} الكمية", "Product quantity" / "كمية المنتج", "Decrease/Increase quantity" (English on AR). Source `P.one` (true → hide). Keep; 44px targets.

### 18. Add to cart
Gold full-width button "Add to cart" / "اضف الى السلة". Source `P.stock`, `P.variations[].stock`. Keep. The cart itself is SF part 4: until then the brief must say what the button does on the trial link.

### 19. After adding
Ajax add, the cart side drawer opens; "Product was successfully added to your cart." (English on AR), auto-hides 5 s, "View cart" / "عرض السلة". Keep for part 4 (plan: small sheet on phone).

### 20. Stock words
Out of stock: the whole form (choices, quantity, button) is replaced by "Out of stock" / "غير متوفر في المخزون". In stock: nothing. Backorder: **no words**, normal button. Source `P.stock` in|order|out. Keep; for `order` the delivery line (22) carries the meaning.

### 21. Instalment banner
One picture 839×174 (`2024/05/en-3.webp`, `ar-3.webp`), not a link, empty alt: "0% Interest · Up To 6 Months Installment · Now available on ibtekr club" + bank logos / "0% فوائد · قسط الان لغاية ٦ شهور · متوفر الان على موقع ابتكر". Shows even when out of stock. A second picture (pdp-*.webp) is in the HTML, hidden at all widths: drop. Source: **missing** from the six functions (a shell file). Keep (true from the Paymob opening day, ق1); give it alt text.

### 22. Expected delivery
Truck icon "Estimated delivery: 2027/01/07 – 2027/01/12" / "موعد التسليم المتوقع: …". On 29 Dec = 8 to 12 working days with Fridays off (28 Dec pictures agree: 01/06–01/11). **Only some products show it** (A108, saladin, storage-basket, cushion, boho-walls have it; decoro, antikiano, dokan-elbanna, sugar-crafts, wood-rope pages and out of stock do not). The same dates on every product that has it. Source: `P.days` only; the rule also needs `notif_eta {ship, span, off, holidays, mode, text}` (`IBNotifCatalog.etaOf`) → **missing**. Fix: one line on every in-stock product, above the button (plan أ.4 ب).

### 23. Three trust lines
Eye "Check Before Acceptance" / "معاينة قبل الاستلام"; badge "manufacturing warranty." / "ضمان ضد عيوب التصنيع"; hand "Made per Order." / "ينفذ عند الطلب". Same on every page seen. Source: **missing** (shell words). Keep; correct the English.

### 24. Wishlist
Heart "Add to wishlist" / "أضف إلى المفضلة" (remove: "Remove from wishlist" also on AR); link /wishlist/. Source `P.id`; stored on the device (plan, س26). Keep. No compare element exists on the page.

### 25. SKU
"SKU: X" / "كود المنتج: X". Follows the selected variation. Source `P.sku`; **`variations[].sku` missing**. Keep.

### 26. Share
"Share:" / "مشاركة :" + Facebook, X, LinkedIn links (WhatsApp icon also seen at AR 820). Plain links to the page URL. Source `P.path` + `env.SITE`. Keep.

### 27. Tabs
Order: Description (only with a long description) · Additional information · About brand (some brands) · Reviews (N) (on some pages only: A108, oos, upload products, cushion; never beside a brand tab on the pages seen) · Shipping & Delivery. 1440: horizontal tabs centred, first selected. 390/820: accordion; EN first open, AR all closed. Keep; first open in both.

### 28. Description tab
`P.html`. Heading "Description"; Arabic label not observed (no saved AR page has one). Keep.

### 29. Additional information
Rows label → value: Color, Size, Brand, Style, Material (order of the site); values comma-joined; Color, Brand, Style, Material link to their archive pages. 390: one column; 820/1440: two. Source `P.options[]{label,values[].label}` (all attributes; **confirm non-choice ones are returned**) + `P.brand`; **`values[].to` missing**. AR labels today "لون / المقاس / العلامة التجارية / الاستايل / الخامات"; `sf_site.labels` says "اللون / الستايل" — use those. Keep.

### 30. Reviews
"Reviews (0)", "There are no reviews yet.", "Be the first to review “{name}”", a write form (rating, review, name, email). Source: **missing**. Fix (plan س3, ق8): read-only list of moved reviews (stars, text, first name only), shown from one review up; no tab at 0; no form.

### 31. About brand
Hand-made block per brand: logo, two paragraphs, buttons "VIEW ALL PRODUCTS" / "عرض جميع المنتجات" (→ /shop/?filter_brand=) and "READ MORE" / "اقرأ المزيد" (→ the maker's WordPress page, e.g. /decoro-micro-store/, /antikano-mini-store/, /sala, /WOOD-&-ROPE); 1440 only: 3 best sellers of the brand. Seen for Decoro, Antikiano, Sugar Crafts, Sala, Wood & Rope; not for Glasstora, dokan-elbanna, hands, art-craft, Antikiano Premium. Source: **missing**. Keep; "view all" → `P.brand.to`.

### 32. Shipping & Delivery
Same fixed text everywhere: H2, two paragraphs, four boxes (7-10 days, return & refund, 24/7 support, warranty), each box linking to "#". Source: **missing** (shell words; full text in `pages/var-en.html`, `var-ar.html`). Keep; dead links become plain boxes.

### 33. Related products
"Related products" / "منتجات ذات صلة"; **4** cards (picture 430×490, badge, heart, name, struck+price, "Add to cart" button). 820/1440: 4 in a row; 390: carousel 1.5 cards. Cards share the lighting section with the product (floor lamps under a pendant). Source `P.related[8]` cards `{id,path,name,image,price,to,was,off,choose,custom,stock,brand}`. Keep 4 (first four); the button must be a button, not a GET `?add-to-cart=` link; `choose|custom` → goes to the product.

### 34. Recently viewed
"RECENTLY VIEWED PRODUCTS" / "المنتجات المعروضة مؤخرا" with nothing under it (setting: max 12). Source: device storage. Fix (plan): hidden when empty; otherwise cards of what this device saw, without the current product.

### 35. Popular categories
"popular CATEGORIES" (shown uppercase) / "الأقسام الأشهر": 4 pictures with the names drawn in, 8 linked areas (best seller, furniture, textiles, fashion, decor, lighting, kitchenware, kids); 820/1440 4×2, 390 carousel 2 rows. Source: **missing**. Keep.

### 36. WhatsApp floating button
Green circle, fixed, bottom **right** in both languages; label "استفسار عبر واتساب" (Arabic on EN too); opens WhatsApp with "مرحباً {site}، أود الاستفسار عن هذا المنتج:\n{name}\n{url}" + 8 blank lines (Arabic on EN too). Source: `P.name`, `P.path`; **number and template missing** (must be a setting or Worker variable, never in the repo). Keep; translate; never over pictures, headings or the sticky bar.

### 37. Sticky buy bar (new)
Plan أ.4 (ب): appears when the Add to cart button has scrolled away: price + "Add to cart"; phone, above the bottom bar. The old page has none (390 has only the Wishlist/Cart/Account/Shop bar). With required choices missing it scrolls to them.

### 38. Head
Today: title "{name} - Ibtekr club" / "{name} - ابتكر كلوب"; description; robots "follow, index, max-snippet:-1, max-video-preview:-1, max-image-preview:large"; canonical; hreflang ar, en, x-default=en; og:locale, og:type=product, og:title/description/url/site_name, og:updated_time, og:image (+secure_url, width, height, alt, type); product:brand, product:availability; product:price:amount/currency (simple pages; not on A108); twitter card summary_large_image, title, description, image, Price/Availability; google-site-verification; preload of the main picture. Source `P.title`, `P.description`, `P.path`, `P.other`, `P.index`, `P.images[0]`. `ui/head.js` today gives title, description, robots, canonical, hreflang, og title/description/url/locale/site_name/image — **lacks og:type, og:image size/alt, product:*, twitter, preload**. Keep; add them.

### 39. Structured data
Today `@graph`: Organization (legalName "{sku[1]}" — bug), WebSite, ImageObject, ItemPage, Product {name **with " - Ibtekr club"**, description, sku, brand, category (first category), image[], color, additionalProperty, offers, review/aggregateRating when reviewed}. Offer: price, EGP, priceValidUntil 2027-12-31, availability InStock/OutOfStock/BackOrder, seller Ibtekr club, url. Different variation prices: AggregateOffer lowPrice/highPrice/offerCount. No BreadcrumbList. AR A108 has no brand. `ui/head.js` `structured()` has Organization, WebSite, WebPage, BreadcrumbList — **no Product**. Keep Product/Offer, repaired: name without suffix, category = last of `up`, brand always, `in→InStock, order→BackOrder, out→OutOfStock`.

## 2. Interface words (today → corrected)

| key | EN | AR today | corrected |
|---|---|---|---|
| home | Home | الصفحة الرئيسية | |
| back | Back to products | العودة الي المنتجات | العودة إلى المنتجات |
| prev/next | Previous product / Next product | same English | المنتج السابق / المنتج التالي |
| enlarge | Click to enlarge | Click to enlarge | تكبير الصورة |
| soldout badge | Sold out | Sold out | نفدت الكمية |
| image alt | {name} - Image {n} | {name} - الصورة {n} | |
| price was / now | Original price was: / Current price is: | السعر الأصلي هو: / السعر الحالي هو: | |
| price range | Price range: {a} through {b} | نطاق السعر: من {a} خلال {b} | من {a} إلى {b} |
| color / size | Color / Size | لون / المقاس | اللون / المقاس |
| brand style material | Brand / Style / Material | العلامة التجارية / الاستايل / الخامات | الستايل |
| choose | Choose an option | حدد خيارًا | |
| clear | Clear (aria: Clear options) | إزالة (مسح الخيارات) | |
| no match | Sorry, no products matched your selection. Please choose a different combination. | للأسف لا توجد منتجات تطابق اختياراتك. الرجاء اختيار مجموعة مختلفة. | |
| choose first | Please select some product options before adding this product to your cart. | الرجاء تحديد بعض خيارات المنتج قبل إضافة هذا المنتج إلى سلة مشترياتك. | |
| unavailable | Sorry, this product is unavailable. Please choose a different combination. | عفوًا، هذا المنتج غير متوفر. يرجى اختيار مجموعة أخرى. | |
| reset | Your selection has been reset. Please select some product options before adding this product to your cart. | تمت إعادة تعيين التحديد الخاص بك. يرجى تحديد بعض خيارات المنتج قبل إضافة هذا المنتج إلى عربة التسوق لديك. | |
| qty | Product quantity; Decrease quantity; Increase quantity | كمية المنتج; (English) | تقليل الكمية; زيادة الكمية |
| add | Add to cart | اضف الى السلة | أضف إلى السلة |
| added | Product was successfully added to your cart. | same English | تمت إضافة المنتج إلى السلة. |
| view cart | View cart | عرض السلة | |
| oos | Out of stock | غير متوفر في المخزون | |
| delivery | Estimated delivery: | موعد التسليم المتوقع: | |
| trust 1 | Check Before Acceptance | معاينة قبل الاستلام | EN: Check before you accept |
| trust 2 | manufacturing warranty. | ضمان ضد عيوب التصنيع | EN: Warranty against manufacturing defects |
| trust 3 | Made per Order. | ينفذ عند الطلب | Made to order / يُنفَّذ عند الطلب |
| wishlist | Add to wishlist / Remove from wishlist | أضف إلى المفضلة / English | إزالة من المفضلة |
| sku | SKU: | كود المنتج: | |
| share | Share: | مشاركة : | مشاركة: |
| tabs | Description / Additional information / About brand / Reviews ({n}) / Shipping & Delivery | (not observed) / معلومات إضافية / حول العلامة التجارية / مراجعات ({n}) / الشحن و التسليم | الوصف; الشحن والتسليم |
| reviews empty | Reviews; There are no reviews yet. | المراجعات; لا توجد مراجعات بعد. | |
| brand buttons | VIEW ALL PRODUCTS / READ MORE | عرض جميع المنتجات / اقرأ المزيد | |
| related | Related products | منتجات ذات صلة | |
| recent | RECENTLY VIEWED PRODUCTS | المنتجات المعروضة مؤخرا (+ U+200B) | المنتجات المعروضة مؤخرًا |
| popular | popular CATEGORIES | الأقسام الأشهر | Popular categories |
| ship H2 | Custom-Made for you, Expertly Crafted | مصنوعة خصيصًا لك، مصنوعة بخبرة وجودة | |
| ship p1 | We’re committed to providing a seamless shopping experience. Expect your order to arrive promptly within 7-10 business days. Should you need assistance, our dedicated support team is available 24/7 to address your inquiries. We stand behind the quality of our products, offering hassle-free returns and refunds. Additionally, your purchase is protected by our comprehensive warranty, ensuring your peace of mind. | نحن ملتزمون بتوفير تجربة تسوق سلسة. توقع وصول طلبك في غضون 7-10 أيام عمل. إذا كنت بحاجة إلى مساعدة، فإن فريق الدعم المخصص لدينا متاح على مدار الساعة طوال أيام الأسبوع للرد على استفساراتك. نحن ندعم جودة منتجاتنا، ونقدم إرجاعًا واستردادًا بدون متاعب. بالإضافة إلى ذلك، فإن عملية الشراء الخاصة بك محمية بضماننا الشامل، مما يضمن راحة بالك. | |
| ship p2 | Each piece is a unique creation, handcrafted with the utmost care and precision and made just for you. We believe in the beauty of individuality, and our products are a testament to that. From the initial sketch to the final touches, every step is executed with passion and expertise, ensuring a truly personal experience. | كل قطعة هي إبداع فريد من نوعه، مصنوع يدويًا بأقصى درجات العناية والدقة ومصنوع خصيصًا لك. نحن نؤمن بجمال التفرد، ومنتجاتنا هي شهادة على ذلك. من الرسم الأولي إلى اللمسات الأخيرة، يتم تنفيذ كل خطوة بشغف وخبرة، مما يضمن تجربة شخصية حقيقية. | |
| box 1 | 7-10 Days Delivery; Reliable Delivery in 7-10 Business Days.; Your Satisfaction is Guaranteed. | التسليم من 7-10 أيام; تسليم موثوق به خلال 7-10 أيام عمل.; رضائكم مضمون و مهم لدينا. | رضاكم مضمون ومهم لدينا |
| box 2 | Return & Refund; Easy Returns and Refunds just contact us and we will cover your need. | سياسة الإرجاع و االإسترداد; إرجاع سهل واسترداد الأموال، فقط اتصل بنا وسوف نقوم بتغطية احتياجاتك. | سياسة الإرجاع والاسترداد |
| box 3 | 24/7 Support; Our support team is available 24/7 to answer your questions. | دعم 24/7; فريق الدعم لدينا متاح 24/7 للإجابة على أسئلتك و استفساراتك. | |
| box 4 | Warranty; Your purchase is protected with our comprehensive warranty. | ضمان; مشترياتك محمية بضماننا الذي يغظي نسبة كبيرة من عيوب الصناعة. | يغطي |
| whatsapp | (Arabic used) | استفسار عبر واتساب | EN: Ask on WhatsApp; "Hello Ibtekr club, I'd like to ask about this product:" |
| field hints | Min: 1 characters; Max: 10 characters | حد ادنى: 1 حروف; حد اقصى: 10 حروف | Min: 1 character; الحد الأدنى: حرف واحد; الحد الأقصى: 10 حروف |
| deposit (product data) | A 50% deposit is required to confirm the order. | (absent) | لازم عربون 50% لتأكيد الأوردر (after Q2) |
| upload | Drop files here to upload; Up to 5 images; Max file size: 2 MB; Permitted file types: jpg jpeg jpe png | English; حد اقصى 5 صور; English; English | اسحب الصور هنا أو دوس للرفع; حد أقصى 5 صور; أقصى حجم للصورة: 2 ميجا; الأنواع المسموحة: jpg · png |
| upload errors | The file is too big; You cannot upload files of this type; You cannot upload any more files. | English | حجم الصورة كبير; نوع الملف ده مش مسموح; وصلت لأقصى عدد صور |

Words for a missing required field and for the sticky bar were not observed; the brief has to propose them.

## 3. Data gaps (need → smallest addition)

1. Option fields (`custom` is only a flag; the mirror holds `has_addons` only) → `sf_product.fields: [{id,type:'text'|'upload',label,required,min,max,max_files,max_mb,types,note,price}]` per language, mirrored read-only from the plugin.
2. `variations[].sku` → add to `sf_product` (column exists in `sf_variations`).
3. Swatch colour/image → `options[].values[].swatch {color|image}`; `sf_terms` has no such column, so a column + mirror.
4. Archive link of attribute values → `options[].values[].to`.
5. Delivery rule → `sf_product.eta {from,to}` (Cairo dates, from `etaOf` with `notif_eta`), or `notif_eta` inside `sf_site`.
6. Brand logo → `brand.logo` (no image column in `sf_terms`/`woo_brands`).
7. About-brand block → `brand.about {text_html, page}`; best sellers: `sf_list` kind brand, sort popular, 3.
8. Image sizes → `images: [{src,w,h,thumb,medium}]` (also `variations[].image`, og:image width/height).
9. Previous/next product → `sf_product.prev/next {name,path,image,price}`.
10. Reviews → `reviews {count, average, items:[{rating,text,first_name,date}]}`.
11. Fixed blocks (trust lines, shipping tab, banner pictures, popular categories) → `sf_site.product {trust[], shipping{…}, banner{src,alt}, popular[{label,to,image}]}` per language (seed by `site-words.mjs`).
12. WhatsApp number and message → a setting or Worker variable (never a repo file; the repo is public and the phone test would fail).
13. Recently viewed → no function change if the device keeps a card snapshot; current prices need a Worker route (`sf_list` kind search with `ids` excludes catalog-only products).
14. Worker: `product` is not in `BUILT`; it answers the "being built" page today and must call `sf_product` and answer 404 on null.

## 4. Faults today and repair

- F1 AR variable A108 (`var-ar`): colour list is empty (only "حدد خيارًا"), so no colour can be chosen and the product cannot be bought. Variation values are spelled بني/أبيض/أصفر, the terms بنى/ابيض/اصفر. Repair: build choice values from product values ∪ variation values, matched after Arabic normalising (أ/ا, ى/ي); check in the mirror how many products have it.
- F2 EN A108: the soft-green variation (pictures SG, SKU …-SG) has no swatch; description promises it. Repair: same union; the data fix on the site is the owner's.
- F3 AR preselects nothing where EN preselects brown. Repair: `first` resolves in both languages.
- F4 Recently viewed: heading over nothing. Hide when empty.
- F5 820: EN one column with the title thrown to the far side; AR two columns. One two-column layout at 820 in both.
- F6 WhatsApp button covers a thumbnail (390, 820) and the "معلومات إضافية" title (AR 820). Lift/offset.
- F7 WhatsApp label and message Arabic on EN pages. Per language.
- F8 English on AR: Sold out, Click to enlarge, added-to-cart line, quantity buttons, drop zone and file rules, Remove from wishlist.
- F9 Delivery line only on some products and disagrees with "7-10 business days" in the same page. One source (Q1).
- F10 Size and material buried. Two lines under price.
- F11 "Reviews (0)" with a write form. See element 30.
- F12 AR phone tabs all closed. First open.
- F13 Four boxes link to "#". No link.
- F14 Deposit: EN field note says 50%, AR says nothing, checkout says up to 30% (plan أ.7). (Q2)
- F15 Spelling: see table.
- F16 JSON-LD: suffix in Product name, "{sku[1]}", no brand on AR A108, no breadcrumb.
- F17 Swatch `aria-checked="false"` on the chosen colour; banner alt empty. Real radio group; alt text.
- F18 Related cards add through a crawlable `?add-to-cart=` link. Button.
- F19 Picture ratios differ per product and the data gives no size; `sizes` announces up to 877px for a ~440px column on desktop. Reserve the box and give true sizes (budget ≤450 KB / ≤50 requests; today 1,023–1,058 KB, 151–152 requests, LCP 2.9–3.1 s — `perf-2026-12.json`).

## 5. Acceptance checks

Server (HTML of the page)
- S1 one H1 = name; breadcrumb = `up` + name; BreadcrumbList equal → wrong chain, second H1 from a description.
- S2 every choose attribute renders every value any variation uses, and each variation is reachable (fixtures: A108 AR hamza spellings, EN soft green) → F1, F2.
- S3 `first` preselected in both languages and the printed price/SKU are that variation's → F3.
- S4 `to` set → "a – b" without struck price; else was + price → range shown as one price.
- S5 `stock=out`: no quantity/button/delivery line; the out words and badge in the page's language → sellable sold-out product.
- S6 `stock=order`: button present, JSON-LD BackOrder → shown as sold out.
- S7 Product JSON-LD: name without suffix, sku, brand, Offer vs AggregateOffer, availability → F16.
- S8 title, description, canonical, hreflang ×3, robots, og:type=product, og:image, product:*; `index=false` → noindex → head regressions.
- S9 no `style=`, `onclick`, inline script; description has no `style/class/data-` and unclosed tags do not swallow the buy box (descriptions fixture) → CSP break, layout break.
- S10 AR page holds none of the F8 English strings; EN page no Arabic interface word → mixed language.
- S11 no description tab when `html` empty, no reviews tab at 0, no recently-viewed heading in server HTML → empty blocks.
- S12 unknown id or `null` from `sf_product` → 404 in the language → blank 200 page.

Browser (390, 820, 1440 × EN, AR)
- B1 390: picture, breadcrumb, brand, name, price, size/material, choices, fields, delivery, button in this order; `over` and `arrows` checks of `storefront-shell.spec` → overlaps, wrong arrows.
- B2 820 and 1440 two columns in both languages; gallery on the inline-start → F5.
- B3 choosing a colour changes price, picture, SKU, button state; Clear returns → stale price.
- B4 a required field missing blocks adding and shows the message beside it; 11th character refused; 6th file, >2 MB, gif refused → unfillable order.
- B5 sticky bar appears only after the button leaves; WhatsApp, bar and bottom bar never intersect each other, thumbnails or headings → F6.
- B6 gallery: swipe, thumbnail tap, viewer opens, Esc/Back closes; targets ≥44px.
- B7 CLS ≤0.05, main picture ≤120 KB, page ≤450 KB, ≤50 requests.
- B8 RTL: minus/plus, thumbnails, badge, arrows mirrored.

Data (against a fixture)
- D1 `options` includes non-choice attributes (size, material, style) → empty information table.
- D2 `options` values ⊇ variation values after normalising → F1.
- D3 `up` against today's breadcrumb for the 9 saved products → changed internal links.
- D4 eta dates equal `etaOf` for the Cairo day, over a Friday and a holiday → off-by-one dates.
- D5 `related` has ≥4 in stock and not itself → half-empty row.
- D6 no key carries stock quantity, commission, phone → leak.

## 6. Questions for the owner

1. Delivery time: today the product shows 8–12 working days (some products only), the tab says 7–10, WhatsApp uses `notif_eta`. Recommended: one rule, `notif_eta`, shown as two dates as today, on every product; remove the number from the fixed text.
2. Deposit on personalised pieces: 50% (English field note) or "up to 30%" (checkout)? Recommended: keep 50% for personalised pieces if that is the real practice, show it in both languages, and say so in the checkout text.
3. Warranty line: how long? Recommended: "6-month warranty against manufacturing defects" (the checkout already says 6 months).
4. Seller name: today only the brand appears; plan أ.4 also wants the store name from `vendors`. Recommended: brand only; show the store (link /store/…) only when a product has no brand.
