import { test } from 'node:test'; import assert from 'node:assert/strict';
import { siteStockOf, stockPayload, stockPushPlan, STOCK_WAIT_MS } from '../../supabase/functions/_shared/product-stock.js';
// Product stock stage 2 (Safwat 19 Dec): woo-sync writes the figure product_stock_due() decided; this is what it reads and when it waits.

const NOW = Date.parse('2026-12-19T12:00:00Z');
const ago = (min) => new Date(NOW - min * 60000).toISOString();

test('the site\'s stock fields, as the switch puts them back', () => {
  assert.deepEqual(siteStockOf({ manage_stock: false, stock_quantity: null, stock_status: 'onbackorder', backorders: 'no', price: '10' }), { manage_stock: false, stock_status: 'onbackorder', backorders: 'no' });
  assert.deepEqual(siteStockOf({ manage_stock: true, stock_quantity: '4', stock_status: 'instock', backorders: 'yes' }), { manage_stock: true, stock_quantity: 4, stock_status: 'instock', backorders: 'yes' });
  assert.deepEqual(siteStockOf({ manage_stock: 'parent', stock_status: '<x>' }), { manage_stock: false });
});

test('the payload: the known keys only, no number when the site does not count', () => {
  assert.deepEqual(stockPayload({ manage_stock: true, stock_quantity: 5, backorders: 'yes', price: 1 }), { manage_stock: true, stock_quantity: 5, backorders: 'yes' });
  assert.deepEqual(stockPayload({ manage_stock: false, stock_quantity: 3, stock_status: 'onbackorder' }), { manage_stock: false, stock_status: 'onbackorder' });
});

test('the first write saves what the site had; later writes do not', () => {
  const site = { manage_stock: false, stock_status: 'onbackorder' };
  const first = stockPushPlan({ site_sync: true, desired: { manage_stock: true, stock_quantity: 5, backorders: 'yes' } }, site, NOW);
  assert.deepEqual(first, { wait: false, before: { manage_stock: false, stock_status: 'onbackorder' }, payload: { manage_stock: true, stock_quantity: 5, backorders: 'yes' } });
  const next = stockPushPlan({ site_sync: true, pushed: { manage_stock: true, stock_quantity: 5 }, pushed_at: ago(60), site_before: first.before, desired: { manage_stock: true, stock_quantity: 4, backorders: 'yes' } }, { manage_stock: true, stock_quantity: 5 }, NOW);
  assert.equal(next.before, null); assert.equal(next.wait, false);
});

test('a sale the site counted that the system has not taken yet: wait (30 minutes at most)', () => {
  const row = (recent, min) => ({ site_sync: true, pushed: { manage_stock: true, stock_quantity: 5 }, pushed_at: ago(min), recent, desired: { manage_stock: true, stock_quantity: 5, backorders: 'yes' } });
  const site = { manage_stock: true, stock_quantity: 3 }; // the site sold 2
  assert.equal(stockPushPlan(row(0, 5), site, NOW).wait, true); // none read yet
  assert.equal(stockPushPlan(row(1, 5), site, NOW).wait, true); // one read, one not
  assert.equal(stockPushPlan(row(2, 5), site, NOW).wait, false); // both read
  assert.equal(stockPushPlan(row(0, STOCK_WAIT_MS / 60000 + 1), site, NOW).wait, false); // waited long enough
  // switched off: the put-back never waits
  assert.equal(stockPushPlan({ ...row(0, 5), site_sync: false }, site, NOW).wait, false);
});
