// SF-021 · «تخيّل» asked of the Worker whole: the address opens, the page carries the mount and the loader alone, and no
// byte of the store's build is in it (21.8). What a finger does to it is the browser's test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const inRepository = (path) => new URL('../../' + path, import.meta.url);
const textOf = (path) => readFileSync(inRepository(path), 'utf8');
const shell = JSON.parse(textOf('tests/fixtures/shell-2026-12.json'));
const SITE = shell.site;
const ASSETS = {
  async fetch(request) {
    const file = 'storefront/public' + new URL(request.url).pathname;
    if (!existsSync(inRepository(file))) return new Response('', { status: 404 });
    return new Response(readFileSync(inRepository(file)));
  },
};

const ask = async (path, lang) => {
  const read = async (name, args = {}) => {
    if (name === 'sf_links') return { rows: [], redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang || lang], icon: shell.icon };
    return null;
  };
  const response = await worker.fetch(new Request(SITE + path), { SITE, ASSETS, read });
  return { status: response.status, html: await response.text() };
};

test('«تخيّل» opens in both languages, with its mount and no h1 of the shell', async () => {
  for (const [path, lang, title] of [['/imagine/', 'en', 'Imagine'], ['/ar/imagine/', 'ar', 'تخيّل']]) {
    const { status, html } = await ask(path, lang);
    assert.equal(status, 200, path);
    assert.ok(html.includes('id="ibtekr-imagine"'), path + ' has the mount');
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 0, path + ': the bundle draws the h1 inside the mount');
    assert.ok(html.includes('<title>') && html.includes(title), path + ' names the page');
  }
});

test('the page carries the loader, and not one byte of the store build (21.8)', async () => {
  const { html } = await ask('/ar/imagine/', 'ar');
  assert.match(html, /<script[^>]+src="\/_sf\/imagine-loader\.[0-9a-f]{10}\.js"/, 'the loader is asked for');
  assert.ok(!html.includes('/imagine/imagine.js'), 'the build is not in the page');
  assert.ok(!html.includes('/imagine/imagine.css'), 'nor its style sheet');
  assert.ok(!html.includes('ibtekr-imagine') || html.includes('data-sf-imagine-mount'), 'the mount is the page’s own');
});
