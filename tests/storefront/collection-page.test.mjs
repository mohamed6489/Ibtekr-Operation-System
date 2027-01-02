// SF-039 · a collection's page on the server: its own read by slug, its cards, and `noindex` when the rule picks nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const at = (path) => new URL('../../' + path, import.meta.url);
const shell = JSON.parse(readFileSync(at('tests/fixtures/shell-2026-12.json'), 'utf8'));
const SITE = shell.site;
const ASSETS = {
  async fetch(request) {
    const file = 'storefront/public' + new URL(request.url).pathname;
    return existsSync(at(file)) ? new Response(readFileSync(at(file))) : new Response('', { status: 404 });
  },
};
const card = (id) => ({
  id,
  path: `/product/p-${id}/`,
  name: `Product ${id}`,
  price: { now: 600, was: null, money: '600 ج.م' },
  pic: null,
  vendor: null,
  alone: false,
  badges: [],
});
const collection = (instead = {}) => ({
  id: 5,
  kind: 'collection',
  name: 'Boho under 1,000',
  heading: 'Boho under 1,000',
  path: '/collection/boho-under-1000/',
  other: '/ar/collection/boho-taht-1000/',
  title: 'Boho under 1,000 | Ibtekr',
  description: 'ستايل بوهيمي',
  words: '<p>ستايل بوهيمي بأقل من ١٠٠٠</p>',
  picture: null,
  count: 2,
  index: true,
  items: [card(11), card(12)],
  ...instead,
});

async function ask(path, { page = collection(), asked = [] } = {}) {
  const read = async (name, args = {}) => {
    asked.push([name, args]);
    if (name === 'sf_links') {
      return { rows: [{ kind: 'collection', lang: 'en', id: 5, path, name: 'Boho' }], redirects: [] };
    }
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon };
    if (name === 'sf_collection') return page;
    return null;
  };
  const response = await worker.fetch(new Request(SITE + path), { SITE, ASSETS, read });
  return { status: response.status, html: await response.text(), asked };
}

test('SF-039 · a collection page draws its own cards, and reads them by its slug', async () => {
  const asked = [];
  const { status, html } = await ask('/collection/boho-under-1000/', { asked });
  assert.equal(status, 200);
  assert.match(html, /<h1[^>]*>Boho under 1,000<\/h1>/, 'the name is the page heading');
  assert.match(html, /Product 11/);
  assert.match(html, /Product 12/);
  const call = asked.find(([name]) => name === 'sf_collection');
  assert.ok(call, 'the page came from sf_collection, not from sf_page');
  assert.equal(call[1].slug, 'boho-under-1000');
  assert.equal(call[1].lang, 'en');
});

test('SF-039 · a collection that picks nothing is noindex and has no cards', async () => {
  const { status, html } = await ask('/collection/empty/', { page: collection({ items: [], count: 0, index: false }) });
  assert.equal(status, 200);
  assert.match(html, /<meta name="robots" content="noindex/i);
  assert.doesNotMatch(html, /Product 11/);
});
