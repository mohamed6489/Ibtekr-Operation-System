// «أسعار المنافسين» (docs/superpowers/plans/2026-12-01-price-scan.md — Safwat 28 Nov): the pure part of mkt-publish price_scan — the
// request, a product's photo as Lens is given it, an uploaded photo's bytes, the search's address through SerpApi, the matches as
// competitors' prices (ours left out, the pound apart from the rest), the lowest / highest / average, and the answer's text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IMAGE_MAX, LENS_NOTE, MATCH_MAX, SCAN_CACHE_DAYS, SCAN_DAY_MAX, SCAN_MAX, STATE_WORD, accountLeft, accountUrl, amountOf, answerText, currencyOf, gapOf, imageBytes, imageIdOf, isOwn, itemLine,
  lensUrl, matchesOf, parseScan, photoOf, serpState, statsOf, storedMatches } from '../../supabase/functions/_shared/price-scan.js';

const OWN = new Set(['ibtekr.club']);
const TB = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQy7mF3nQQiZafFX38ND1jafGT';
const match = (o = {}) => ({ position: 1, title: 'Macrame Wall Hanging - Boho Decor', link: 'https://shop.example.com/p/macrame-1', source: 'Shop Example', price: { value: 'EGP 1,250.00', extracted_value: 1250, currency: 'EGP' }, in_stock: true, thumbnail: TB, ...o });
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('the request: the site\'s products by their ids (1–10, each once) or one uploaded photo — one of the two', () => {
  assert.deepEqual(parseScan({ ids: [12, '34'] }), { req: { ids: [12, 34], image: null, fresh: false } });
  assert.deepEqual(parseScan({ ids: [5], fresh: true }).req.fresh, true);
  assert.deepEqual(parseScan({ image: { data: PNG, name: '  كنبة <b>  ' } }), { req: { ids: [], image: { data: PNG, name: 'كنبة b' }, fresh: true } });
  assert.equal(parseScan({ image: { data: PNG } }).req.image.name, 'صورة مرفوعة');
  for (const [b, f] of [[{}, 'ids'], [{ ids: [1], image: { data: PNG } }, 'image'], [{ ids: [] }, 'ids'], [{ ids: Array.from({ length: SCAN_MAX + 1 }, (_, i) => i + 1) }, 'ids'], [{ ids: [1, 1] }, 'ids'], [{ ids: [0] }, 'ids'],
    [{ ids: [1.5] }, 'ids'], [{ ids: ['1 or 1=1'] }, 'ids'], [{ ids: 'x' }, 'ids'], [{ ids: [1], fresh: 'yes' }, 'fresh'], [{ image: { data: 'not base64!' } }, 'image'], [{ image: { data: '' } }, 'image'], [{ image: 'x' }, 'image'],
    [{ image: { data: PNG, name: 5 } }, 'image'], [{ image: { data: 'A'.repeat(Math.ceil(IMAGE_MAX / 3) * 4 + 8) } }, 'image'], [null, 'body']]) assert.equal(parseScan(b).field, f, JSON.stringify(b).slice(0, 60));
});

test('an uploaded photo: a JPG / PNG / WebP by its own bytes within SerpApi\'s 500 KB — anything else is no photo', () => {
  const p = imageBytes(PNG); assert.equal(p.type, 'image/png'); assert.ok(p.bytes instanceof Uint8Array && p.bytes.length > 12);
  assert.equal(imageBytes(btoa('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null, 'an SVG is no photo');
  assert.equal(imageBytes(btoa('GIF89a' + 'x'.repeat(40))), null); assert.equal(imageBytes('%%%'), null); assert.equal(imageBytes(''), null);
  const big = new Uint8Array(IMAGE_MAX + 1); big.set([0xff, 0xd8, 0xff, 0xe0]); let s = ''; for (let i = 0; i < big.length; i += 0x8000) s += String.fromCharCode.apply(null, big.subarray(i, i + 0x8000));
  assert.equal(imageBytes(btoa(s)), null, 'over the size');
});

test('a product\'s photo as Lens is given it: one of the site\'s own uploads only', () => {
  assert.equal(photoOf('https://ibtekr.club/wp-content/uploads/2026/11/Macrame-IBT-MAC-0999-01.webp?x=1', OWN), 'https://ibtekr.club/wp-content/uploads/2026/11/Macrame-IBT-MAC-0999-01.webp');
  for (const u of ['http://ibtekr.club/wp-content/uploads/a.webp', 'https://evil.example/wp-content/uploads/a.webp', 'https://ibtekr.club/wp-admin/a.webp', 'https://ibtekr.club/wp-content/uploads/../a.webp',
    'https://user:pw@ibtekr.club/wp-content/uploads/a.webp', 'https://ibtekr.club/wp-content/uploads/a.svg', '', null]) assert.equal(photoOf(u, OWN), null, String(u));
});

test('the search\'s address: Lens\' visual matches in Egypt — by the photo\'s address or an uploaded photo\'s id; the key in the query only', () => {
  const u = new URL(lensUrl({ url: 'https://ibtekr.club/wp-content/uploads/a.webp' }, 'KEY123'));
  assert.equal(u.origin + u.pathname, 'https://serpapi.com/search.json');
  assert.deepEqual(Object.fromEntries(u.searchParams), { engine: 'google_lens', type: 'visual_matches', country: 'eg', hl: 'en', url: 'https://ibtekr.club/wp-content/uploads/a.webp', api_key: 'KEY123' });
  const up = new URL(lensUrl({ imageId: 'xokJFnic22FmYZ6' }, 'K')); assert.equal(up.searchParams.get('image_id'), 'xokJFnic22FmYZ6'); assert.equal(up.searchParams.get('url'), null);
  assert.equal(accountUrl('K'), 'https://serpapi.com/account.json?api_key=K');
  assert.equal(accountLeft(200, { total_searches_left: 212, plan_searches_left: 212 }), 212); assert.equal(accountLeft(200, { total_searches_left: 0 }), 0);
  for (const [st, b] of [[401, { error: 'Invalid API key.' }], [200, null], [200, { total_searches_left: 'x' }], [200, { total_searches_left: -3 }]]) assert.equal(accountLeft(st, b), null);
  assert.equal(imageIdOf(200, { message: 'Image uploaded successfully.', image_id: 'xokJFnic22FmYZ6SbJZmYmCaamhs' }), 'xokJFnic22FmYZ6SbJZmYmCaamhs');
  for (const [st, b] of [[200, { error: 'Invalid image format.' }], [400, { image_id: 'xokJFnic22FmYZ6' }], [200, { image_id: 'a b&c=1' }], [200, { image_id: 'short' }]]) assert.equal(imageIdOf(st, b), null);
});

test('a price: the currency as Google writes it (the pound before the sterling) and the amount as a number', () => {
  for (const [p, c] of [[{ value: 'EGP 1,250.00', currency: 'EGP' }, 'EGP'], [{ value: 'E£1,250', currency: 'E£' }, 'EGP'], [{ value: '1,250 ج.م', currency: 'ج.م' }, 'EGP'], [{ value: '500 جنيه', currency: '' }, 'EGP'],
    [{ value: 'LE 500', currency: 'LE' }, 'EGP'], [{ value: '500 L.E', currency: '' }, 'EGP'], [{ value: '$34*', currency: '$' }, 'USD'], [{ value: 'US$34', currency: 'US$' }, 'USD'], [{ value: 'CA$40', currency: 'CA$' }, 'CAD'],
    [{ value: '£20', currency: '£' }, 'GBP'], [{ value: '€19.99', currency: '€' }, 'EUR'], [{ value: 'SAR 120', currency: 'SAR' }, 'SAR'], [{ value: '120 ر.س', currency: 'ر.س' }, 'SAR'], [{ value: 'AED 99', currency: 'AED' }, 'AED'],
    [{ value: '₹361*', currency: '₹' }, 'INR'], [{ value: '100 zł', currency: 'zł' }, 'zł'], [{ value: '100', currency: '' }, '?'], [null, '?']]) assert.equal(currencyOf(p), c, JSON.stringify(p));
  assert.equal(currencyOf({ value: 'ELEGANT 5', currency: '' }), '?', '«LE» inside a word is no currency');
  for (const [p, n] of [[{ value: 'EGP 1,250.00', extracted_value: 1250 }, 1250], [{ value: '$34*', extracted_value: 34.0 }, 34], [{ value: 'EGP 1,250.50' }, 1250.5], [{ value: '١٬٢٥٠ ج.م' }, 1250], [{ value: '99.999', extracted_value: 99.999 }, 100],
    [{ value: 'free', extracted_value: 0 }, null], [{ value: '1.250,00' }, null], [{ value: 'x', extracted_value: -5 }, null], [{ value: 'x', extracted_value: 1e12 }, null], [{}, null], [null, null]]) assert.equal(amountOf(p), n, JSON.stringify(p));
});

test('the matches as competitors\' prices: a price is needed, ours is left out, the most alike kept, the pound first and the cheapest first', () => {
  const body = { visual_matches: [match(), match({ link: 'https://ibtekr.club/product/macrame', source: 'Ibtekr' }), match({ link: 'https://www.ibtekr.club/en/product/x' }),
    match({ link: 'https://etsy.example.com/listing/1', source: 'Etsy', price: { value: '$34*', extracted_value: 34, currency: '$' }, in_stock: undefined, thumbnail: 'https://evil.example/t.jpg' }),
    match({ link: 'https://b.example.com/p2', source: 'محل <b>بوهو</b>', title: 'معلقة  مكرمية', price: { value: 'EGP 900', extracted_value: 900, currency: 'EGP' }, in_stock: false }),
    match({ link: 'https://c.example.com/p3', price: undefined }), match({ link: 'http://d.example.com/p4' }), match({ link: 'javascript:alert(1)' }), match(), 'x', null] };
  const { matches, seen } = matchesOf(body, OWN);
  assert.deepEqual(matches.map((m) => [m.source, m.price, m.currency, m.stock]), [['محل b بوهو /b', 900, 'EGP', false], ['Shop Example', 1250, 'EGP', true], ['Etsy', 34, 'USD', null]]);
  assert.deepEqual(seen, { all: 11, own: 2, unpriced: 1 });
  assert.equal(matches[1].thumb, TB); assert.equal(matches[2].thumb, null, 'a thumbnail off Google\'s own host is not taken');
  assert.equal(matches[0].title, 'معلقة مكرمية'); assert.ok(!/[<>]/.test(JSON.stringify(matches)));
  assert.deepEqual(matchesOf(null, OWN), { matches: [], seen: { all: 0, own: 0, unpriced: 0 } });
  // the most alike MATCH_MAX are the ones kept (Lens' own order), whatever their price
  const many = { visual_matches: Array.from({ length: MATCH_MAX + 5 }, (_, i) => match({ link: 'https://s' + i + '.example.com/p', price: { value: 'EGP ' + (5000 - i), extracted_value: 5000 - i, currency: 'EGP' } })) };
  const kept = matchesOf(many, OWN).matches; assert.equal(kept.length, MATCH_MAX); assert.equal(Math.min(...kept.map((m) => m.price)), 5000 - (MATCH_MAX - 1)); assert.equal(kept[0].price, 5000 - (MATCH_MAX - 1));
  assert.ok(isOwn('shop.ibtekr.club', OWN)); assert.ok(isOwn('WWW.IBTEKR.CLUB', OWN)); assert.ok(!isOwn('notibtekr.club', OWN)); assert.ok(!isOwn('ibtekr.club.evil.example', OWN)); assert.ok(!isOwn('', OWN));
});

test('the lowest / highest / average are over the Egyptian pound alone; our price beside the average', () => {
  const M = [{ price: 900, currency: 'EGP' }, { price: 1250, currency: 'EGP' }, { price: 2000, currency: 'EGP' }, { price: 34, currency: 'USD' }];
  assert.deepEqual(statsOf(M), { n: 3, min: 900, max: 2000, avg: 1383 });
  assert.equal(statsOf([{ price: 34, currency: 'USD' }]), null); assert.equal(statsOf([]), null); assert.equal(statsOf(null), null);
  assert.equal(gapOf(1500, statsOf(M)), 8); assert.equal(gapOf(1100, statsOf(M)), -20); assert.equal(gapOf(1383, statsOf(M)), 0);
  assert.equal(gapOf(null, statsOf(M)), null); assert.equal(gapOf(1500, null), null);
});

test('a stored row is never trusted whole: its matches are checked again as they are answered', () => {
  const got = storedMatches([{ source: 'A', title: 'T', link: 'https://a.example.com/p', price: 100, currency: 'EGP', stock: true, thumb: TB }, { source: 'B', title: 'x', link: 'javascript:alert(1)', price: 5, currency: 'EGP' },
    { source: '<i>C</i>', title: 'y', link: 'https://c.example.com/p', price: '250', currency: 'USD', thumb: 'https://evil.example/t.jpg' }, { link: 'https://d.example.com', price: 0 }, 'x']);
  assert.deepEqual(got, [{ source: 'A', title: 'T', link: 'https://a.example.com/p', price: 100, currency: 'EGP', stock: true, thumb: TB }, { source: 'i C /i', title: 'y', link: 'https://c.example.com/p', price: 250, currency: 'USD', stock: null, thumb: null }]);
  assert.deepEqual(storedMatches(null), []);
});

test('the answer\'s text: a line a product (ours, the pound\'s lowest / highest / average, our place beside it), what was not read says why, the plan\'s rest', () => {
  const M = matchesOf({ visual_matches: [match(), match({ link: 'https://b.example.com/p2', price: { value: 'EGP 900', extracted_value: 900, currency: 'EGP' } }), match({ link: 'https://e.example.com/1', price: { value: '$34', extracted_value: 34, currency: '$' } })] }, OWN);
  const ok = { name: 'Macrame Wall Hanging', sku: 'IBT-MAC-0999', price: 1500, state: 'ok', matches: M.matches, stats: statsOf(M.matches), seen: M.seen };
  assert.equal(itemLine(ok), '• Macrame Wall Hanging (IBT-MAC-0999) — سعرنا 1,500 ج.م: 2 منافس بالجنيه — أقل 900 · أعلى 1,250 · متوسط 1,075 (سعرنا أعلى من المتوسط بـ 40%) · 1 بعملة تانية');
  assert.match(itemLine({ name: 'A', sku: '', price: null, state: 'cached', matches: [], stats: null, seen: { all: 9, own: 1, unpriced: 8 } }), /^• A: مالقيتش منافسين بسعر \(8 نتيجة شبهه من غير سعر\)$/);
  assert.match(itemLine({ name: 'B', sku: 'S', price: 10, state: 'waiting' }), /حد النهارده خلص/); assert.match(itemLine({ name: 'C', sku: '', price: 0, state: 'no_image' }), /مالوش صورة/);
  assert.match(itemLine({ ...ok, price: 1075 }), /سعرنا زي المتوسط/); assert.match(itemLine({ ...ok, price: 860 }), /سعرنا أقل من المتوسط بـ 20%/);
  assert.match(itemLine({ ...ok, matches: [M.matches[2]], stats: null }), /مفيش سعر بالجنيه · 1 بعملة تانية/);
  const t = answerText([ok, { name: 'B', sku: 'S', price: 10, state: 'waiting' }], 'ok', 208);
  assert.match(t, /^دوّرت على منتج واحد بجوجل لينس \(مصر\):/); assert.ok(t.includes(LENS_NOTE)); assert.match(t, /باقي 208 بحث في باقة SerpApi الشهر ده\.$/);
  assert.match(answerText([ok, { ...ok, name: 'Z' }], 'ok', null), /^دوّرت على 2 منتجات/); assert.ok(!/باقي/.test(answerText([ok], 'ok', null)));
  assert.match(answerText([], 'not_linked', null), /SerpApi مش مربوط لسه — المفتاح المجاني بيتحط من «الإعدادات › الربط بالمنصات › SerpApi»/);
  assert.equal(answerText([{ name: 'B', sku: '', price: 1, state: 'unauthorized' }], 'unauthorized', null), STATE_WORD.unauthorized + '.');
  // nothing read, each for its own reason: a line a product
  const none = answerText([{ name: 'A', sku: 'S1', price: 5, state: 'no_image' }, { name: '#9', sku: '', price: null, state: 'missing' }], 'no_image', null);
  assert.match(none, /^مادوّرتش على حاجة:\n• A \(S1\) — سعرنا 5 ج\.م: المنتج ده مالوش صورة على الموقع\n• #9: المنتج ده مش ظاهر عندي$/);
  assert.equal(answerText([{ name: 'A', sku: '', price: 5, state: 'waiting' }, { name: 'B', sku: '', price: 5, state: 'waiting' }], 'waiting', null), STATE_WORD.waiting + '.');
  assert.equal(answerText([], 'nonsense', null), STATE_WORD.failed + '.');
  assert.ok(answerText(Array.from({ length: 10 }, () => ({ ...ok, name: 'ن'.repeat(120) })), 'ok', 5).length <= 3900);
});

test('SerpApi\'s own word and the caps', () => {
  assert.equal(serpState(200, { visual_matches: [] }), null); assert.equal(serpState(200, { error: "Google Lens hasn't returned any results for this query." }), 'empty');
  assert.equal(serpState(401, { error: 'Invalid API key.' }), 'unauthorized'); assert.equal(serpState(429, { error: 'Your account has run out of searches.' }), 'quota');
  assert.ok(SCAN_MAX <= SCAN_DAY_MAX, 'one request never asks for more than a day allows'); assert.ok(SCAN_CACHE_DAYS >= 1); assert.ok(MATCH_MAX <= 20, 'the table\'s own check');
});
