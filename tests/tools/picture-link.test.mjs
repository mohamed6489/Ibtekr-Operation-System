// SF-041 · 41.5 — صورة من لينك: القايمة المسموحة بتتحقق على كل قفزة، مش على اللينك المكتوب.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPicture, linkAllowed, looksLikeImage } from '../../supabase/functions/_shared/picture-link.js';

const HOSTS = new Set(['ibtekr.club', 'drive.google.com']);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

/** A fake fetch: `map[url]` → `{status, headers, bytes}`; records every URL it was asked for. */
function fakeFetch(map) {
  const calls = [];
  const f = async (url) => {
    calls.push(url);
    const one = map[url];
    if (!one) return { status: 404, headers: new Map(), arrayBuffer: async () => new ArrayBuffer(0) };
    return {
      status: one.status ?? 200,
      headers: new Map(Object.entries(one.headers || {})),
      arrayBuffer: async () => one.bytes ?? PNG.buffer.slice(0),
    };
  };
  f.calls = calls;
  return f;
}

// المُطفر (اتشوف بيحمر): `if (!linkAllowed(url, allowed))` بقت `if (false)` (مفيش فحص هوست خالص) → التست ده
// والتست اللي بعده بيحمرّوا مع بعض.
test('41.5 a link to a host that is not on the list is refused before anything is fetched', async () => {
  const f = fakeFetch({});
  const out = await fetchPicture('https://evil.example/pic.png', { fetch: f, hosts: HOSTS });
  assert.equal(out.error, 'host_not_allowed');
  assert.deepEqual(f.calls, [], 'a refused link was still fetched');
});

// المُطفر (اتشوف بيحمر): الفحص بقى على اللينك اللي اتكتب (`i === 0 && !linkAllowed(raw, allowed)`) والـfetch
// بيكمّل التحويل → «the forbidden hop was fetched anyway». ده اللي بيثبت إن الفحص على القفزة مش على النص.
test('41.5 an allowed host that redirects to a forbidden one is refused, and the forbidden host is never fetched', async () => {
  const f = fakeFetch({
    'https://ibtekr.club/redirect.png': { status: 302, headers: { location: 'https://evil.example/secret.png' } },
    'https://evil.example/secret.png': { status: 200, headers: { 'content-type': 'image/png' } },
  });
  const out = await fetchPicture('https://ibtekr.club/redirect.png', { fetch: f, hosts: HOSTS });
  assert.equal(out.error, 'redirect_not_allowed');
  assert.deepEqual(f.calls, ['https://ibtekr.club/redirect.png'], 'the forbidden hop was fetched anyway');
});

test('41.5 a redirect that stays on the list is followed, and the image comes back', async () => {
  const f = fakeFetch({
    'https://drive.google.com/file/d/x': { status: 303, headers: { location: '/download?id=1' } },
    'https://drive.google.com/download?id=1': { status: 200, headers: { 'content-type': 'image/png' } },
  });
  const out = await fetchPicture('https://drive.google.com/file/d/x', { fetch: f, hosts: HOSTS });
  assert.equal(out.ok, true);
  assert.equal(out.url, 'https://drive.google.com/download?id=1');
  assert.equal(out.type, 'image/png');
});

test('41.5 a 200 that is not an image, or is too big, is refused', async () => {
  const notImage = fakeFetch({
    'https://ibtekr.club/a.txt': { status: 200, headers: { 'content-type': 'text/html' } },
  });
  assert.equal(
    (await fetchPicture('https://ibtekr.club/a.txt', { fetch: notImage, hosts: HOSTS })).error,
    'not_an_image',
  );
  const big = fakeFetch({
    'https://ibtekr.club/big.png': {
      status: 200,
      headers: { 'content-type': 'image/png' },
      bytes: new Uint8Array(32).fill(0x89).buffer,
    },
  });
  assert.equal(
    (await fetchPicture('https://ibtekr.club/big.png', { fetch: big, hosts: HOSTS, maxBytes: 16 })).error,
    'too_big',
  );
  const fake = fakeFetch({
    'https://ibtekr.club/html.png': {
      status: 200,
      headers: { 'content-type': 'image/png' },
      bytes: new TextEncoder().encode('<html>not a picture</html>').buffer,
    },
  });
  assert.equal(
    (await fetchPicture('https://ibtekr.club/html.png', { fetch: fake, hosts: HOSTS })).error,
    'not_an_image',
  );
});

test('41.5 the shape of an allowed link: https, no credentials, no port, a host on the list', () => {
  assert.equal(linkAllowed('https://ibtekr.club/wp-content/uploads/2026/01/a.png', HOSTS), true);
  assert.equal(linkAllowed('http://ibtekr.club/a.png', HOSTS), false);
  assert.equal(linkAllowed('https://user:pw@ibtekr.club/a.png', HOSTS), false);
  assert.equal(linkAllowed('https://ibtekr.club:8443/a.png', HOSTS), false);
  assert.equal(linkAllowed('https://169.254.169.254/latest/meta-data/', HOSTS), false);
  assert.equal(looksLikeImage(PNG), 'image/png');
});
