// The pictures (SF-026; brief-SF-026-v1 §2 and §3, contract §8 and §10). Two jobs in one file:
//   · serving: /wp-content/uploads/… (the old site's own addresses) and /media/… come from the pictures bucket with a
//     year and `immutable`, the type that was stored with them and not the one their name suggests, ETag and Range; a
//     missing one is fetched from the old site once, kept, and served — but only when the first bytes say it is a
//     picture, it is a 200, and it is 15 MB or less. The original (`…-full`) is kept for later sizes and is 404 here.
//   · receiving: PUT /media-up/<address>, the one exception to the store's single writing door (rules G4). The function
//     signs the address, the size, the type and the minute with the door's secret; the Worker checks the line, checks
//     the origin is the system itself, counts the bytes as they arrive, reads the type from the bytes, and writes only
//     what is not there — a name carries its content's hash, so nothing is ever written over.
import '../lib/media-path.js';

const M = () => globalThis.IBMediaPath;
const YEAR = 'public, max-age=31536000, immutable';
const NONE = 'no-store';

/** The headers every answer from here carries: nothing is sniffed, and the system may read a picture on a canvas. */
const baseOf = (env) => ({ 'x-content-type-options': 'nosniff', 'access-control-allow-origin': String(env.OPS || '') });

const gone = (env) => new Response('', { status: 404, headers: { ...baseOf(env), 'cache-control': NONE } });
const refuse = (env, status) => new Response('', { status, headers: { ...baseOf(env), 'cache-control': NONE } });
const said = (env, status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...baseOf(env), 'content-type': 'application/json; charset=utf-8', 'cache-control': NONE },
  });

/** `bytes=start-end` of a Range header, or null when there is none (or it is not one we answer). */
function rangeOf(request, size) {
  const raw = request.headers.get('range') || '';
  const m = /^bytes=(\d*)-(\d*)$/.exec(raw.trim());
  if (!m) return null;
  const from = m[1] === '' ? null : Number(m[1]);
  const to = m[2] === '' ? null : Number(m[2]);
  if (from == null && to == null) return null;
  const start = from == null ? Math.max(0, size - to) : from;
  const end = from != null && to != null ? Math.min(to, size - 1) : (from == null ? size - 1 : size - 1);
  if (!Number.isFinite(start) || start < 0 || start >= size || end < start) return { bad: true };
  return { start, end };
}

/** One picture as it is kept: its bytes, its stored type, and the name of this version. */
async function keptOf(env, key, request) {
  const head = await env.PICTURES.head(key);
  if (!head) return null;
  const size = Number(head.size || 0);
  const range = rangeOf(request, size);
  if (range && range.bad) return { bad: true };
  const obj = await env.PICTURES.get(
    key,
    range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined,
  );
  if (!obj) return null;
  const bytes = new Uint8Array(await obj.arrayBuffer());
  const type = (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream';
  return { bytes, type, size, range, etag: obj.httpEtag || head.httpEtag || '"' + size.toString(16) + '"' };
}

/** A picture the old site still has: fetched once, kept, and only when it really is a picture. */
async function fromOldSite(env, path) {
  // the old site's own address, a setting of the Worker (not SITE, which is this shop's address)
  const site = String(env.OLD_SITE || '').replace(/\/+$/, '');
  if (!site) return null;
  let answer;
  try {
    answer = await fetch(site + path, {
      redirect: 'manual',
      headers: { accept: 'image/*' },
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    return null;
  }
  if (!answer || answer.status !== 200) return null;
  const named = (answer.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!/^image\//.test(named)) return null;
  const saidSize = Number(answer.headers.get('content-length') || 0);
  if (saidSize > M().MAX_BYTES) return null;
  const bytes = new Uint8Array(await answer.arrayBuffer());
  if (!bytes.length || bytes.length > M().MAX_BYTES) return null;
  const real = M().mimeOf(bytes); // the first bytes confirm it, not the header and not the name
  if (!real) return null;
  return { bytes, type: real };
}

/** The bytes of one picture, with the headers a picture is served with. */
function servedOf(env, path, one) {
  const partial = !!one.range && !one.bad;
  const body = partial ? one.bytes.slice(one.range.start, one.range.end + 1) : one.bytes;
  const headers = {
    ...baseOf(env),
    'content-type': one.type,
    'cache-control': YEAR,
    'accept-ranges': 'bytes',
    etag: one.etag,
    'content-length': String(body.length),
  };
  if (partial) headers['content-range'] = 'bytes ' + one.range.start + '-' + one.range.end + '/' + one.size;
  // an SVG is a document: if someone opens it on its own it may not run or fetch anything
  if (one.type === 'image/svg+xml') {
    headers['content-security-policy'] = "default-src 'none'; style-src 'unsafe-inline'";
  }
  return new Response(partial ? body : body, { status: partial ? 206 : 200, headers });
}

/** Serving: an address of ours, or null when this is not a picture's address at all. */
async function serveOf(request, url, env) {
  const path = url.pathname;
  if (!M().mineOf(path)) return null;
  const shape = M().shapeOf(path);
  if (!shape) return gone(env); // under our roots but not one of the three shapes: never a page, never the bucket
  if (M().isFull(path)) return gone(env); // 26.9: the original is kept for later sizes and is not served
  const key = path.slice(1);
  const one = await keptOf(env, key, request);
  if (one && one.bad) {
    return new Response('', {
      status: 416,
      headers: { ...baseOf(env), 'cache-control': NONE, 'content-range': 'bytes */' + one.size },
    });
  }
  if (one) {
    if (request.headers.get('if-none-match') === one.etag) {
      return new Response(null, { status: 304, headers: { ...baseOf(env), etag: one.etag, 'cache-control': YEAR } });
    }
    return servedOf(env, path, one);
  }
  const got = await fromOldSite(env, path);
  if (!got) return gone(env);
  await env.PICTURES.put(key, got.bytes, { httpMetadata: { contentType: got.type } });
  return servedOf(env, path, {
    bytes: got.bytes,
    type: got.type,
    size: got.bytes.length,
    range: null,
    etag: '"' + got.bytes.length.toString(16) + '"',
  });
}

/** The body, counted as it arrives: a body longer than the line says is not read to the end. */
async function readCapped(request, most) {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > most) {
      try {
        await reader.cancel();
      } catch (e) { /* already gone */ }
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Receiving: PUT /media-up/<address>. */
async function uploadOf(request, url, env) {
  const path = url.pathname.replace(/^\/media-up/, '');
  const origin = request.headers.get('origin') || '';
  const cors = {
    'access-control-allow-origin': String(env.OPS || ''),
    'access-control-allow-methods': 'PUT, OPTIONS',
    'access-control-allow-headers': 'content-type, x-media-until, x-media-sign',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
  if (request.method === 'OPTIONS') {
    if (!env.OPS || origin !== env.OPS) return refuse(env, 403);
    return new Response(null, { status: 204, headers: { ...cors, 'cache-control': NONE } });
  }
  if (request.method !== 'PUT') {
    return new Response(null, { status: 405, headers: { allow: 'PUT, OPTIONS', 'cache-control': NONE } });
  }
  if (!env.OPS || origin !== env.OPS) return refuse(env, 403); // a browser on another site never writes here
  if (M().shapeOf(path) !== 'media') return refuse(env, 404); // only our own sized pictures are made here
  const type = String(request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const named = M().typeOfName(path);
  if (!type || !named || named !== type) return refuse(env, 400); // the name and the declared type must agree
  const declared = Number(request.headers.get('content-length') || 0);
  const check = await M().checkOf(
    {
      path,
      size: declared,
      type,
      until: Number(request.headers.get('x-media-until')),
      sign: request.headers.get('x-media-sign') || '',
    },
    env.STORE_DOOR_SECRET,
    Math.floor(Date.now() / 1000),
  );
  if (!check.ok) return refuse(env, check.why === 'time' ? 410 : 403);
  const bytes = await readCapped(request, Math.min(declared || M().MAX_BYTES, M().MAX_BYTES));
  if (!bytes) return refuse(env, 413);
  if (bytes.length !== declared) return refuse(env, 400);
  const real = M().mimeOf(bytes);
  if (!real || real !== type) return refuse(env, 415); // an HTML named .webp stops here
  const key = path.slice(1);
  if (await env.PICTURES.head(key)) return said(env, 200, { ok: true, kept: true, path }); // the same picture twice is one picture
  await env.PICTURES.put(key, bytes, { httpMetadata: { contentType: real } });
  return said(env, 200, { ok: true, kept: false, path, bytes: bytes.length });
}

/** A picture's address, or null when this request is not about one. */
export async function mediaAnswer(request, url, env) {
  if (url.pathname.startsWith('/media-up/')) return uploadOf(request, url, env);
  return serveOf(request, url, env);
}
