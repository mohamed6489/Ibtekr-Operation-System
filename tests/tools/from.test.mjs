// from: آخِر زيارة إعلان بتكسب وبتفضل 30 يوم، والزيارة العادية مابتمسحهاش.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEEP, merge, read, remember } from '../../storefront/src/js/from.js';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('28.7a · a meta, a google and a tiktok click are each read, and the platform is named', () => {
  assert.equal(read('?fbclid=abc').platform, 'meta'); // ok — meta
  assert.equal(read('?gclid=x&utm_source=google').platform, 'google'); // ok — google
  assert.equal(read('?ttclid=t').platform, 'tiktok'); // ok — tiktok
  assert.equal(read('?utm_source=newsletter').ad, false); // ok — not an ad click
  assert.equal(read('?fbclid=abc').click.fbclid, 'abc'); // ok — the click id is kept
});

test('28.7b · an ad visit wins and stays; an ordinary visit never erases it', () => {
  const now = 1_700_000_000_000;
  const ad = merge(null, read('?fbclid=abc&utm_campaign=spring'), now);
  assert.equal(ad.platform, 'meta');
  assert.equal(ad.utm.utm_campaign, 'spring'); // ok — the campaign comes with it
  const organic = merge(ad, read('?utm_source=newsletter'), now + 1000);
  assert.equal(organic, null); // ok — an ordinary visit changes nothing
  const later = merge(ad, read('?gclid=g1'), now + 2000);
  assert.equal(later.platform, 'google'); // ok — the newer ad wins
});

test('28.7c · after 30 days the old ad is dead, and a plain visit does not revive it', () => {
  const now = 1_700_000_000_000;
  const ad = { platform: 'meta', click: { fbclid: 'a' }, utm: {}, ad: true, at: now };
  assert.equal(merge(ad, read(''), now + KEEP - 1), null); // ok — still inside the 30 days
  assert.equal(merge(ad, read(''), now + KEEP + 1), null); // ok — expired and nothing to store
  const after = merge(ad, read('?utm_source=x'), now + KEEP + 1);
  assert.equal(after.utm.utm_source, 'x'); // ok — the dead ad is gone, the new ordinary visit is what is stored
  const store = {
    data: {},
    getItem(k) {
      return this.data[k] || null;
    },
    setItem(k, v) {
      this.data[k] = v;
    },
  };
  remember({ search: '?fbclid=z', store, now });
  const back = remember({ search: '?utm_source=x', store, now: now + 1000 });
  assert.equal(back.platform, 'meta'); // ok — the ad is still what the order will carry
});

test('28.7d · the file the page loads is the file I wrote', () => {
  const manifest = JSON.parse(readFileSync(join(repo, 'storefront/public/_sf/manifest.json'), 'utf8'));
  const served = manifest['from.js'];
  assert.ok(served, 'from.js is not in the manifest'); // ok — the page can ask for it
  const src = readFileSync(join(repo, 'storefront/src/js/from.js'), 'utf8');
  const built = readFileSync(join(repo, 'storefront/public/_sf', served), 'utf8');
  assert.equal(built, src); // ok — the served copy is the source, byte for byte
});
