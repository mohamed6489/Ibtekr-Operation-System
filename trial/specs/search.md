# Search: suggestions, results page, no result - spec

## Evidence notes and limits
- No picture of the search screen exists. Layout claims come from the category-* and home-* pictures plus the saved search HTML: the search template has the same widget list as category pages (compared with b5/lists/pages/furniture-*.html), differing in: no back arrow, default order Relevance, page numbers instead of Load more, top categories in the strip.
- What a tap on the phone magnifier opens today was not seen (no browser on the live site). The saved page's script puts FiboSearch's icon inside the theme's full-screen search trigger.
- Result totals observed: mirror 82 (form) / 86 (plain); مراية 44; ماكرامي 1; تلاجة 2 (form) / 0 (plain); xyzxyzqq 0; empty 2996.
- Live requests: 23 plain GETs, none refused.

## How it is built (for the brief writer)
- Where the search runs: on the Worker, for suggestions and page alike. Measured from tests/fixtures/urls-2026-12.txt (real ids, shuffled): [{id,name}] of one language = ar 150 KB raw, 23.6 KB gzip, 17.9 KB brotli-11 (27 KB br-4); en 116 KB, 21.6 KB, 16.3 KB. With tags+cats (MADE-UP filling, only to size it) ar 478 KB raw, 89 gzip, 70 br. A suggestion line also needs picture and price, which sf_words lacks, so a server call happens anyway; CSP default-src 'self' forbids the browser calling Supabase. Index build here: ar 20 ms, en 10 ms (names only): build once per sf_words read, not per request.
- Flow: q = url.searchParams.get('s') (trim, cap ~100) -> sf_words(lang) (kept 5 min) -> indexOf(words, groups) once -> ids = find(q) -> sf_list({kind:'search',lang,ids,page,sort?,filters?}) -> items/total/pages/price/groups. The id order is kept when no sort is sent; hidden/unsearchable ids are dropped by sf_list; index=false.
- Address: /?s=<q>&post_type=product, /ar/?s=…; page N /page/N/?s=…; orderby=popularity|date|price|price-desc; filter_color / filter_style / filter_product_brand, min_price, max_price as the old links. dgwt_wcas and lang are accepted and ignored.

## Elements (top to bottom)
### 1. Search field in the header (shell) [fix]
- shows: Magnifier + placeholder. Old: cream field (#fff3e6, border #cac9c6, max 770px).
- source: fixed words; no function. Value = the typed query (URL ?s=)
- behaviour: Old form: GET to / or /ar/ with s, post_type=product, dgwt_wcas=1, lang. Suggestions from 3 letters, 100 ms debounce. Enter with no line selected submits. The built shell sends only s + post_type=product and never fills the value back (ui/shell.js searchForm).
- phone: Under 992px only a magnifier icon in the header (pictures 390/820). The shell shows the field under the header after a tap on the icon; new: that opens a full-screen search (plan أ.5) with back button, 16px field, enterkeyhint=search.
- wide: Field always visible between logo and language switch (picture 1440).
- languages: Old picture: magnifier on the LEFT of the field in English AND Arabic. The built shell (.sf-go order:-1) puts it on the right in Arabic.
- why: Keep the look; fill the typed word back into the field; magnifier side as the old picture; suggestions from 2 letters (plan: «رف» «مج»).
### 2. Suggestions panel: frame, busy, close [fix]
- shows: Drop panel under the field (background #fff7ef), a spinner while asking, an X when the field is filled.
- source: missing as a function: the Worker answers it (find over sf_words, then sf_list kind=search). Proposed address GET /?s=<q>&suggest=1 (/ar/?... for Arabic), same origin (CSP default-src self forbids the browser calling Supabase).
- behaviour: Old: opens from 3 chars; arrows move, Enter opens the selected line, Esc closes; answers cached per query in the page. New: from 2 chars, debounce ~150 ms, drop a late answer for an older query, Esc / outside press / Back closes.
- phone: Full screen (plan أ.5); list scrolls, page behind does not.
- wide: Dropdown the width of the field.
- languages: Mirrors by direction.
- why: Keep lines and order; fix engine mismatch and untranslated words. No inline style (CSP style-src self).
### 3. Recent searches (new) [fix]
- shows: When the field is focused and empty: the last searches kept on this device, and "clear".
- source: none needed: localStorage, one list per language
- behaviour: Save on submit or on opening a suggestion; newest first, max 5, no duplicates after IBSearchWords.norm; tap = run it; clear empties. Never sent to the server; written with textContent. Old: feature off (show_recently_searched_phrases is empty).
- phone: First block of the full-screen search.
- wide: Top of the dropdown.
- languages: Titles translated; the words stay as typed.
- why: Plan أ.5 asks for it.
### 4. Suggestions: categories block [fix]
- shows: Heading "Categories", then a line per category: 64px picture, name with typed part highlighted, "in <parent>". Old shows ONE (mirror → MIRROR in Decor; chair → bar chairs in FURNITURE > Chairs).
- source: name + address: sf_links.rows[kind=category].name/.path; picture: sf_list({kind:category,id}).head.image; parents: .head.up[].label; count: .total (kept by the Worker)
- behaviour: Match the typed word against category names with IBSearchWords (same groups). Press = the category page. Hide categories with total 0 and Uncategorized.
- phone: Same, above products.
- wide: Same.
- languages: Old Arabic shows "in" in English → «في». Heading «التصنيفات» → «الأقسام».
- why: Plan: matching categories. Word "in" untranslated today.
### 5. Suggestions: product lines [fix]
- shows: Heading "Products", then lines: 64x73 picture, name with match highlighted, "(SKU: …)". Old shows TWO lines and NO price.
- source: sf_list({kind:search,lang,ids}).items[].image/.name/.path/.price/.to/.was; SKU: missing from the card
- behaviour: Press = the product. New: up to 6, with price (and crossed price); names repeat heavily (3,133 Arabic products, 682 distinct names) so picture and price must show.
- phone: Picture + name + price, line at least 56px.
- wide: Same in the dropdown.
- languages: «منتجات» → «المنتجات»; "كود المنتج:" if SKU kept.
- why: Plan أ.5: products with picture and price.
### 6. Suggestions: last line [fix]
- shows: "See all products... (82)" - the total.
- source: sf_list.total for the same ids
- behaviour: Submits the search; the number must equal the count on the results page (today the plain address says 86 while this line says 82).
- phone: Full-width line / sticky bottom of the full screen.
- wide: Last line of the dropdown.
- languages: English today on the Arabic site → «عرض كل المنتجات (N)».
- why: Untranslated; counts disagree across the two old engines.
### 7. Suggestions: nothing found [fix]
- shows: "No results".
- source: find() returned nothing; "did you mean" word: missing (engine returns products only)
- behaviour: New: "nothing for q", "did you mean …?" when there is one, popular categories.
- phone: Full screen.
- wide: In the dropdown.
- languages: English on the Arabic site today.
- why: Plan: zero result offers a way out.
### 8. Title band (H1) [keep]
- shows: Green band, centred: Search results: “q” (page 2: … – Page 2).
- source: the query from the URL (escaped); page from sf_list.page
- behaviour: Query cut to about 100 chars; wraps, never scrolls sideways. No back arrow (category pages have one).
- phone: Same band, smaller type.
- wide: Band with large type.
- languages: «نتائج البحث: “q”» / «… – صفحة 2».
- why: Saved pages en-mirror, ar-mraya, ar-mraya-p2.
### 9. Editable query on the results page (new) [fix]
- shows: The typed word in a field with X and submit, under the title.
- source: URL ?s=
- behaviour: Submit opens the new search; opens the same suggestions.
- phone: Needed: the header field is hidden behind the icon.
- wide: Header field already carries the word; this one may be hidden at >=1024.
- languages: Placeholder as the header.
- why: Plan أ.5: the word stays editable.
### 10. Strip of top categories [keep]
- shows: Round pictures + names of the TOP categories (Best Seller, Furniture, Decor, Textiles, Lighting, Kitchenware, Fashion, Kids, Personalization; Uncategorized is in the HTML and hidden by CSS). A category page shows its children instead.
- source: sf_list({kind:shop,lang}).children[].label/.to/.image - the contract defines children for categories only (data gap)
- behaviour: Sideways scroll; press = category.
- phone: About 3 visible at 390, 4 at 820 (category pictures).
- wide: 6 visible with dots.
- languages: Order follows direction.
- why: Same widget list as category pages (saved HTML). Drop Uncategorized from the HTML; clear cut-off (plan أ.3).
### 11. Filter: price [fix]
- shows: "Filter by price", min and max boxes, Filter button, "Price: a — b".
- source: sf_list.price.min/.max/.low/.high; sent back as filters.min/.max
- behaviour: Old: reloads at /shop/?s=q&…&min_price=. New: stays on the search address. Range from low..high (plan).
- phone: Inside the Filter sheet.
- wide: First block of the side column (left EN, right AR).
- languages: Translated today.
- why: At 1440 the old slider renders empty (category pictures, same widget).
### 12. Filter: color, style, brand [fix]
- shows: Three blocks each titled "Filter by": colour swatches with counts, style names with counts, brand logos with names and counts.
- source: sf_list.groups[].key/.label/.values[].slug/.label/.count/.on; swatch colour and brand logo: missing
- behaviour: "or" inside a group, "and" between groups; zero values hidden. Old links: filter_color, filter_style, filter_product_brand=<number> + query_type_*=or, on /shop/?s=q (route.js opens the SHOP for that address and loses the word).
- phone: Bottom sheet (screen PLP).
- wide: Side column.
- languages: "Filter by" is English on Arabic → use groups[].label.
- why: Untranslated, identical titles; shared with the list screen (SF-010), build once.
### 13. Breadcrumb (in the HTML, never visible) [keep]
- shows: Home / Shop / Search results for “q”.
- source: fixed words + query
- behaviour: The widget sits in a hidden-desktop container and is itself hidden on tablet and mobile: no width shows it. Keep only as BreadcrumbList JSON-LD (old @types: SearchResultsPage + BreadcrumbList).
- phone: Not shown.
- wide: Not shown.
- languages: «الصفحة الرئيسية / تسوق / نتائج البحث عن “q”».
- why: Invisible today; do not add a row.
### 14. Toolbar on phone and tablet [fix]
- shows: Three cells: Filter | Sort by | list / grid.
- source: fixed words; sort values: sf_list.sort
- behaviour: Filter opens the filters; on a no-result page the old button opens nothing.
- phone: One bar above the cards. At 820 the Filter cell is clipped at the edge and the sort label truncated (category pictures).
- wide: Hidden.
- languages: "Sort by" is English on Arabic → «ترتيب».
- why: Clipped, untranslated; plan: sticky «فلتر (N)» and «ترتيب», hidden when there is no result.
### 15. Bar on desktop: count, view, sort [fix]
- shows: "Showing 1–24 of N results" at the start; list/grid icons and the sort list at the end.
- source: sf_list.total/.page (24 a page); sf_list.sort
- behaviour: Sort list: Relevance (default, selected), popularity, average rating, latest, price low-high, high-low. New: Relevance = the order of the ids (send no sort), popular|new|cheap|dear; rating removed; address keeps orderby=popularity|date|price|price-desc.
- phone: Count goes under the page numbers; sort in the toolbar.
- wide: One row between two gold lines.
- languages: Arabic plural and hamza corrections (texts).
- why: No ratings (plan); old hidden text says "Sorted by popularity" while Relevance is selected.
### 16. Grid of product cards, 24 a page [keep]
- shows: Picture, -NN% badge, wishlist heart, name, old and new price, add button, and on some products the label "only Giza, Cairo".
- source: sf_list.items[].path/.name/.image/.price/.to/.was/.off/.choose/.custom/.stock/.brand; the label: missing
- behaviour: Same card component as category pages. Simple: Add to cart; variable: Select options + price range. Out of stock last (sf_list).
- phone: 2 columns at 390, 3 at 820; add button always visible.
- wide: 3 columns beside the filters; button on hover.
- languages: Label is English on Arabic.
- why: One card for every list (owned by SF-010).
### 17. Page numbers [keep]
- shows: 1 2 3 4 → (no "Load more", unlike category pages).
- source: sf_list.page/.pages
- behaviour: Addresses /page/N/?s=q&post_type=product (/ar/page/N/…). Real links. Today route.js answers 301 to page 1 for them.
- phone: Under the grid, 44px targets.
- wide: Under the grid.
- languages: Arrow must point the reading direction.
- why: Old address shape; route.js must be fixed.
### 18. Count line under the pages (phone/tablet) [fix]
- shows: "Showing 25–48 of 86 results"; one: "Showing the single result" / «عرض النتيجة الوحيدة»; two in Arabic: «عرض 2 من كل النتائج».
- source: sf_list.total/.page
- behaviour: New wording by number (texts). One result does not jump to the product (old answers 200).
- phone: Shown under the pages.
- wide: Not shown (it is in the bar).
- languages: Arabic template shows it on phones only: no count at all at 820 (category-ar-820 picture).
- why: Missing on Arabic tablet; wrong Arabic plurals.
### 19. No result: message and search again [fix]
- shows: Title, category strip, "No products were found matching your selection.", then a second search field. Sidebar empty.
- source: find() == [] ; no sf_list call needed for items
- behaviour: Old second field is a different engine (theme ajax search, 3 letters, 20 results). New: the one engine; message names the word.
- phone: Field under the message; no Filter/Sort bar.
- wide: Same; no empty side column.
- languages: Field placeholder differs from the header one.
- why: Two engines on one page; dead Filter button.
### 20. No result: did you mean, popular categories, best sellers (new) [fix]
- shows: "Did you mean «…»?", categories, 8 best sellers.
- source: did-you-mean word: missing; categories: as the strip; best sellers: sf_list({kind:shop,lang,page:1}).items (default sort popular), first 8
- behaviour: A link runs the suggested search. IBSearchWords.find already swaps a one-letter slip silently when nothing is found: then say "Showing results for «…»".
- phone: 2-column cards.
- wide: 4 across.
- languages: New words in both.
- why: Plan أ.5: zero result shows did-you-mean, categories, best sellers.
### 21. Footer and bottom bar (shell, with one list addition) [fix]
- shows: On phone/tablet the old footer starts with "Popular categories"; the bottom bar gains a first item "Filters"/«فلتر» on list and search pages.
- source: sf_site (menus.bottom) + fixed word
- behaviour: Filters item opens the same sheet.
- phone: Five items; at 390 «عربة التسوق» is cut to «عربة التسـ…».
- wide: No bottom bar.
- languages: Both.
- why: The built shell bottom bar has no page-specific item.

## Texts
| key | en (today) | ar (today) | corrected / note |
|---|---|---|---|
| field.placeholder | Search for products... | البحث عن منتجات... | EN 'Search for products…' / AR keep (built shell says «ابحث عن منتجات…») |
| field.placeholder_no_result | Search for products | البحث عن المنتجات | use field.placeholder |
| field.submit_label | Search | Search | AR «بحث» |
| field.label | Products search | Products search | AR «بحث في المنتجات» |
| sug.categories | Categories | التصنيفات | AR «الأقسام» |
| sug.products | Products | منتجات | AR «المنتجات» |
| sug.in | in | in | AR «في» |
| sug.sku | SKU: | كود المنتج: |  |
| sug.all | See all products... (N) | See all products... (N) | «عرض كل المنتجات (N)» / "See all products (N)" |
| sug.none | No results | No results | AR «مفيش نتايج» |
| sug.history_title_unused | Your search history | Your search history | feature off today; new: 'Recent searches' / «آخر ما بحثت عنه» |
| sug.history_clear_unused | Clear | Clear | AR «امسح» |
| overlay.hint_in_html | Start typing to see products you are looking for. | ابدأ الكتابة لرؤية المنتجات التي تبحث عنها. |  |
| page.h1 | Search results: “q” | نتائج البحث: “q” |  |
| page.h1_paged | Search results: “q” – Page 2 | نتائج البحث: “q” – صفحة 2 |  |
| page.title | q - Ibtekr club | q - ابتكر كلوب |  |
| page.title_paged | q - Page 2 of 4 - Ibtekr club | q - الصفحة 2 من 2 - ابتكر كلوب |  |
| crumb.all_hidden | Home / Shop / Search results for “q” | الصفحة الرئيسية / تسوق / نتائج البحث عن “q” |  |
| bar.filter | Filter | فلتر |  |
| bar.sort | Sort by | Sort by | AR «ترتيب» |
| sort.relevance | Relevance | الملاءمة |  |
| sort.popularity | Sort by popularity | الاكثر شهرة | AR «الأكثر شهرة» |
| sort.rating_drop | Sort by average rating | حسب متوسط التقييم | removed until there are ratings |
| sort.date | Sort by latest | وصل حديثاً | AR «وصل حديثًا» |
| sort.price | Sort by price: low to high | السعر الادنى الى الاعلى | AR «السعر: من الأقل للأعلى» |
| sort.price_desc | Sort by price: high to low | السعر الاعلى الى الادنى | AR «السعر: من الأعلى للأقل» |
| count.range | Showing 1–24 of 86 results | عرض 1–24 من 44 نتائج | AR «عرض 1–24 من 44 نتيجة» (noun by number, see count.many) |
| count.one | Showing the single result | عرض النتيجة الوحيدة | «نتيجة واحدة» / "1 result" |
| count.two | (not captured) | عرض 2 من كل النتائج | «نتيجتين» / "2 results" |
| count.many | N results | N نتائج | AR by N%100: 3-10 «N نتائج», otherwise «N نتيجة» (11, 100, 101); 1 «نتيجة واحدة», 2 «نتيجتين» |
| count.sorted_hidden | Sorted by popularity | تم الفرز حسب الشهرة | must name the selected order |
| none.old | No products were found matching your selection. | لا توجد منتجات تتوافق مع اختيارك. | keep for 'filters give nothing'; for no word: «مالقيناش منتجات لـ «q»» / 'No products for “q”' |
| filter.price_title | Filter by price | تصفية حسب السعر |  |
| filter.min | Min price | أدنى سعر |  |
| filter.max | Max price | أعلى سعر |  |
| filter.apply | Filter | تصفية |  |
| filter.price_label | Price: | سعر: | AR «السعر:» |
| filter.by | Filter by | Filter by | use groups[].label |
| card.add | Add to cart | اضف الى السلة | AR «أضف إلى السلة» |
| card.choose | Select options | حدد خيارا | AR «حدد خيارًا» |
| card.wish | Add to wishlist | أضف إلى المفضلة |  |
| card.was_sr | Original price was: X. | السعر الأصلي هو: X. |  |
| card.now_sr | Current price is: X. | السعر الحالي هو: X. |  |
| card.area_label | only Giza, Cairo | only Giza, Cairo | AR «القاهرة والجيزة فقط»; EN 'Cairo & Giza only' |
| view.list | List view | List view | AR «عرض قائمة» |
| view.grid | Grid view 3 | Grid view 3 | AR «عرض شبكة»; EN 'Grid view' |
| bottom.filters | Filters | فلتر |  |
| pages.label | Product Pagination | ترقيم صفحات المنتجات |  |
| pages.page | Page 2 | صفحة 2 |  |
| footer.popular | Popular Categories | الأقسام الأشهر |  |
| new.recent_title | Recent searches | آخر ما بحثت عنه | NEW - not on the old site |
| new.recent_clear | Clear | امسح | NEW - not on the old site |
| new.did_you_mean | Did you mean “x”? | قصدك «x»؟ | NEW - not on the old site |
| new.showing_for | Showing results for “x” | دي نتايج «x» | NEW - not on the old site |
| new.best | Best sellers | الأكثر مبيعًا | NEW - not on the old site (the category is named «الأكثر مبيعا» today) |
| new.close | Close | اقفل | NEW - not on the old site (word already used by the built shell) |

## Data gaps
- The synonym groups (both languages): indexOf(products, groups) takes them; none of the six returns them. tests/fixtures/search-2026-12.json is Arabic only. Add: sf_site.data.search.groups per language (site-words.mjs writes Arabic from the fixture; English list to be written), with its line in the sf_reads key check.
- Tags and categories actually searched: sf_words gives tags and cats, but indexOf reads p.name only, so both are ignored. Add: No new function: the Worker builds two indexes (name; name+tags+cats) and lists name matches first, then the rest.
- Short description in the words: Plan: index = name + short description + categories + tags; «لوحة» is 36 by name and 97 with the short description (plan S0 §4). Add: A 'short' plain-text key in sf_words (server side only; never sent to the browser).
- SKU in the words: Today typing IBTZANA198 finds the product (suggestions and results page); sf_words has no sku, find() returns 0. Add: A 'sku' key in sf_words; the Worker tries an exact SKU first.
- The other language's tags: The plan records that Arabic search words sit on English products and English on Arabic ones; sf_words gives each copy its own tags only. Add: sf_words.tags = union of the product and its twin.
- Matching while typing (last word as a beginning): find() is whole-word: 'mirr' 0, 'mir' 0, «مرا» 0 (names file). The old box answers 82 for 'mirr'. Add: A function in search-words.js (both copies) used when find() is empty or for suggestions: the last word of 2+ letters as a prefix of byWord keys; the dropdown and the page use the same rule.
- English plurals: Names file: lamp 75 / lamps 0, rug 191 / rugs 0, basket 24 / baskets 0, mirror 78 / mirrors 3. Add: English groups, or one rule in search-words.js that drops a final s/es.
- The corrected word: For "did you mean" / "showing results for": find() repairs silently and returns products only. Add: meant(ix, query) in search-words.js returning the group word(s) near the typed one.
- The delivery-area label on a card: All 24 mirror cards carry "only Giza, Cairo"; the furniture and shop pages saved do not. The card shape has no such field. Add: A card key (e.g. area:'cairo-giza') from the same rule the old label uses (the rule itself must be read from WordPress).
- Swatch colour and brand logo in the filters: groups values are slug/label/count/on only; old brand filter shows logos and is product_brand with numeric ids in its links, facets.brand is pa_brand. Add: values[].image / .color; accept a numeric product_brand value. Same need as the list screen.
- Top categories with pictures for a search page: The contract describes children for a category; for kind shop (and search) it says nothing. Add: State that sf_list kind=shop returns the top categories in children (without Uncategorized).
- More than 1000 matches: sf_list takes 1000 ids at most and counts those; names alone reach 781 (مكرمية), with categories and descriptions it can pass 1000 (not measured). Add: Raise the cap to the catalogue size (about 3,200 per language), or the Worker states the find() count.

## Faults
- Two engines, two answers: form submit (dgwt_wcas=1) gives 82 results for mirror in relevance order; /?s=mirror&post_type=product gives 86, newest first. (results page (en-mirror-form vs en-mirror)) Repair: One engine for dropdown, page and every address; ignore dgwt_wcas and lang.
- «تلاجة» (fridge) returns two wall macramés from the box and the form page; the plain address returns none. (sug-ar-none.json, ar-none-form) Repair: Whole-word matching (IBSearchWords).
- Old box misses products: «مراية» 44 results while the new engine finds 82 by name. (ar-mraya) Repair: The merged engine with groups.
- English words on the Arabic site: See all products..., No results, in, Filter by, Sort by, only Giza Cairo, search button label. (dropdown, filters, toolbar, cards) Repair: Corrected words in texts.
- Arabic count grammar: «44 نتائج», «عرض 2 من كل النتائج». (count lines) Repair: Number-aware noun.
- No count line on the Arabic site at tablet width. (Arabic archive template (hidden on desktop and tablet)) Repair: One count line at every width.
- Toolbar clipped at 820 (Filter cut, sort label truncated); bottom bar label cut at 390. (category pictures, same widgets on search) Repair: Flexible cells; shorter label or two lines.
- Filter button on a no-result page has nothing behind it. (en-none, ar-none) Repair: Do not draw filters or toolbar when nothing was found.
- Selected order says Relevance, hidden text says Sorted by popularity. (sort bar) Repair: One source for both.
- Noindex search pages carry hreflang to the shop pages and og:url /search/q/ (not an address of the new site: route.js says missing). (<head>) Repair: noindex, follow; no canonical, no alternates; og:url = own address. Language switch goes to the other shop, as today.
- An empty search lists all 2,996 products under the title "- Ibtekr club". (/?s=) Repair: Show the search start state (recent, categories, best sellers) titled Search / بحث.
- /?s=word without post_type (the address the site declares in SearchAction) shows a blog list of products with authors, dates and share buttons. (en-bare) Repair: Same results page (route.js already reads it as search).
- NEW SITE: route.js sends /page/2/?s=… (and /ar/page/2/?s=…) 301 to page 1, because the home is not a list. (storefront/lib/route.js and its _shared copy) Repair: Read page N of a search as {kind:search, page:N} before the one-address rule; test both languages.
- NEW SITE: /shop/?s=…&filter_color=… (the old filtered and list-view links) open the shop and drop the word. (route.js) Repair: /shop/?s= (and /ar/shop/?s=) is a search.
- NEW SITE: the worker answers kind search with "still being built", titled with the home name, and structured() knows only WebPage. (storefront/worker.js, ui/head.js) Repair: Build the page; SearchResultsPage + BreadcrumbList in JSON-LD.
- NEW SITE: worker readCached keeps at most 400 answers for pages and menus; typed queries (and 1000-id sf_list keys) would push them out. (storefront/worker.js) Repair: A separate small cache for searches, keyed by the normalised query.

## Acceptance checks
- [server] GET /?s=mirror&post_type=product and /ar/?s=مراية…: 200, <title> "mirror - Ibtekr club" / "مراية - ابتكر كلوب", one H1 with the word, robots "noindex, follow", no canonical, no hreflang. Catches: Search pages let into Google, or the waiting page left in place.
- [server] GET /page/2/?s=mirror&post_type=product and the Arabic one: 200, title "… - Page 2 of N - …" / "… - الصفحة 2 من N - …", items 25 onwards. Catches: route.js 301 to page 1.
- [server] GET /shop/?s=mirror&post_type=product&filter_color=beige shows the search for mirror filtered (or 301s to the search address with the query). Catches: Old filtered links losing the word.
- [server] The same query with and without dgwt_wcas=1&lang= and without post_type gives the same ids. Catches: Two answers for one word again.
- [server] ?s="><img src=x onerror=1> and a 5,000-char s: 200, the text appears only escaped (title, H1, input value, JSON-LD), query cut. Catches: Reflected injection; a slow huge query.
- [server] A word with no result: message with the word, category links, best-seller cards, no filter block, no toolbar. Catches: Dead end and dead Filter button.
- [server] ?s= empty: the start state, not 3,000 products, and a non-empty title. Catches: The "- Ibtekr club" page.
- [server] sf_words failing answers 503 with retry-after and no trace of the error. Catches: Empty "no results" page when the data is down.
- [server] Suggest answer: at most 3 categories and 6 products; its total equals total of the results page for the same word; 1-char query returns nothing; Cache-Control short and not indexable. Catches: Dropdown and page disagreeing.
- [data] Over the links file: every word of the 20 groups returns every product named with the group; first 24 results are all name matches. Catches: Category/tag matches pushing named products down.
- [data] Fixture with a match only in tags, only in cats, only in short, only by SKU, only in the twin's tags: each is found. Catches: Extra words silently ignored by indexOf.
- [data] 'mirr', «مراي», 'lamps', 'rugs' find what the whole word finds; «سادة», «تلاجة», 'fridge' find nothing. Catches: Empty dropdown while typing; look-alike results returning.
- [data] Count wording for 1, 2, 3, 10, 11, 100, 101, 103 in both languages. Catches: «44 نتائج».
- [data] A query with more than 1000 matches: the shown total equals what can be paged to. Catches: Silent cut at 1000.
- [browser] 390/820/1440 in AR and EN: type two letters - lines appear; arrows/Enter/Esc work; Back closes the full screen and keeps the page position; a late old answer never replaces a newer one. Catches: Broken overlay; stale suggestions.
- [browser] Results page at the three widths, both languages: no horizontal scroll, nothing overlapping (the shell spec's over/arrows), a count line visible, targets >= 44px, toolbar labels not clipped. Catches: The 820 clipping and missing Arabic count.
- [browser] On the Arabic page no Latin interface word (See all, No results, Filter by, Sort by, in, only Giza). Catches: Untranslated strings.
- [browser] Search twice, reopen: both listed newest first; clear empties; other language has its own list; page works with localStorage blocked. Catches: History lost or breaking the field.
- [browser] Without JavaScript the form submits and the results, filters (links) and page numbers work. Catches: A search that needs script.

## Questions for the owner
- Suggestion list: today 1 category and 2 products, no price, with the SKU. How many lines, and keep the SKU? Recommended: Up to 3 categories and 6 products with picture and price; no SKU line (searching by SKU stays, and it shows only when the typed text is the SKU).
- Default order of results: today the box orders by its own relevance score, the plain address by newest. New order? Recommended: Products whose name has the word first, then category / tag / description matches, each by best selling; out of stock last.
- Arabic sits in formal Arabic on the old search; new lines in the built shell are Egyptian. Which for the new search sentences? Recommended: Keep old labels as they are (corrected), write new sentences in Egyptian like the built shell.
