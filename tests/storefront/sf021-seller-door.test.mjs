// SF-021 §3 · the seller's one question through the shop's door (`GET /api?seller`), and the script that asks it riding
// on a product page and nowhere else. The answer is the imagine function's; the visitor's own address goes with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import gate from '../../storefront/server/gate.js';

const calls = [];
const answer = { on: true, say: { line: 'x' }, line: 'y' };
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), headers: init && init.headers });
  return new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } });
};
test.after(() => {
  globalThis.fetch = real;
});

const env = {
  SUPABASE_URL: 'https://fn.example',
  SUPABASE_ANON_KEY: 'anon-key',
  ASSETS: { fetch: async () => new Response('', { status: 404 }) },
};
const ask = (path, headers = {}) => gate.fetch(new Request('https://ibtekr.club' + path, { headers }), env, {});

test('the question reaches the function with the visitor’s address, and comes back as it was', async () => {
  calls.length = 0;
  const response = await ask('/api?seller=5&lang=ar', { 'cf-connecting-ip': '41.33.1.9' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), answer);
  assert.equal(calls.length, 1, 'one question');
  assert.equal(calls[0].url, 'https://fn.example/functions/v1/imagine?seller=5&lang=ar');
  assert.equal(calls[0].headers.apikey, 'anon-key', 'the function’s own door');
  assert.equal(calls[0].headers['x-forwarded-for'], '41.33.1.9', 'the visitor, not the Worker');
});

test('a number that is not a number is refused, and the function is never asked', async () => {
  calls.length = 0;
  const response = await ask('/api?seller=abc');
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { on: false, error: 'seller' });
  assert.equal(calls.length, 0);
});

test('a dead function answers «off» instead of an error page', async () => {
  const before = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('down');
  };
  const response = await ask('/api?seller=5');
  globalThis.fetch = before;
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { on: false }, 'off, and not an error page');
});

test('the seller rides on a product page only', async () => {
  const { assets } = await import('../../storefront/ui/assets.js');
  assert.ok(assets.js('product').includes('/imagine/seller.js'), 'a product carries it');
  for (const kind of ['home', 'shop', 'account', 'imagine']) {
    assert.ok(!assets.js(kind).includes('/imagine/seller.js'), kind + ' does not');
  }
});
