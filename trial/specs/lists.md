# Screen: every list of products (shop, category, brand, colour/attribute, maker's store, empty list) — evidence spec

Taken 2026-12-29 from: docs/storefront/old-site/category-{en,ar}-{390,820,1440}(-full).webp, 38 plain GETs saved in ./pages/ (log.txt), tests/fixtures/*, brief-SF-006-v1.
Pictures exist for ONE list only (/product-category/furniture/). Shop, brand, colour, store, empty and list view are read from their saved HTML; how they paint, and the open filter sheet and sort menu, were not seen.
Refused (403, not retried): /shop/?filter_color=black, the two "two filters" addresses. robots.txt disallows *?filter_ / query_type_ for every agent, so no other filter_ address was asked. What is said about filter_ comes from the links inside pages that did answer.

## 0. Kinds of list
| kind | example | circles | filters | title band | breadcrumb | per page | columns ≥1025 / ~820 / ≤768 |
|---|---|---|---|---|---|---|---|
| shop | /shop/ (EN 2996, AR 3289) | 10 top categories | price, colour, style, brand (sidebar ≥1025, off-canvas below) | yes | not visible | 24 | 3 / 3 / 2 |
| category | furniture (929/933), decor (743/892) | direct children | same | yes + back arrow ≥1025 | not visible | 24 | 3 / 3 / 2 |
| leaf category | decor/mirror (79/80) | none (no siblings) | same | yes | not visible | 24 | 3 / 3 / 2 |
| brand | /brand/home-accessories/ (34) | none | sidebar + "Filters" area | yes | Home / Home Accessories | 24 | markup 3 / 2 / 1 (not seen) |
| colour/attribute | /color/black/ (113/114) | none | same as brand | yes | Home / Product Color / Black | 24 | markup 3 / 2 / 1 |
| store | /store/antekama/ | none | none, no order, no count | Dokan header, no band | none | 12, numbered pages | markup 3 / 2 / 1 |
| empty | /brand/tbs/, AR dressing-tables | none | sidebar with brand logos only | yes | yes | 0 | - |

## 1. Elements, top to bottom
1. Shell (offer bar, header): built. language link = sf_list.head.other.
2. Title band: h1 = head.name, uppercase (EN), #035742 band, #FFF3E6 text, 60px (≥1025) / 36 (≤1024) / 26 (≤768); height 390 ≈76px, 820 ≈66px, 1440 ≈260px EN vs ≈180px AR (fix: one). Back arrow ≥1025 only (history.back; points left in EN, right in AR).
3. Breadcrumb: brand/attribute only visible form; source head.up (empty for brand) + head.name; "Product Color / لون المنتج" fixed. BreadcrumbList JSON-LD on every list.
4. Store header: banner (antekama = Dokan placeholder image), round logo (head.image), name (head.name), "No ratings found yet!", Share, tabs Products / Reviews. New: logo, name, count (total), share.
5. Circles: children[] {label,to,image}; 100px round, label under (20px wide, 16px small), uppercase, green; no count shown. 1440: 6 in view + dots (EN 4, AR 2 for the same 9); 820: 4; 390: 2.7 EN / 2.5 AR, third cut. Order furniture: Dining room, Chairs, Tables, Outdoor, Living room, Bed room, Sofas, Storages, Room Divider; decor: Wall Macrame, Wall Set, Accessories, Shelves, Plant Hanger, Tableau, Mirror. Shop: Best Seller, Furniture, Decor, Textiles, Lighting, Kitchenware, Fashion, Kids, Personalization, Uncategorized (placeholder picture; English on AR).
6. Toolbar ≤1024: three cells bordered gold: Filter | Sort by ↑↓ | list+grid icons (EN left to right; AR mirrored). At 820 "Filter" is clipped off the edge and the select reads "Sort by p" / "الاكثر شه".
7. Toolbar ≥1025: gold rules above/below; count at start; list + grid icons and select at end.
8. Active chips (content column, above the count): "Clear filters" (to the bare list, drops orderby) then "Min 200 EGP ×", "Max 500 EGP ×" (each keeps the rest). English "Min/Max" on AR.
9. Sidebar (start side: left EN, right AR; ~285px of ~1190; sticky) / off-canvas ≤1024 with "Close"; opened by toolbar Filter or bottom-bar Filters. Each value list scrolls inside 135px.
10. Price: heading "Filter by price", inputs min_price/max_price, step 10, data-min/max = the list's own cheapest/dearest (shop 0–271420; decor EN 140–30010; mirror 800–30010), button "Filter". Slider is hidden in HTML until a delayed script runs: pictures show heading + button only. Widget absent when the list has one price.
11. Colour: heading "Filter by" (no name, English on AR); circle + name + count; multi-value = OR (query_type_color=or). Values with no product are absent. Order = catalogue order (not alphabetical, not count).
12. Style: heading "Filter by"; text + count.
13. Brand: heading "Filter by"; logos only, two columns, no names, no counts visible in picture (count in HTML); param filter_product_brand=<term ids>.
14. Grid: gap 20 desktop / 10 mobile; container 1222; bg #FFF7EF; side padding 15 on 390 (card 175).
15. Badge: green circle "-N%" top-start (left EN, right AR). items[].off.
16. Card label "only Giza, Cairo" under the badge: on all Mirror-category cards, EN and AR (English on AR). No source.
17. Wishlist heart top-end, "Add to wishlist". Device storage by items[].id.
18. Picture 263×300 (7:8), one picture, NO second picture on hover. items[].image.
19. Name: one line, 16px (12px ≤768), 400, #2E2A1B, uppercase EN. items[].name.
20. Price: "old(struck, 12px) new(16px bold green)"; variable with range: "1,350 EGP – 1,880 EGP" with badge, no struck. EGP after, comma thousands, no decimals. price/to/was.
21. NEW (plan أ.3): "made in X days" line — no source in a card.
22. Button: full width, bg #F5EDDC, gold border and text, radius 5; always shown ≤1024, on hover ≥1025. "Add to cart / اضف الى السلة" (in stock or on backorder), "Select options / حدد خيارا" (variable, links to product), "Read more" (no price; AR word not seen). Out of stock not seen on any of the pages opened.
23. List view (?shop_view=list): 1 column; picture, badge, label, heart | name, price, short description, button.
24. Load more: "Load more products", href = next /page/N/ (+ query), rel nofollow; appends, replaces the count, does NOT change the address (theme option off). "Loading...".
25. Page numbers: none today except store (/store/x/page/2..4/). New (plan): under load more, /page/N/.
26. Count under load more ≤1024 ("Showing 1–24 of 929 results").
27. Empty list: band + h1, breadcrumb, brand filter (global counts), "No products were found matching your selection.", a product search box, popular categories.
28. NEW (plan): empty result of a filter.
29. "popular CATEGORIES / الأقسام الأشهر" ≤1024 only, footer template: 8 picture tiles 270×250 (label inside the picture, one set per language), 2 rows; 390 scrolls sideways, 820 is 4×2. Best Seller, Furniture, Textiles, Fashion, Decor, Lighting, Kitchenware, Kids.
30. Footer: shell.
31. Bottom bar ≤1024: Filters, Wishlist, Cart, My account, Shop / فلتر، المفضلة، عربة التسوق، حسابى، تسوق (AR "Shop" → /ar/shop-by/). Store has no Filters. sf_site menus.bottom has no Filters item.

## 2. Head
- title = head.title: the written one (shop, furniture, decor, mirror, both languages) else "Name - Ibtekr club" / "Name - ابتكر كلوب". Old store title is just "Ibtekr club"; contract uses the template.
- description = head.description (brand/colour have none).
- page 1: canonical self, hreflang en/ar/x-default (shop, category, colour; brand none), rel next. page N: same title, canonical self, prev/next, NO hreflang.
- filtered (min/max seen) and ordered (all five orderby seen): canonical = bare list, robots "follow, index…", next points to /shop/page/2/ on the price page.
- AR brand canonical is /ar/العلامة التجارية/<slug>/ (a space; not the page's address).
- empty list: old says index; rule = 200 + noindex (sf_list.index=false).
- store: no canonical, "follow, index".
- og:image = category picture (furniture, mirror). JSON-LD: Organization, WebSite, CollectionPage, BreadcrumbList.

## 3. Addresses and parameters
/shop/, /product-category/…/, /brand/x/, /color/x/, /store/x/, /ar/ twins; page: /page/N/ (route.js). Plan أ.3 says ?page=N — wrong: keep /page/N/.
orderby: popularity (default) · rating (removed, plan) · date · price · price-desc → sort popular · popular · new · cheap · dear.
filter_color, filter_style (slugs; AR slugs are Arabic or *-ar), filter_brand (27 menu links: attribute pa_brand), filter_product_brand=ids (sidebar: brand taxonomy), query_type_*=or, min_price, max_price, shop_view=list|grid, per_row. Comma list for two values is WooCommerce's form: NOT seen here (403).
A new filter or order goes back to page 1; filter links keep orderby and price (seen).

## 4. Colours (value: EN name / AR name)
#D2C3A4 Beige/بيج · #000000 Black/اسود · #1E73BE Blue/ازرق · EN Brown #68502E, AR بنى #5C4A3C · #EEEE22 Yellow/اصفر · EN Baby blue #1FB6C1, AR ازرق سماوي #87CEEB · #E6BA65 Gold/ذهبي · #727C71 gray/رمادي · EN Green #008000, AR اخضر #81D742 · #FAF9F6 Off white/اوف وايت · #FFA500 Orange/برتقالى · #FFC0CB Pink/وردى · #8224E3 Purple/بنفسجى · #DD3333 Red/احمر · #E35336 Terracotta/تيراكوتا · picture /wp-content/uploads/2024/11/multi-color.svg Multicolor/متعدد الألوان
No circle (name only): EN Burgundy, Dark Brown, Grey, Marble Effect, Multi color, Natural, Natural Wood, Off White & Star, "Off White, Beige, Blue, Mustard, Rust", Sage Green, Silver, White · AR Multi color, أبيض, أخضر, ابيض, برتقالي واسود, بورجوندي, "بيج، أوف وايت", خشب طبيعى, خشب طبيعي, خشبي طبيعى, رمادى, رمادي خرسانة, طبيعي, فضي, كحلى.
Styles EN: Rustic, Modern · Bohemian · Rustic · Minimalist · Modern · Vintage. AR: "ريفي، حديث" · بوهيمى · ريفى · بسيط · حديث · كلاسيكى.
Brands: 37 logos on EN shop, 31 on AR; "Medo crafts" and "khaizran and bambo and ratan" use the same file medo-crafts.png.

## 5. Fixed words (today | today | corrected)
| key | en | ar | corrected |
|---|---|---|---|
| filter.button | Filter | فلتر | |
| filter.sheetTitle/open (brand pages) | Filters | فلتر | |
| filter.showSidebar | Show sidebar | Show sidebar | dropped |
| filter.close | Close | إغلاق | |
| filter.priceHeading | Filter by price | تصفية حسب السعر | |
| filter.groupHeading | Filter by | Filter by | group name: Color/اللون, Style/الستايل, Brand/العلامة التجارية |
| filter.priceButton | Filter | تصفية | |
| filter.priceLabel | Price: | سعر: | السعر: |
| filter.min | Min price | أدنى سعر | |
| filter.max | Max price | أعلى سعر | |
| filter.priceAreaTitle / all | Price filter / All | Price filter / الكل | dropped (one price control) |
| chips.clear | Clear filters | إلغاء التصفية | |
| chips.remove | Remove filter | Remove filter | ar: شيل الفلتر |
| chips.min / max | Min / Max | Min / Max | ar: من / إلى |
| count.range | Showing 1–24 of 929 results | عرض 1–24 من 933 نتائج | ar: عرض 1–24 من 933 نتيجة |
| count.all | Showing all 7 results | عرض 7 من كل النتائج | ar: عرض كل النتائج (7) |
| count.one | Showing the single result | عرض النتيجة الوحيدة | |
| count.sortedSr | Sorted by popularity | تم الفرز حسب الشهرة | |
| sort.mobile | Sort by | Sort by | ar: ترتيب |
| sort.popular | Sort by popularity | الاكثر شهرة | الأكثر شهرة |
| sort.rating | Sort by average rating | حسب متوسط التقييم | removed |
| sort.new | Sort by latest | وصل حديثاً | |
| sort.cheap | Sort by price: low to high | السعر الادنى الى الاعلى | السعر: من الأقل للأعلى |
| sort.dear | Sort by price: high to low | السعر الاعلى الى الادنى | السعر: من الأعلى للأقل |
| view.list / grid | List view / Grid view 3 | same English | ar: عرض قائمة / عرض شبكة |
| more.button | Load more products | عرض المزيد من المنتجات | |
| more.loading | Loading... | جارى التحميل | جاري التحميل |
| card.add | Add to cart | اضف الى السلة | أضف إلى السلة |
| card.choose | Select options | حدد خيارا | ar: حدّد الاختيارات |
| card.read | Read more | not seen | ar: اقرأ المزيد |
| card.wish | Add to wishlist | أضف إلى المفضلة | |
| card.wasSr / nowSr | Original price was: X. / Current price is: X. | السعر الأصلي هو: X. / السعر الحالي هو: X. | |
| card.rangeSr | Price range: X through Y | نطاق السعر: من X خلال Y | ar: نطاق السعر: من X إلى Y |
| card.label | only Giza, Cairo | only Giza, Cairo | Cairo and Giza only / القاهرة والجيزة بس |
| head.back | Go back | Go back | ar: رجوع |
| crumb.home | Home | الصفحة الرئيسية | |
| crumb.color | Product Color | لون المنتج | |
| crumb.page | Page 2 | الصفحة 2 | |
| empty.message | No products were found matching your selection. | لا توجد منتجات تتوافق مع اختيارك. | |
| empty.searchPh / button | Search for products / Search | البحث عن المنتجات / Search | ar button: بحث |
| popular.title | popular CATEGORIES | الأقسام الأشهر | en: Popular categories (CSS uppercases) |
| store.share | Share | Share | ar: مشاركة |
| store.products | Products | منتجات | |
| store.reviews / rating | Reviews / No ratings found yet! | same English | removed |
| bottom.* | Filters, Wishlist, Cart, My account, Shop | فلتر، المفضلة، عربة التسوق، حسابى، تسوق | حسابي |
New words (plan, not on the old site): filter.show "Show {n} products / اعرض {n} منتج" · filter.clearAll "Clear all / مسح الكل" · empty.filtered "No results with this filter / مفيش نتايج بالفلتر ده" + "Clear filters / امسح الفلاتر" · card.leadDays "Made in {n} days / يتصنع في {n} يوم" · card.saved "Saved / اتحفظ" · card.out "Out of stock / خلص من المخزون".

## 6. Data gaps (smallest addition)
1. Brand group: facets brand = pa_brand, the old sidebar and /brand/ pages are product_brand → third facet {key:'product_brand',taxonomy:'product_brand'}; keep terms.brand for filter_brand menu links.
2. Colour circle: no hex/picture → sf_site.swatches.color {slug: {hex}|{image}} from section 4.
3. Brand logos → values[].image on the product_brand group (or sf_site.logos {slug:url}).
4. Card picture sizes: items[].image is one URL; full 1050px file 139 KB, 263×300 file 19 KB (24 cards: 3.3 MB against a 450 KB budget) → items[].thumb + thumb2x.
5. Days on a card → items[].days (same rule as sf_product.days).
6. Card label → items[].note per page language, set per category from the dashboard.
7. List view text → items[].short when ask.view='list'.
8. Popular category tiles (footer) → sf_site.popular[{label,to,image}].
9. Shop circles: contract names children only for a category → kind 'shop' returns the top categories (order, image, empty and uncategorized left out).
10. Duplicate colours/styles (Grey=gray, أبيض=ابيض…) → sf_site alias map slug→group, counted once per product in sf_list.

## 7. Faults and repairs
See structured list (F1–F22) below.
F1 every filter heading says "Filter by"; English on AR. F2 AR leftovers in English (Sort by, Show sidebar, Price filter, Go back, Min/Max, Search, Share, Reviews, card label). F3 duplicate colours. F4 colour values without a circle. F5 820 toolbar clipped. F6 third circle cut with no hint / dots differ by language. F7 title band height differs EN/AR at 1440. F8 price: slider hidden until script; one dear product stretches the range to 271,420. F9 load more does not change the address. F10 no page numbers. F11 brand/colour sidebars list every brand with whole-shop counts (also on empty TBS). F12 filter count 110 for Black on the shop against 113 on /color/black/. F13 "Uncategorized" circle with a placeholder. F14 priceless product (Room Divider) first in cheapest order. F15 AR brand canonical points to another address. F16 empty lists indexable. F17 store: placeholder banner, title "Ibtekr club", no canonical, rating line, no order/filter/count. F18 brand/colour pages declare one column on phones. F19 card button, heart and view icons under 44px; add only on hover ≥1025 (keyboard). F20 Arabic spellings. F21 two brands share one logo; two Antikiano logos look alike. F22 an Arabic-named product first on the English shop.

## 8. Checks
Server: S1 shop/decor page 1 has 24 product links, h1 = head.name, count line = total. S2 /page/2/ has products 25–48, canonical itself, no hreflang, prev and next. S3 ?min_price&max_price and each orderby: canonical bare, H same. S4 empty list 200 + noindex + message; page beyond last is 404. S5 /shop/?filter_brand=lamsa and ?filter_product_brand=<id> and /ar/…?filter_color=%d8%a3… narrow the list. S6 no style= attribute, no inline script; swatches coloured by SVG fill. S7 AR brand canonical = /ar/brand/x/. S8 category with no child has no circles; Uncategorized never.
Browser (390, 820, 1440, both languages): B1 cards per row 2/3/3. B2 toolbar fully inside the viewport, no overlap (over, arrows). B3 sheet: counts, button total, Back and Esc close it. B4 load more → address /page/2/, Back returns to the same card. B5 targets ≥44, gap ≥8. B6 add button visible without hover on touch and on focus. B7 no Latin words in AR interface strings. B8 ≤450 KB, ≤50 requests, CLS ≤0.05.
Data (fixture): D1 value count = total when chosen alone. D2 orderby map, no-price and sold-out last. D3 circles order = furniture/decor lists above. D4 variable card shows range, no struck price. D5 every colour in section 4 has a swatch or a deliberate text row. D6 list totals against titles-2026-12.txt, differences listed.

## 9. Questions for the owner
Q1 Is "only Giza, Cairo" on mirrors still true? Recommended: yes, keep, in both languages, editable.
Q2 Duplicate colour names: fix on the old site or group on the new one? Recommended: group on the new one (nothing written to the old site).
Q3 27 of the 411 distinct discounted cards opened show a "before" price exactly 1,000 above the price (1,147→147, 1,324→324, 1,407→407, up to −87%); the commonest gaps are 200 and 10. Real discounts? Recommended: review them in the catalogue before launch.
