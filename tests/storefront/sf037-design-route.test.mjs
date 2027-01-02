// SF-037 §2 · `/api/design_take`: the shop's own door to the checkout function for the way back from the design page. The action is
// the route's, never a header the browser sent; the signature is the store door's own line; and the function's answer comes back as
// it is, including its refusals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { signedAnswer } from '../../storefront/server/store-call.js';
import '../../supabase/functions/_shared/store-sign.js';

const SECRET = 'a-secret-only-the-worker-and-the-function-have';
const SITE = 'https://ibtekr.club';
const ENV = { STORE_DOOR_SECRET: SECRET, FUNCTIONS_URL: 'https://fn.test', SITE_URL: SITE };
const URL_ = new URL('https://ibtekr.club/api/design_take');

const requestOf = (body = { token: 'tok-1' }, { origin = SITE, type = 'application/json', method = 'POST' } = {}) =>
  new Request(URL_, {
    method,
    headers: { origin, 'content-type': type },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });

/** The function's side of the call, standing in for the network: it answers what the test wants and writes the call down. */
function fetchOf(answer = { status: 200, body: { ok: true, lines: [] } }) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: init.body });
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    });
  };
  return calls;
}

test("SF-037 · the page's number is signed and forwarded, and the function's answer comes back as it is", async () => {
  const calls = fetchOf({ status: 200, body: { ok: true, lines: [{ product: 9001 }] } });
  const answer = await signedAnswer(requestOf(), 'design_take', ENV, URL_);
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { ok: true, lines: [{ product: 9001 }] });
  assert.equal(calls.length, 1, 'one call');
  assert.equal(calls[0].url, 'https://fn.test/functions/v1/store-checkout');
  assert.equal(calls[0].headers['x-store-action'], 'design_take', "the action is the route's");
  assert.equal(calls[0].body, JSON.stringify({ token: 'tok-1' }), 'the body goes as the page wrote it');
  // the signature is the store door's own line, over that action and that body
  const parts = {
    time: Number(calls[0].headers['x-store-time']),
    id: calls[0].headers['x-store-id'],
    action: calls[0].headers['x-store-action'],
    ip: calls[0].headers['x-store-ip'],
    session: calls[0].headers['x-store-session'],
    device: calls[0].headers['x-store-device'],
    body: calls[0].body,
    sign: calls[0].headers['x-store-sign'],
  };
  assert.deepEqual(
    await globalThis.IBStoreSign.checkOf(parts, SECRET, parts.time),
    { ok: true, why: null },
    'a call the function would accept',
  );
  assert.equal(
    (await globalThis.IBStoreSign.checkOf({ ...parts, body: '{"token":"other"}' }, SECRET, parts.time)).ok,
    false,
    'and one it would refuse if the body changed',
  );
});

test("SF-037 · the function's own refusals come back unchanged", async () => {
  fetchOf({ status: 401, body: { ok: false, error: 'signature' } });
  const answer = await signedAnswer(requestOf(), 'design_take', ENV, URL_);
  assert.equal(answer.status, 401);
  assert.deepEqual(await answer.json(), { ok: false, error: 'signature' });
});

test('SF-037 · the door refuses before anything is signed: another origin, a body that is not JSON, an action the page may not name', async () => {
  const calls = fetchOf();
  assert.equal(
    (await signedAnswer(requestOf({}, { origin: 'https://evil.test' }), 'design_take', ENV, URL_)).status,
    403,
  );
  assert.equal((await signedAnswer(requestOf({}, { type: 'text/plain' }), 'design_take', ENV, URL_)).status, 415);
  assert.equal((await signedAnswer(requestOf({}, { method: 'GET' }), 'design_take', ENV, URL_)).status, 405);
  assert.equal(
    (await signedAnswer(requestOf(), 'place', ENV, URL_)).status,
    404,
    'a page cannot name an action it was not given',
  );
  assert.equal(
    (await signedAnswer(requestOf(), 'design_take', { ...ENV, STORE_DOOR_SECRET: '' }, URL_)).status,
    503,
    'no secret, no call',
  );
  assert.equal(
    (await signedAnswer(requestOf(), 'design_take', { ...ENV, FUNCTIONS_URL: '' }, URL_)).status,
    503,
    'no address, no call',
  );
  assert.equal(calls.length, 0, 'nothing was signed and nothing was sent');
});
