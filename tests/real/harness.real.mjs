// The harness itself (`npm run real`): what the journeys lean on works the way the live system does, whatever the
// packages do with it. A red line here is a fault of tools/storefront/real, and never of the shop.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { KEYS, outsideOf } from '../../tools/storefront/real/host.mjs';
import { human, realShop } from '../../tools/storefront/real/shop.mjs';
import { one } from './behind.mjs';

const SITE = 'http://localhost:1';
const VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const LIVE_TOKEN = /^[\w.-]{1,2048}$/; // what the design's door takes for a token today (_shared/design-turnstile.js)

let shop;
before(async () => {
  shop = await realShop();
});
after(() => shop?.close());

test('H1 · the database calls a function, and a journey carries the call there', async () => {
  const body = { action: 'mail' };
  const headers = { 'Content-Type': 'application/json', 'X-Sync-Secret': KEYS.sync };
  const call = "select net.http_post(url := 'https://a.test/functions/v1/store-events', headers := $1, body := $2)";
  await shop.sql(call, [headers, body]);
  const sent = await one(shop, "select headers, body from net.sent where url like '%/store-events'");
  assert.deepEqual(sent, { headers, body });
  const candidate = sent.headers['X-Sync-Secret'];
  assert.equal((await one(shop, 'select public.sync_secret_matches($1) as ok', [candidate])).ok, true);
  assert.equal((await one(shop, "select public.sync_secret_matches('another') as ok")).ok, false);
  const refused = await shop.knock('store-events', sent.body, {});
  assert.equal(refused.status, 401, 'a call without the secret went in');
  assert.equal((await shop.knock('nobody-wrote-this', body)).status, 404);
});

test('H2 · the services outside answer as themselves', () => {
  const outside = outsideOf(SITE);
  const ask = (url, body) => outside.answer(url, 'POST', body);
  const events = JSON.stringify({ data: [{}, {}] });
  assert.equal(ask('https://graph.facebook.com/v21.0/12345/events', events).events_received, 2);
  assert.match(ask('https://graph.facebook.com/v21.0/12345/messages', '{}').messages[0].id, /^wamid\./);
  assert.equal(ask('https://business-api.tiktok.com/open_api/v1.3/event/track/', '{}').code, 0);
  assert.match(ask('https://api.resend.com/emails', '{}').id, /^[0-9a-f-]{36}$/);
  assert.equal(outside.asked.length, 4);
});

test('H3 · a token of the human check looks like a real one, and is good once', () => {
  const outside = outsideOf(SITE);
  const token = human('code_send');
  assert.match(token, LIVE_TOKEN);
  const ask = () => outside.answer(VERIFY, 'POST', String(new URLSearchParams({ response: token })));
  assert.deepEqual(ask(), { success: true, action: 'code_send', hostname: 'localhost' });
  assert.equal(ask().success, false);
});

test('H4 · the shop knows where it is, and where the system is', async () => {
  assert.deepEqual(await shop.sql('select live, site, ops from public.shop_mode'), [
    { live: false, site: shop.url, ops: 'http://localhost:4173' },
  ]);
});
