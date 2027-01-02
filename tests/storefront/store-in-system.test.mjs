// SF-035 · the shop inside the system: what each action does to a store order (35.2), that the sync never writes over
// one (35.3), the system platform (35.4), the permissions and the readers (35.5, 35.6), and the answers escaped (35.7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { actOf, GROUPS } from '../../supabase/functions/_shared/store/acts.js';
import { writeOrders } from '../../supabase/functions/_shared/woo-write.js';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');

test('35.2 · no action of `ours` or `closed` can reach WooCommerce for a store order', () => {
  for (const action of [...GROUPS.ours, ...GROUPS.closed]) {
    const answer = actOf(action, { origin: 'store' });
    assert.equal(answer.group === 'same', false, action + ' must not run the WooCommerce half');
    if (GROUPS.closed.includes(action)) {
      assert.deepEqual(answer.skipped, { result: 'skipped', reason: 'store_order' }, action);
    } else {
      assert.equal(answer.skipped, undefined, action + ' does its own work in the database');
    }
  }
});

test('35.3 · the sync leaves an order of the new shop alone and says so in the log', async () => {
  const logged = [];
  const rows = [{ id: 900, status: 'جاري التنفيذ', woo_status: 'processing', woo_updated_at: null, origin: 'store' }];
  const ctx = {
    now: () => '2026-12-31T00:00:00Z',
    statusMap: [],
    vendors: new Map(),
    legacy: false,
    woo: { scrub: (x) => x },
    db: {
      from: () => ({
        select: () => ({ in: async () => ({ data: rows, error: null }) }),
        insert: async () => ({ data: null, error: null }),
      }),
    },
  };
  const answer = await writeOrders(ctx, [{
    id: 900,
    number: '900',
    status: 'processing',
    date_modified_gmt: '2026-12-31T00:00:00',
  }]);
  assert.equal(answer.written, 0, 'nothing of a store order is written by the sync');
  const log = read('supabase/functions/_shared/woo-write.js');
  assert.match(log, /reason: 'store_order'/, 'the row is written down as skipped, not dropped silently');
});

test('35.4 · on the system platform Bosta runs and the WooCommerce-only jobs say why they stop', () => {
  assert.deepEqual(actOf('bosta_send', { platform: 'system' }), { group: 'same' });
  assert.deepEqual(actOf('bosta_track', { platform: 'system' }), { group: 'same' });
  assert.deepEqual(actOf('bosta_pickup', { platform: 'system' }), { group: 'same' });
  for (const action of GROUPS.later) {
    assert.deepEqual(actOf(action, { platform: 'system' }).skipped, { result: 'skipped', reason: 'later' }, action);
  }
  for (const action of GROUPS.gone) {
    assert.deepEqual(actOf(action, { platform: 'system' }).skipped, { result: 'skipped', reason: 'system' }, action);
  }
});

test('35.5 · the order actions keep asking for the same permission', () => {
  const source = read('supabase/functions/woo-sync/index.ts');
  const line = source.split('\n').find((one) => one.includes("action === 'line_qty'") && one.includes('perm(')) || '';
  assert.match(line, /perm\('orders\.status'\)/, 'a quantity needs orders.status, as it always did');
  assert.match(line, /orders\.view/, 'and the right to see orders');
});

test('35.6 · the readers of a sub-order number take the shop number when there is no WooCommerce one', () => {
  const orders = read('app/js/adapter/orders.js');
  const inventory = read('app/js/adapter/inventory.js');
  const portal = read('supabase/functions/portal/index.ts');
  for (const [name, source] of [['orders', orders], ['inventory', inventory], ['portal', portal]]) {
    assert.match(source, /shop_no/, name + ' asks for shop_no');
    assert.match(source, /woo_order_id\s*\?\?\s*\w+\.shop_no/, name + ' falls back to it');
  }
});

test('35.7 · an answer is written as words, never as markup', () => {
  const block = read('app/js/blocks/29-orders-app.js');
  assert.ok(block.includes('el-ans'), 'the answers line is in the orders block');
  assert.ok(
    block.includes("esc(String((a&&(a.label||a.field))||'')+': '"),
    'the label and the value of an answer go through esc()',
  );
  assert.equal(
    block.includes("return String((a&&(a.label||a.field))||'')+': '"),
    false,
    'no part of an answer is written without esc()',
  );
});
