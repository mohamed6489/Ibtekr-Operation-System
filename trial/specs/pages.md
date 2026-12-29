# SF screen spec: blog list, topic, article, and the other non-shop pages of ibtekr.club

Read on 2026-12-29 from saved copies (folder of this file). Fetches: 90 page GETs (74 English pages/topics, 5 English + 5 Arabic articles, 6 more Arabic/paged pages), 2 public REST reads of all posts (33 en + 33 ar, author fields not asked), 2 REST comment counts, 4 theme stylesheets: 98 in all (a little over the "about 90"). No browser on the live site, no POST.
Not read: the Arabic versions of the Elementor landing/FAQ/policy/company pages (only blog, one topic, 5 articles, contact-us, help-centre, vendor form in Arabic); Elementor per-page CSS (hotspot positions, background images, column counts); no picture of a blog or content page exists, so their layout comes from HTML + theme CSS; the shell comes from docs/storefront/old-site/home-*.

## 1. Blog list, topic, article (top to bottom)

### 1.1 Blog list /blog/ /ar/blog/ and topic /category/<slug>/ (same template)
| n | element | today (exact) | source | rule for the new page |
|---|---|---|---|---|
| 1 | title band | green rgb(3,87,66), centred, uppercase cream rgb(255,243,230) 700; 60px desktop, 36px <=1024, 26px <=768.98; h1 "Blog" / "المدونة" / topic name | sf_page.heading (path = the list's row) | keep |
| 2 | page ground | rgb(255,247,239) | token | keep |
| 3 | card | one column; >=769: picture 320px at inline-start, text beside; <769: stacked; 50px gap (40 md), 1px line between | missing (list) | keep |
| 4 | picture | full file 1482x1043 (old 2560x1801), alt="", zoom 1.1 on hover | missing | keep look; sized srcset, width/height, alt = title |
| 5 | date badge on picture | day over short month: "28 Apr" / "28 أبريل" (published date) | missing | keep; <time datetime> |
| 6 | topic badge on picture bottom | link to topic | missing | keep |
| 7 | meta | "Posted by [gravatar] Ibtekr club" / "نشر بواسطة ..."; modified date present but CSS-hidden | fixed word | keep words, drop gravatar (third party) and /author/ link (router sends it to the blog) |
| 8 | share icon | tooltip on hover: Facebook, X, LinkedIn, WhatsApp; ALL share the list's URL, not the post | item path | fix: share the post URL; a 44px button that opens on tap/keyboard |
| 9 | comment bubble | "0" on every card | none | remove (0 comments on the whole site) - question 1 |
| 10 | title | h3, 32/40 500 capitalize rgb(46,42,27); 20/24 <=768.98; link | sf_links.name | keep, as h2 |
| 11 | button | "Continue reading" / "أكمل القراءة", gold rgb(195,158,87); >=1025 it sits on one row with the text | item path | keep, >=44px |
| 12 | pagination | numbers only, 10 per page; blog 4 pages (33 posts) each language; Decoration 2 (12), Inspiration 3 (21); ar الديكور 3, ديكور 9, الإلهام 3, إلهام 18; urls /blog/page/n/ | missing (total); route gives r.page | keep; rel=prev/next; a page past the last = 404 |
No sidebar, no excerpt, no topic description, no search box, no category filter.
Order: newest publish date first.

### 1.2 Article /<slug>/ /ar/<slug>/
| n | element | today | source | rule |
|---|---|---|---|---|
| 1 | band | "Blog" / "المدونة", an h3 before the h1 | fixed | keep look, not a heading; link to the blog |
| 2 | topic badge | link | missing | keep |
| 3 | h1 | post title (<=74 chars en, 72 ar); 22px <=768.98 | sf_page.heading | keep |
| 4 | meta | "Posted by Ibtekr club On April 28, 2026" + bubble 0; Arabic shows the English "On": "On 28 أبريل، 2026" | missing (date) | keep; ar without "On"; no gravatar, no bubble |
| 5 | featured picture | full width 1482x1043 / 2560x1801, alt="", has srcset | sf_page.image (empty until SF-013; no size) | keep; fetchpriority=high, aspect ratio, alt |
| 6 | body | p and headings only (see section 3) | sf_page.html (empty until SF-013) | keep; h3 -> h2 |
| 7 | tags | only 6 old posts per language: one tag, link /tag/... (router: 301 to blog) | - | remove |
| 8 | nav | "Newer <title>" / grid icon "Back to list" / "Older <title>"; ar "التالى" / "العودة الي القائمة" / "السابق"; newest has no Newer | missing | keep; mirrored in RTL |
| 9 | related | only on the 6 tagged posts: h4 "Related Posts" / "منشورات ذات الصلة", 2 cards (picture, date, topic, title, author, modified date, comments, "Continue reading"), 2 per row desktop, carousel off <=1024 | missing | keep; same topic, 2, on every article - question 4 |
| 10 | comment form | "Leave a Reply" ... posts to wp-comments-post.php; 0 comments exist | none | remove - question 1 |
No share buttons on the article itself, no author box, no table of contents, no sidebar, no reading time.

### 1.3 Head and structured data today
- Blog/topic: title and (blog only) description of their own, robots index, canonical, rel next/prev, hreflang en/ar/x-default on blog and the 4 paired topics, none on ar ديكور / إلهام; JSON-LD Organization, WebSite, CollectionPage (no item list).
- Article: og:type article, article:published_time, article:section, twitter summary_large_image; JSON-LD Organization, WebSite, ImageObject, WebPage, Person (with gravatar), BlogPosting (headline carries " - Ibtekr club"). No BreadcrumbList.
- New: keep WebPage/CollectionPage/BlogPosting (headline = title only, image, datePublished, dateModified, author = the Organization), add BreadcrumbList; head.js today writes no og:type, article:*, twitter:card, rel prev/next - add.

## 2. Every other page

No map anywhere. No page-title band except: shop-by-brand, vendor-form, vendor-onboarding, compare, fast-login (and the blog). 66 of the 77 saved non-article pages have no h1. 37 pages carry two copies of blocks (one for desktop, one for phone). 16 pages carry blocks hidden on every width (not to be moved).

### Block kinds (the fewest that draw them all)
| id | block | fields | pages |
|---|---|---|---|
| B1 | banner | slides[{picture wide, picture phone, link, eyebrow?, title?, text?, price?, button?}] | colour, style, seasonal, most maker pages, shop-by, shop-by-categorey |
| B2 | heading and prose | eyebrow?, title, text? | almost all |
| B3 | tiles | items[{picture?, label, link, count?}], grid or carousel, tabs? | style, category, maker, seasonal, hubs, help hub and topics, carousel, about (instagram) |
| B4 | feature | picture, title, text (collapsible on phone), price?, button; rows alternate | shop-by-color/style, personalization, maker stories, founder, join-the-club, about, membership, FAQ head, 404 |
| B5 | points | items[{number or icon, title, text}] | about (values, counters 12/50/999), membership (steps), personalize (timeline), freelancer |
| B6 | products | tabs[{label, query: category/brand/attribute/ids/all, sort, limit 8 or 12}], carousel or grid 4 | colour, style, category, maker, seasonal, hubs, personalization |
| B7 | shop the look | picture, spots[{product, x, y}], the same products listed beside on desktop | 26 pages (29 widgets, 41 spots) |
| B8 | video | YouTube id (vimeo on 2 theme pages), poster | about-us, antikano, membership (4 shown), tbs, (freelancer, med-store-template) |
| B9 | quotes | items[{picture, text, signature}] | tbs, dokan-elbana, (freelancer demo) |
| B10 | questions | groups[{tab?, items[{q, answer html}]}] | 12 help topics, delivery, terms, privacy, contact (8), membership (18, same as becoming-a-seller) |
| B11 | form and contact | which form, intro, hours, mail, phone, social | help hub + 12 topics + delivery (14), contact-us, about-us, membership, vendor-form |

### Every page

### Colour pages (8): B1 > B6 > B7

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /black/ | 20 | B1 B6 B7 B2 B7 | all products bestselling by rand ≤12 (12 drawn); hand-picked 0 | - | - | - |
| /blue/ | 20 | B1 B6 B7 B2 B7 | all products bestselling ≤12 (12 drawn); hand-picked 0 | - | - | - |
| /brown/ | 20 | B1 B6 B7 B2 B7 | all products bestselling by author ≤12 (12 drawn); hand-picked 0 | - | - | - |
| /gray/ | 20 | B1 B6 B7 B2 B7 | ids×12 ≤12 (3 drawn); hand-picked 2 | - | - | - |
| /red/ | 20 | B1 B6 B7 B2 B7 | ids×4 ≤12 (4 drawn); hand-picked 1 | - | - | - |
| /white/ | 20 | B1 B6 B7 B2 B7 | all products bestselling by rand ≤12 (12 drawn); hand-picked 0 | - | - | - |
| /yellow/ | 20 | B1 B6 B7 B2 B7 | all products bestselling by rand ≤12 (12 drawn); hand-picked 1 | - | - | - |
| /https-ibtekr-com-beige/ | 20 | B1 B6 B7 B2 B7 | all products bestselling ≤12 (12 drawn); hand-picked 0 | - | - | - |

### Style pages (5): B1 > B3 (boho, modern, minimalist, rustic, vintage: 4-5 category tiles) > B6 > B7

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /boho/ | 33 | B1 B3 B2 B6 B7 B2 B7 | term 950 ≤12 (12 drawn); hand-picked 0 | - | - | - |
| /modern/ | 33 | B1 B3 B2 B6 B7 B2 B7 | term 949 ≤12 (12 drawn); hand-picked 0 | - | - | - |
| /minimalist/ | 33 | B1 B3 B2 B6 B7 B2 B7 | term 952 ≤12 (12 drawn); hand-picked 1 | - | - | - |
| /rustic/ | 33 | B1 B3 B2 B6 B7 B2 B7 | term 948 ≤12 (12 drawn); hand-picked 0 | - | - | - |
| /vintage/ | 32 | B1 B3 B2 B6 B7 B2 B7 | term 951 ≤12 (12 drawn); hand-picked 0 | - | - | - |

### Category landings (5): B2 > B3 > B7 > B6 > B4 (brand story) > B7

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /accessories/ | 157 | B2 B3 B7 B2 B7 B2 B6 B4 B7 | hand-picked 1; term 179 ≤12 (12 drawn); hand-picked 4 | - | - | - |
| /cushions/ | 154 | B2 B3 B7 B2 B7 B2 B6 B4 B7 | hand-picked 1; term 53 ≤12 (12 drawn); hand-picked 4 | - | - | - |
| /lighting/ | 149 | B2 B3 B7 B2 B7 B2 B6 B4 | hand-picked 1; term 42 ≤12 (12 drawn) | - | - | - |
| /macrame-categorey/ | 158 | B2 B3 B7 B2 B7 B2 B6 B4 B7 | hand-picked 1; term 1394 by price ≤12 (12 drawn); hand-picked 4 | - | - | - |
| /string-art/ | 38 | B2 B3 B7 B2 B7 B2 B6 | hand-picked 1; term 20 ≤12 (0 drawn) | - | - | - |

### Maker mini-sites (17): B1 or B2 > B4 (story) > B3 > B6 > B4; some add B8, B7, B9

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /antikano-mini-store/ | 91 | B1 B4 B3 B4 B8 B2 B6 B7 B2 B7 | term 528 by author ≤8 (8 drawn); hand-picked 2 | - | - | 1 |
| /art-craft/ | 143 | B1 B4 B6 B4 | term 3721 by author ≤8 (8 drawn) | - | - | - |
| /bian/ | 41 | B1 B4 B3 B4 B6 | term 4402 bestselling by author ≤8 (8 drawn) | - | - | - |
| /decoro-micro-store/ | 114 | B2 B3 B2 B6 B4 | term 1352 by author ≤8 (8 drawn) | - | - | - |
| /dokan-elbana/ | 123 | B1 B4 B3 B4 B9 B4 B6 | term 4323 by author ≤8 (8 drawn) | - | - | - |
| /fofz/ | 151 | B1 B4 B3 B2 B6 B4 | term 3483 by author ≤8 (8 drawn) | - | - | - |
| /hands/ | 140 | B1 B4 B6 B4 | term 3706 by author ≤8 (8 drawn) | - | - | - |
| /home-accessories/ | 107 | B2 B3 B2 B6 B4 | term 1574 by author ≤8 (8 drawn) | - | - | - |
| /khoyot-store/ | 107 | B2 B3 B2 B6 B4 | term 1490 by author ≤8 (2 drawn) | - | - | - |
| /lamsa/ | 132 | B2 B6 B4 | term 1309 by author ≤8 (8 drawn) | - | - | - |
| /med-store-template/ | 94 | B2 B3 B2 B6 B4 B8 B7 B2 B7 B2 | term 528 by author ≤8 (8 drawn); hand-picked 0 | - | - | 1 |
| /sala/ | 140 | B1 B4 B6 B4 | term 3636 by author ≤8 (8 drawn) | - | - | - |
| /sugar-crafts/ | 136 | B1 B4 B3 B2 B6 B4 | term 3055 by author ≤8 (8 drawn) | - | - | - |
| /tbs/ | 164 | B1 B4 B3 B2 B6 B4 B8 B9 B4 B7 B2 B7 B2 B6 | term 3101 by author ≤8 (0 drawn); hand-picked 0; term 3101 by author ≤8 (0 drawn) | - | - | 1 |
| /vanilla-handcrafts/ | 140 | B1 B4 B3 B2 B6 B4 | term 3166 by author ≤8 (8 drawn) | - | - | - |
| /wood-rope/ | 147 | B1 B4 B6 B4 | term 3630 by author ≤8 (8 drawn) | - | - | - |
| /zana/ | 42 | B1 B4 B3 B4 B6 | term 4589 by title ≤8 (8 drawn) | - | - | - |

### Seasonal (3): B1 > B3 > B6 > B7

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /best-seller/ | 23 | B1 B3 B2 B6 B2 B7 | term 1624/3987/3672/42 bestselling tabs[Decor,Accessories,textiles,LIGHTING] ≤8 (8 drawn) | - | - | - |
| /new-in/ | 91 | B1 B3 B2 B6 B7 B2 B7 | term 1352/42/1625/32 tabs[Wall decoration,LIGHTING,Home,ACCESSORIES] ≤8 (8 drawn); hand-picked 1 | - | - | - |
| /ramadan/ | 33 | B1 B6 B2 B3 B2 B7 | term 3788/3790/3789/3787 tabs[Wall decoration,LIGHTING,Home Accessories,textiles] ≤8 (8 drawn) | - | - | - |

### Shop-by hubs (5): B1 > B3 > B4 > B6 (colour and style hubs: B4 rows only; brand hub: B3 logos > B4 > B6 > B4)

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /shop-by/ | 109 | B1 B3 B4 B3 B4 B6 | term 1352/42/1625/32 tabs[Wall decoration,LIGHTING,Home,ACCESSORIES] ≤8 (8 drawn) | - | - | - |
| /shop-by-brand/ | 128 | B4 B7 B4 | hand-picked 4 | - | - | - |
| /shop-by-categorey/ | 17 | B1 B6 | term 1352/42/1625/32 tabs[Wall decoration,LIGHTING,Home,ACCESSORIES] ≤8 (8 drawn) | - | - | - |
| /shop-by-color/ | 111 | B4 | - | - | - | - |
| /shop-by-style/ | 63 | B4 | - | - | - | - |

### Personalisation (2): B4 x2 > B6; /personalize/ = B2 > B5 (timeline)

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /personalization/ | 125 | B4 B6 | term 5674/5675 tabs[Text,Photo] ≤8 (5 drawn) | - | - | - |
| /personalize/ | 127 | B2 B5 | - | - | - | - |

### Help hub and topics (13): B4 (back arrow + title) > B10 > B3 (6 topics) > B11; hub = B2 > B3 (tabs) > B11

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /help-center/ | 83 | B2 B3 B5 B11 B2 B11 | - | help | - | - |
| /account-management/ | 496 | B4 B10 B3 B5 B11 B2 B11 | - | help | 15 | - |
| /buyer-faq-support/ | 449 | B4 B10 B3 B5 B11 B2 B11 | - | help | 12 | - |
| /faq-orders-fulfillment/ | 416 | B4 B10 B3 B5 B11 B2 B11 | - | help | 12 | - |
| /faq-orders-system/ | 576 | B4 B10 B3 B5 B11 B2 B11 | - | help | 18 | - |
| /faq-product-information/ | 517 | B4 B10 B3 B5 B11 B2 B11 | - | help | 17 | - |
| /faq-product-listings-management/ | 471 | B4 B10 B3 B5 B11 B2 B11 | - | help | 14 | - |
| /faq-shipping-policies/ | 496 | B4 B10 B3 B5 B11 B2 B11 | - | help | 14 | - |
| /faq-shop-management-branding/ | 731 | B4 B10 B3 B5 B11 B2 B11 | - | help | 20 | - |
| /payment-billing/ | 550 | B4 B10 B3 B5 B11 B2 B11 | - | help | 18 | - |
| /payments-taxes/ | 608 | B4 B10 B3 B5 B11 B2 B11 | - | help | 14 | - |
| /product-reviews-feedback/ | 538 | B4 B10 B3 B5 B11 B2 B11 | - | help | 13 | - |
| /https-ibtekr-com-becoming-a-seller/ | 611 | B4 B10 B3 B5 B11 B2 B11 | - | help | 18 | - |

### Policies (3): B2 > B10; delivery adds 2 tabs, 6 help tiles and B11

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /terms-conditions/ | 5131 | B2 B10 | - | - | 27 | - |
| /privacy-policy/ | 494 | B2 B10 | - | - | 9 | - |
| /delivery-and-return/ | 965 | B2 B3 B10 B5 B11 B2 B11 | - | help | 28 | - |

### Company and forms (5): about: B2,B5,B8,B4,B3,B11; membership: B4,B5,B8,B4,B11,B10; contact: B2,B11,B10; vendor form: B2,B11; freelancer: theme demo

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /about-us/ | 308 | B2 B5 B8 B4 B3 B2 B5 B2 B5 B2 B5 B4 B11 B2 B11 B2 B3 B4 | - | short | - | 1 |
| /membership/ | 881 | B4 B5 B4 B5 B2 B8 B2 B8 B2 B8 B2 B8 B4 B11 B2 B11 B2 B10 B4 | - | short | 18 | 4 |
| /contact-us/ | 357 | B2 B11 B2 B11 B2 B10 | - | contact | 8 | - |
| /vendor-form/ | 12 | B2 B11 | - | vendor | - | - |
| /freelancer/ | 450 | B4 B11 B4 B9 B2 B5 B8 B4 B5 B4 B8 B2 B5 B2 B5 B4 B10 | - | - | - | 4 |

### Leftover / account (5): plain page

| address | words | blocks as built today | products (query) | form | Q&A | video |
|---|---|---|---|---|---|---|
| /carousel/ | 9 | B3 B4 | - | - | - | - |
| /compare/ | 0 | - | - | - | - | - |
| /eror-404/ | 6 | B4 | - | - | - | - |
| /fast-login/ | 2 | - | - | - | - | - |
| /vendor-onboarding/ | 3 | - | - | login + vendor register (account) | - | - |
Terms written "term N" are WordPress term ids that are not in tests/fixtures/urls-2026-12.txt as a category, brand or attribute; their taxonomy could not be told from the saved pages (look them up in sf_terms by number). "hand-picked 0" = an empty list widget beside a hotspot photo.

Forms
- help (14 pages): First Name* | field labelled "Company Name" with placeholder "Last Name*" | Email* | Phone Number* | Your massage | Submit. Only email is really required. ar (help-centre): الاسم الأول * | الاسم الأخير * | البريد الالكتروني* | رقم الهاتف | رسالتك | ارسال.
- short (about-us, membership): Name* | Company Name | Email* | Phone Number* | Note | Submit.
- contact-us en: First Name, Last Name, Email (required), Phone Number, Write Your Message, Send. ar: الاسم الأول* | اسم العائلة* | البـريد الإلكتـروني* | رقم التليفون* | اكتب رسالتك | ارسال.
- vendor: your-name*, your-email*, text-phonenumber* (+20XXXXXXXXXXX), BrandName, socialmedia, how-many-products* (up to 15/40/70/100/more; ar ranges 1-15, 16-40, 41-70, 71-100, more), Categoreis[] checkboxes (en: Decor, Lighting, Furniture, Textiles, Kitchenware, Fashion, Kids, Other; ar: استرنج ارت, مكرمية, وسائد, اضاءة, اكسسوارات, فئات اخرى), Othercatogries, photos* (yes/no), heard-from* (Facebook, Instagram, Youtube, Tiktok, Friend, Others), message optional; en only: "Download contract & pricing" -> /wp-content/uploads/2026/12/ibtekr-vendor-contract-and-pricing.pdf.

## 3. Cleaning the article HTML
All 66 bodies (REST content; identical text to the page on the 10 checked):
| | en | ar |
|---|---|---|
| tags | p 198, h3 160, br 22 | p 197, h3 160, br 25 |
| classes | wp-block-paragraph 36, wp-block-heading 25 | 35, 25, has-text-align-right 60 |
| inline style | font-size:16px on 6 p | on 11 p |
| br runs | 9 double, 4 single (all paragraph breaks) | 11 double, 3 single |
| a, img, ul, li, strong, table, iframe, shortcode, id, width, comment, nbsp, empty tag, h1, h2 | 0 | 0 |
Only the 6 old posts per language carry any class, style or br; the 27 new ones (6 p + 5 h3 each) carry none.
Cleaner: keep p, h2 (from h3); drop every attribute; split a p on br; allow-list p h2 h3 ul ol li strong em a[href] img[src alt width height] for future text, escape the rest.
Sizes (UTF-8 bytes): en raw 96,112 -> clean 93,274; ar raw 130,372 -> clean 126,957; both clean 220,231.
new posts: en 2,306-2,818 (sum 67,905; 354-438 words), ar 2,963-3,910 (sum 90,079; 269-337 words). old posts: en 3,590-5,010 (25,369; 535-753), ar 5,136-7,038 (36,878; 466-641).
Words: en 14,355, ar 11,265. Visible text equal before and after on all 66.
Per article (id:raw>clean (words)):

en: id:raw>clean bytes (words) - 143148:2448>2402 (391); 143149:2340>2314 (354); 143150:2416>2394 (379); 143151:2408>2390 (365); 143152:2419>2405 (389); 143153:2328>2306 (371); 143154:2422>2384 (383); 143155:2400>2382 (370); 143156:2500>2446 (386); 143157:2428>2394 (387); 143158:2356>2318 (379); 143159:2387>2373 (379); 143160:2412>2398 (379); 143161:2475>2457 (368); 143162:2682>2664 (401); 143163:2464>2430 (375); 143164:2652>2578 (403); 143165:2674>2660 (380); 143166:2677>2655 (418); 143167:2728>2702 (414); 143168:2676>2646 (407); 143169:2757>2715 (438); 143170:2554>2524 (384); 143171:2613>2603 (389); 143172:2828>2818 (431); 143173:2839>2813 (400); 143174:2740>2734 (403); 41527:5400>5010 (753); 41743:4622>4280 (621); 41933:3932>3590 (535); 41930:4571>4245 (635); 41919:4910>4540 (682); 41750:4054>3704 (606)

ar: id:raw>clean bytes (words) - 143347:3324>3322 (301); 143348:3271>3269 (275); 143349:3487>3485 (305); 143350:3130>3128 (281); 143351:3267>3265 (290); 143352:3228>3226 (297); 143353:3196>3194 (290); 143354:3201>3199 (272); 143355:2981>2963 (283); 143356:3183>3181 (294); 143357:3141>3131 (294); 143358:3385>3383 (290); 143359:3223>3221 (287); 143360:3419>3417 (292); 143361:3356>3354 (313); 143362:2975>2973 (269); 143363:3418>3360 (296); 143364:3618>3616 (298); 143365:3504>3502 (315); 143366:3402>3392 (312); 143367:3238>3236 (284); 143368:3643>3641 (337); 143369:3175>3173 (287); 143370:3333>3331 (298); 143371:3546>3544 (314); 143372:3912>3910 (331); 143373:3665>3663 (303); 41942:7623>7038 (641); 41947:6761>6118 (531); 42902:6029>5505 (467); 42899:6775>6314 (550); 42896:7303>6767 (602); 41950:5660>5136 (466)
Questions-block answers on the saved pages: 283 items (238 distinct questions); markup p, br, strong/b, a, span[style] (234), 5 obfuscated mail links; 84,370 bytes -> 73,890 cleaned; terms-conditions alone 31,921.

## 4. Faults and repairs
See the structured answer (same list): share links, "On" in Arabic, colour and style grids showing the same 12 products, broken links (16 targets the new router calls missing, 66 that 301; scripts/links.js, links-report.txt), split Arabic topics, demo pages, raw shortcode, typos.

## 5. Data gaps (smallest additions)
1. sf_list kind 'posts' {topic id or null, page} -> {total,page,pages,head,items:[{path,name,image,date,topic{label,to}}]}.
2. sf_pages + published, modified, topic, image_w, image_h; sf_page for a post returns post:{date,modified,topic,newer,older,related[2]}.
3. sf_pages + blocks jsonb (per language); sf_page returns blocks with product cards already resolved (one call per page).
4. sf_site data + contact:{hours,mail,phone} and the club banner words.
5. A write function for the forms (not one of the six).
6. Hotspot x/y and banner background pictures: take from the Elementor CSS / admin.
Shell notes: worker.js BUILT has only home,page; CSP (default-src 'self') blocks a YouTube frame (add frame-src) and style="" (hotspot positions need classes or script-set style).
