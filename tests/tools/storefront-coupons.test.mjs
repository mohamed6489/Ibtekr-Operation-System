// The golden discounts (package SF-015): the file is whole, it is what the tool writes, and what it says of a cart adds
// up. The rule that has to give these numbers is storefront/lib/money-rules.js, and it is held against the same file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { cases, COUPONS, fixture, GROUPS, PRODUCTS } from '../../tools/storefront/coupons/build.mjs';

const text = readFileSync(new URL('../fixtures/coupons-2026-12.json', import.meta.url), 'utf8');
const FILE = JSON.parse(text);
const sum = (numbers) => numbers.reduce((total, one) => total + one, 0);

test('every question was asked and answered, and the tool writes this very file', () => {
  assert.equal(FILE.cases.length, 403);
  assert.deepEqual([FILE.groups, FILE.products, FILE.coupons], JSON.parse(JSON.stringify([GROUPS, PRODUCTS, COUPONS])));
  const answers = FILE.cases.map(({ lines, off, refused, total }) => ({ lines, off, refused, total }));
  const asked = FILE.cases.map(({ cart, coupons }) => ({ cart, coupons }));
  assert.deepEqual(asked, cases(), 'build.mjs changed: ask WooCommerce again');
  assert.equal(fixture({ woocommerce: '11.3.2', answers }), text);
});

test('the lines of every cart add up to its total, and no line is below zero', () => {
  for (const { cart, coupons, lines, off, total } of FILE.cases) {
    const said = JSON.stringify({ cart, coupons });
    assert.deepEqual(lines.map(([full]) => full), cart.map(([key, qty]) => PRODUCTS[key].price * qty), said);
    assert.equal(sum(lines.map(([, left]) => left)), total, said);
    assert.equal(sum(lines.map(([full]) => full)) - sum(Object.values(off)), total, said);
    assert.ok(lines.every(([full, left]) => left >= 0 && left <= full && Number.isInteger(left)), said);
  }
});

test('a coupon is taken or refused with a word, and every word is there', () => {
  const words = new Set();
  for (const { coupons, off, refused } of FILE.cases) {
    for (const code of coupons) {
      if (code in refused) words.add(refused[code]);
      else assert.ok(code in off || coupons.length > 1, code);
    }
  }
  assert.deepEqual([...words].sort(), ['beside', 'least', 'most', 'not_these', 'old', 'used']);
});
