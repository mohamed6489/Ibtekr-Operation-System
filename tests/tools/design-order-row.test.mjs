// The design's row in the order's popup (block 29): what it says, when the file is offered, and nothing at all for an ordinary order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const win = {};
vm.runInNewContext(readFileSync(new URL('../../app/js/pages/design-order-row.js', import.meta.url), 'utf8'), { window: win });
const { html } = win.IBDesignOrderRow, d = (x) => ({ id: 'a', no: 1052, name: 'مج', status: 'pending_review', paid: true, files: [], preview: 'a/p.webp', ...x });
test('an order with no design has no row', () => { assert.equal(html([], {}), ''); assert.equal(html(null), ''); });
test('a row for each design, by its number, with where it stands', () => {
  const s = html([d({ no: 1053, status: 'printed' }), d({})], { 'a/p.webp': 'https://x/p.webp' });
  assert.ok(s.indexOf('D-1052') < s.indexOf('D-1053')); assert.match(s, /مستني المراجعة/); assert.match(s, /اتطبع/); assert.match(s, /src="https:\/\/x\/p\.webp"/);
});
test('the file is offered once it is approved and its money is in', () => {
  const f = [{ path: 'a/x.pdf' }], has = (x) => /data-ddes="file"/.test(html([d(x)], {}));
  assert.equal(has({ status: 'approved', files: f }), true); assert.equal(has({ status: 'approved', files: f, paid: false }), false); assert.equal(has({ files: f }), false);
});
test('a name is text, never markup', () => assert.doesNotMatch(html([d({ name: '<img onerror=1>' })], { 'a/p.webp': 'javascript:1' }), /<img/));
