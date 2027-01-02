// 29.8 · `POST /api/count` من المتصفح = 404 (الفعل الداخلي مش في جدول الـWorker)، والـ404 بيتعدّ في الذاكرة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS } from '../../storefront/server/api.js';
import { notFound } from '../../storefront/server/respond.js';

test('29.8 · الفعل `count` مش في جدول الـWorker — المتصفح بياخد 404', () => {
  assert.equal(ACTIONS.has('count'), false); // ok — the internal action is not reachable from the browser
  assert.equal(ACTIONS.has('form'), true); // ok — the public one is
});

test('29.6هـ · كل 404 بيتعدّ مرة، والإرسال بيتسلّم لـwaitUntil', async () => {
  const noted = [];
  const waited = [];
  const seen = {
    note: (p) => noted.push(p),
    flush: (ctx) => {
      waited.push(ctx);
      return 1;
    },
  };
  const ctx = { waitUntil: () => {} };
  const res = await notFound({
    env: { SITE: 'https://ibtekr.club' },
    site: { name: 'ابتكر' },
    lang: 'ar',
    path: '/ar/nope/',
    head: true,
    seen,
    ctx,
  });
  assert.equal(res.status, 404);
  assert.deepEqual(noted, ['/ar/nope/']); // ok — the path that missed is the one counted
  assert.equal(waited.length, 1); // ok — the send is handed to the context, not awaited here
  assert.equal(waited[0], ctx);
});

test('29.6هـ · من غير عدّاد، الصفحة زي ما هي', async () => {
  const res = await notFound({
    env: { SITE: 'https://ibtekr.club' },
    site: { name: 'ابتكر' },
    lang: 'ar',
    path: '/ar/x/',
    head: true,
  });
  assert.equal(res.status, 404); // ok — no counter, no crash
});
