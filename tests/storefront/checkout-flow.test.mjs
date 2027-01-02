// SF-018 · the press flow's rules, the half that can be held without a browser: every answer `place` can give
// becomes the sentence the page says, and the page either stops for the visitor or presses again with the same key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextOf, verdictOf } from '../../storefront/src/js/checkout.js';

test('18.1 · the order made is the only answer that moves the page on', () => {
  assert.equal(verdictOf(200, { ok: true, order: { number: 10148, token: 'abc' } }), 'done');
  assert.equal(nextOf('done'), 'done');
  assert.equal(verdictOf(200, { ok: true }), 'failed', 'a 200 with no order is not an order');
});

test('18.9 · the human check, the price that moved and the order already made each stop the press', () => {
  assert.equal(verdictOf(403, { error: 'human' }), 'human');
  assert.equal(verdictOf(409, { error: 'changed', quote: {} }), 'changed');
  assert.equal(verdictOf(409, { error: 'twice', id: null }), 'twice');
  for (const word of ['human', 'changed', 'twice']) assert.equal(nextOf(word), 'stop', word + ' waits for the visitor');
});

test("18.15 · a code used before and a field that was wrong stop the press, the field the visitor's to fix", () => {
  assert.equal(verdictOf(409, { error: 'used', codes: ['SAVE10'] }), 'used');
  assert.equal(nextOf('used'), 'again', 'the codes go, and the same key presses again');
  assert.equal(verdictOf(400, { error: 'bad_request', field: 'street' }), 'field');
  assert.equal(nextOf('field'), 'stop');
});

test('18.4 · too many tries and a busy key keep the same key and press again', () => {
  assert.equal(verdictOf(429, { error: 'too_many', wait: 3 }), 'too_many');
  assert.equal(verdictOf(429, { error: 'human' }), 'human', 'the limits can ask for the check too');
  assert.equal(verdictOf(503, { error: 'busy' }), 'busy');
  for (const word of ['too_many', 'busy']) assert.equal(nextOf(word), 'again');
});

test('18.4 · a lost answer or a failure is pressed again with the same key', () => {
  assert.equal(verdictOf(500, { error: 'failed' }), 'failed');
  assert.equal(verdictOf(0, {}), 'failed', 'no answer at all reads as a failure');
  assert.equal(verdictOf(502, null), 'failed', 'an answer that is not there is a failure, not a crash');
  assert.equal(nextOf('failed'), 'again');
});

test('18.2 · every refusal the contract names has a word of its own', () => {
  const words = ['human', 'changed', 'twice', 'used', 'too_many', 'busy', 'failed'];
  const status = { human: 403, too_many: 429, busy: 503 };
  for (const error of words) {
    const word = verdictOf(status[error] || 409, { error });
    assert.equal(word, error, error + ' has its own sentence');
  }
});

test('18.1 · every refusal `place` can answer with has a word on the page', async () => {
  const { readFile } = await import('node:fs/promises');
  const file = new URL('../../supabase/functions/store-checkout/acts/place.js', import.meta.url);
  const source = await readFile(file, 'utf8');
  const pairs = [...source.matchAll(/status: (\d{3}), error: '([a-z_]+)'/g)].map((m) => [Number(m[1]), m[2]]);
  assert.ok(pairs.length >= 6, 'the act names its refusals');
  for (const [status, error] of pairs) {
    const body = { error };
    if (error === 'bad_request') body.field = 'street';
    const word = verdictOf(status, body);
    if (error === 'failed') assert.equal(word, 'failed', 'a failure is the failure word');
    else assert.notEqual(word, 'failed', status + ' ' + error + ' has a sentence of its own');
  }
});

test('18.1 · money is printed with two decimals, a zero in the last place included', async () => {
  const { money } = await import('../../storefront/src/js/checkout-draw.js');
  assert.equal(money(3044.4), '3,044.40 EGP', 'one decimal is not money');
  assert.equal(money(3044.45), '3,044.45 EGP');
  assert.equal(money(9998), '9,998.00 EGP');
  assert.equal(money(0), '0.00 EGP');
  assert.equal(money(null), '—', 'a sum that is not there says so');
});
