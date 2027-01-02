// track-csp: الهيدر لكل تركيبة = القايمة المكتوبة، وخانة فاضية = مفيش سطر.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADS_EXTRA, TRACK, trackCsp } from '../../storefront/lib/track-csp.js';
import { policyFor } from '../../storefront/server/respond.js';

test('28.3c · meta only, everything, and nothing — each gets its own written lines', () => {
  const none = trackCsp({});
  assert.deepEqual(none, []); // ok — nothing configured, nothing added
  const meta = trackCsp({ meta: '1234567890123456' });
  assert.ok(meta[0].startsWith("script-src 'self' https://connect.facebook.net/en_US/fbevents.js")); // ok — by path, not by domain
  assert.ok(meta.some((l) => l.startsWith('img-src') && l.includes('https://www.facebook.com/tr/'))); // ok — the pixel endpoint is in img-src
  const all = trackCsp({
    meta: '1',
    ga4: 'G-ABC123XYZ',
    tiktok: 'CABCDEF1234567890',
    clarity: 'abcdef1234',
    ads: 'AW-123456789',
  });
  const joined = all.join(' ');
  for (const k of Object.keys(TRACK)) {
    assert.ok(joined.includes(TRACK[k].script[0]), k + ' is missing from the header'); // ok — every live platform is there
  }
  for (const u of ADS_EXTRA) assert.ok(joined.includes(u)); // ok — the ad conversions ride along with ads
  // ولا دومين مفتوح: مفيش `*` ولا `https:` في سطور التتبّع
  assert.ok(!joined.includes('*')); // ok — no wildcard
  assert.ok(!/script-src[^;]*https:(\s|;|$)/.test(joined)); // ok — no bare https: in script-src
});

test('28.3d · the header itself carries the lines, and nothing is added when nothing is on', () => {
  const off = policyFor('home', {});
  assert.ok(!off.includes('facebook')); // ok — no tracking, no facebook in the header
  const on = policyFor('home', {}, { meta: '1234567890123456' });
  assert.ok(on.includes('https://connect.facebook.net/en_US/fbevents.js')); // ok — the path is in script-src
  assert.ok(on.includes("default-src 'self'")); // ok — the base policy is still there
  const all = policyFor('home', {}, {
    meta: '1',
    ga4: 'G-ABC123XYZ',
    tiktok: 'CABCDEF1234567890',
    clarity: 'abcdef1234',
  });
  for (const k of Object.keys(TRACK)) assert.ok(all.includes(TRACK[k].script[0]), k + ' missing from the header'); // ok — every live platform
});
