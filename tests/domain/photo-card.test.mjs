import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
// js/pages/photo-card.js (2026-12-23-product-photo-search.md — Safwat 22 Dec): what is said of a search by a photo — the answer's words, the
// customer's reply (never the maker, the SKU or how many there are), and which words sent with the photo its card answers.
const W = {}; const add = (f) => new Function('self', 'module', readFileSync(new URL('../../app/js/pages/' + f, import.meta.url), 'utf8'))(W, undefined);
add('product-find.js'); add('photo-card.js'); const C = W.IBPhotoCard;
const rec = (id, o = {}) => ({ id, nameEn: 'Macrame Wall Decor', nameAr: 'ديكور حائط مكرمية', sku: 'IBT-' + id, img: 'https://x/' + id + '.webp', vendorId: 'v1', vendor: 'Antikiano', type: 'Simple', wooStatus: 'publish', status: 'منشور', sale: 1250, price: 1250, regular: 1500, stockStatus: 'instock', permalink: 'https://shop.test/p/' + id,
  attrs: { size: ['60*90 سم'], colors: ['بيج'] }, attrsOwn: { size: ['60*90 cm'], colors: ['Beige'] }, ...o });
const shop = (recs, stock = {}) => { W.IBProducts = { get: (id) => recs.find((r) => r.id === id) || null, stockReady: () => stock.ready !== false, stockFor: (r) => ({ hub: 0, maker: 0, ...(stock[r.id] || {}) }) }; };
const clean = (s) => s.replace(/[\u2066-\u2069]/g, ''); const shot = (o) => ({ kind: 'sure', same: [1], list: [{ id: 1, score: 0.9 }], left: 0, ...o });

test('the product said whole: its name, size, colour and price, the maker, what is available, the SKU and its page', () => {
  shop([rec(1)], { 1: { hub: 2, maker: 3 } }); assert.equal(clean(C.say([shot()])), 'ده «Macrame Wall Decor»\n60×90 سم · بيج · 1,250 ج.م\nالمبتكر: Antikiano · المتاح: عندنا 2 · عند المبتكر 3 · SKU: IBT-1\nhttps://shop.test/p/1'); assert.equal(C.lead([shot()]), 'لقيته — ده المنتج:');
  shop([rec(1, { wooStatus: 'draft', status: 'مسودة' })]); assert.match(clean(C.say([shot()])), /^ده «Macrame Wall Decor» — مسودة على الموقع\n/); assert.ok(!C.say([shot()]).includes('https://')); // not on the shop: said, and no link to a page nobody opens
  shop([rec(1)], { ready: false }); assert.ok(!C.say([shot()]).includes('المتاح')); // the stock did not load: nothing is said of it
  shop([rec(1)]); W.IBSettings = { single: () => true }; assert.ok(!C.say([shot()]).includes('المبتكر')); W.IBSettings = undefined;
});
test('one photo on several products: each with its size and price; two photos: each its own words', () => {
  shop([rec(1), rec(2, { attrs: { size: ['90*120 سم'], colors: ['بيج'] }, sale: 1900 }), rec(3, { nameEn: 'Wool Rug', wooStatus: 'draft', status: 'مسودة' })]);
  assert.equal(clean(C.say([shot({ same: [1, 2] })])), 'الصورة دي على منتجين من «Macrame Wall Decor»:\n• 60×90 سم · بيج · 1,250 ج.م — IBT-1\n• 90×120 سم · بيج · 1,900 ج.م — IBT-2');
  assert.match(clean(C.say([shot({ same: [3, 1] })])), /^الصورة دي على منتجين:\n• Macrame Wall Decor — .*\n• Wool Rug — .* — مسودة — IBT-3$/); // the one on the site first
  const two = C.say([shot(), shot({ kind: 'none', same: [], list: [] })]); assert.match(two, /^الصورة 1: ده «Macrame/); assert.match(two, /\n\nالصورة 2: مالقيتش منتج/); assert.equal(C.lead([shot(), shot({ kind: 'none', same: [] })]), 'لقيت 1 من 2 صور:'); assert.equal(C.lead([shot(), shot()]), 'لقيتهم كلهم:');
  shop([rec(1, { attrs: { size: ['90*120 سم'] } }), rec(2, { attrs: { size: ['60*90 سم'] }, sale: 1400 }), rec(3, { attrs: { size: ['60*90 سم'] }, sale: 1300 }), rec(4, { attrs: {}, attrsOwn: {} })]); assert.deepEqual([...clean(C.say([shot({ same: [4, 1, 2, 3] })])).matchAll(/IBT-(\d)/g)].map((m) => m[1]), ['3', '2', '1', '4']); // the smaller size first, then the lower price; one with no size last
  const many = Array.from({ length: 12 }, (_, i) => rec(20 + i)); shop(many); const t = C.say([shot({ same: many.map((r) => r.id) })]); assert.equal(t.split('\n').length, 10); assert.ok(t.endsWith('• و4 منتجات كمان')); assert.ok(C.say(Array.from({ length: 4 }, () => shot({ same: many.map((r) => r.id) }))).length < 2000); // the chat keeps 2,000 letters of an answer
});
test('not sure, nothing like it, not prepared yet — each says what to do next', () => {
  shop([rec(1)]); assert.match(C.say([shot({ kind: 'unsure', same: [] })]), /مش متأكد .* دوس على اللي تقصده/); assert.equal(C.lead([shot({ kind: 'unsure', same: [] })]), ''); assert.equal(C.lead([shot({ kind: 'unsure', same: [], pick: 1 })]), 'تمام — ده اللي اخترته:');
  assert.match(C.say([shot({ kind: 'none', same: [], list: [] })]), /مالقيتش منتج عندنا شبه الصورة دي/); assert.match(C.say([shot({ kind: 'none', same: [], list: [], left: 320 })]), /لسه 320 صورة من الموقع مااتجهّزتش/); assert.match(C.say([shot({ kind: 'empty', same: [], list: [] })]), /«الإعدادات › الذكاء الاصطناعي › المساعدين › خدمة العملاء الذكية»/);
  ['old', 'engine', 'photo', 'products', 'forbidden', 'model', 'woo_down', 'network', 'what'].forEach((k) => assert.ok(C.why(k).length > 10));
});
test('«انسخ رد للعميل»: the customer\'s words, in Arabic, with the size in its order on any phone — never the maker, the SKU or how many there are', () => {
  shop([rec(1)], { 1: { hub: 2 } }); assert.equal(C.reply([1]), 'أهلًا بحضرتك 👋\nالمنتج ده «ديكور حائط مكرمية»\nالمقاس: \u200e60×90 سم\nاللون: بيج\nالسعر: 1,250 ج.م\nمتاح دلوقتي.\nصوره وتفاصيله: https://shop.test/p/1\nتحب نسجّل لحضرتك الأوردر؟');
  assert.ok(!/Antikiano|IBT-1|\b2\b/.test(C.reply([1]))); assert.ok(!/[\u2066-\u2069]/.test(C.reply([1])));
  shop([rec(1)]); assert.match(C.reply([1]), /متاح بالطلب — بيتعمل مخصوص لحضرتك\./); shop([rec(1, { nameAr: '', type: 'Variable', sale: 900, attrs: { size: ['60*90 سم', '90*120 سم'], colors: ['بيج', 'أبيض'] } })]); assert.match(C.reply([1]), /«Macrame Wall Decor»\nالمقاسات: .*\nالألوان: بيج \/ أبيض\nالسعر: بيبدأ من 900 ج\.م/);
  shop([rec(1, { stockStatus: 'outofstock' })]); assert.equal(C.reply([1]), 'أهلًا بحضرتك 👋\n«ديكور حائط مكرمية» خلص حاليًا — تحب أرشّحلك حاجة قريبة منه؟'); shop([rec(1, { wooStatus: 'draft' })]); assert.match(C.reply([1]), /مش متاح عندنا دلوقتي — تحب أرشّحلك/);
  shop([rec(1), rec(2, { attrs: { size: ['90*120 سم'] }, sale: 1900 }), rec(3, { wooStatus: 'draft' })]); assert.equal(C.reply([1, 2, 3]), 'أهلًا بحضرتك 👋\n«ديكور حائط مكرمية» موجود بأكتر من اختيار:\n• \u200e60×90 سم · بيج · 1,250 ج.م\nhttps://shop.test/p/1\n• \u200e90×120 سم · Beige · 1,900 ج.م\nhttps://shop.test/p/2\nتحب أنهي واحد نسجّله لحضرتك؟');
  assert.equal(C.reply([99]), ''); assert.equal(C.facts(99), null);
});
test('the words sent with a photo: about the product itself = its card answers; a request of another kind goes on', () => {
  ['', 'ده ايه', 'بكام ده؟', 'العميل بيسأل على السعر', 'متاح ولا لأ', 'مقاساته ايه', 'عايز لينك المنتج ده على الموقع', 'هاتلي بيانات المنتج اللي في الصورة', 'أنهي منتج عندنا', 'العميلة عايزة تعرف ده أنهي واحد عندنا', 'رد على العميل بسعره', 'what is this product'].forEach((t) => assert.equal(C.about(t), true, t));
  ['اكتبلي رد اعتذار للعميلة عن التأخير', 'العميلة بعتت سكرين شوت من المحادثة لخصهولي', 'الأوردر وصل مكسور أعمل إيه مع العميلة', 'المنتج وصل مكسور أقولها إيه', 'لخصلي دي', 'ترجم', 'عايزة أشكرها على الصورة الحلوة دي'].forEach((t) => assert.equal(C.about(t), false, t));
});
