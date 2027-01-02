// ST34 (0442, docs/superpowers/plans/2027-01-02-own-store.md): «ابتكر» itself is a row of the register, never a maker — it is on the
// list with its mark (our own products need an owner), and no counter and no money of the makers' counts it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const mod = { exports: {} };
new Function('module', 'exports', 'window', 'document', read('app/js/blocks/06-vendors-domain.js'))(mod, mod.exports, {}, {});
const D = mod.exports;

const own = { id: 1, name: 'Ibtekr', status: 'active', own: true, aliases: ['ابتكر'] };
const a = { id: 2, name: 'بيان', status: 'active', own: false, aliases: [] };
const b = { id: 3, name: 'زنة', status: 'inactive', own: false, aliases: [] };
const stats = { 1: { open: 9, late: 9, balance: 999, orders: [] }, 2: { open: 1, late: 0, balance: 100, orders: [] }, 3: { open: 0, late: 0, balance: 0, orders: [] } };

test('the counters are the makers\' alone: not the total, not the active, not the late, not the money', () => {
  const s = D.summary([own, a, b], stats);
  assert.deepEqual([s.total, s.active, s.withDelay, s.due], [2, 1, 0, 100]);
  const d = D.summaryDetails([own, a, b], stats);
  assert.deepEqual([d.active, d.delay, d.due].map((l) => l.map((v) => v.id)), [[2], [], [2]]);
});

test('the list still shows it, and a search finds it', () => {
  assert.ok(D.filterVendors([own, a, b], stats, {}, '2027-01-02').some((v) => v.own));
  assert.deepEqual(D.filterVendors([own, a, b], stats, { q: 'ابتكر' }, '2027-01-02').map((v) => v.id), [1]);
});

test('0442: the number the bundle rules compare is the site\'s (a Dokan number), and no row is invented', () => {
  const sql = read('supabase/migrations/0442_own_vendor.sql').replace(/--.*$/gm, '');
  assert.match(sql, /jsonb_build_object\('ownVendor', o\.woo_vendor_id\)/);
  assert.doesNotMatch(sql, /insert into public\.vendors/);
});
