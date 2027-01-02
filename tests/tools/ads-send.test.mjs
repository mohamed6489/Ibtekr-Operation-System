// ads-send: توكن المنصة في مكانها، ومفيش نداء من غير توكن، والفشل بيرجّع السبب.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adsSend } from '../../supabase/functions/_shared/ads-send.js';

const calls = [];
const fake = (status = 200, text = '{"ok":true}') => async (url, opts) => {
  calls.push({ url, opts });
  return { ok: status < 400, status, text: async () => text };
};

test('28.1ح · each platform puts its token where it belongs', async () => {
  calls.length = 0;
  const ok = await adsSend({
    platform: 'meta',
    url: 'https://graph.facebook.com/v21.0/123/events',
    body: { a: 1 },
    token: 'T',
    fetchImpl: fake(),
  });
  assert.equal(ok.ok, true); // ok — sent
  assert.ok(calls[0].url.includes('access_token=T')); // ok — meta in the query
  await adsSend({
    platform: 'tiktok',
    url: 'https://business-api.tiktok.com/open_api/v1.3/event/track/',
    body: {},
    token: 'K',
    fetchImpl: fake(),
  });
  assert.equal(calls[1].opts.headers['access-token'], 'K'); // ok — tiktok in a header
  assert.ok(!calls[1].url.includes('K')); // ok — and not in the url
  await adsSend({
    platform: 'ga4',
    url: 'https://www.google-analytics.com/mp/collect',
    body: {},
    token: 'G',
    fetchImpl: fake(),
  });
  assert.ok(calls[2].url.includes('api_secret=G')); // ok — ga4 in the query
});

test('28.1ط · no token means no call at all', async () => {
  calls.length = 0;
  const r = await adsSend({ platform: 'meta', url: 'https://x', body: {}, token: '', fetchImpl: fake() });
  assert.equal(r.ok, false);
  assert.equal(r.why, 'missing'); // ok — nothing was sent
  assert.equal(calls.length, 0); // ok — no request left the process
});

test('28.1ى · a refusal comes back with the platform reason, and a network drop is its own word', async () => {
  const bad = await adsSend({
    platform: 'meta',
    url: 'https://x',
    body: {},
    token: 'T',
    fetchImpl: fake(500, '{"error":{"message":"boom"}}'),
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 500); // ok — the status is kept
  assert.ok(bad.why.includes('boom')); // ok — the reason is the platform's
  const drop = await adsSend({
    platform: 'meta',
    url: 'https://x',
    body: {},
    token: 'T',
    fetchImpl: async () => {
      throw new Error('net');
    },
  });
  assert.equal(drop.why, 'network'); // ok — a dropped call is not a refusal
});
