// SF-026 §3 · the browser's side of an upload, driven the way the page drives it: the picture is measured, each size is
// made, `picture_start` gives an address and a line for each one, one PUT per size goes to `<site>/media-up/…`, and
// `picture_done` closes with the main size's own numbers. A failed PUT stops before `done`, and the same picture twice
// asks for the same addresses (the address carries its content's fingerprint), so the bucket keeps one picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../storefront/lib/media-path.js';

const M = globalThis.IBMediaPath;
const SITE = 'https://ibtekr.club';
const SECRET = 'door-secret';
const NOW = Math.floor(Date.now() / 1000);

/** The adapter as the page loads it: an IIFE that puts `IBMedia` on `window`. */
function adapterOf({ perm = 'F', invoke }) {
  const src = readFileSync(new URL('../../app/js/adapter/media.js', import.meta.url), 'utf8');
  const win = { IBSupabase: { client: { functions: { invoke } } }, IBDirectory: { perm: () => perm } };
  new Function('window', src)(win);
  return win.IBMedia;
}

/** A canvas that answers bytes whose length follows the quality, so the 120 KB rule can be seen working. */
class FakeCanvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
  }
  getContext() {
    return { drawImage() {} };
  }
  async convertToBlob({ quality }) {
    const n = Math.round(this.w * 30 * quality);
    return { arrayBuffer: async () => new Uint8Array(n).buffer };
  }
}

const fileOf = (bytes = 400) => ({
  name: 'Bamboo Set.jpg',
  size: bytes,
  type: 'image/jpeg',
  arrayBuffer: async () => new Uint8Array(bytes).buffer,
});

/** `picture_start` as the function answers it: the address the server made, and a line per size. */
async function startOf(body) {
  const base = '/media/2027/09/bamboo-set-' + String(body.hash).slice(0, 8) + '.' +
    (body.type === 'image/jpeg' ? 'jpg' : 'webp');
  const sizes = [];
  for (const [size, raw] of Object.entries(body.sizes)) {
    const bytes = raw && typeof raw === 'object' ? raw.bytes : raw;
    const type = raw && typeof raw === 'object' ? raw.type : body.type;
    const one = M.withSize(base, size);
    const path = one.slice(0, one.lastIndexOf('.')) + '.' +
      (type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : 'webp');
    const until = NOW + 600;
    sizes.push({ size, path, bytes, type, until, sign: await M.signOf(SECRET, { path, size: bytes, type, until }) });
  }
  return { data: { ok: true, picture: { base, type: body.type, sizes } }, error: null };
}

test('26.3 · the order: measured, started with its numbers, one PUT per size, then done with the main size', async () => {
  const calls = { invoke: [], fetch: [] };
  const realFetch = globalThis.fetch;
  globalThis.createImageBitmap = async () => ({ width: 1600, height: 1000 });
  globalThis.OffscreenCanvas = FakeCanvas;
  globalThis.fetch = async (url, opts) => {
    calls.fetch.push({ url, opts });
    return { ok: true, status: 200 };
  };
  try {
    const IBMedia = adapterOf({
      invoke: async (fn, { body }) => {
        calls.invoke.push({ fn, body });
        return body.action === 'picture_start'
          ? startOf(body)
          : { data: { ok: true, picture: { id: 'row-1', path: body.path } }, error: null };
      },
    });
    const out = await IBMedia.upload(fileOf(), { site: SITE, alt_ar: 'طقم', alt_en: 'Bamboo set', set: 'bamboo' });
    assert.equal(out.ok, true);
    // 1. the start carries the picture's own numbers, and every size that is smaller than it
    const start = calls.invoke[0];
    assert.equal(start.body.action, 'picture_start');
    assert.equal(start.body.type, 'image/jpeg'); // the original's type; the derived sizes say webp for themselves
    assert.deepEqual(Object.keys(start.body.sizes).sort(), ['1280', '320', '640', '960', 'full']);
    // 2. one PUT per size, at the address the server gave, with its own line
    assert.equal(calls.fetch.length, 5);
    const started = await startOf(start.body);
    for (const one of started.data.picture.sizes) {
      const put = calls.fetch.find((c) => c.url === SITE + '/media-up' + one.path);
      assert.ok(put, one.path);
      assert.equal(put.opts.method, 'PUT');
      assert.equal(put.opts.headers['x-media-sign'], one.sign);
      assert.equal(put.opts.headers['x-media-until'], String(one.until));
      assert.equal(put.opts.headers['content-type'], one.type);
    }
    // 3. done closes with the main size's address and its own width and height
    const done = calls.invoke[1];
    assert.equal(done.body.action, 'picture_done');
    assert.match(done.body.path, /-320\.webp$/); // the derived sizes are WebP, so the main size ends in .webp
    assert.equal(done.body.w, 320);
    assert.equal(done.body.h, 200);
    assert.equal(done.body.alt_en, 'Bamboo set');
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.createImageBitmap;
    delete globalThis.OffscreenCanvas;
  }
});

test('26.3 · a PUT the Worker refuses stops before done', async () => {
  const calls = { invoke: [], fetch: 0 };
  const realFetch = globalThis.fetch;
  globalThis.createImageBitmap = async () => ({ width: 900, height: 600 });
  globalThis.OffscreenCanvas = FakeCanvas;
  globalThis.fetch = async (url) => {
    calls.fetch += 1;
    return { ok: calls.fetch < 2, status: calls.fetch < 2 ? 200 : 415 };
  };
  try {
    const IBMedia = adapterOf({
      invoke: async (fn, { body }) => {
        calls.invoke.push({ fn, body });
        return body.action === 'picture_start' ? startOf(body) : { data: { ok: true }, error: null };
      },
    });
    const out = await IBMedia.upload(fileOf(), { site: SITE });
    assert.equal(out.ok, false);
    assert.equal(out.field, 'put');
    assert.equal(calls.invoke.filter((c) => c.body.action === 'picture_done').length, 0);
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.createImageBitmap;
    delete globalThis.OffscreenCanvas;
  }
});

test('26.6 · the same picture twice asks for the same addresses, so the bucket keeps one picture', async () => {
  const starts = [];
  const realFetch = globalThis.fetch;
  globalThis.createImageBitmap = async () => ({ width: 800, height: 800 });
  globalThis.OffscreenCanvas = FakeCanvas;
  globalThis.fetch = async () => ({ ok: true, status: 200 });
  try {
    const IBMedia = adapterOf({
      invoke: async (fn, { body }) => {
        if (body.action === 'picture_start') starts.push(body);
        return body.action === 'picture_start'
          ? startOf(body)
          : { data: { ok: true, picture: { kept: true } }, error: null };
      },
    });
    const one = await IBMedia.upload(fileOf(), { site: SITE });
    const two = await IBMedia.upload(fileOf(), { site: SITE });
    assert.equal(one.ok && two.ok, true);
    assert.equal(starts.length, 2);
    assert.equal(starts[0].hash, starts[1].hash); // the same bytes name the same picture
    assert.deepEqual(starts[0].sizes, starts[1].sizes);
  } finally {
    globalThis.fetch = realFetch;
    delete globalThis.createImageBitmap;
    delete globalThis.OffscreenCanvas;
  }
});

test('26.3 · a member without the permission never touches the bucket', async () => {
  let touched = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    touched += 1;
    return { ok: true };
  };
  try {
    const IBMedia = adapterOf({
      perm: 'N',
      invoke: async () => {
        touched += 1;
        return { data: null, error: null };
      },
    });
    const out = await IBMedia.upload(fileOf(), { site: SITE });
    assert.equal(out.reason, 'forbidden');
    assert.equal(touched, 0);
    const noSite = await adapterOf({ invoke: async () => ({ data: null, error: null }) }).upload(fileOf(), {
      site: '',
    });
    assert.equal(noSite.reason, 'not_configured');
  } finally {
    globalThis.fetch = realFetch;
  }
});
