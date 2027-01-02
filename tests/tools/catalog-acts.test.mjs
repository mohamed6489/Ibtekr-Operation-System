// SF-025 §2: the twelve acts of `store-catalog` — the door's answers, and the two the sync secret may call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, handle } from '../../supabase/functions/store-catalog/handle.js';

/** deps with one rpc answer per call, so an act can be driven without a database. */
const depsOf = (answers, extra = {}) => ({
  member: 'jwt',
  sync: false,
  now: 1767261600,
  site: '',
  secret: '',
  log: () => {},
  db: {
    rpc: (name, args) =>
      Promise.resolve(answers[name] ? answers[name](args) : { data: null, error: { message: 'no such rpc' } }),
  },
  ...extra,
});

test('25.2 the function answers the twelve product acts and nothing else', () => {
  for (
    const name of [
      'product_get',
      'product_save',
      'products_batch',
      'products_vendor',
      'products_trash',
      'products_restore',
      'product_duplicate',
      'product_images_add',
      'product_photos',
      'exec_tick',
      'exec_resume',
      'product_version_back',
    ]
  ) {
    assert.equal(typeof ACTS[name], 'function', `${name} is missing`);
  }
  assert.equal(ACTS.product_create, undefined);
  // and the list itself, not only that the twelve answer: a thirteenth action is a door nobody reviewed (SF-025 §4, 25.2)
  assert.deepEqual(Object.keys(ACTS).sort(), [
    'exec_resume',
    'exec_tick',
    'picture_done',
    'picture_start',
    'product_duplicate',
    'product_get',
    'product_images_add',
    'product_photos',
    'product_save',
    'product_version_back',
    'products_batch',
    'products_restore',
    'products_trash',
    'products_vendor',
    'social_keep',
  ], 'the action list is exactly these fifteen');
});

test('25.3 a request with no member is refused, but the scheduled tick may come with the sync secret', async () => {
  const anon = await handle({ body: { action: 'product_get', id: 1 } }, depsOf({}, { member: null }));
  assert.equal(anon.status, 401);
  const tick = await handle(
    { body: { action: 'exec_tick' } },
    depsOf({
      maker_exec_counts: () => ({ data: [], error: null }),
    }, { member: null, sync: true }),
  );
  assert.notEqual(tick.status, 401);
  const resume = await handle(
    { body: { action: 'exec_resume', vendor_id: '00000000-0000-4000-8000-00000000a001' } },
    depsOf({}, { member: null, sync: true }),
  );
  assert.equal(resume.status, 401, 'only the tick is the sync secret’s; bringing products back is a person’s');
});

test('25.2 an unknown action is a 404 and the body carries the error', async () => {
  const out = await handle({ body: { action: 'product_create' } }, depsOf({}));
  assert.equal(out.status, 404);
  assert.equal(out.body.error, 'not_found');
});

test('25.10 a save from a screen that saw an older version comes back 409 stale with the product number', async () => {
  const out = await handle({
    body: { action: 'product_save', id: 100000000, fields: { name: 'Clutch', regular_price: 500 } },
  }, depsOf({ shop_product_write: () => ({ data: { ok: false, error: 'stale', id: 100000000 }, error: null }) }));
  assert.equal(out.status, 409);
  assert.equal(out.body.error, 'stale');
  assert.equal(out.body.id, 100000000);
});

test('25.9 a sweep of 101 products is refused before anything is written', async () => {
  let called = 0;
  const list = Array.from({ length: 101 }, (_, i) => ({ id: 100000000 + i, fields: { name: 'x' } }));
  const out = await handle(
    { body: { action: 'products_batch', update: list } },
    depsOf({
      shop_product_write: () => {
        called += 1;
        return { data: { ok: true }, error: null };
      },
    }),
  );
  assert.equal(out.status, 400);
  assert.equal(out.body.error, 'bad_request');
  assert.equal(called, 0, 'a refused sweep must not write a single product');
});

test('25.2 product_get answers in the same shape as WooCommerce does, or says it is not there', async () => {
  const missing = await handle(
    { body: { action: 'product_get', id: 42 } },
    depsOf({ shop_product_doc: () => ({ data: null, error: null }) }),
  );
  assert.equal(missing.status, 404);
  const found = await handle(
    { body: { action: 'product_get', id: 100000000 } },
    depsOf({
      shop_product_doc: () => ({
        data: {
          id: 100000000,
          ar_id: 100000001,
          ids: { en: 100000000, ar: 100000001 },
          type: 'simple',
          permalink: '/product/clutch/',
          modified: '2027-01-01T00:00:00',
          total_sales: 0,
          photos: [],
          sizes: [],
          fields: {
            name: 'Clutch',
            sku: 'IBT-1',
            status: 'publish',
            regular_price: 500,
            sale_price: 400,
            categories: [],
            brands: [],
          },
          ar: { id: 100000001, status: 'publish', name: 'شنطة' },
          variations: [{ id: 100000010, options: { Size: 'M' }, regular_price: 500 }],
        },
        error: null,
      }),
    }),
  );
  assert.equal(found.status, 200);
  assert.equal(found.body.action, 'product_get');
  assert.equal(found.body.product.name, 'Clutch');
  assert.deepEqual(found.body.ar, { id: 100000001, status: 'publish', name: 'شنطة' });
  assert.deepEqual(found.body.variations[0].attributes, [{ name: 'Size', option: 'M' }]);
});
