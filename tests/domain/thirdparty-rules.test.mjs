// «الطرف التالت» — the rules the page and the server share (brief-bundles-thirdparty-seller-28-dec.md §2.2). Two files, one rule: the
// page's copy and the function's must stay byte-identical (the same guard bundle-rules.test.mjs keeps).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// the same way bundle-rules.test.mjs loads its file: the page's copy runs in a bare context and answers on the global
const G = {}; G.globalThis = G;
runInNewContext(readFileSync(new URL('../../app/js/pages/thirdparty-rules.js', import.meta.url), 'utf8'), G);
const R = G.IBThirdPartyRules;
// the file runs in its own context: its arrays carry that context's prototypes, so a strict deepEqual compares them as JSON
const J = (v) => JSON.parse(JSON.stringify(v));

test('the page and the server run the same file, byte for byte', () => {
  const a = readFileSync('app/js/pages/thirdparty-rules.js', 'utf8');
  const b = readFileSync('supabase/functions/_shared/thirdparty-rules.js', 'utf8');
  assert.equal(a, b, 'app/js/pages/thirdparty-rules.js and supabase/functions/_shared/thirdparty-rules.js must be the same bytes');
});

test('«المتجر»: the site is «الموقع», a platform is its name, and a value the record does not hold is «—» (C4)', () => {
  assert.equal(R.soldOnLabel('site'), 'الموقع');
  assert.equal(R.soldOnLabel('amazon'), 'أمازون');
  assert.equal(R.soldOnLabel('noon'), 'نون');
  assert.equal(R.soldOnLabel('jumia'), 'جوميا');
  assert.equal(R.soldOnLabel('etsy'), 'Etsy');
  assert.equal(R.soldOnLabel(null), '—');
  assert.equal(R.soldOnLabel(undefined), '—');
  assert.equal(R.soldOnLabel('shopify'), '—', 'an unknown value never falls back to «الموقع»');
});

test('four shops, four states — and isPlatform says which keys are shops', () => {
  assert.deepEqual([...R.PLATFORM_KEYS], ['amazon', 'noon', 'jumia', 'etsy']);
  assert.equal(R.isPlatform('amazon'), true);
  assert.equal(R.isPlatform('woo'), false);
  assert.equal(R.isPlatform(null), false);
  assert.equal(R.tpStateLabel('connected'), 'متصلة');
  assert.equal(R.tpStateLabel('needs_link'), 'محتاجة ربط');
  assert.equal(R.tpStateLabel('errors'), 'فيها أخطاء');
  assert.equal(R.tpStateLabel('unsupported'), 'مش متاحة لمصر');
  assert.equal(R.tpStateLabel('nonsense'), 'محتاجة ربط');
});

test('the status translation: our word → the shop\'s word, and never a guessed word', () => {
  assert.equal(R.toPlatformStatus('amazon', 'جاري التنفيذ'), 'Unshipped');
  assert.equal(R.toPlatformStatus('amazon', 'قيد الانتظار'), 'Pending');
  assert.equal(R.toPlatformStatus('noon', 'جاري التنفيذ'), null, 'noon has no word until its map is set');
  assert.equal(R.toPlatformStatus('amazon', 'حالة مش موجودة'), null);
  assert.equal(R.toPlatformStatus('woo', 'جاري التنفيذ'), null, 'the site is not a platform');
  // a shop's own map (settings.status_map) beats the default
  assert.equal(R.toPlatformStatus('jumia', 'جاري التنفيذ', { 'جاري التنفيذ': 'packed' }), 'packed');
  assert.equal(R.fromPlatformStatus('amazon', 'Shipped'), 'قيد الشحن');
  assert.equal(R.fromPlatformStatus('amazon', 'Unshipped'), 'جاري التنفيذ');
  assert.equal(R.fromPlatformStatus('amazon', 'unknown-word'), null);
});

test('the ⋮ items: nothing on a site order; on a platform order the two items, each with its reason when off', () => {
  assert.deepEqual(J(R.actionsOf({ soldOn: 'site' })), []);
  assert.deepEqual(J(R.actionsOf({ soldOn: null })), []);
  const SENT = ['amazon']; // a shop we write to
  const of = (o, id, sent = SENT) => R.actionsOf(o, sent).find((x) => x.id === id);
  const full = { soldOn: 'amazon', url: 'https://sellercentral.amazon.eg/orders/1', statusWord: 'Shipped', canStatus: true };
  assert.deepEqual(J(R.actionsOf(full, SENT).map((x) => x.id)), ['platform_open', 'platform_status']);
  assert.equal(of(full, 'platform_status').disabled, false);
  assert.equal(of(full, 'platform_open').disabled, false);
  assert.equal(of(full, 'platform_open').href, 'https://sellercentral.amazon.eg/orders/1');
  assert.equal(of({ ...full, statusWord: null }, 'platform_status').disabled, true);
  assert.match(of({ ...full, statusWord: null }, 'platform_status').hint, /مالهاش كلمة/);
  assert.equal(of({ ...full, canStatus: false }, 'platform_status').hint, 'مش من صلاحياتك');
  assert.equal(of({ ...full, archived: true }, 'platform_status').hint, 'الأوردر في الأرشيف');
  for (const url of [undefined, '', 'http://amazon.eg/1', 'javascript:alert(1)']) {
    const x = of({ ...full, url }, 'platform_open');
    assert.equal(x.disabled, true, 'no https address = the item is off: ' + url);
    assert.equal(x.href, ''); assert.equal(x.hint, 'مفيش لينك للأوردر ده');
  }
});

test('«غيّر الحالة على المنصة» is off for every shop until its sender is there (T4), and says where the status is changed today', () => {
  assert.deepEqual(J(R.STATUS_SENT), [], 'a shop joins this list with its sender, never before');
  for (const [k, name] of [['amazon', 'أمازون'], ['noon', 'نون'], ['jumia', 'جوميا'], ['etsy', 'Etsy']]) {
    const x = R.actionsOf({ soldOn: k, statusWord: 'Shipped', canStatus: true, url: 'https://x.example/1' }).find((i) => i.id === 'platform_status');
    assert.equal(x.disabled, true, k);
    assert.equal(x.hint, 'لسه بتتغيّر من لوحة ' + name + ' نفسها');
  }
});

test('the matching: SKU then barcode then a name alone — which is always «محتاجة مراجعة»', () => {
  const p = { id: 1, sku: 'IBT123', barcode: '6221234567890', name: 'كيس مخدة فايبر' };
  assert.deepEqual(J(R.matchOf({ sku: 'ibt123', name: 'x' }, p)), { method: 'sku', state: 'matched' });
  assert.deepEqual(J(R.matchOf({ barcode: '6221234567890', name: 'x' }, p)), { method: 'barcode', state: 'matched' });
  assert.deepEqual(J(R.matchOf({ name: 'كيس مخدة فايبر' }, p)), { method: 'name', state: 'review' });
  assert.deepEqual(J(R.matchOf({ name: 'حاجة تانية خالص' }, p)), { method: 'none', state: 'unmatched' });
  assert.deepEqual(J(R.matchOf({ sku: 'IBT123' }, {})), { method: 'none', state: 'unmatched' });
  // a name is compared after the Arabic letters are folded: أ/ا · ى/ي · ة/ه, and the marks are dropped
  assert.equal(R.matchOf({ name: 'كسوه مخده' }, { id: 2, name: 'كسوة مخدة' }).method, 'name');
  // the best of ours: a SKU wins over a name, whatever the order of the list
  const best = R.bestMatch({ sku: 'IBT9', name: 'كيس مخدة فايبر' }, [{ id: 1, name: 'كيس مخدة فايبر' }, { id: 2, sku: 'IBT9' }]);
  assert.equal(best.product.id, 2);
  assert.equal(best.method, 'sku');
  assert.ok(!R.bestMatch({ name: 'لا حاجة' }, [{ id: 1, name: 'حاجة' }]));
});

test('the commission: the category\'s own rate beats the shop\'s default, the newest since wins, nothing is guessed', () => {
  const rows = [
    { store: 'amazon', category_id: null, pct: 12, since: '2026-01-01' },
    { store: 'amazon', category_id: null, pct: 15, since: '2026-06-01' },
    { store: 'amazon', category_id: 7, pct: 9, since: '2026-03-01' },
    { store: 'noon', category_id: null, pct: 20, since: '2026-01-01' },
  ];
  assert.equal(R.rateOf(rows, 'amazon', null), 15, 'the newest default');
  assert.equal(R.rateOf(rows, 'amazon', 7), 9, 'the category wins');
  assert.equal(R.rateOf(rows, 'amazon', 8), 15, 'a category with no rate falls back to the default');
  assert.equal(R.rateOf(rows, 'jumia', null), null, 'no rate = not computed');
  assert.equal(R.rateOf(rows, 'amazon', null, '2026-02-01'), 12, 'a date reads the rate that was in force');
});

test('the price on a shop: backwards from the maker\'s share, rounded up so the margin never lands under', () => {
  const r = R.platformPrice({ makerPrice: 1000, commissionPct: 15, marginPct: 20 });
  assert.equal(r.unknown, false);
  assert.equal(r.price, 1539); // 1000 / 0.65 = 1538.46 → 1539
  assert.equal(r.ibtekr, 308.15); // 1539 × 0.85 − 1000
  assert.equal(r.marginPct, 20.02);
  assert.equal(R.platformPrice({ makerPrice: 0, commissionPct: 15, marginPct: 20 }).reason, 'maker');
  assert.equal(R.platformPrice({ makerPrice: 100, commissionPct: null, marginPct: 20 }).reason, 'commission');
  assert.equal(R.platformPrice({ makerPrice: 100, commissionPct: 60, marginPct: 45 }).reason, 'margin');
  // from the site's own numbers: the maker's price is what is left after Ibtekr's share, then the same computation
  const s = R.platformPriceFromSite({ price: 1000, rate: 30, fee: 10, commissionPct: 15 });
  assert.equal(s.makerPrice, 690);
  assert.equal(s.siteIbtekr, 310);
  assert.equal(s.unknown, false);
  const m = R.marginOf({ price: 1539, commissionPct: 15, makerPrice: 1000 });
  assert.equal(m.ibtekr, 308.15);
  assert.equal(R.marginOf({ price: 0, commissionPct: 15, makerPrice: 1000 }).unknown, true);
});

test('the photos and the sheet: a shop\'s published minimum, and a row with its own number', () => {
  assert.equal(R.imageFault('amazon', 500, 500, 'jpg'), 'أصغر من 1000 بكسل');
  assert.equal(R.imageFault('amazon', 2000, 2000, 'jpg'), null);
  assert.equal(R.imageFault('noon', 1000, 1000, 'png'), 'الصيغة png مش مقبولة');
  assert.equal(R.imageFault('woo', 10, 10, 'gif'), null, 'not a shop = no rule');
  assert.deepEqual([...R.sheetHeaders('amazon')].slice(0, 2), ['SKU', 'ASIN']);
  assert.deepEqual([...R.sheetHeaders('jumia')].slice(0, 2), ['SKU', 'SKU المنصة']);
  const row = [...R.sheetRow({ sku: 'IBT1', asin: 'B0X', name: 'كيس', description: 'وصف', images: ['https://x/1.jpg'], qty: 3 }, 'amazon', 99)];
  assert.equal(row[0], 'IBT1');
  assert.equal(row[1], 'B0X');
  assert.equal(row[4], '99');
  assert.equal(row[7], 'https://x/1.jpg');
});

test('the dedupe key: one per shop and external order — the same order twice is one row', () => {
  assert.equal(R.dedupeKey('noon', ' 12345 '), 'noon:12345');
  assert.equal(R.dedupeKey('amazon', null), 'amazon:');
  assert.notEqual(R.dedupeKey('noon', '1'), R.dedupeKey('jumia', '1'));
});
