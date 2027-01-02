// SF-026 §2–§3 · the pictures: served from the bucket under their own addresses (26.1), the original kept and not served
// (26.9), fifteen addresses that never reach the bucket (26.4), and the one PUT the store takes — a line that covers the
// address, the size, the type and the minute, an origin that must be the system itself, bytes counted as they arrive,
// the type read from the bytes, and a name that is never written over (26.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const M = (() => {
  const src = readFileSync(new URL('../../storefront/lib/media-path.js', import.meta.url), 'utf8');
  return new Function(src + '\nreturn globalThis.IBMediaPath;')();
})();

const SITE = 'https://ibtekr.club';
const OPS = 'https://ops.ibtekr.club';
const OLD = 'https://old.example';
const SECRET = 'door-secret';
const WEBP = new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBPVP8 '), 0, 0, 0, 0, 0, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const HTML = new TextEncoder().encode('<!DOCTYPE html><html><body>not a picture</body></html>');

/** The pictures bucket, as R2 answers: head · get (with a range) · put. Every read is counted, so a test can say
 *  «nothing was even asked for». */
function bucketOf(files = {}) {
  const kept = new Map(
    Object.entries(files).map((
      [key, one],
    ) => [key, { bytes: one.bytes, type: one.type, etag: '"' + one.bytes.length.toString(16) + '"' }]),
  );
  const seen = { head: 0, get: 0, put: 0 };
  return {
    kept,
    seen,
    async head(key) {
      seen.head += 1;
      const one = kept.get(key);
      return one ? { key, size: one.bytes.length, httpEtag: one.etag } : null;
    },
    async get(key, opts) {
      seen.get += 1;
      const one = kept.get(key);
      if (!one) return null;
      const at = opts && opts.range ? opts.range : null;
      const bytes = at ? one.bytes.slice(at.offset, at.offset + at.length) : one.bytes;
      return {
        arrayBuffer: async () => bytes.slice().buffer,
        httpMetadata: { contentType: one.type },
        httpEtag: one.etag,
        size: one.bytes.length,
      };
    },
    async put(key, bytes, opts) {
      seen.put += 1;
      const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      kept.set(key, {
        bytes: b,
        type: opts && opts.httpMetadata ? opts.httpMetadata.contentType : null,
        etag: '"' + b.length.toString(16) + '"',
      });
      return { key };
    },
  };
}

const envOf = (bucket, extra = {}) => ({
  SITE,
  OPS,
  OLD_SITE: OLD,
  STORE_DOOR_SECRET: SECRET,
  PICTURES: bucket,
  ASSETS: {
    async fetch() {
      return new Response('', { status: 404 });
    },
  },
  read: async () => null,
  ...extra,
});

const get = (path, env, headers = {}) => worker.fetch(new Request(SITE + path, { headers }), env);

/** One signed upload, the way the function signs it. */
async function putOf(
  path,
  bytes,
  type,
  env,
  { origin = OPS, until = Math.floor(Date.now() / 1000) + 300, sign = null, size = null } = {},
) {
  const parts = { path, size: size == null ? bytes.length : size, type, until };
  const line = sign || await M.signOf(SECRET, parts);
  return worker.fetch(
    new Request(SITE + '/media-up' + path, {
      method: 'PUT',
      headers: {
        origin,
        'content-type': type,
        'content-length': String(parts.size),
        'x-media-until': String(until),
        'x-media-sign': line,
      },
      body: bytes,
    }),
    env,
  );
}

test('26.1 · a picture is served from the bucket with the type it was kept with, for a year', async () => {
  const path = '/media/2027/01/bamboo-set-0123abcd-640.webp';
  const bucket = bucketOf({ [path.slice(1)]: { bytes: WEBP, type: 'image/jpeg' } }); // the name says webp, the store says jpeg
  const res = await get(path, envOf(bucket));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/jpeg'); // from what was stored, not from the name
  assert.match(res.headers.get('cache-control'), /immutable/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('accept-ranges'), 'bytes');
  assert.ok(res.headers.get('etag'));
  assert.equal(new Uint8Array(await res.arrayBuffer()).length, WEBP.length);
});

test('26.1 · a range is answered 206 with its own length and the whole size', async () => {
  const path = '/media/2027/01/bamboo-set-0123abcd.webp';
  const bucket = bucketOf({ [path.slice(1)]: { bytes: WEBP, type: 'image/webp' } });
  const res = await get(path, envOf(bucket), { range: 'bytes=0-9' });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), 'bytes 0-9/' + WEBP.length);
  assert.equal(res.headers.get('content-length'), '10');
  assert.equal(new Uint8Array(await res.arrayBuffer()).length, 10);
});

test('26.9 · the original is kept and never served, and the bucket is not even asked', async () => {
  const path = '/media/2027/01/bamboo-set-0123abcd-full.webp';
  const bucket = bucketOf({ [path.slice(1)]: { bytes: WEBP, type: 'image/webp' } });
  const res = await get(path, envOf(bucket));
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(bucket.seen.head + bucket.seen.get, 0);
});

test('26.4 · fifteen addresses that are not a picture never reach the bucket', async () => {
  // a raw `../` never reaches the Worker: the URL parser resolves it before the gate sees the address (that shape is
  // held by the rule's own test, `tests/domain/media-path.test.mjs`). What does reach it is the encoded form and the
  // near-misses, and every one of them is 404 with nothing read and nothing written.
  const bad = [
    '/wp-content/uploads/2026/01/%2e%2e%2fsecret.jpg',
    '/media/2027/01/%2e%2e.webp',
    '/media//2027/01/x-0123abcd.webp',
    '/wp-content/uploads/wc-logs/x.log',
    '/wp-content/uploads/2026/01/woocommerce_uploads/a.zip',
    '/media/backup.sql',
    '/wp-content/uploads/2026/01/shell.php',
    '/media/2027/01/x-0123abcd.webp.html',
    '/media/social/not-a-uuid.webp',
    '/wp-content/uploads/2026/1/x.jpg',
    '/media/2027/01/x-0123abcd.svg',
    '/media/2027/01/x-0123abc.webp',
    '/media/2027/01/x-0123abcd.WEBP',
    '/media/social/6f1c2a3e-1111-4222-8333-444455556666.svg',
    '/wp-content/uploads/2026/12/ibtekr-vendor-contract-and-pricing.pdf.html',
  ];
  for (const one of bad) {
    const bucket = bucketOf();
    const res = await get(one, envOf(bucket));
    assert.equal(res.status, 404, one);
    assert.equal(res.headers.get('cache-control'), 'no-store', one);
    assert.equal(bucket.seen.head + bucket.seen.get + bucket.seen.put, 0, one);
  }
});

test('26.1 · a picture the old site still has is fetched once, kept, and served as what it really is', async (t) => {
  const path = '/wp-content/uploads/2026/12/bamboo-01.jpg';
  const asked = [];
  const real = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = real;
  });
  globalThis.fetch = async (url, opts) => {
    asked.push({ url: String(url), opts });
    return new Response(JPEG, { status: 200, headers: { 'content-type': 'image/png' } }); // the header lies; the bytes decide
  };
  const bucket = bucketOf();
  const res = await worker.fetch(new Request(SITE + path), envOf(bucket));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url, OLD + path);
  assert.equal(asked[0].opts.redirect, 'manual');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/jpeg'); // what the bytes said, not the header and not the name
  assert.match(res.headers.get('cache-control'), /immutable/);
  assert.equal(bucket.seen.put, 1);
  assert.ok(bucket.kept.get(path.slice(1)));
});

test('26.1 · the old site answering with a page, or too much, is a 404 and nothing is kept', async (t) => {
  const real = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = real;
  });
  const path = '/wp-content/uploads/2026/12/bamboo-02.jpg';
  for (
    const answer of [
      () => new Response(HTML, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
      () => new Response('', { status: 302, headers: { location: 'https://elsewhere.example/' } }),
      () =>
        new Response(JPEG, {
          status: 200,
          headers: { 'content-type': 'image/jpeg', 'content-length': String(M.MAX_BYTES + 1) },
        }),
    ]
  ) {
    globalThis.fetch = async () => answer();
    const bucket = bucketOf();
    const res = await worker.fetch(new Request(SITE + path), envOf(bucket));
    assert.equal(res.status, 404);
    assert.equal(bucket.seen.put, 0);
  }
});

test('26.3 · a browser on another site never writes here', async () => {
  const path = '/media/2027/01/bamboo-set-0123abcd-640.webp';
  const bucket = bucketOf();
  const res = await putOf(path, WEBP, 'image/webp', envOf(bucket), { origin: 'https://elsewhere.example' });
  assert.equal(res.status, 403);
  assert.equal(bucket.seen.put, 0);
  const options = await worker.fetch(
    new Request(SITE + '/media-up' + path, { method: 'OPTIONS', headers: { origin: 'https://elsewhere.example' } }),
    envOf(bucket),
  );
  assert.equal(options.status, 403);
});

test('26.3 · twelve forged uploads: every one refused, and nothing written', async () => {
  const path = '/media/2027/01/bamboo-set-0123abcd-640.webp';
  const now = Math.floor(Date.now() / 1000);
  const bucket = bucketOf();
  const env = envOf(bucket);
  const cases = [
    ['another origin', { origin: 'https://elsewhere.example' }],
    ['an expired line', { until: now - 60 }],
    ['a line for another address', {
      sign: await M.signOf(SECRET, {
        path: '/media/2027/01/other-0123abcd-640.webp',
        size: WEBP.length,
        type: 'image/webp',
        until: now + 300,
      }),
    }],
    ['a line for another size', {
      sign: await M.signOf(SECRET, { path, size: WEBP.length + 1, type: 'image/webp', until: now + 300 }),
    }],
    ['a line for another type', {
      sign: await M.signOf(SECRET, { path, size: WEBP.length, type: 'image/png', until: now + 300 }),
    }],
    ['no signature at all', { sign: ' ' }],
    ['a made-up signature', { sign: 'a'.repeat(64) }],
    ['a size over the limit', { size: M.MAX_BYTES + 1 }],
  ];
  for (const [why, opts] of cases) {
    const res = await putOf(path, WEBP, 'image/webp', env, opts);
    assert.ok([400, 403, 410, 413].includes(res.status), why + ' → ' + res.status);
  }
  assert.equal(bucket.seen.put, 0);
});

test('26.3 · an HTML named .webp stops at the bytes, and a good upload is kept with its real type', async () => {
  const path = '/media/2027/01/bamboo-set-0123abcd-640.webp';
  const bucket = bucketOf();
  const env = envOf(bucket);
  const fake = await putOf(path, HTML, 'image/webp', env);
  assert.equal(fake.status, 415);
  assert.equal(bucket.seen.put, 0);
  const good = await putOf(path, WEBP, 'image/webp', env);
  assert.equal(good.status, 200);
  assert.equal((await good.json()).kept, false);
  assert.equal(bucket.kept.get(path.slice(1)).type, 'image/webp');
  const served = await get(path, env);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/webp');
});

test('26.6 · the same picture twice is one picture, never written over', async () => {
  const path = '/media/2027/01/bamboo-set-0123abcd-640.webp';
  const bucket = bucketOf();
  const env = envOf(bucket);
  assert.equal((await putOf(path, WEBP, 'image/webp', env)).status, 200);
  const other = new Uint8Array([...WEBP, 0, 0]);
  const again = await putOf(path, other, 'image/webp', env);
  assert.equal(again.status, 200);
  assert.equal((await again.json()).kept, true);
  assert.equal(bucket.kept.get(path.slice(1)).bytes.length, WEBP.length); // the first bytes are still the bytes
});
