// SF-035 · every action of `woo-sync` has a row in the acts table (35.1), and what that row says for an order of
// the new shop and for the `system` platform (35.2, 35.4). The table itself is `_shared/store/acts.js`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { actOf, ACTS, GROUPS } from '../../supabase/functions/_shared/store/acts.js';

/** The actions `woo-sync` itself takes, read from its own list so the two cannot drift. */
const ACTIONS = (() => {
  const source = readFileSync(new URL('../../supabase/functions/woo-sync/index.ts', import.meta.url), 'utf8');
  const block = /const ACTIONS = \[([\s\S]*?)\];/.exec(source)[1];
  return [...block.matchAll(/'([a-z_0-9]+)'/g)].map((one) => one[1]);
})();

// SF-041: actions our own screens call that woo-sync never had. They get a row like everything else, but they are
// not in woo-sync's list — so the check below names them instead of letting them hide in the difference.
const OURS_ONLY = ['bundle_publish', 'picture_from'];

test('35.1 · every action of woo-sync has a row, and no row is for an action that does not exist', () => {
  const missing = ACTIONS.filter((one) => !ACTS.has(one));
  assert.deepEqual(missing, [], 'an action with no row would answer 409 to a store order');
  const extra = [...ACTS.keys()].filter((one) => !ACTIONS.includes(one));
  assert.deepEqual(extra.sort(), OURS_ONLY.slice().sort(), 'a row for an action nobody takes is a row nobody reads');
});

test('35.1 · the five groups cover the list once, with no action in two of them', () => {
  const all = Object.values(GROUPS).flat();
  assert.equal(new Set(all).size, all.length, 'an action is written twice');
  assert.equal(all.length, ACTIONS.length + OURS_ONLY.length);
  assert.deepEqual(Object.keys(GROUPS).sort(), ['closed', 'gone', 'later', 'ours', 'same']);
});

test('35.2 · a WooCommerce order on the WooCommerce shop skips nothing', () => {
  for (const action of ACTIONS) {
    assert.deepEqual(actOf(action, { origin: 'woo', platform: 'woo' }), { group: ACTS.get(action) }, action);
  }
});

test('35.2 · a store order runs `same` and `ours`, and says why the rest are skipped', () => {
  assert.deepEqual(actOf('bosta_send', { origin: 'store' }), { group: 'same' });
  assert.deepEqual(actOf('line_qty', { origin: 'store' }), { group: 'ours' });
  assert.deepEqual(actOf('line_add', { origin: 'store' }), {
    group: 'closed',
    skipped: { result: 'skipped', reason: 'store_order' },
  });
  // SF-042: the maker's accounts are the system's own now — they run here instead of answering `later`
  assert.deepEqual(actOf('accounts', { origin: 'store' }), { group: 'ours' });
  assert.deepEqual(actOf('orders', { origin: 'store' }), {
    group: 'gone',
    skipped: { result: 'skipped', reason: 'system' },
  });
});

test('35.4 · on the system platform the same answers hold for an order of either shop', () => {
  assert.deepEqual(actOf('bosta_track', { platform: 'system' }), { group: 'same' });
  assert.deepEqual(actOf('order_trash', { platform: 'system' }), { group: 'ours' });
  // SF-025: the product actions moved to the system's own tables, so they run here instead of answering `later`
  assert.deepEqual(actOf('product_save', { platform: 'system' }), { group: 'ours' });
  // SF-041: the batch upload and the stock are the system's own now — they run here instead of answering `later`
  assert.deepEqual(actOf('studio_upload', { platform: 'system' }), { group: 'ours' });
  assert.deepEqual(actOf('stock_push', { platform: 'system' }), { group: 'ours' });
  assert.deepEqual(actOf('probe_dokan', { platform: 'system' }), {
    group: 'gone',
    skipped: { result: 'skipped', reason: 'system' },
  });
  assert.deepEqual(actOf('nothing_of_the_sort', { platform: 'system' }), { error: 'unknown_action' });
});

test('41.9 · the SF-041 acts are `ours`: the batch upload, the stock under both names, and the bundle', () => {
  for (const a of ['studio_upload', 'inventory_push', 'stock_push', 'bundle_publish', 'picture_from']) {
    assert.equal(GROUPS.ours.includes(a), true, `${a} is not in ours`);
    assert.equal(GROUPS.later.includes(a), false, `${a} is still in later`);
  }
});

test('40.6 · the SF-040 acts are `ours`: the words, the categories, the brands, the styles and the makers run on the system', () => {
  const sf040 = [
    'category_create',
    'category_get',
    'category_update',
    'category_delete',
    'category_order',
    'style_create',
    'style_update',
    'styles',
    'site_brands',
    'brand_delete',
    'brand_site',
    'push_vendor',
    'vendor_photo',
    'vendor_store',
    'vendor_delete',
  ];
  for (const a of sf040) {
    assert.equal(GROUPS.ours.includes(a), true, `${a} is not in ours`);
    assert.equal(GROUPS.later.includes(a), false, `${a} is still in later`);
  }
});

test('42.7 · the maker-account acts are `ours`, and `later` is down to what SF-042 has not reached', () => {
  for (
    const a of [
      'accounts',
      'withdrawals',
      'statement',
      'withdraw_create',
      'withdraw_approve',
      'withdraw_reject',
      'collect',
    ]
  ) {
    assert.equal(GROUPS.ours.includes(a), true, `${a} is not in ours`);
    assert.equal(GROUPS.later.includes(a), false, `${a} is still in later`);
  }
  assert.deepEqual(GROUPS.later, ['studio_media'], 'later still holds an act SF-042 took');
});
