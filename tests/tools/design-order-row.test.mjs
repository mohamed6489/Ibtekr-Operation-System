// P7: the «التصميم» row in the order's popup (block 29) — what it says, and that an order with no designs keeps its popup as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const win = {};
vm.runInNewContext(readFileSync(new URL('../../app/js/pages/design-order-row.js', import.meta.url), 'utf8'), { window: win });
const R = win.IBDesignOrderRow;
const j = (v) => JSON.parse(JSON.stringify(v));
const NOW = '2026-12-28T12:00:00.000Z';
const at = (h) => new Date(Date.parse(NOW) - h * 3600_000).toISOString();

test('the row says the design’s number and the list it is in, in the order’s own words', () => {
  const rows = j(R.list([
    { id: 'a', no: 1052, status: 'pending_review', status_at: at(2) },
    { id: 'b', no: 1050, status: 'approved', status_at: at(30) },
    { id: 'c', no: 1051, status: 'printed', status_at: at(1) },
  ], NOW));
  assert.deepEqual(rows.map((r) => [r.no, r.word, r.tone]), [['D-1050', 'جاهز للطباعة', 'ok'], ['D-1051', 'اتطبع', 'ok'], ['D-1052', 'مستني المراجعة', 'warn']]);
  // and the numbers are in order, whatever order the rows arrive in
  assert.deepEqual(rows.map((r) => r.no), ['D-1050', 'D-1051', 'D-1052']);
});

test('«متأخر» belongs to the two lists that wait on somebody, and to them only', () => {
  const [review, approved] = j(R.list([
    { id: 'a', no: 1, status: 'pending_review', status_at: at(30) },
    { id: 'b', no: 2, status: 'approved', status_at: at(30) },
  ], NOW));
  assert.equal(review.late, true);
  assert.equal(approved.late, false, 'an approved design waiting for the maker is not late in the review’s sense');
  assert.equal(review.waited, 30 * 60);
});

test('an order with no designs draws nothing at all', () => {
  assert.equal(R.html([], { now: NOW }), '');
  assert.equal(R.html(null, { now: NOW }), '');
});

test('the row is chips and a way to each design, and a link that is not a design id never gets into the page', () => {
  const html = R.html([{ id: 'a', no: 1052, status: 'pending_review', status_at: at(30) }], { now: NOW });
  assert.match(html, /data-dsn-row/);
  assert.match(html, /D-1052 · مستني المراجعة/);
  assert.match(html, /class="dsn-late"/, 'late is a word in the chip, not only a colour');
  assert.match(html, /data-dreview="a"/);
  // the id is escaped into the attribute, so nothing can break out of it
  const bad = R.html([{ id: '"><script>x</script>', no: 1, status: 'draft' }], { now: NOW });
  assert.doesNotMatch(bad, /<script>/);
});
