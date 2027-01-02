// The golden shipping prices (package storefront-0 — docs/superpowers/plans/2026-12-28-storefront-0.md section 4):
// the file is whole, its counts are pinned, and the rule in words gives WooCommerce's own answer in every one. The
// rule here is the test's own small reading; the new checkout's (package storefront-shipping-rules) is held against
// the same file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARTS, fixtureOf, KINDS, REST, textOf, ZONES } from '../../tools/storefront/shipping/build.mjs';

const text = readFileSync(new URL('../fixtures/shipping-2026-12.json', import.meta.url), 'utf8');
const FILE = JSON.parse(text), REAL = FILE.zones.filter((z) => z.states);

/** The zone's added cost, and on it the box of each kind in the cart: all of them or the highest only. A blank box is skipped, not zero; a
 *  cart whose boxes are all blank has no shipping there. Pieces do not count, makers do not count. */
function priceOf(zone, cart) {
  const boxes = Object.keys(cart).map((k) => (k === 'plain' ? zone.plain : zone.classes[k])).filter((v) => v != null);
  if (zone.cost == null && !boxes.length) return null;
  return (zone.cost ?? 0) + (zone.sum ? boxes.reduce((s, v) => s + v, 0) : Math.max(0, ...boxes));
}

test('the shipping file: counts pinned, every question asked and answered, written by the tool', () => {
  assert.deepEqual([FILE.count, FILE.prices.length, FILE.zones.length, REAL.length, CARTS.length], [
    120,
    120,
    12,
    7,
    10,
  ]);
  assert.deepEqual(FILE.engine, { woocommerce: '11.3.2' });
  assert.deepEqual(
    [FILE.zones, FILE.kinds],
    JSON.parse(JSON.stringify([ZONES, KINDS])),
    'build.mjs changed: ask WooCommerce again',
  );
  assert.deepEqual({ once_per_cart: FILE.once_per_cart, free: FILE.free }, REST);
  assert.equal(textOf(FILE), text);
  assert.throws(() => fixtureOf({ woocommerce: 'x', answers: [] }), /0 answers: cairo/);
});

test('120 / 120: the rule in words and WooCommerce agree', () => {
  let same = 0;
  for (const p of FILE.prices) {
    assert.equal(
      priceOf(FILE.zones.find((z) => z.key === p.zone), p.cart),
      p.price,
      `${p.zone} ${JSON.stringify(p.cart)}`,
    );
    same++;
  }
  assert.equal(same, FILE.count);
});

test('every governorate of Egypt is in one zone, and only one', () => {
  const states = REAL.flatMap((z) => z.states);
  assert.equal(states.length, 27);
  assert.equal(new Set(states).size, 27);
});

test('the 21 prices of the plan: normal, heavy, furniture', () => {
  const at = (zone, kind) =>
    FILE.prices.find((p) => p.zone === zone && JSON.stringify(p.cart) === JSON.stringify({ [kind]: 1 })).price;
  assert.deepEqual(REAL.map((z) => ['plain', ...KINDS].map((k) => at(z.key, k))), [
    [150, 395, 1150],
    [160, 255, 800],
    [166, 260, 800],
    [182, 280, 1000],
    [200, 300, 1000],
    [206, 303, 1000],
    [224, 321, 1000],
  ]);
});
