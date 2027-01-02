// SF-023 · 23.7: a page with a `coupons` block draws the codes the read says are public — and nothing else. The read is
// the one place the page and the preview both come through (`dataOf`), so a code made private cannot survive on the page.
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

/** The page the catalogue answers, with the blocks the test asks for. */
const pageOf = (blocks) => ({
  title: 'About us | Ibtekr',
  description: 'Who we are',
  heading: 'About us',
  html: '',
  image: null,
  other: null,
  index: true,
  blocks,
});

/** The Worker asked for one address; `codes` is what the coupons read answers, and `asked` records what was read. */
async function ask(path, { blocks, codes, asked = [] }) {
  const read = async (name, args = {}) => {
    asked.push(name);
    if (name === 'sf_links') {
      return { rows: [{ status: '200', kind: 'page', lang: 'en', id: 7, path: '/about-us', to: '' }], redirects: [] };
    }
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon };
    if (name === 'sf_page') return pageOf(blocks);
    if (name === 'shop_public_codes') return codes;
    return null;
  };
  const response = await worker.fetch(new Request(SITE + path), { SITE, ASSETS, read });
  return { status: response.status, html: await response.text(), asked };
}

test('23.7 · a page with a coupons block draws the codes the read returns, and only those', async () => {
  const asked = [];
  const { status, html } = await ask('/about-us', {
    asked,
    blocks: [{ kind: 'coupons', title: 'أكواد', most: 4 }],
    codes: [{ code: 'PUBLIC10', say: 'خصم 10%' }],
  });
  assert.equal(status, 200);
  assert.match(html, /data-sf-block="coupons"/);
  assert.match(html, /PUBLIC10/, 'the public code is on the page');
  assert.match(html, /خصم 10%/, 'with the sentence the read gave');
  assert.ok(asked.includes('shop_public_codes'), 'the codes came from the read, not from the document');
  assert.doesNotMatch(html, /SECRET90/);
});

test('23.7 · a page with no coupons block asks for no codes at all', async () => {
  const asked = [];
  const { status, html } = await ask('/about-us', {
    asked,
    blocks: [{ kind: 'prose', title: 'About us', rich: 'We pack by hand.' }],
    codes: [],
  });
  assert.equal(status, 200);
  assert.match(html, /We pack by hand/);
  assert.ok(!asked.includes('shop_public_codes'), 'a page with no coupons block must not read the codes');
  assert.doesNotMatch(html, /data-sf-block="coupons"/);
});
