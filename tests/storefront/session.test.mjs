// SF-017 · the session cookie (contract §3.2): one shape, one name, and a cookie only where the contract allows one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COOKIE, cookieFor, cookieOf, goneOf, sessionOf } from '../../storefront/server/session.js';
import { answerOf } from '../../storefront/server/api.js';

const SESSION = 'A'.repeat(43);
const SITE = 'https://ibtekr.club';

test('17.4 · a session is 43 characters of base64url, and anything else is not a session', () => {
  const request = (cookie) => ({ headers: { get: (name) => (name === 'cookie' ? cookie : null) } });
  assert.equal(sessionOf(request(`${COOKIE}=${SESSION}`)), SESSION);
  assert.equal(sessionOf(request(`a=1; ${COOKIE}=${SESSION}; b=2`)), SESSION);
  assert.equal(sessionOf(request(`${COOKIE}=short`)), null);
  assert.equal(sessionOf(request(`${COOKIE}=${SESSION}=`)), null, "padding is not the shop's shape");
  assert.equal(sessionOf(request('other=1')), null);
  assert.equal(sessionOf(request('')), null);
  assert.equal(sessionOf({ headers: { get: () => null } }), null);
});

test("17.4 · the cookie is the shop's own: its host, no script, and a year", () => {
  const one = cookieOf(SESSION, SITE);
  assert.match(one, /^sf_session=A{43}; /);
  for (const part of ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=31536000', 'Domain=ibtekr.club']) {
    assert.equal(one.includes(part), true, part);
  }
  assert.match(goneOf(SITE), /Max-Age=0/);
});

test('17.4 · only the two actions that may set a cookie set one, whatever the function answered', () => {
  assert.equal(cookieFor('code_check', SESSION, SITE), cookieOf(SESSION, SITE));
  assert.equal(cookieFor('logout', '-', SITE), goneOf(SITE));
  assert.equal(cookieFor('quote', SESSION, SITE), null);
  assert.equal(cookieFor('place', SESSION, SITE), null);
  assert.equal(cookieFor('code_check', 'not a session', SITE), null);
  assert.equal(cookieFor('logout', SESSION, SITE), null, 'a way out is a dash, not a session');
});

// SF-019 · 19.8: the session is in the cookie and nowhere else
test('19.8 · the session value rides in one header only: no body and no other header carries it', async () => {
  const session = 'S'.repeat(42) + 'x';
  const said = { ok: true, me: { phone: '01012345678' }, id: 'r-1' };
  const answer = answerOf(200, said, cookieFor('code_check', session, SITE));
  const headers = Object.fromEntries(answer.headers);
  const cookie = headers['set-cookie'] || '';
  assert.match(cookie, new RegExp('^' + COOKIE + '=' + session), 'the cookie carries it');
  assert.match(cookie, /HttpOnly/, 'no script reads it');
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /SameSite=Lax/);
  const body = await answer.text();
  assert.equal(body.includes(session), false, 'the body never repeats the session');
  for (const [name, value] of Object.entries(headers)) {
    if (name === 'set-cookie') continue;
    assert.equal(String(value).includes(session), false, name + ' carries the session');
  }
  // the way out is the same cookie, empty, and gone now
  const out = answerOf(200, { ok: true }, cookieFor('logout', '-', SITE));
  const gone = Object.fromEntries(out.headers)['set-cookie'] || '';
  assert.match(gone, new RegExp('^' + COOKIE + '=;'), 'logout clears it');
  assert.match(gone, /Max-Age=0/);
});
