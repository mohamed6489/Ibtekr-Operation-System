// 28.3و — الوسم على الصفحة اللي بتترسم، مش على الدالة: القشرة هي اللي بتحط السكريبت أو لأ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headBits } from '../../storefront/ui/head.js';

const site = { site: 'https://ibtekr.club', track: { meta: '1234567890123456' } };
const render = (kind, extra = {}) =>
  headBits({ page: { title: 't', kind, ...extra }, site, lang: 'ar', url: 'https://ibtekr.club/ar/' });

test('28.3و · the shell puts the pixel on the public pages and never on the six banned ones', () => {
  for (const kind of ['home', 'shop', 'product', 'search', 'posts', 'post', 'cart']) {
    assert.ok(render(kind).includes('data-track'), kind + ' should carry the pixel'); // ok — a public page carries it
  }
  for (const kind of ['checkout', 'login', 'account', 'track', 'forms', 'preview']) {
    assert.ok(!render(kind).includes('data-track'), kind + ' must not carry the pixel'); // ok — banned
  }
});

test('28.3و٢ · thanks carries it on the first open only, and no ids means no tag at all', () => {
  assert.ok(render('thanks', { fresh: true }).includes('data-track')); // ok — the first open
  assert.ok(!render('thanks', { fresh: false }).includes('data-track')); // ok — the second open has no tag, so no second Purchase
  const empty = headBits({
    page: { title: 't', kind: 'home' },
    site: { site: 'https://ibtekr.club' },
    lang: 'ar',
    url: 'x',
  });
  assert.ok(!empty.includes('data-track')); // ok — nothing configured, nothing printed
  assert.ok(render('home').includes("data-track='{&quot;meta&quot;:&quot;1234567890123456&quot;}'")); // ok — the ids ride on the tag, escaped
});
