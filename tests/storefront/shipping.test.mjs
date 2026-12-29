// Shipping (storefront-3 / B2): the site's own 120 numbers, the 27 governorates' zones, and the two rules the shop's
// settings make — a blank is skipped (not zero), and a zone takes the highest of the cart's kinds or adds them all
// up. The cart shows it and the server charges it, so the two copies must be the same bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const G = {};
G.globalThis = G;
runInNewContext(readFileSync(new URL('../../storefront/lib/shipping.js', import.meta.url), 'utf8'), G);
const S = G.IBShipPrice;
const FILE = JSON.parse(readFileSync(new URL('../fixtures/shipping-2026-12.json', import.meta.url), 'utf8'));
const zone = (key) => FILE.zones.find((z) => z.key === key);

test('the page and the server charge with the same file, byte for byte', () => {
  const a = readFileSync(new URL('../../storefront/lib/shipping.js', import.meta.url), 'utf8');
  const b = readFileSync(new URL('../../supabase/functions/_shared/shipping.js', import.meta.url), 'utf8');
  assert.equal(a, b);
});

test('the fixture is whole: 120 prices, 12 zones, and the 27 governorates each in exactly one zone', () => {
  assert.equal(FILE.count, 120);
  assert.equal(FILE.prices.length, 120);
  assert.equal(FILE.zones.length, 12);
  const real = FILE.zones.filter((z) => Array.isArray(z.states) && z.states.length);
  const states = real.flatMap((z) => z.states);
  assert.equal(states.length, 27);
  assert.equal(
    new Set(states).size,
    27,
    'a governorate in two zones would make the price depend on the order of the list',
  );
});

test('every price in the file: the same as the shop charges', () => {
  let n = 0;
  for (const p of FILE.prices) {
    assert.equal(S.shippingOf(zone(p.zone), p.cart), p.price, p.zone + ' ' + JSON.stringify(p.cart));
    n++;
  }
  assert.equal(n, 120);
});

test('the 27 governorates: each one finds its zone by its own code, and an unknown one finds nothing', () => {
  const real = FILE.zones.filter((z) => Array.isArray(z.states) && z.states.length);
  for (const z of real) for (const code of z.states) assert.equal(S.zoneOf(code, FILE.zones).key, z.key, code);
  assert.equal(S.zoneOf('EG-99', FILE.zones), null, 'an unknown governorate is not the first zone');
  assert.equal(S.zoneOf('', FILE.zones), null);
  assert.equal(S.zoneOf(null, FILE.zones), null);
  assert.equal(S.zoneOf('eg-01', FILE.zones).key, 'cairo', 'the code is compared whatever its case');
});

test('a blank is skipped, not zero — and all blanks is «مفيش شحن», not «مجاني»', () => {
  assert.equal(S.shippingOf(zone('made-blank-class-highest'), { heavy: 1 }), null);
  assert.equal(S.shippingOf(zone('made-blank-class-sum'), { plain: 1 }), null);
  assert.equal(S.shippingOf(zone('made-all-blank'), { plain: 1, heavy: 1, furniture: 1 }), null);
  assert.equal(
    S.shippingOf(zone('made-blank-class-sum'), { plain: 1, heavy: 1 }),
    200,
    'the plain is blank, the heavy is not',
  );
});

test('the highest or the sum — the zone says which, and the quantities never change it', () => {
  assert.equal(S.shippingOf(zone('cairo'), { plain: 1, heavy: 1 }), 395, 'highest');
  assert.equal(S.shippingOf(zone('alexandria'), { plain: 1, heavy: 1 }), 415, 'sum');
  assert.equal(S.shippingOf(zone('cairo'), { plain: 9, heavy: 4 }), 395, 'once per cart');
  assert.equal(S.shippingOf(zone('cairo'), {}), null, 'an empty cart has no shipping');
  assert.equal(S.shippingOf(zone('cairo'), { plain: 0 }), null);
});

test('the base («التكلفة») is added to a kind that has a number, and stands alone for a kind that has none', () => {
  assert.equal(S.kindPrice(zone('cairo'), 'plain'), 150);
  assert.equal(S.kindPrice(zone('cairo'), 'heavy'), 395);
  assert.equal(S.kindPrice(zone('cairo'), 'furniture'), 1150);
  assert.equal(S.kindPrice(zone('alexandria'), 'heavy'), 255, 'no base: the number alone');
  assert.equal(S.kindPrice(zone('made-cost-and-highest'), 'plain'), 150, 'the base rides on the plain goods too');
});

test('a quote names the zone or says why it is nothing', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(S.quoteOf('EG-01', { plain: 1 }, FILE.zones))), {
    zone: { key: 'cairo', name: 'القاهرة والجيزة' },
    price: 150,
    reason: 'ok',
  });
  assert.equal(S.quoteOf('EG-99', { plain: 1 }, FILE.zones).reason, 'no_zone');
  const blank = Object.assign({}, zone('made-all-blank'), { states: ['EG-77'] });
  assert.equal(
    S.quoteOf('EG-77', { heavy: 1 }, [blank]).reason,
    'none_written',
    'a zone with nothing written charges nothing — and says so',
  );
});

test("no price is written in the code: the file's numbers come from the zones alone", () => {
  const src = readFileSync(new URL('../../storefront/lib/shipping.js', import.meta.url), 'utf8');
  assert.ok(
    !/\b(150|160|166|182|200|206|224|245|255|260|280|300|303|321)\b/.test(src),
    'a price in the code would drift from the shop',
  );
});

test('a kind the code has never heard of is still a kind: it comes from the zone classes (review v2 · item 2)', () => {
  // a fourth kind numbered 500 in the zone, with no name written in the code: a cart of it alone costs the base + 500,
  // never «no shipping»
  const z = {
    key: 'made-fourth',
    name: 'رابع',
    cost: 100,
    plain: 100,
    classes: { heavy: 200, furniture: 900, '500': 500 },
  };
  assert.equal(S.shippingOf(z, { '500': 1 }), 600);
  assert.equal(S.kindPrice(z, '500'), 600);
  // and with plain goods beside it the highest wins, as the zone says
  assert.equal(S.shippingOf(z, { plain: 1, '500': 1 }), 600);
  // the vm's arrays are another realm's: compare the text
  assert.equal(S.kindsIn(z, { plain: 1, '500': 2 }).join(','), 'plain,500');
});

test('an empty cart has its own reason — «مفيش شحن» is not «السلة فاضية» (review v2 · item 3)', () => {
  const zones = [{ key: 'cairo', name: 'القاهرة', states: ['EG-01'], cost: 0, plain: 150 }];
  assert.equal(S.quoteOf('EG-01', {}, zones).reason, 'empty');
  assert.equal(S.quoteOf('EG-01', { plain: 0 }, zones).reason, 'empty');
  const blank = [{ key: 'made-all-blank', name: 'مفيش', states: ['EG-99'], cost: '', plain: '', classes: {} }];
  assert.equal(S.quoteOf('EG-99', { plain: 1 }, blank).reason, 'none_written');
  assert.equal(S.quoteOf('EG-77', { plain: 1 }, blank).reason, 'no_zone');
});
