// The shell on this machine: the Worker, its three reads answered from the fixtures, and its files from
// storefront/public. The browser test starts it itself (serve(port)) so playwright.config needs no change.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../../storefront/worker.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8');
const text = (f) => read(f).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));

/** The same data the acceptance test gives the Worker, from the same files. */
export function data() {
  const old = JSON.parse(read('tests/fixtures/shell-2026-12.json')), SITE = old.site;
  const rows = text('tests/fixtures/urls-2026-12.txt').map(([status, kind, lang, id, , path, to, name]) => ({
    kind,
    lang,
    id: Number(id) || null,
    path,
    guest: status === '302' ? to : null,
    name: name || null,
  }));
  const redirects = text('tests/fixtures/redirects-2026-12.txt').map(([from, to]) => ({ from, to }));
  const path = (u) => (u ? u.replace(SITE, '') : null);
  return async (name, args = {}) => {
    if (name === 'sf_links') return { rows, redirects };
    if (name === 'sf_site') {
      return {
        ...old.menus[args.lang],
        verify: old.verify,
        theme: old.theme,
        icon: old.icon,
        ld: old.ld,
        logo: old.icon,
      };
    }
    if (name === 'sf_page') {
      const h = old.heads.find((x) => x.path === args.path);
      return h
        ? {
          title: h.title,
          description: h.description,
          heading: h.h1[0] ?? h.title,
          html: '<p>the words of the page</p>',
          image: null,
          other: path(h.hreflang?.[h.lang === 'ar' ? 'en' : 'ar']),
          index: !/noindex/.test(h.robots),
        }
        : null;
    }
    throw new Error('nobody defined ' + name);
  };
}

const assets = {
  async fetch(req) {
    const f = root + 'storefront/public' + new URL(req.url).pathname;
    if (!existsSync(f)) return new Response('', { status: 404 });
    const type = /\.css$/.test(f)
      ? 'text/css'
      : /\.js$/.test(f)
      ? 'text/javascript'
      : /\.woff2$/.test(f)
      ? 'font/woff2'
      : /\.svg$/.test(f)
      ? 'image/svg+xml'
      : 'application/octet-stream';
    return new Response(readFileSync(f), { headers: { 'content-type': type } });
  },
};

/** Start the shell on `port` (0 = any free one) → { server, port, close }. */
export function serve(port = 0) {
  const env = { SITE: JSON.parse(read('tests/fixtures/shell-2026-12.json')).site, read: data(), ASSETS: assets };
  const server = createServer(async (req, res) => {
    const r = await worker.fetch(new Request(env.SITE + req.url, { method: req.method, headers: req.headers }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    const body = Buffer.from(await r.arrayBuffer());
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  return new Promise((resolve) =>
    server.listen(port, () => resolve({ server, port: server.address().port, close: () => server.close() }))
  );
}

if (process.argv[1] && process.argv[1].endsWith('serve.mjs')) {
  serve(Number(process.argv[2] || 8787)).then((s) => console.log('the shell is on http://localhost:' + s.port));
}
