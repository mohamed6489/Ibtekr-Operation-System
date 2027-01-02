// SF-020 · the browser's own id (20.13): given once on the first touch, never rotated, and untouched by signing in, so
// a photo's claim survives both. The session cookie stays the function's business and is not set here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sendOf } from '../../storefront/server/api.js';
import { deviceOf } from '../../storefront/server/session.js';
import '../../supabase/functions/_shared/store-sign.js';

const SITE = 'https://ibtekr.club';
const SHAPE = new RegExp(
  '^_sf_device=[A-Za-z0-9_-]{43}; Path=/; HttpOnly; Secure; SameSite=Lax; ' +
    'Max-Age=63072000; Domain=ibtekr\\.club$',
);

/** A function that answers ok and says nothing, so only the Worker can set a cookie. */
const fetchOk = (seen) => async (url, init) => {
  seen.push(init);
  return { status: 200, headers: new Headers(), json: async () => ({ ok: true }) };
};

/** The deps one call needs, with whatever cookie the browser sent (or none). */
const depsOf = (seen, cookie) => ({
  site: SITE,
  secret: 'a-secret',
  url: SITE + '/functions/v1/store-upload',
  fetch: fetchOk(seen),
  clock: () => 1798747200000,
  id: () => 'req-1',
  ipKey: () => 'dev-1',
  sessionOf: () => null,
  deviceOf: () => cookie,
});

test('20.13 · a first touch gets a browser id, and the call is told the same one', async () => {
  const seen = [];
  const answer = await sendOf(null, { action: 'photo_start', body: '{"product":9501}' }, depsOf(seen, null));
  const cookie = answer.headers.get('set-cookie') || '';
  assert.match(cookie, SHAPE);
  const given = cookie.split(';')[0].slice('_sf_device='.length);
  assert.equal(seen[0].headers['x-store-device'], given, 'the function reads the id the browser is given');
  assert.equal(seen[0].headers['x-store-session'], '', 'and it is not a session');
});

test('20.13 · a browser that has an id keeps it, through a quote and through signing in', async () => {
  const held = 'D'.repeat(43);
  for (const action of ['quote', 'code_check', 'photo_start', 'place']) {
    const seen = [];
    const answer = await sendOf(null, { action, body: '{"product":9501}' }, depsOf(seen, held));
    assert.equal(answer.headers.get('set-cookie'), null, action + ' does not rotate the id');
    assert.equal(seen[0].headers['x-store-device'], held);
  }
});

test('20.13 · the cookie is set for the host the browser is on, not for a name in the source', async () => {
  const seen = [];
  const request = new Request('https://shop.preview.example/api/store', {
    method: 'POST',
    headers: { origin: 'https://shop.preview.example', host: 'shop.preview.example' },
  });
  const deps = {
    site: 'https://shop.preview.example',
    secret: 'a-secret',
    url: 'https://shop.preview.example/f',
    fetch: fetchOk(seen),
    clock: () => 1798747200000,
    id: () => 'req-1',
    ipKey: () => 'dev-1',
    sessionOf: () => null,
    deviceOf: (one) => deviceOf(one),
  };
  const answer = await sendOf(request, { action: 'photo_start', body: '{"product":9501}' }, deps);
  const cookie = answer.headers.get('set-cookie') || '';
  assert.match(cookie, /Domain=shop\.preview\.example/, 'the host the request came in on');
  assert.equal(cookie.includes('ibtekr'), false, 'and no other name anywhere in it');
  const given = cookie.split(';')[0].slice('_sf_device='.length);
  // the round trip: the cookie the browser now holds is read back on the same host
  const back = new Request('https://shop.preview.example/api/store', {
    method: 'POST',
    headers: { origin: 'https://shop.preview.example', host: 'shop.preview.example', cookie: '_sf_device=' + given },
  });
  const again = await sendOf(back, { action: 'quote', body: '{"lines":[]}' }, deps);
  assert.equal(again.headers.get('set-cookie'), null, 'read back, so nothing new is given');
  assert.equal(seen[1].headers['x-store-device'], given);
});

test("20.13 · a host that is not the shop's own gets the shop's host, never a domain of its own", async () => {
  const seen = [];
  const request = new Request('https://ibtekr.club/api/store', {
    method: 'POST',
    headers: { origin: 'https://ibtekr.club', host: 'evil.example' },
  });
  const deps = {
    site: 'https://ibtekr.club',
    secret: 'a-secret',
    url: 'https://ibtekr.club/f',
    fetch: fetchOk(seen),
    clock: () => 1798747200000,
    id: () => 'req-1',
    ipKey: () => 'dev-1',
    sessionOf: () => null,
  };
  const answer = await sendOf(request, { action: 'photo_start', body: '{"product":9501}' }, deps);
  const cookie = answer.headers.get('set-cookie') || '';
  assert.match(cookie, /Domain=ibtekr\.club/);
  assert.equal(cookie.includes('evil'), false, 'a caller-supplied host is not echoed into a Domain');
});

test('20.13 · a signed request that carries a different browser id is refused', async () => {
  // v2 of the signature covers the device: a value that decides who may claim a photo is not a header the server trusts
  const sign = await globalThis.IBStoreSign.signOf('a-secret', {
    time: 1798747200,
    id: 'r-1',
    action: 'photo_start',
    ip: 'dev-1',
    session: '',
    device: 'A'.repeat(43),
    body: '{}',
  });
  const honest = await globalThis.IBStoreSign.checkOf(
    {
      time: 1798747200,
      id: 'r-1',
      action: 'photo_start',
      ip: 'dev-1',
      session: '',
      device: 'A'.repeat(43),
      body: '{}',
      sign,
    },
    'a-secret',
    1798747200,
  );
  assert.equal(honest.ok, true, 'the same id signs and checks');
  const swapped = await globalThis.IBStoreSign.checkOf(
    {
      time: 1798747200,
      id: 'r-1',
      action: 'photo_start',
      ip: 'dev-1',
      session: '',
      device: 'B'.repeat(43),
      body: '{}',
      sign,
    },
    'a-secret',
    1798747200,
  );
  assert.equal(swapped.ok, false, 'and a different id fails the same signature');
  assert.equal(swapped.why, 'signature');
});
