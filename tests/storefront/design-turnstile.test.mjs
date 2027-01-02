// SF-017 · the Turnstile answer (contract §3.2, 17.9): a solution is good for one action on one host, and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerOk, clientIp, turnstileOk } from '../../supabase/functions/_shared/design-turnstile.js';

/** A Cloudflare answer as it comes: the fields the door reads, and whatever else it carries. */
const answer = (extra = {}) => ({ success: true, action: 'quote', hostname: 'ibtekr.club', ...extra });

test('17.9 · an answer for another action or another host is refused', () => {
  assert.equal(answerOk(answer(), { action: 'quote', hostname: 'ibtekr.club' }), true);
  assert.equal(answerOk(answer({ action: 'form' }), { action: 'quote', hostname: 'ibtekr.club' }), false);
  assert.equal(answerOk(answer({ hostname: 'evil.test' }), { action: 'quote', hostname: 'ibtekr.club' }), false);
  assert.equal(answerOk(answer({ success: false }), { action: 'quote', hostname: 'ibtekr.club' }), false);
  assert.equal(answerOk(null, { action: 'quote' }), false);
  assert.equal(answerOk(answer(), {}), true, 'a door that asks for nothing specific takes the answer as it is');
});

test('17.9 · the door asks Cloudflare once, and never with an empty secret or an empty token', async () => {
  const asked = [];
  const fetchIt = async (url, init) => {
    asked.push(new URLSearchParams(init.body));
    return { json: async () => answer() };
  };
  assert.equal(await turnstileOk({ secret: 's', token: 't', action: 'quote', hostname: 'ibtekr.club' }, fetchIt), true);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].get('action'), 'quote');
  assert.equal(asked[0].get('hostname'), 'ibtekr.club');
  assert.equal(await turnstileOk({ secret: '', token: 't' }, fetchIt), false);
  assert.equal(await turnstileOk({ secret: 's', token: '' }, fetchIt), false);
  assert.equal(asked.length, 1, 'nothing was asked when there was nothing to ask about');
});

test('17.9 · a Cloudflare that answers with something that is not JSON is a refusal, not a crash', async () => {
  const fetchIt = async () => ({
    json: async () => {
      throw new Error('not json');
    },
  });
  assert.equal(await turnstileOk({ secret: 's', token: 't', action: 'quote' }, fetchIt), false);
});

// SF-037 · the design function could not load: `design/index.ts` imports `clientIp` from this file and calls `turnstileOk`
// with its fetch inside the ask. Both are here now, and both are asserted from the shape the function actually calls with.
const call = (headers) => new Request('https://design.ibtekr.club/api', { headers });

test("SF-037 · the caller is Cloudflare's own header, else the hop the proxy appended, and never the one the client wrote", () => {
  assert.equal(clientIp(call({ 'cf-connecting-ip': '41.33.7.9' })), '41.33.7.9');
  assert.equal(
    clientIp(call({ 'cf-connecting-ip': '41.33.7.9', 'x-forwarded-for': '10.0.0.1' })),
    '41.33.7.9',
    'Cloudflare wins over anything else',
  );
  assert.equal(
    clientIp(call({ 'x-forwarded-for': '1.2.3.4, 41.33.7.9' })),
    '41.33.7.9',
    "the leftmost entry is the client's own claim; the last one is the proxy's",
  );
  assert.equal(clientIp(call({})), '', 'no address is an empty answer, not a made-up one');
  assert.equal(clientIp(call({ 'x-forwarded-for': '  ,  ' })), '', 'a chain of blanks is no address');
});

test('SF-037 · the ask carries the address it was given, and says nothing at all when it has none', async () => {
  const asked = [];
  const fetchIt = async (url, init) => {
    asked.push(new URLSearchParams(init.body));
    return { json: async () => answer() };
  };
  await turnstileOk({ secret: 's', token: 't', action: 'design', hostname: 'ibtekr.club', ip: '41.33.7.9' }, fetchIt);
  assert.equal(asked[0].get('remoteip'), '41.33.7.9');
  await turnstileOk({ secret: 's', token: 't', action: 'design', hostname: 'ibtekr.club', ip: '' }, fetchIt);
  assert.equal(
    asked[1].has('remoteip'),
    false,
    'an empty address is not sent as the word "undefined" or as an empty field',
  );
  await turnstileOk({ secret: 's', token: 't', ip: '' }, fetchIt);
  assert.equal(asked[2].has('action'), false, 'and an action nobody asked for is not sent either');
});

test('SF-037 · the fetch the function hands in is the fetch that is used', async () => {
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push(new URLSearchParams(init.body));
    return { json: async () => answer({ action: 'design' }) };
  };
  assert.equal(
    await turnstileOk({ secret: 's', token: 't', action: 'design', hostname: 'ibtekr.club', fetchImpl }),
    true,
  );
  assert.equal(asked.length, 1, 'the call shape design/index.ts uses reaches Cloudflare once');
});
