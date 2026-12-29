// «الطقم» (B2, 28 Dec — docs/superpowers/plans/2026-12-28-bundles.md): the fourth card of «دفعة منتجات جديدة» and its five screens.
// The flow is a page (products-flow.js) and the DOM is not built here, so this test holds what can be held without a browser: the case
// and its steps exist, the screens carry the bundle's own attributes, the site's publish button is locked (the brief: nothing is
// published before the bundle is tried on the site), the batch is saved with type «Bundle», and the money the «ملخص الطقم» shows is
// IBBundleRules' own (the brief's example: 21,550 · 12% → 18,970 · 1,440).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const SRC = readFileSync(new URL('../../app/js/pages/products-flow.js', import.meta.url), 'utf8');
const G = {}; G.globalThis = G;
runInNewContext(readFileSync(new URL('../../app/js/pages/bundle-rules.js', import.meta.url), 'utf8'), G);
const R = G.IBBundleRules;

test('the popup takes a fourth case «طقم (عرض مجمّع)», and it has five steps of its own', () => {
  assert.match(SRC, /const CASES = \{[^}]*bundle: 'طقم \(عرض مجمّع\)'/);
  const m = /bundle: \['([^']+)', '([^']+)', '([^']+)', '([^']+)', '([^']+)'\]/.exec(SRC);
  assert.ok(m, 'STEPS.bundle is there');
  assert.deepEqual(m.slice(1, 6), ['القطع', 'البيانات', 'السعر', 'الصور', 'الحفظ']);
  assert.match(SRC, /const stepsOf = \(kase\) => \{ const L = STEPS\[kase\] \|\| STEPS\.data;/, 'each case reads its own list of steps');
  assert.match(SRC, /const steps = \(\) => stepsOf\(st\(\) && st\(\)\.case\);/, 'the stepper reads the bundle\'s own list');
  assert.match(SRC, /if \(s\.case === 'bundle'\) return \[/, 'the page draws the bundle\'s screens, not the sheet\'s');
});

test('the batch is saved with type «Bundle» — the studio\'s own type, kept in studio_batches (0352)', () => {
  assert.match(SRC, /const typeNow = \(\) => \(kase === 'bundle' \? 'Bundle' : type\)/);
  assert.match(SRC, /type: typeNow\(\)/);
  assert.match(SRC, /الطقم بيتحفظ نوعه «Bundle»/);
});

test('the screens carry the bundle\'s own hooks: data-bundle-card · rail · facts · pct · save · publish', () => {
  for (const a of ['data-bundle-card', 'data-bundle-rail', 'data-bundle-facts', 'data-bundle-pct', 'data-bundle-save', 'data-bundle-publish', 'data-bundle-wrap']) {
    assert.ok(SRC.includes("'" + a + "'"), a + ' is on the screen');
  }
  // and the pieces are read from the products' records, never a price kept in the batch
  // B5 (29 Dec): bundlePieces takes the bundle it reads — the bundles page reads a saved batch with the same function
  assert.match(SRC, /function bundlePieces\(b\) \{ const B = b && typeof b === 'object' \? b : bndl\(\);/);
  assert.match(SRC, /R\.pieceOf\(read, qty, cp\)/);
});

test('«انشر على الموقع» is locked with its reason — nothing is published from the bundle screen', () => {
  const i = SRC.indexOf('data-bundle-publish');
  assert.ok(i > 0);
  const around = SRC.slice(Math.max(0, i - 400), i + 200);
  assert.match(around, /disabled: true/);
  assert.match(around, /مستني تجربة الطقم على الموقع/);
});

test('the summary draws IBBundleRules\' numbers: the pieces, then the total, with the makers\' price untouched', () => {
  const pieces = [
    { productId: 1, makerId: 11, name: 'كرسي', sale: 14500, listPrice: 20000, qty: 1, rate: 18, fee: 0, stock: 4 },
    { productId: 2, makerId: 22, name: 'ترابيزة', sale: 6500, listPrice: 9000, qty: 1, rate: 20, fee: 0, stock: 3 },
    { productId: 3, makerId: 33, name: 'فازة', sale: 550, listPrice: 1200, qty: 1, rate: 20, fee: 0, stock: 9 },
  ];
  const p = R.priceOf(pieces, 12);
  assert.deepEqual([p.total, p.makers, p.ibtekr, p.discount, p.price, p.ibtekrAfter], [21550, 17530, 4020, 2580, 18970, 1440]);
  assert.equal(R.subCount(pieces, 999), 3, 'three makers = three sub-orders');
  assert.equal(R.stockOf(pieces), 3, 'the least of the pieces');
  // a piece whose rate is not visible leaves every number null — the screen writes «مش ظاهر», never a made-up share
  const blind = R.priceOf(pieces.map((x, i) => (i === 0 ? { ...x, rate: null } : x)), 12);
  assert.equal(blind.unknown, true); assert.equal(blind.price, null);
});
