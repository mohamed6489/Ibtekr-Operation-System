// SF-010 · 10.5: swap asks for our own addresses only, takes an answer that is HTML and not a redirect, and leaves the
// page as it was for anything else. The browser's half is the e2e test; this holds the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ownPath, usable } from '../../storefront/src/js/swap.js';

const ORIGIN = 'https://ibtekr.club';
const answer = (over = {}) => ({
  ok: true,
  redirected: false,
  headers: { get: (name) => (name.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null) },
  ...over,
});

test('10.5 our own addresses pass; another site, a protocol-relative host and a scheme never do', () => {
  assert.equal(ownPath('/shop/?orderby=price', ORIGIN), '/shop/?orderby=price');
  assert.equal(ownPath('https://ibtekr.club/ar/shop/', ORIGIN), '/ar/shop/');
  assert.equal(ownPath('https://elsewhere.example/shop/', ORIGIN), null);
  assert.equal(ownPath('//elsewhere.example/shop/', ORIGIN), null);
  assert.equal(ownPath('javascript:alert(1)', ORIGIN), null);
  assert.equal(ownPath('data:text/html,<p>', ORIGIN), null);
  assert.equal(ownPath(' /shop/ ', ORIGIN), '/shop/');
  assert.equal(ownPath('', ORIGIN), null);
  assert.equal(ownPath('/sh\u0000op/', ORIGIN), null);
});

test('10.5 an answer is used only when it is ok, not redirected, and HTML', () => {
  assert.equal(usable(answer()), true);
  assert.equal(usable(answer({ ok: false })), false);
  assert.equal(usable(answer({ redirected: true })), false);
  assert.equal(usable(answer({ headers: { get: () => 'application/json' } })), false);
  assert.equal(usable(answer({ headers: { get: () => 'text/html' } })), true);
  assert.equal(usable(answer({ headers: { get: () => null } })), false);
  assert.equal(usable(null), false);
});
