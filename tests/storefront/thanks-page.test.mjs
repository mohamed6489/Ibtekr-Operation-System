// SF-018 · the thanks page as the server draws it: an empty template the script fills, the number off the address, the
// token nowhere in the markup, both languages, and the two pages it can become. Brief §3 and §4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { draw } from '../../storefront/pages/thanks.js';
import { thanksWords } from '../../storefront/words/thanks.js';
import { statusWords } from '../../storefront/words/status.js';

const html = draw({ lang: 'ar', number: '10148' });

test('18.6 · the page carries the number and no token, and asks for nothing from another site', () => {
  assert.match(html, /data-sf-number="10148"/);
  assert.equal(/[0-9a-f]{64}/i.test(html), false, 'no token is written into the page');
  assert.equal(/https?:\/\//.test(html), false, 'no outside address');
  assert.equal(/<script/.test(html), false, 'no script of its own: the shell brings it');
});

test('18.1 · both languages draw the page in their own words', () => {
  const en = draw({ lang: 'en', number: '1' });
  assert.ok(en.includes(thanksWords('en').number));
  assert.ok(html.includes(thanksWords('ar').number));
  assert.ok(en.includes('Order number'));
  assert.ok(html.includes('رقم الطلب'));
});

test('18.6 · the closed page and the order are both drawn by the script, from the words on the region', () => {
  assert.match(html, /data-sf-thanks-order hidden/);
  assert.match(html, /data-sf-thanks-closed hidden/);
  assert.ok(html.includes(`data-sf-say-closed="${thanksWords('ar').closed}"`));
});

test("18.1 · the three steps come with the page, in the page's language", () => {
  assert.equal(statusWords('en').steps.length, 3);
  assert.equal(statusWords('ar').steps.length, 3);
  const steps = JSON.parse(html.match(/data-sf-steps="([^"]*)"/)[1].replace(/&quot;/g, '"'));
  assert.deepEqual(steps.map((one) => one.say), statusWords('ar').steps.map((one) => one.say));
});
