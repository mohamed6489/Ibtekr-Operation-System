// 29.6د · 29.6هـ — عدّ الـ404 في الـWorker: الحد، وإن الصفحة مابتستناش، وإن الممنوع مايدخلش.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSeen, seenPath } from '../../storefront/server/seen.js';

test('29.6 · الإيميل والتليفون والمفتاح وحساب/دفع مايدخلوش العدّاد', () => {
  for (
    const bad of [
      '/ar/x/salma@example.com/',
      '/ar/order/01012345678/',
      '/ar/p/ABCDEF1234567890XYZ9/',
      '/en/my-account/',
      '/ar/checkout/',
    ]
  ) {
    assert.equal(seenPath(bad), null, bad); // ok — never counted
  }
  assert.equal(seenPath('/ar/product-category/ورق/?utm=fb'), '/ar/product-category/ورق/'); // ok — query stripped
});

test('29.6د · 10,000 عنوان مختلف: العدّاد ماعدّاش حده والصفحة ماتأخرتش', () => {
  const sent = [];
  const seen = makeSeen({
    now: () => 1_800_000_000_000,
    send: async (rows) => {
      sent.push(rows);
    },
  });
  const started = Date.now();
  for (let i = 0; i < 10000; i += 1) seen.note(`/ar/p/${i}/`);
  const spent = Date.now() - started;
  assert.ok(seen.size() <= 2000, 'the counter holds ' + seen.size()); // ok — the cap holds
  assert.ok(spent < 2000, 'noting 10,000 paths took ' + spent + 'ms'); // ok — the page is not slowed
  assert.equal(sent.length, 0); // ok — nothing is sent from inside the request
});

test('29.6هـ · أول زيارة بعد دقيقة بتبعت مرة واحدة، واللي بعدها في نفس الدقيقة لأ', () => {
  let at = 1_800_000_000_000;
  const sent = [];
  const seen = makeSeen({
    now: () => at,
    send: async (rows) => {
      sent.push(rows);
    },
  });
  seen.note('/ar/a/');
  seen.note('/ar/b/');
  const waited = [];
  const ctx = { waitUntil: (p) => waited.push(p) };
  assert.equal(seen.flush(ctx), 2); // ok — two rows went out
  assert.equal(waited.length, 1); // ok — the work is handed to waitUntil, not awaited
  assert.equal(seen.flush(ctx), 0); // ok — same minute, nothing sent
  at += 61_000;
  seen.note('/ar/c/');
  assert.equal(seen.flush(ctx), 3); // ok — the next minute sends again
});
