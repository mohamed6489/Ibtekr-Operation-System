// mail-send: نداء Resend واحد — المفتاح والهيدر والتفرقة بين «أعد» و«مافيش فايدة».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mailSend } from '../../supabase/functions/_shared/mail-send.js';

const msg = {
  key: 're_key',
  from: 'Ibtekr <no-reply@ibtekr.club>',
  to: 'salma@example.com',
  subject: 'طلبك',
  html: '<p>أهلاً</p>',
  text: 'أهلاً',
  idempotencyKey: 'shop-mail-12',
};

function fake(answer) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return answer;
  };
  return { calls, fetchImpl };
}

test('27.1a · one call, the idempotency key, and the key stays out of the body', async () => {
  const f = fake({ status: 200, json: async () => ({ id: 'em_1' }) });
  const r = await mailSend({ ...msg, fetchImpl: f.fetchImpl });
  assert.equal(r.ok, true); // ok — sent
  assert.equal(r.id, 'em_1');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://api.resend.com/emails');
  assert.equal(f.calls[0].init.headers['idempotency-key'], 'shop-mail-12'); // ok — the retry is not a second mail
  assert.equal(f.calls[0].init.headers.authorization, 'Bearer re_key');
  assert.ok(!JSON.stringify(JSON.parse(f.calls[0].init.body)).includes('re_key')); // المفتاح في الهيدر مش في الجسم
});

test('27.1b · a lost reply is a retry, a bad address is not', async () => {
  const lost = fake({ status: 0 });
  const thrown = {
    fetchImpl: async () => {
      throw new Error('socket');
    },
  };
  const a = await mailSend({ ...msg, fetchImpl: thrown.fetchImpl });
  assert.equal(a.ok, false);
  assert.equal(a.why, 'network'); // ok — a lost reply comes back as a retry, never as «sent»
  void lost;
  const refused = await mailSend({
    ...msg,
    fetchImpl: fake({ status: 422, json: async () => ({ message: 'bad to' }) }).fetchImpl,
  });
  assert.equal(refused.why, 'refused');
  const busy = await mailSend({ ...msg, fetchImpl: fake({ status: 429, json: async () => ({}) }).fetchImpl });
  assert.equal(busy.why, 'busy');
  const down = await mailSend({ ...msg, fetchImpl: fake({ status: 503, json: async () => ({}) }).fetchImpl });
  assert.equal(down.why, 'server');
});

test('27.1c · a message with no key or no address is never sent', async () => {
  const f = fake({ status: 200, json: async () => ({ id: 'x' }) });
  const r = await mailSend({ ...msg, to: '', fetchImpl: f.fetchImpl });
  assert.equal(r.ok, false);
  assert.equal(r.why, 'missing'); // ok — nothing goes out half-built
  assert.equal(f.calls.length, 0);
});
