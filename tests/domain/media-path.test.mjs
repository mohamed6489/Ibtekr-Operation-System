// SF-026 §2–§3 · the one shape a picture's address may have, and the one line an upload is signed with.
// 26.4: fifteen addresses that must never reach the bucket; 26.3's line: a signature that covers the address, the size,
// the type and the minute, so any changed byte or a late request fails it; and the type read from the bytes, not the name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HERE = new URL('../../storefront/lib/media-path.js', import.meta.url);
const SHARED = new URL('../../supabase/functions/_shared/media-path.js', import.meta.url);
const PANEL = new URL('../../app/js/pages/store-lib-media-path.js', import.meta.url);
const src = readFileSync(HERE, 'utf8');
const M = new Function(src + '\nreturn globalThis.IBMediaPath;')();
const SECRET = 'secret-for-the-test';

test('26.4 · fifteen addresses that are not a picture, and none of them has a shape', () => {
  const bad = [
    '/wp-content/uploads/2026/01/../../../etc/passwd',
    '/media/2027/01/../../../secret.webp',
    '/wp-content/uploads/2026/01/%2e%2e%2fsecret.jpg',
    '/media/2027/01/%2e%2e.webp',
    '//media/2027/01/x-0123abcd.webp',
    '/media//2027/01/x-0123abcd.webp',
    'https://elsewhere.example/media/2027/01/x-0123abcd.webp',
    '/wp-content/uploads/wc-logs/x.log',
    '/wp-content/uploads/2026/01/woocommerce_uploads/a.zip',
    '/media/backup.sql',
    '/wp-content/uploads/2026/01/shell.php',
    '/media/2027/01/x-0123abcd.webp.html',
    '/media/social/not-a-uuid.webp',
    '/wp-content/uploads/2026/1/x.jpg',
    '/media/2027/01/x-0123abcd.svg',
  ];
  for (const one of bad) assert.equal(M.shapeOf(one), null, one);
  assert.equal(M.mineOf('/wp-content/uploads/wc-logs/x.log'), true); // under our root: 404, never a page
  assert.equal(M.mineOf('/media/backup.sql'), true);
  assert.equal(M.mineOf('/somewhere/else'), false);
});

test('26.1 · the three shapes, and the original kept beside its sizes', () => {
  assert.equal(M.shapeOf('/wp-content/uploads/2026/12/bamboo-01.jpg'), 'upload');
  assert.equal(M.shapeOf('/media/2027/01/bamboo-set-0123abcd.webp'), 'media');
  assert.equal(M.shapeOf('/media/2027/01/bamboo-set-0123abcd-640.webp'), 'media');
  assert.equal(M.shapeOf('/media/2027/01/bamboo-set-0123abcd-full.webp'), 'media');
  assert.equal(M.shapeOf('/media/social/6f1c2a3e-1111-4222-8333-444455556666.webp'), 'social');
  assert.equal(M.shapeOf('/wp-content/uploads/2026/12/ibtekr-vendor-contract-and-pricing.pdf'), 'other');
  assert.equal(
    M.withSize('/media/2027/01/bamboo-set-0123abcd.webp', 640),
    '/media/2027/01/bamboo-set-0123abcd-640.webp',
  );
  assert.equal(
    M.withSize('/media/2027/01/bamboo-set-0123abcd-640.webp', 960),
    '/media/2027/01/bamboo-set-0123abcd-960.webp',
  );
  assert.equal(
    M.withSize('/media/2027/01/bamboo-set-0123abcd.webp', M.FULL),
    '/media/2027/01/bamboo-set-0123abcd-full.webp',
  );
  assert.equal(M.isFull('/media/2027/01/bamboo-set-0123abcd-full.webp'), true);
  assert.equal(M.isFull('/media/2027/01/bamboo-set-0123abcd-640.webp'), false);
});

test('26.2 · the sizes the page writes come from the numbers the row kept, smallest first', () => {
  const rows = [{ w: 1280, h: 853 }, { w: 320, h: 213 }, { w: 640, h: 427 }, { w: null, h: null }];
  assert.equal(M.setOf(rows), '320x213 640x427 1280x853');
  assert.equal(M.setOf([]), '');
  assert.equal(M.setOf(null), '');
  // a row with no numbers is left out rather than turned into a square
  assert.equal(M.setOf([{ w: 640, h: 427 }, { w: 960 }]), '640x427');
});

test('26.3 · the type comes from the bytes: an HTML named .jpg is not a picture', () => {
  const bytes = (...list) => new Uint8Array(list);
  const text = (one) => new TextEncoder().encode(one);
  assert.equal(M.mimeOf(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0)), 'image/jpeg');
  assert.equal(M.mimeOf(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0)), 'image/png');
  assert.equal(M.mimeOf(text('RIFF\u0000\u0000\u0000\u0000WEBPVP8 ')), 'image/webp');
  assert.equal(M.mimeOf(text('GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000')), 'image/gif');
  assert.equal(M.mimeOf(text('\u0000\u0000\u0000\u001cftypavif\u0000\u0000\u0000\u0000')), 'image/avif');
  assert.equal(M.mimeOf(text('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>')), 'image/svg+xml');
  assert.equal(M.mimeOf(text('<!DOCTYPE html><html><body>hi</body></html>')), null);
  assert.equal(M.mimeOf(text('just words, not a picture at all')), null);
  assert.equal(M.mimeOf(new Uint8Array(0)), null);
  assert.equal(M.typeOfName('/media/2027/01/x-0123abcd.webp'), 'image/webp');
});

test('26.3 · the signed line is five parts and nothing else', async () => {
  const parts = { path: '/media/2027/01/bamboo-set-0123abcd-640.webp', size: 2048, type: 'image/webp', until: 1000 };
  assert.equal(M.lineOf(parts), 'ibtekr-media.v1\n/media/2027/01/bamboo-set-0123abcd-640.webp\n2048\nimage/webp\n1000');
  const sign = await M.signOf(SECRET, parts);
  assert.match(sign, /^[0-9a-f]{64}$/);
  assert.equal(await M.signOf(SECRET, parts), sign); // the same line, the same bytes
  assert.deepEqual(await M.checkOf({ ...parts, sign }, SECRET, 900), { ok: true, why: null });
  // every part of the line is covered: change one and the signature no longer fits
  assert.equal(
    (await M.checkOf({ ...parts, sign, path: '/media/2027/01/other-0123abcd-640.webp' }, SECRET, 900)).why,
    'signature',
  );
  assert.equal((await M.checkOf({ ...parts, sign, size: 4096 }, SECRET, 900)).why, 'signature');
  assert.equal((await M.checkOf({ ...parts, sign, type: 'image/png' }, SECRET, 900)).why, 'signature');
  assert.equal((await M.checkOf({ ...parts, sign, until: 1001 }, SECRET, 900)).why, 'signature');
  // a late request is not a request, and a missing secret signs nothing
  assert.equal((await M.checkOf({ ...parts, sign }, SECRET, 1001)).why, 'time');
  assert.equal((await M.checkOf({ ...parts, sign }, '', 900)).why, 'secret');
  assert.equal((await M.checkOf({ ...parts, sign: null }, SECRET, 900)).why, 'missing');
  assert.equal((await M.checkOf({ ...parts, sign, size: M.MAX_BYTES + 1 }, SECRET, 900)).why, 'size');
});

test('the rule is the same bytes in the Worker, in the functions and in the panel', () => {
  assert.equal(readFileSync(SHARED, 'utf8'), src);
  assert.equal(readFileSync(PANEL, 'utf8'), src);
});
