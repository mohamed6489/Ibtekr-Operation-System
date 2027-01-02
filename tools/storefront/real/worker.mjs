// The Worker in a process of its own, with what Cloudflare gives it and not what Node would: no Buffer and no process
// for the shop's own files, its public files, a bucket in memory, ctx.exports, and the contract's settings by name.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const realProcess = globalThis.process;
const OF_THE_SHOP = /\/storefront\/(worker|server|pages|ui|lib|words)/;
// What leans on Node fails now and not on the day of the move; Node's own parts still find theirs.
for (const name of ['Buffer', 'process']) {
  const real = globalThis[name];
  const get = () => {
    const [, , caller = ''] = (new Error().stack || '').split('\n');
    if (OF_THE_SHOP.test(caller)) throw new ReferenceError(`${name} is not defined: the host has none`);
    return real;
  };
  Object.defineProperty(globalThis, name, { configurable: true, get });
}
const { default: gate, Pages } = await import('../../../storefront/worker.js');

const PUBLIC = fileURLToPath(new URL('../../../storefront/public', import.meta.url));
const TYPES = {
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
};

/** The shop's public files, as the host's ASSETS gives them. */
const ASSETS = {
  async fetch(request) {
    const file = PUBLIC + decodeURIComponent(new URL(request.url).pathname);
    if (file.includes('..') || file.endsWith('/') || !existsSync(file)) return new Response('', { status: 404 });
    const type = TYPES[file.split('.').pop()] || 'application/octet-stream';
    return new Response(readFileSync(file), { headers: { 'content-type': type } });
  },
};

/** What R2 says about an object it has: its size, its tag and the type it was put with. */
const shown = (key, { bytes, meta }) => ({
  key,
  size: bytes.byteLength,
  httpEtag: `"${key.length}-${bytes.byteLength}"`,
  httpMetadata: meta,
  writeHttpMetadata: (headers) => meta?.contentType && headers.set('content-type', meta.contentType),
});

/** R2 as the Worker uses it: put, get, head and delete, by key. */
function bucket() {
  const all = new Map();
  const held = (
    key,
    more = () => ({}),
  ) => (all.has(key) ? { ...shown(key, all.get(key)), ...more(all.get(key)) } : null);
  return {
    head: async (key) => held(key),
    get: async (key) =>
      held(key, ({ bytes }) => ({ body: new Blob([bytes]).stream(), arrayBuffer: async () => bytes })),
    async put(key, body, { httpMetadata: meta } = {}) {
      all.set(key, { bytes: await new Response(body).arrayBuffer(), meta });
      return held(key);
    },
    delete: async (key) => void all.delete(key),
  };
}

const env = { ...JSON.parse(process.env.REAL_WORKER), ASSETS, PICTURES: bucket() };
const ask = globalThis.fetch;
// what the Worker asks of anybody outside this machine is written down and answered by the harness
globalThis.fetch = (input, init) => {
  const request = new Request(input, init);
  if (new URL(request.url).hostname === '127.0.0.1') return ask(request);
  const headers = { 'x-outside': request.url, 'x-outside-method': request.method };
  return ask(env.SUPABASE_URL + '/outside', { method: 'POST', headers });
};
const ctx = {
  exports: { Pages },
  waitUntil: (work) => void Promise.resolve(work).catch((error) => console.error(error)),
  passThroughOnException() {},
};

/** One visit: the browser's request as the host hands it over, and the Worker's answer as it is. */
async function visit(req, res) {
  const parts = [];
  for await (const part of req) parts.push(part);
  const headers = new Headers(Object.entries(req.headers).map(([key, value]) => [key, String(value)]));
  if (!headers.has('cf-connecting-ip')) headers.set('cf-connecting-ip', '203.0.113.7');
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(parts);
  const answer = await gate.fetch(new Request(env.SITE + req.url, { method: req.method, headers, body }), env, ctx);
  const cookies = answer.headers.getSetCookie();
  const sent = { ...Object.fromEntries(answer.headers), ...(cookies.length ? { 'set-cookie': cookies } : {}) };
  res.writeHead(answer.status, sent);
  res.end(req.method === 'HEAD' ? undefined : Buffer.from(await answer.arrayBuffer()));
}

const server = createServer((req, res) =>
  visit(req, res).catch((error) => {
    console.error(req.method, req.url, error);
    res.writeHead(500).end('the Worker threw');
  })
);
server.listen(Number(new URL(env.SITE).port), () => console.log('REAL_WORKER up'));
// the shop that started this one is gone when its end of stdin is: a run that was stopped leaves nothing behind
realProcess.stdin.resume().on('close', () => realProcess.exit());
