// pixels: خانة فاضية = ولا طلب · الصفحات الممنوعة · الشكر بـfresh بس · والشراء مرة واحدة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowed, EVENTS, live, purchase, queue, scripts } from '../../storefront/src/js/pixels.js';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('28.3a · an empty field asks for nothing, and every script is a path on its own domain', () => {
  const ids = live({ both: { meta: '1234567890123456', ga4: '', tiktok: 'CABCDEF1234567890' } });
  assert.deepEqual(Object.keys(ids).sort(), ['meta', 'tiktok']); // ok — the empty one is not there
  const urls = scripts(ids);
  assert.equal(urls.length, 2); // ok — two scripts, not three
  assert.ok(urls[0].startsWith('https://connect.facebook.net/en_US/fbevents.js')); // ok — a path, not a bare domain
  assert.ok(urls[1].startsWith('https://analytics.tiktok.com/i18n/pixel/'));
  assert.equal(scripts({}).length, 0); // ok — nothing configured, nothing loaded
});

test('28.3b · the six banned pages load nothing, and thanks only on the first open', () => {
  for (const p of ['checkout', 'login', 'account', 'track', 'forms', 'preview']) {
    assert.equal(allowed({ page: p }), false, p + ' must not load the pixels'); // ok — banned
  }
  assert.equal(allowed({ page: 'thanks', fresh: true }), true); // ok — first open
  assert.equal(allowed({ page: 'thanks', fresh: false }), false); // ok — a second open is nothing
  assert.equal(allowed({ page: 'home' }), true); // ok — the public pages
});

test('28.1ج · events wait in a queue, and a purchase happens once', () => {
  const q = queue();
  q.push({ name: 'PageView' });
  q.push({ name: 'made_up' });
  assert.equal(q.size(), 1); // ok — only the written events queue
  assert.deepEqual(q.take().map((e) => e.name), ['PageView']); // ok — taken once
  assert.equal(q.size(), 0);
  assert.ok(EVENTS.includes('Purchase'));
  const one = purchase({ order: { number: '231045', total: 4920 }, fresh: true });
  assert.equal(one.event_id, 'order-231045'); // ok — the same id the server sends
  assert.equal(purchase({ order: { number: '231045' }, fresh: false }), null); // ok — five opens, one purchase
});

test('28.3e · the page loads pixels.js — the built file is the source, and it is not track.js', () => {
  const manifest = JSON.parse(readFileSync(join(repo, 'storefront/public/_sf/manifest.json'), 'utf8'));
  const served = manifest['pixels.js'];
  assert.ok(served, 'pixels.js is not in the manifest'); // ok — the page can ask for it
  assert.equal(
    readFileSync(join(repo, 'storefront/public/_sf', served), 'utf8'),
    readFileSync(join(repo, 'storefront/src/js/pixels.js'), 'utf8'),
  ); // ok — the served copy is the source
  // و`track.js` فضل بتاع صفحة «تتبع أوردر»: الاتنين موجودين، ومش نفس الملف
  const track = manifest['track.js'];
  assert.ok(track && track !== served); // ok — two different files, two different pages
  assert.ok(readFileSync(join(repo, 'storefront/src/js/track.js'), 'utf8').includes('SF-036')); // ok — track.js is still the order-tracking page
});
