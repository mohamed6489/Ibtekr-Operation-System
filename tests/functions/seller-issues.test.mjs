import test from 'node:test';
import assert from 'node:assert/strict';
import '../../app/js/pages/seller-issues.js';
// «البائع الذكي» task 4: Instinct's catalogue report as data — 17 points in his order, ids that are numbers, and the comparison with the
// store now (the name / size / price he quoted) plus the system's own checks on the published pieces.
const I = globalThis.IBSellerIssues;
test('the 17 points in order, each id a positive whole number, the quoted values of one kind', () => {
  assert.deepEqual(I.SECTIONS.map((s) => s.n), Array.from({ length: 17 }, (_, i) => i + 1));
  for (const s of I.SECTIONS) for (const it of s.items) { assert.ok(it.note); it.ids.forEach((id) => assert.ok(Number.isInteger(id) && id > 0)); if (it.was) assert.equal(Object.keys(it.was).length, 1); }
});
test('stateOf: gone · same · changed — the name without HTML codes or case, the size among the sizes, the price as a number', () => {
  const it = { ids: [1], was: { name: 'Majesty’s Set' } };
  assert.equal(I.stateOf(it, null), 'gone');
  assert.equal(I.stateOf(it, { name: 'majesty&#8217;s  set' }), 'same');
  assert.equal(I.stateOf(it, { name: 'Majesty Set' }), 'changed');
  assert.equal(I.stateOf({ ids: [1], was: { size: '20 cm × 4 panels + 40 cm cm' } }, { size: ['20 cm × 4 panels + 40 cm cm'] }), 'same');
  assert.equal(I.stateOf({ ids: [1], was: { price: 0 } }, { price: 1500 }), 'changed');
  assert.equal(I.stateOf({ ids: [1] }, { name: 'x' }), '');
});
test('liveChecks: priced 0 · an HTML code in the name · no size, colour nor material; empty checks dropped', () => {
  const out = I.liveChecks([{ id: 1, price: 0, rawName: 'A', size: ['1'] }, { id: 2, price: 10, rawName: 'B&#8217;s', colors: ['red'] }, { id: 3, price: 5, rawName: 'C' }]);
  assert.deepEqual(out.map((c) => [c.key, c.ids]), [['price0', [1]], ['html', [2]], ['bare', [3]]]);
  assert.deepEqual(I.liveChecks([{ id: 4, price: 9, rawName: 'D', size: ['1'] }]), []);
});
