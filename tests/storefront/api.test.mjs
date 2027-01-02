// SF-017 · the Worker's writing door (contract §3.2): twelve broken requests, each answered with its own code, and the
// function is never called for any of them. The good requests must get through the checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checksOf, fromShop, jsonOf, MOST_BODY } from '../../storefront/server/api.js';

const SITE = 'https://ibtekr.club';
const ASK = '{"lang":"ar","lines":[{"id":105,"qty":2}]}';

/** A request as a browser sends it, with whatever is wrong in `parts`. */
function requestOf(
  { method = 'POST', origin = SITE, type = 'application/json', action = 'quote', body = ASK, length, extra = {} } = {},
) {
  const headers = new Headers();
  if (origin) headers.set('origin', origin);
  if (type) headers.set('content-type', type);
  if (action) headers.set('x-store-action', action);
  if (length != null) headers.set('content-length', String(length));
  for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  return new Request(SITE + '/api/' + (action || 'none'), {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' ? undefined : body,
  });
}

test("17.2 · twelve broken requests, each with the contract's own code, and the function is never called", async () => {
  let called = 0;
  const deps = {
    site: SITE,
    secret: 's',
    time: 1,
    id: 'r1',
    ip: 'd1',
    session: '',
    send: () => {
      called += 1;
    },
  };
  const cases = [
    ['a GET', { method: 'GET' }, 405, 'method'],
    ['an origin of null', { origin: 'null' }, 403, 'origin'],
    ['an http origin', { origin: 'http://ibtekr.club' }, 403, 'origin'],
    ['no origin and no same-site word', { origin: '' }, 403, 'origin'],
    ['another site', { origin: 'https://example.com' }, 403, 'origin'],
    ['a form post', { type: 'application/x-www-form-urlencoded' }, 415, 'type'],
    ['a length that lies', { length: MOST_BODY + 1 }, 413, 'too_big'],
    ['a body over the limit', { body: 'x'.repeat(MOST_BODY + 1) }, 413, 'too_big'],
    ['an action nobody has', { action: 'nope' }, 404, 'not_found'],
    ['the internal action', { action: 'count' }, 404, 'not_found'],
    ['no action at all', { action: '' }, 404, 'not_found'],
    ['an action the other door takes', { action: 'add-to-cart' }, 404, 'not_found'],
  ];
  for (const [why, parts, status, error] of cases) {
    const answer = await checksOf(requestOf(parts), deps);
    assert.equal(answer.status, status, why);
    assert.equal(answer.error, error, why);
  }
  assert.equal(called, 0, 'the function was never called');
});

test('17.2 · a good request gets through, with a charset on the type and a length that is true', async () => {
  const typed = requestOf({ type: 'application/json; charset=utf-8', length: ASK.length });
  const answer = await checksOf(typed, { site: SITE });
  assert.equal(answer.error, undefined);
  assert.equal(answer.action, 'quote');
  assert.equal(answer.body, ASK);
  const sameSite = requestOf({ origin: '', extra: { 'sec-fetch-site': 'same-origin' } });
  const other = await checksOf(sameSite, { site: SITE });
  assert.equal(other.error, undefined, 'a same-site browser request with no origin is taken');
});

test("17.2 · the origin and the type are read the shop's way and not the loose way", () => {
  assert.equal(fromShop(requestOf(), SITE), true);
  const slash = requestOf({ origin: 'https://ibtekr.club/' });
  assert.equal(fromShop(slash, SITE), false, 'a trailing slash is another address');
  const trick = requestOf({ origin: 'https://ibtekr.club.evil.test' });
  assert.equal(fromShop(trick, SITE), false);
  assert.equal(jsonOf(requestOf({ type: 'application/json; charset=utf-8' })), true);
  assert.equal(jsonOf(requestOf({ type: 'text/json' })), false);
  assert.equal(jsonOf(requestOf({ type: 'application/jsonp' })), false);
});

test("17.4 · the browser gets the shop's own headers, and none of the function's", async () => {
  const { sendOf } = await import('../../storefront/server/api.js');
  const secret = 'a-secret';
  const seen = [];
  const fetchIt = async (url, init) => {
    seen.push(init);
    return {
      status: 200,
      headers: new Headers({
        'x-store-session': 'A'.repeat(43),
        'x-debug': 'yes',
        'server-timing': 'db;dur=1',
        'x-content-type-options': 'off',
        'access-control-allow-origin': '*',
      }),
      json: async () => ({ ok: true, quote: { ready: true } }),
    };
  };
  const clock = () => 1798747200000;
  const deps = {
    site: SITE,
    secret,
    url: SITE + '/functions/v1/store-checkout',
    fetch: fetchIt,
    clock,
    id: () => 'req-4',
    ipKey: () => 'dev-1',
    sessionOf: () => null,
  };
  const answer = await sendOf(null, { action: 'quote', body: ASK }, deps);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(answer.headers.get('cache-control'), 'no-store');
  assert.equal(answer.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(answer.headers.get('x-debug'), null, 'a header of the function does not reach the browser');
  assert.equal(answer.headers.get('server-timing'), null);
  assert.equal(answer.headers.get('access-control-allow-origin'), null, 'there is no CORS header');
  const cookie = answer.headers.get('set-cookie') || '';
  assert.equal(cookie.includes('sf_session='), false, 'quote may not set a session');
  assert.match(cookie, /^_sf_device=[A-Za-z0-9_-]{43};/, 'the browser id is a different cookie, and it is set');
  assert.equal(seen[0].headers['x-store-sign'].length, 64, 'the call was signed');
  const body = await answer.json();
  assert.deepEqual(body, { ok: true, quote: { ready: true } });
});

test('17.4 · a function that does not answer in time is busy, not a broken page', async () => {
  const { sendOf } = await import('../../storefront/server/api.js');
  const deps = {
    site: SITE,
    secret: 'a-secret',
    url: SITE + '/functions/v1/store-checkout',
    clock: () => 1798747200000,
    id: () => 'req-5',
    ipKey: () => 'dev-1',
    fetch: async () => {
      throw new Error('timed out');
    },
  };
  const answer = await sendOf(null, { action: 'quote', body: ASK }, deps);
  assert.equal(answer.status, 503);
  const body = await answer.json();
  assert.equal(body.error, 'busy');
  assert.equal(body.id, 'req-5');
});
