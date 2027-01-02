// SF-038 §2 · the look's file: its name is its content. The published look and the one it replaced answer 200 and are
// kept for a year; any other hash is 404 and kept by nobody — so nobody can ask for the next look before it is
// published, and no cache holds a name that later means something else. The draft answers only with a preview key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const SITE = 'https://ibtekr.club';
const LIVE = {
  brand_default: '#005642',
  brand_hover: '#054b39',
  action_default: '#c39e57',
  action_hover: '#b28f4d',
  bg_base: '#fff7ef',
  bg_tint: '#f0e5cf',
  text_primary: '#2e2a1b',
  text_on_brand: '#fff7ef',
  radius: 'soft',
  badge: 'circle',
};
const NEXT = { ...LIVE, bg_base: '#fff6ee' };
const TOKEN = 'c'.repeat(64);
const L = (() => {
  const src = readFileSync(new URL('../../storefront/lib/look-css.js', import.meta.url), 'utf8');
  return new Function(src + '\nreturn globalThis.IBLookCss;')();
})();

const hashOfLook = async (look) => L.hashOf(L.cssOf(look));

function envOf({ live = LIVE, prev = null, draft = null } = {}) {
  const site = { look: live, ...(prev ? { look_prev: prev } : {}) };
  const read = async (name, args = {}) => {
    if (name === 'sf_links') return { rows: [], redirects: [] };
    if (name === 'sf_site') return site;
    if (name === 'sf_preview') {
      if (args.token !== TOKEN) return null;
      const ask = args.ask || {};
      if (ask.read === 'sf_site') return draft ? { ...site, look: draft } : site;
      if (ask.read === 'sf_links') return { rows: [], redirects: [] };
      return null;
    }
    return null;
  };
  return {
    SITE,
    read,
    ASSETS: {
      async fetch() {
        return new Response('', { status: 404 });
      },
    },
  };
}
const get = (path, env) => worker.fetch(new Request(SITE + path), env);

test('38.4 · the published look answers at its own name, and is kept for a year', async () => {
  const hash = await hashOfLook(LIVE);
  const res = await get(`/_sf/look-${hash}.css`, envOf());
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /immutable/);
  assert.match(res.headers.get('content-type'), /text\/css/);
  assert.match(await res.text(), /--color-brand-default: #005642;/);
});

test('38.4 · the look before it still answers, so a page opened before a publish keeps its colours', async () => {
  const before = await hashOfLook(LIVE);
  const res = await get(`/_sf/look-${before}.css`, envOf({ live: NEXT, prev: LIVE }));
  assert.equal(res.status, 200);
  assert.match(await res.text(), /--color-bg-base: #fff7ef;/);
});

test('38.4 · asking for the next look before it is published is 404 and kept by nobody', async () => {
  const next = await hashOfLook(NEXT);
  const res = await get(`/_sf/look-${next}.css`, envOf());
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  // and a made-up name is not a look either
  const random = await get('/_sf/look-0123456789ab.css', envOf());
  assert.equal(random.status, 404);
  assert.equal(random.headers.get('cache-control'), 'no-store');
  assert.equal(await random.text(), '');
});

test('38.4 · after the publish the same address answers with the new colours', async () => {
  const next = await hashOfLook(NEXT);
  const before = await get(`/_sf/look-${next}.css`, envOf({ live: LIVE }));
  assert.equal(before.status, 404);
  const after = await get(`/_sf/look-${next}.css`, envOf({ live: NEXT, prev: LIVE }));
  assert.equal(after.status, 200);
  assert.match(await after.text(), /--color-bg-base: #fff6ee;/);
});

test('38.2 · the draft answers only with a preview key, and is never kept', async () => {
  const draft = { ...LIVE, action_default: '#b28f4d' };
  const noKey = await get('/_sf/look-draft.css', envOf({ draft }));
  assert.equal(noKey.status, 404);
  const wrong = await get('/_sf/look-draft.css?preview=' + 'd'.repeat(64), envOf({ draft }));
  assert.equal(wrong.status, 404);
  const ok = await get('/_sf/look-draft.css?preview=' + TOKEN, envOf({ draft }));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.match(await ok.text(), /--color-action-default: #b28f4d;/);
});
