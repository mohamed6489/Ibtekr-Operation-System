// SF-022 §4 · the preview on the site: a key makes every read answer with the panel's drafts, the answer is never kept
// and never indexed, the frame opens for the system's own address, and the links keep the key. A key that does not
// answer changes nothing at all: the page comes back exactly as the shop serves it (22.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../storefront/worker.js';

const SITE = 'https://ibtekr.club';
const OPS = 'https://ops.ibtekr.club';
const TOKEN = 'a'.repeat(64);
const WRONG = 'b'.repeat(64);
const LIVE_NUMBER = '201000000000';
const DRAFT_NUMBER = '201999999999';
const LISTS = { rows: [{ kind: 'page', lang: 'en', id: 1, path: '/', guest: null, name: 'Home' }], redirects: [] };
const site = (whatsapp) => ({ name: 'Ibtekr', lists: [], social: [], posts: [], contact: { whatsapp } });

function envOf(seen = []) {
  const read = async (name, args = {}) => {
    if (name === 'sf_links') return LISTS;
    if (name === 'sf_site') return site(LIVE_NUMBER);
    if (name === 'sf_preview') {
      seen.push(args);
      if (args.token !== TOKEN) return null;
      const ask = args.ask || {};
      if (ask.read === 'sf_links') return LISTS;
      if (ask.read === 'sf_site') return site(DRAFT_NUMBER);
      return null;
    }
    if (name === 'sf_page') {
      return {
        title: 'Home',
        description: '',
        heading: 'Home',
        html: '',
        image: null,
        other: null,
        index: true,
        blocks: [],
      };
    }
    return null;
  };
  return { SITE, OPS, read };
}

const ASSETS = {
  async fetch() {
    return new Response('', { status: 404 });
  },
};
const get = async (path, env) => {
  const res = await worker.fetch(new Request(SITE + path), { ...env, ASSETS });
  return { res, html: await res.text() };
};

test('22.2 · without a key the shop is the shop: the published number, kept and framed as usual', async () => {
  const { res, html } = await get('/', envOf());
  assert.match(html, new RegExp(LIVE_NUMBER));
  assert.doesNotMatch(html, new RegExp(DRAFT_NUMBER));
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(res.headers.get('cache-control') || '', /public/);
  assert.doesNotMatch(res.headers.get('content-security-policy') || '', /ops\.ibtekr\.club/);
});

test('22.6 · a good key shows the draft, keeps nothing, hides from Google, and opens the frame for the system only', async () => {
  const seen = [];
  const { res, html } = await get('/?preview=' + TOKEN, envOf(seen));
  assert.ok(seen.length, 'the page never asked sf_preview');
  assert.match(html, new RegExp(DRAFT_NUMBER));
  assert.doesNotMatch(html, new RegExp(LIVE_NUMBER));
  assert.equal(res.headers.get('x-frame-options'), null);
  assert.match(res.headers.get('content-security-policy') || '', new RegExp(`frame-ancestors 'self' ${OPS}`));
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.match(html, /معاينة · Preview/);
  assert.match(html, new RegExp(`preview=${TOKEN}`), 'the links inside a preview did not keep the key');
});

test('22.2 · a wrong key is no key: the page comes back exactly as the shop serves it', async () => {
  const plain = await get('/', envOf());
  const wrong = await get('/?preview=' + WRONG, envOf());
  assert.equal(wrong.html, plain.html);
  for (
    const name of ['x-frame-options', 'cache-control', 'content-security-policy', 'referrer-policy', 'x-robots-tag']
  ) {
    assert.equal(wrong.res.headers.get(name), plain.res.headers.get(name), name);
  }
});
