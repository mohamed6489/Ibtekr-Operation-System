// acts/ads: بياخد الصفوف المستحقة، بيبعت رسالة كل منصة، وبيسجّل النتيجة — والتجربة مابتناديش حاجة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adsAct } from '../../supabase/functions/store-events/acts/ads.js';
import * as ads from '../../storefront/lib/store-ads.js';

function deps(rows, { book, answer = { ok: true } } = {}) {
  const calls = { take: [], order: [], done: [], send: [] };
  const db = {
    takeEvents: async (most) => {
      calls.take.push(most);
      return rows;
    },
    eventOrder: async (id) => {
      calls.order.push(id);
      return book;
    },
    doneEvent: async (id, state, why) => {
      calls.done.push([id, state, why]);
      return 1;
    },
  };
  const send = async (m) => {
    calls.send.push(m);
    return answer;
  };
  return {
    calls,
    run: (o) =>
      adsAct({ db, send, build: ads, site: 'https://ibtekr.club', token: { meta: 't', tiktok: 'k', ga4: 'g' } }, o),
  };
}

const book = {
  number: '231045',
  value: 4920,
  at: '2026-12-29T10:00:00Z',
  pixels: { meta: '1234567890123456', tiktok: 'CABCDEF1234567890', ga4: 'G-ABC123XYZ' },
  order: { to: { email: 'salma@example.com', phone: '01012345678' } },
  from: { fbp: 'fb.1.1', ua: 'Mozilla/5.0', url: 'https://ibtekr.club/ar/' },
};

test('28.1e · one event row per platform, one send each, all with the same event id', async () => {
  const d = deps([
    { id: 1, order_id: 428001, platform: 'meta', event_id: 'order-231045', state: 'sending' },
    { id: 2, order_id: 428001, platform: 'tiktok', event_id: 'order-231045', state: 'sending' },
    { id: 3, order_id: 428001, platform: 'ga4', event_id: 'order-231045', state: 'sending' },
  ], { book });
  const out = await d.run({ most: 20 });
  assert.deepEqual(out, { taken: 3, sent: 3, failed: 0, trial: 0 }); // ok — three sent
  assert.equal(d.calls.send.length, 3); // ok — one call per platform
  assert.equal(d.calls.send[0].body.data[0].event_id, 'order-231045'); // ok — the same event id the browser sends
  assert.equal(d.calls.send[1].body.data[0].event_id, 'order-231045'); // ok — and TikTok gets it too
  assert.equal(d.calls.send[2].body.client_id, 'order-231045'); // ok — GA4 carries it as the client id
  assert.equal(d.calls.send[2].body.events[0].params.transaction_id, '231045'); // ok — and the order number
  assert.equal(d.calls.send[0].body.data[0].event_name, 'Purchase');
  assert.ok(d.calls.send[0].url.includes('1234567890123456'));
  // والمفاتيح: مشفّرة، ومفيش اسم ولا عنوان
  const ud = d.calls.send[0].body.data[0].user_data;
  assert.match(ud.em[0], /^[0-9a-f]{64}$/); // ok — hashed
  assert.ok(!JSON.stringify(d.calls.send).includes('salma@example.com')); // ok — nothing in clear
});

test('28.1و · a refused platform marks the row failed with its reason, and the next one still goes', async () => {
  const d = deps([
    { id: 5, order_id: 428001, platform: 'meta', event_id: 'order-231045', state: 'sending' },
    { id: 6, order_id: 428001, platform: 'ga4', event_id: 'order-231045', state: 'sending' },
  ], { book, answer: { ok: false, why: 'meta 500' } });
  const out = await d.run({});
  assert.equal(out.failed, 2); // ok — both reported failed
  assert.deepEqual(d.calls.done[0], [5, 'failed', 'meta 500']); // ok — the platform's own reason
});

test('28.9ب · in trial nothing is called at all', async () => {
  const d = deps([{ id: 9, order_id: 428001, platform: 'meta', event_id: 'order-231045', state: 'trial' }], { book });
  const out = await d.run({});
  assert.equal(out.trial, 1); // ok — counted as trial
  assert.equal(d.calls.send.length, 0); // ok — no call
});
