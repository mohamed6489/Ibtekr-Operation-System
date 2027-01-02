// SF-017 · the checkout function's own work, in Node (contract §3.2, §4): a signed `quote` comes back with the cart's
// sum, a price the device sent changes nothing, and an unsigned request never reaches the action or the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../../supabase/functions/store-checkout/handle.js';
import '../../supabase/functions/_shared/store-sign.js';

const SECRET = 'a-secret-only-the-worker-and-the-function-have';
const NOW = 1798747200;
const SITE = 'https://ibtekr.club';

/** The facts the database would answer for this cart: two lamps at 2,650, and a ten-percent code. */
const SHOP = {
  lines: [{
    found: true,
    name: 'Lamp',
    path: '/product/lamp/',
    pic: null,
    price: 2650,
    was: null,
    stock: 'in',
    class: 'plain',
    varies: false,
    picked: [],
    fields: [],
    owner: null,
    left: null,
  }],
  coupons: { TEN: { code: 'TEN', kind: 'percent', amount: 10 } },
  tiers: [],
  free: { open: false },
  deposit: { usual: 30, custom: 50 },
  usedBy: null,
  shipDoc: { zones: [] },
  areas: {},
};

/** A signed request as the Worker sends it. */
async function requestOf(body, parts = {}) {
  const raw = JSON.stringify(body);
  const one = { action: 'quote', time: NOW, id: 'req-9', ip: 'dev-1', session: '', ...parts };
  const sign = await globalThis.IBStoreSign.signOf(SECRET, { ...one, body: raw });
  const headers = new Map(Object.entries({
    'x-store-action': one.action,
    'x-store-time': String(one.time),
    'x-store-id': one.id,
    'x-store-ip': one.ip,
    'x-store-session': one.session,
    'x-store-sign': sign,
  }));
  return { headers: { get: (name) => headers.get(name) ?? null }, text: async () => raw };
}

const depsOf = (over = {}) => {
  const asked = [];
  return {
    asked,
    secret: SECRET,
    now: NOW,
    ip: 'dev-1',
    log: () => {},
    take: async (what, tag) => {
      asked.push(what + ':' + tag);
      return true;
    },
    db: { rpc: async (name) => (name === 'shop_facts' ? SHOP : null) },
    ...over,
  };
};

test("17.5 · a signed quote comes back with the cart's own sum", async () => {
  globalThis.IBShipPrice = { quoteOf: () => ({ price: 150 }) };
  const deps = depsOf();
  const answer = await handle(
    await requestOf({ lang: 'en', lines: [{ id: 105, qty: 2 }], coupons: ['TEN'], state: 'EG-01' }),
    deps,
  );
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body.quote.sums, { goods: 5300, off: 530, ship: 150, total: 4920 });
  assert.equal(answer.body.quote.ready, true);
  assert.deepEqual(deps.asked, ['quote:device:dev-1'], 'the device was counted once');
  delete globalThis.IBShipPrice;
});

test('17.6 · a price, a name and a discount from the device change nothing in the answer', async () => {
  globalThis.IBShipPrice = { quoteOf: () => ({ price: 150 }) };
  const honest = await handle(await requestOf({ lang: 'en', lines: [{ id: 105, qty: 2 }], coupons: [] }), depsOf());
  const tampered = await handle(
    await requestOf({ lang: 'en', coupons: [], lines: [{ id: 105, qty: 2, price: 1, name: 'free', off: 5000 }] }),
    depsOf(),
  );
  assert.deepEqual(tampered.body.quote, honest.body.quote);
  delete globalThis.IBShipPrice;
});

test('17.3 · an unsigned request never reaches the action or the database', async () => {
  let read = 0;
  const request = await requestOf({ lang: 'en', lines: [{ id: 105, qty: 1 }] });
  const unsigned = { headers: { get: () => null }, text: async () => '{"lang":"en","lines":[]}' };
  const answer = await handle(
    unsigned,
    depsOf({
      db: {
        rpc: async () => {
          read += 1;
        },
      },
    }),
  );
  assert.equal(answer.status, 401);
  assert.equal(answer.body.error, 'signature');
  assert.equal(read, 0);
  assert.ok(request);
});

test('17.8 · a device over its number is answered too_many with a wait, before the facts are read', async () => {
  let read = 0;
  const deps = depsOf({
    take: async () => false,
    db: {
      rpc: async () => {
        read += 1;
      },
    },
  });
  const answer = await handle(await requestOf({ lang: 'en', lines: [{ id: 105, qty: 1 }] }), deps);
  assert.equal(answer.status, 429);
  assert.equal(answer.body.error, 'too_many');
  assert.equal(answer.body.wait, 600);
  assert.equal(read, 0, 'the database was not read for a request over its number');
});

test('17.2 · a body that is not JSON is a bad request with the field that was wrong', async () => {
  const answer = await handle(await requestOf({ lang: 'en', lines: [{ id: 105, qty: 99 }] }), depsOf());
  assert.equal(answer.status, 400);
  assert.equal(answer.body.error, 'bad_request');
  assert.equal(answer.body.field, 'qty');
});

test('17.8 · after twenty unknown codes the device gets them all unknown, and the cart is still counted', async () => {
  const shop = { ...SHOP, coupons: {} };
  let counted = 0;
  const take = async (what) => {
    if (what !== 'coupon_unknown') return true;
    counted += 1;
    return counted <= 20;
  };
  const ask = { lang: 'en', lines: [{ id: 105, qty: 1 }], coupons: ['NOPE', 'ALSONOT'] };
  const first = await handle(await requestOf(ask), { ...depsOf(), take, db: { rpc: async () => shop } });
  assert.equal(first.status, 200);
  assert.equal(counted, 2, 'two unknown codes were counted while the device was inside its number');
  assert.equal(first.body.quote.sums.goods, 2650, 'the cart is counted the same either way');
  const answer = await handle(await requestOf(ask), { ...depsOf(), take, db: { rpc: async () => shop } });
  assert.equal(answer.status, 200);
  assert.equal(
    JSON.stringify(answer.body.quote.coupons.map((one) => [one.code, one.say, one.off])),
    JSON.stringify([['NOPE', 'unknown', 0], ['ALSONOT', 'unknown', 0]]),
    'over the line every code comes back unknown, and takes nothing',
  );
  assert.equal(answer.body.quote.sums.goods, 2650, 'and the cart is counted as it is');
});

// SF-037 §2 · a design line: the number comes from the design function, once for the cart, and the page's own price is never read.
const DESIGN_ID = 'dddddddd-1111-4111-8111-dddddddddddd';
const designToken = `${DESIGN_ID}.${'a'.repeat(64)}`;

test('SF-037 · a design line is priced by the design function, once for the whole cart', async () => {
  globalThis.IBShipPrice = { quoteOf: () => ({ price: 0 }) };
  const calls = [];
  const deps = depsOf({
    db: {
      rpc: async (name) => (name === 'shop_facts' ? { ...SHOP, lines: [{ ...SHOP.lines[0], price: 250 }] } : null),
    },
    call: async (fn, action, body) => {
      calls.push({ fn, action, body });
      return { status: 200, body: { ok: true, prices: { [DESIGN_ID]: 400 }, gone: [], choose: [] } };
    },
  });
  const answer = await handle(
    await requestOf({ lang: 'en', lines: [{ id: 105, qty: 1, design: designToken }], coupons: [], state: 'EG-01' }),
    deps,
  );
  assert.equal(answer.status, 200);
  assert.equal(
    answer.body.quote.lines[0].unit,
    400,
    'the design is dearer than the product, so the design is the price',
  );
  assert.equal(calls.length, 1, 'one call for the whole cart');
  assert.equal(calls[0].fn, 'design');
  assert.equal(calls[0].action, 'prices');
  assert.deepEqual(calls[0].body.lines, [{ design: designToken, product: 105, variation: null, qty: 1 }]);
  delete globalThis.IBShipPrice;
});

test('SF-037 · a design function that does not answer is the shop failing, never a cart priced blind', async () => {
  const deps = depsOf({ call: async () => ({ status: 500, body: null }) });
  const answer = await handle(
    await requestOf({ lang: 'en', lines: [{ id: 105, qty: 1, design: designToken }], coupons: [], state: 'EG-01' }),
    deps,
  );
  assert.equal(answer.status, 502);
  assert.equal(answer.body.error, 'failed');
});

test("SF-037 · a design the shop will not price stops the cart with the design's own word", async () => {
  const deps = depsOf({
    call: async () => ({ status: 200, body: { ok: true, prices: {}, gone: [], choose: [DESIGN_ID] } }),
  });
  const answer = await handle(
    await requestOf({ lang: 'en', lines: [{ id: 105, qty: 1, design: designToken }], coupons: [], state: 'EG-01' }),
    deps,
  );
  assert.equal(answer.status, 200);
  assert.equal(answer.body.quote.lines[0].say, 'choose');
  assert.equal(answer.body.quote.ready, false, 'a cart with a design to confirm is not ready to order');
});
