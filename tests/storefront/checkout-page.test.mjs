// SF-018 · the checkout's page as the server draws it: the fields in the brief's order, the trap out of reach, the
// terms required, the bar with the button, and both languages (18.2's shape, 18.9's trap, 18.11's tab order).
import test from 'node:test';
import assert from 'node:assert/strict';
import { draw } from '../../storefront/pages/checkout.js';
import { checkoutWords } from '../../storefront/words/checkout.js';

const html = draw({ lang: 'ar' });

test('18.2 · the fields come in the order the brief gives them', () => {
  const ids = [...html.matchAll(/id="sf-(name|phone|state|area|street|mark|email|note)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['name', 'phone', 'state', 'area', 'street', 'mark', 'email', 'note']);
});

test('18.2 · every field carries its label and the line that will say what is wrong', () => {
  for (const field of ['name', 'phone', 'state', 'area', 'street', 'mark', 'email', 'note']) {
    assert.ok(html.includes(`for="sf-${field}"`), field + ' has a label');
    assert.ok(html.includes(`id="sf-${field}-say"`), field + ' has its say line');
  }
});

test('18.9 · the trap is out of sight, out of the tab order and out of the screen reader', () => {
  assert.match(html, /class="sf-trap" aria-hidden="true"/);
  assert.match(html, /id="sf-trap"[^>]*tabindex="-1"/);
  assert.match(html, /data-sf-trap/);
});

test('18.2 · the terms are required and the button waits for the script', () => {
  assert.match(html, /id="sf-terms"[^>]*required/);
  assert.match(html, /data-sf-go disabled/);
  assert.ok(html.includes('sf-btn-go'));
});

test('18.1 · both languages draw the same page in their own words', () => {
  const en = draw({ lang: 'en' });
  assert.ok(en.includes(checkoutWords('en').name));
  assert.ok(html.includes(checkoutWords('ar').name));
  assert.ok(en.includes('Place the order'));
  assert.ok(html.includes('إتمام الطلب'));
});

test('18.12 · the page asks for nothing from another site', () => {
  assert.equal(/https?:\/\//.test(html), false, 'no outside address is written into the page');
  assert.equal(/<script/.test(html), false, 'no script of its own: the shell brings it');
});
