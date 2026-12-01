// «أسعار المنافسين» in the ops assistant's chat (docs/superpowers/plans/2026-12-01-price-scan.md — Safwat 28 Nov): the ask's words
// (IBPriceScan.detect) and the sheet (IBPriceScan.sheet). The reading itself is the server's (tests/functions/price-scan.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const P = loadUmd(new URL('../../app/js/pages/price-scan.js', import.meta.url));

test('detect: Google Lens named, a price beside the competitors / the market / Google, or «سعّرلي …» — the product said is what is left', () => {
  for (const [t, q] of [['أسعار المنافسين', ''], ['اسعار المنافسين للمنتج IBT-MAC-0999', 'IBT-MAC-0999'], ['دوّر على أسعار المنافسين لـ Macrame Wall Hanging', 'Macrame Wall Hanging'], ['جوجل لينس', ''], ['google lens', ''],
    ['هاتلي سعر المنتج ده عند المنافسين', ''], ['قارن سعرنا بالسوق', ''], ['المنتج ده بكام في السوق', ''], ['سعّرلي المنتجات دي', ''], ['سعّرها', ''], ['دوّر على تسعيرها على جوجل', ''], ['المنتج ده بكام بره؟', ''], ['Competitors prices for IBT-GL-12', 'IBT-GL-12'],
    ['أسعار المنافسين لمعلقة المكرمية', 'لمعلقة المكرمية']]) {
    const d = P.detect(t); assert.ok(d, t); assert.equal(d.q, q, t);
  }
});

test('detect: an edit of our price, our own price asked, and anything else are not it', () => {
  for (const t of ['عدّل سعر المنتج IBT-MAC-0999', 'غيّر السعر', 'خلّي سعر المنتج 500', 'زوّد أسعار المنافسين 10%', 'سعر المنتج ده كام؟', 'أسعار المنتجات', 'المنافسين بيعملوا إيه', 'آخر إعلانات المنافسين', 'ضيف منتج',
    'سعّر ده بـ 500', 'سعّرها 300 جنيه', '', '   ', 'س'.repeat(300)]) assert.equal(P.detect(t), null, t);
  assert.equal(P.detect(null), null);
});

test('detect with a photo attached: a price word alone is enough («سعّر ده») — still never an edit', () => {
  assert.deepEqual(P.detect('سعّر ده', { photo: true }), { q: '' });
  assert.deepEqual(P.detect('ده بكام', { photo: true }), { q: '' });
  assert.ok(P.detect('دوّر على سعره', { photo: true }));
  assert.equal(P.detect('سعّر ده'), null, 'without a photo «سعّر ده» is not enough');
  assert.equal(P.detect('إيه رأيك في الصورة دي', { photo: true }), null);
  assert.equal(P.detect('عدّل السعر', { photo: true }), null);
});

const ITEMS = [{ id: 501, sku: 'IBT-MAC-0999', name: 'Macrame Wall Hanging', img: 'https://ibtekr.club/wp-content/uploads/a.webp', price: 1500, state: 'ok', at: '2026-12-01T10:00:00Z',
  matches: [{ source: 'B Shop', title: 'معلقة مكرمية', link: 'https://b.example.com/p2', price: 900, currency: 'EGP', stock: false, thumb: '' }, { source: 'A Shop', title: 'Macrame', link: 'https://a.example.com/p1', price: 1250, currency: 'EGP', stock: true, thumb: '' },
    { source: 'Etsy', title: 'Boho hanging', link: 'https://etsy.example.com/l/1', price: 34, currency: 'USD', stock: null, thumb: '' }], stats: { n: 2, min: 900, max: 1250, avg: 1075 }, seen: { all: 5, own: 1, unpriced: 1 } },
{ id: 502, sku: '', name: 'Glass Vase', img: '', price: null, state: 'cached', at: '2026-11-28T10:00:00Z', matches: [], stats: null, seen: { all: 4, own: 0, unpriced: 4 } },
{ id: 503, sku: 'X', name: 'No photo', img: '', price: 100, state: 'no_image', at: '', matches: [], stats: null, seen: null }];

test('the sheet: a row a competitor — المنتج · SKU · سعرنا · المنافس · اسم منتجه · سعره · العملة · متاح · اللينك — then the pound\'s lowest / highest / average under each product', () => {
  const s = P.sheet({ items: ITEMS, left: 200 });
  assert.deepEqual(s.headers, ['المنتج', 'SKU', 'سعرنا', 'المنافس', 'اسم منتجه', 'سعره', 'العملة', 'متاح', 'اللينك']);
  assert.equal(s.title, 'أسعار المنافسين — جوجل لينس'); assert.equal(s.name, 'أسعار المنافسين'); assert.match(s.sub, /^2 منتجات · 3 سعر عند المنافسين · مصر$/);
  assert.deepEqual(s.rows[0], ['Macrame Wall Hanging', 'IBT-MAC-0999', 1500, 'B Shop', 'معلقة مكرمية', 900, 'ج.م', 'مش متاح', 'https://b.example.com/p2']);
  assert.deepEqual(s.rows[2], ['Macrame Wall Hanging', 'IBT-MAC-0999', 1500, 'Etsy', 'Boho hanging', 34, 'دولار', '—', 'https://etsy.example.com/l/1']);
  assert.deepEqual(s.rows.slice(3, 6).map((r) => [r[3], r[5], r[6]]), [['أقل سعر (بالجنيه)', 900, 'ج.م'], ['أعلى سعر (بالجنيه)', 1250, 'ج.م'], ['المتوسط (بالجنيه)', 1075, 'ج.م']]);
  assert.equal(s.rows[5][4], 'سعرنا أعلى من المتوسط بـ 40%');
  // a product with no priced competitor says so in one row; one that was not read has no row
  assert.deepEqual(s.rows[6], ['Glass Vase', '—', '—', 'مفيش منافسين بسعر', '—', '—', '—', '—', '—']);
  assert.equal(s.rows.length, 7); assert.ok(!s.rows.some((r) => r[0] === 'No photo'));
  assert.equal(s.note, P.NOTE);
  assert.deepEqual(P.sheet(null).rows, []); assert.deepEqual(P.sheet({ items: 'x' }).rows, []);
});

test('the words: a currency by its name, our price beside the average', () => {
  assert.equal(P.curName('EGP'), 'ج.م'); assert.equal(P.curName('USD'), 'دولار'); assert.equal(P.curName('zł'), 'zł'); assert.equal(P.curName('?'), 'عملة مش معروفة');
  assert.equal(P.gapWord(0), 'سعرنا زي المتوسط'); assert.equal(P.gapWord(-12), 'سعرنا أقل من المتوسط بـ 12%'); assert.equal(P.gapWord(null), '');
});
