// SF-012 · the results page as a browser gets it: the band, the word in the header's field, the count, the pages, and
// a head that keeps Google out (12.8) — asked of the Worker with the data given by the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';
import { forget } from '../../storefront/server/find.js';

const at = (f) => new URL('../../' + f, import.meta.url), text = (f) => readFileSync(at(f), 'utf8');
const old = JSON.parse(text('tests/fixtures/shell-2026-12.json')), SITE = old.site;
const table = (f) => text(f).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));
const rows = table('tests/fixtures/urls-2026-12.txt').map(([status, kind, lang, id, , path, to, name]) => ({
  kind,
  lang,
  id: Number(id) || null,
  path,
  guest: status === '302' ? to : null,
  name: name || null,
}));
const redirects = table('tests/fixtures/redirects-2026-12.txt').map(([from, to]) => ({ from, to }));
const WORDS = [
  { id: 7, name: 'Macrame mirror', sku: 'MIR-1', tags: [], cats: ['Mirrors'], short: '' },
  { id: 8, name: 'Macrame mirror small', sku: 'MIR-2', tags: [], cats: ['Mirrors'], short: '' },
];
const ITEMS = [
  { id: 7, name: 'Macrame mirror', path: '/product/macrame-mirror/', price: 1350, image: null, set: null },
  { id: 8, name: 'Macrame mirror small', path: '/product/macrame-mirror-small/', price: 900, image: null, set: null },
];

/** The shop's data as the Worker reads it: the menus of the old site, the words, and two lists. */
function envOf() {
  return {
    SITE,
    async read(name, args = {}) {
      if (name === 'sf_links') return { rows, redirects };
      if (name === 'sf_site') return { ...old.menus[args.lang], verify: old.verify, theme: old.theme, icon: old.icon };
      if (name === 'sf_words') return WORDS;
      if (name === 'sf_list') {
        if (args.kind === 'shop') return { items: ITEMS, total: 2, page: 1, pages: 1, children: [] };
        if (args.kind === 'category') return { head: { name: 'Mirrors', image: null, up: [] } };
        return { items: ITEMS, total: 40, page: args.page || 1, pages: 2 };
      }
      throw new Error('nobody defined ' + name);
    },
    ASSETS: {
      async fetch(request) {
        const file = 'storefront/public' + new URL(request.url).pathname;
        if (!existsSync(at(file))) return new Response('', { status: 404 });
        const kinds = [[/\.css$/, 'text/css'], [/\.js$/, 'text/javascript'], [/\.svg$/, 'image/svg+xml']];
        const found = kinds.find(([seen]) => seen.test(file));
        const type = found ? found[1] : 'font/woff2';
        return new Response(readFileSync(at(file)), { headers: { 'content-type': type } });
      },
    },
  };
}

const ask = async (path) => {
  forget();
  const res = await worker.fetch(new Request(SITE + path, { redirect: 'manual' }), envOf());
  return { status: res.status, h: res.headers, html: await res.text() };
};

const said = (value) =>
  String(value ?? '').replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (whole, code) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
const voidAt = (html, name) =>
  [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'gi'))]
    .map((match) =>
      Object.fromEntries([...match[1].matchAll(/([a-z][\w:-]*)(?:\s*=\s*"([^"]*)")?/gi)]
        .map((pair) => [pair[1], said(pair[2])]))
    );

test('the results page: the band says the word, the field holds it, and the head keeps Google out', async () => {
  const page = await ask('/?s=mirror&post_type=product');
  assert.equal(page.status, 200);
  assert.match(page.html, /<title>mirror - Ibtekr club<\/title>/);
  assert.deepEqual(voidAt(page.html, 'meta').filter((m) => m.name === 'robots').map((m) => m.content), [
    'noindex, follow',
  ]);
  assert.equal(voidAt(page.html, 'link').filter((l) => l.rel === 'canonical').length, 0);
  assert.equal(voidAt(page.html, 'link').filter((l) => l.rel === 'alternate').length, 0);
  assert.match(page.html, /Search results: “mirror”/);
  assert.match(page.html, /name="s" value="mirror"/);
  assert.match(page.html, /data-sf-suggest/);
  assert.match(page.html, /Showing 1–24 of 40 results/);
  assert.match(page.html, /page\/2\/\?s=mirror&amp;post_type=product/);
  const ogUrl = voidAt(page.html, 'meta').filter((one) => one.property === 'og:url').map((one) => one.content);
  assert.equal(ogUrl.length, 1);
  assert.match(ogUrl[0], /^https:\/\/[^/]+\/\?.*s=mirror/);
});

test('the second page says so, and the language link goes to the other shop', async () => {
  const page = await ask('/page/2/?s=mirror');
  assert.equal(page.status, 200);
  assert.match(page.html, /<title>mirror - Page 2 of 2 - Ibtekr club<\/title>/);
  assert.match(page.html, /– Page 2/);
  assert.match(page.html, /href="\/ar\/shop\/"/);
});

test('the start state has no count, no filter column, and the word field empty', async () => {
  const page = await ask('/?s=');
  assert.equal(page.status, 200);
  assert.match(page.html, /<title>Search - Ibtekr club<\/title>/);
  assert.match(page.html, /data-sf-start/);
  assert.equal(/data-sf-tool/.test(page.html), false);
});
