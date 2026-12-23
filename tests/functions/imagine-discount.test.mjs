// decision 16 (صفوت): the whole-look discount's four tiers — the page's copy (app/js/pages/imagine/discount.js) = the server's
// (_shared/imagine.js) letter for letter, and the tier rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as srv from '../../supabase/functions/_shared/imagine.js';
const box = { window: {} }; vm.runInNewContext(readFileSync(new URL('../../app/js/pages/imagine/discount.js', import.meta.url), 'utf8'), box);
const page = box.window.IBImagineDiscount;

const look = (...q) => ({ items: q.map((n, i) => ({ id: i + 1, qty: n })) });
const CASES = [
  [look(1), undefined], [look(1, 1), undefined], [look(2, 2, 1), undefined], [look(1, 1, 1, 1, 1, 1, 1, 1, 1), undefined], [look(9, 9), undefined],
  [look(1, 1), [{ to: 10, pieces: 3, pct: 4 }, { to: 25, pieces: 5, pct: 8 }, { to: 40, pieces: 7, pct: 11 }, { to: null, pieces: 9, pct: 15 }]],
  [look(1, 1, 1), 'bad'], [look(2, 2), [{ to: 30, pieces: 2, pct: 5 }, { to: 20, pieces: 6, pct: 7 }, { to: 40, pieces: 9, pct: 10 }, { to: null, pieces: 12, pct: 12 }]],
];
test('the page and the server agree on every tier', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(page.TIERS0)), srv.TIERS0);
  for (const [L, tiers] of CASES) {
    const t = tiers === undefined ? srv.TIERS0 : tiers;
    assert.deepEqual([page.tierOf(L, t), page.lookPct(L, 6, t), page.piecesOf(L)], [srv.tierOf(L, t), srv.lookPct(L, 6, t), srv.piecesOf(L)]);
    for (const a of [0, 5, 12, 12.1, 25, 30, 31, 300]) assert.deepEqual([page.areaTier(a, t), page.roomPct(a, L, 6, t)], [srv.areaTier(a, t), srv.roomPct(a, L, 6, t)]);
  }
});
test('the tiers: by the pieces (quantities counted), a single piece never discounted, bad tiers = the one old discount', () => {
  assert.equal(srv.lookPct(look(1), 5, srv.TIERS0), 0);
  assert.equal(srv.lookPct(look(1, 1), 5, srv.TIERS0), 5);
  assert.equal(srv.lookPct(look(3, 3), 5, srv.TIERS0), 7);
  assert.equal(srv.lookPct(look(5, 4), 5, srv.TIERS0), 10);
  assert.equal(srv.lookPct(look(9, 3), 5, srv.TIERS0), 12);
  assert.equal(srv.lookPct(look(1, 1), 6, 'bad'), 6);
  assert.equal(srv.lookPct(look(1), 6, 'bad'), 0);
  assert.equal(srv.tiersOf([{ to: 12, pieces: 2, pct: 5 }, { to: 20, pieces: 2, pct: 7 }, { to: 30, pieces: 9, pct: 10 }, { to: null, pieces: 12, pct: 12 }]), null, 'pieces must grow');
  assert.equal(srv.tiersOf([{ to: 12, pieces: 2, pct: 5 }, { to: 20, pieces: 6, pct: 7 }, { to: 30, pieces: 9, pct: 10 }, { to: 40, pieces: 12, pct: 12 }]), null, 'the last is «وأكبر»');
  assert.equal(srv.tiersOf([{ to: 12, pieces: 2, pct: 51 }, { to: 20, pieces: 6, pct: 7 }, { to: 30, pieces: 9, pct: 10 }, { to: null, pieces: 12, pct: 12 }]), null);
  // the coupon plan follows the look's tier; a tier at 0 % = no coupon
  const prices = new Map([[1, 100], [2, 200], [3, 300]]);
  const id = '0e0a0000-0000-4000-8000-000000000001';
  assert.equal(srv.couponPlan([{ id, items: [{ id: 1, qty: 3 }, { id: 2, qty: 3 }] }], prices, 5, srv.TIERS0)[0].amount, '7');
  const zero = srv.TIERS0.map((t, i) => (i === 0 ? { ...t, pct: 0 } : t));
  assert.deepEqual(srv.couponPlan([{ id, items: [{ id: 1 }, { id: 2 }] }], prices, 5, zero), []);
});

test('«صمّم أوضتك»: the room takes the lower of its area\'s tier and its pieces\' tier', () => {
  const T = srv.TIERS0;
  assert.equal(srv.roomPct(10, look(1, 1, 1), 5, T), 5); // 10 m², 3 pieces
  assert.equal(srv.roomPct(45, look(1, 1), 5, T), 5); // a big area with 2 pieces = the 2 pieces' tier
  assert.equal(srv.roomPct(18, look(1, 1, 1, 1, 1, 1, 1, 1, 1), 5, T), 7); // 9 pieces in 18 m² = the area's tier
  assert.equal(srv.roomPct(28, look(1, 1, 1, 1, 1, 1, 1, 1, 1, 1), 5, T), 10);
  assert.equal(srv.roomPct(80, look(9, 9), 5, T), 5); // two products × 9 copies = 2 distinct pieces (security review)
  assert.equal(srv.roomPct(80, look(...Array(12).fill(1)), 5, T), 12);
  assert.equal(srv.roomPct(20, look(1), 5, T), 0); // a single piece: the site's price
  assert.equal(srv.roomPct(0, look(3, 3), 5, T), 0); // no area = no tier
});
