import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, smoke, smokeText } from '../../tools/storefront/smoke.mjs';
// 43.4 · `smoke.mjs` بيمسك 12 كسر مزروع، كل واحد باسمه.
const GOOD = {
  mode: async () => ({ live: true }),
  platform: async () => 'system',
  trialSecrets: async () => 0,
  workersDev: async () => false,
  previewOpen: async () => false,
  oldSiteLocked: async () => true,
  numbersFresh: async () => true,
  stageLeft: async () => 0,
  orderPath: async () => true,
  mailSender: async () => true,
  sitemap: async () => 200,
  speedMs: async () => 1200,
};
// كسر واحد لكل فحص — بنفس اسمه
const BREAKS = [
  ['live', { mode: async () => ({ live: false }) }],
  ['platform', { platform: async () => 'woo' }],
  ['trial-secrets', { trialSecrets: async () => 3 }],
  ['workers-dev', { workersDev: async () => true }],
  ['preview', { previewOpen: async () => true }],
  ['old-site', { oldSiteLocked: async () => false }],
  ['catalog-numbers', { numbersFresh: async () => false }],
  ['no-stage', { stageLeft: async () => 2 }],
  ['order-path', { orderPath: async () => false }],
  ['mail', { mailSender: async () => false }],
  ['sitemap', { sitemap: async () => 404 }],
  ['speed', { speedMs: async () => 9000 }],
];

test('43.4أ · كله سليم: 12/12', async () => {
  const out = await smoke(GOOD);
  assert.equal(out.ok, true, 'وقع: ' + out.broken.join(' · '));
  assert.equal(out.results.length, 12);
});

test('43.4ب · 12 كسر مزروع، كل واحد بيتمسك باسمه', async () => {
  for (const [name, patch] of BREAKS) {
    const out = await smoke({ ...GOOD, ...patch });
    assert.equal(out.ok, false, 'الكسر في ' + name + ' مامتسكش');
    assert.deepEqual(out.broken, [name], 'اتمسك ' + out.broken.join(',') + ' بدل ' + name);
    assert.ok(out.results.find((r) => r.name === name).why.length > 0, name + ': مفيش سبب');
  }
  assert.equal(BREAKS.length, 12);
});

test('43.4ج · دالة بترمي = فحص واقع بسبب، مش انفجار', async () => {
  const out = await smoke({
    ...GOOD,
    sitemap: async () => {
      throw new Error('timeout');
    },
  });
  assert.equal(out.ok, false);
  assert.equal(out.results.find((r) => r.name === 'sitemap').why, 'timeout');
  const text = smokeText(out);
  assert.ok(text.includes('✗ sitemap'));
  assert.ok(!/@|\b\d{7,}\b/.test(text));
});
