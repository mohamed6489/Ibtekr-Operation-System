// The makers' execution limits (Safwat 13 Dec — 0246, docs/superpowers/plans/2026-12-13-maker-exec.md): the rules, where a maker stands,
// and one tick's step — near → paused (once) → back → resumed; and the page's defaults are the server's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXEC_DEF, execRules, limitsOf, standing, execStep, draftable, restorable } from '../../supabase/functions/_shared/maker-exec.js';

const T = '2026-12-13T10:00:00Z';

test('the rules: defaults 8 / 8, warn 2, back 2, off; broken numbers fall back', () => {
  assert.deepEqual(execRules(null), { on: false, orders: 8, pieces: 8, warn: 2, back: 2 });
  assert.deepEqual(execRules({ on: true, orders: 5, pieces: '12', warn: 0, back: 3 }), { on: true, orders: 5, pieces: 12, warn: 0, back: 3 });
  assert.deepEqual(execRules({ on: 'yes', orders: 0, pieces: 2000, warn: -1, back: 0 }), { on: false, orders: 8, pieces: 8, warn: 2, back: 2 });
});

test('a maker\'s own limits win, null = the default', () => {
  const R = execRules({ orders: 8, pieces: 10 });
  assert.deepEqual(limitsOf(R, { exec_orders_max: 3, exec_pieces_max: null }), { o: 3, p: 10 });
  assert.deepEqual(limitsOf(R, null), { o: 8, p: 10 });
});

test('standing: whichever limit comes first; near within warn; under = both by back', () => {
  const R = execRules({ orders: 8, pieces: 8, warn: 2, back: 2 }); const L = { o: 8, p: 8 };
  assert.equal(standing(R, L, { orders: 8, pieces: 1 }).reached, true, 'the orders reach it');
  assert.equal(standing(R, L, { orders: 1, pieces: 9 }).reached, true, 'the pieces reach it');
  assert.equal(standing(R, L, { orders: 6, pieces: 1 }).near, true);
  assert.equal(standing(R, L, { orders: 5, pieces: 5 }).near, false);
  assert.equal(standing(R, L, { orders: 6, pieces: 6 }).under, true);
  assert.equal(standing(R, L, { orders: 6, pieces: 7 }).under, false, 'both under by back');
  assert.equal(standing(execRules({ warn: 0 }), L, { orders: 7, pieces: 7 }).near, false, 'warn 0 = no near');
});

test('a tick: near once, then paused once (products to draft), back once, nothing twice', () => {
  const R = execRules({ on: true }); const L = { o: 8, p: 8 };
  let row = null;
  let s = execStep(R, L, { orders: 6, pieces: 2 }, row, T);
  assert.equal(s.event, 'near'); row = { ...s.patch };
  s = execStep(R, L, { orders: 7, pieces: 2 }, row, T);
  assert.equal(s.event, null, 'near told once');
  s = execStep(R, L, { orders: 8, pieces: 2 }, row, T);
  assert.equal(s.event, 'paused'); assert.equal(s.pause, true); row = { ...row, ...s.patch };
  s = execStep(R, L, { orders: 9, pieces: 2 }, row, T);
  assert.equal(s.event, null); assert.equal(s.pause, false, 'never paused twice');
  s = execStep(R, L, { orders: 7, pieces: 2 }, row, T);
  assert.equal(s.event, null, 'not under by 2 yet');
  s = execStep(R, L, { orders: 6, pieces: 6 }, row, T);
  assert.equal(s.event, 'back'); row = { ...row, ...s.patch };
  s = execStep(R, L, { orders: 5, pieces: 2 }, row, T);
  assert.equal(s.event, null, 'back told once');
  s = execStep(R, L, { orders: 7, pieces: 2 }, row, T);
  assert.equal(s.patch.back_at, null, 'up again: the back alert can come again later'); assert.equal(s.event, null);
});

test('after «رجّع المنتجات» while still at the limit: no new pause until he is under it first', () => {
  const R = execRules({ on: true }); const L = { o: 8, p: 8 };
  let row = { paused_at: null, armed: false, near_at: null, back_at: null };
  let s = execStep(R, L, { orders: 9, pieces: 2 }, row, T);
  assert.equal(s.pause, false); assert.equal(s.event, null);
  s = execStep(R, L, { orders: 7, pieces: 2 }, row, T);
  assert.equal(s.patch.armed, true); row = { ...row, ...s.patch };
  s = execStep(R, L, { orders: 8, pieces: 2 }, row, T);
  assert.equal(s.event, 'paused');
});

test('draft the published ones; publish back only what is still draft', () => {
  assert.deepEqual(draftable([{ id: 1, status: 'publish' }, { id: 2, status: 'draft' }, { id: 3, status: 'publish' }, { id: 3, status: 'publish' }]), [1, 3]);
  assert.deepEqual(restorable([1, 3, 4], [{ id: 1, status: 'draft' }, { id: 3, status: 'publish' }, { id: 4, status: 'trash' }]), [1]);
});

test('the page\'s defaults are the server\'s', () => {
  const src = readFileSync(new URL('../../app/js/adapter/maker-exec.js', import.meta.url), 'utf8');
  const m = /const EXEC_DEF = Object\.freeze\((\{[^}]*\})\)/.exec(src);
  assert.ok(m, 'EXEC_DEF in the adapter');
  assert.deepEqual(Function('return ' + m[1])(), { ...EXEC_DEF });
});
