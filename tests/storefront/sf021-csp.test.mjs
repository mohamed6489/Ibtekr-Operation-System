// SF-021 §4 · the policy of a page, built so it fails closed: every kind gets the strict policy, and the functions'
// origin is added only for the kinds named as calling them. The test says the inverse out loud — a kind that is not on
// the list must come back with no functions origin at all — because a per-page policy whose failure mode is "everyone
// got the loose one" is worse than one site-wide allowance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { policyFor } from '../../storefront/server/respond.js';
import worker from '../../storefront/worker.js';

const env = { SUPABASE_URL: 'https://fn.example/project', SUPABASE_ANON_KEY: 'k' };
const shell = JSON.parse(readFileSync(new URL('../../tests/fixtures/shell-2026-12.json', import.meta.url), 'utf8'));

test('a kind that does not call the functions gets no functions origin', () => {
  for (const kind of ['home', 'shop', 'account', 'post', 'search', 'anything-new']) {
    const policy = policyFor(kind, env);
    assert.ok(!policy.includes('fn.example'), kind + ' names the functions');
    assert.ok(!policy.includes('connect-src'), kind + ' carries a connect-src at all');
  }
});

test('the two kinds that call them carry the origin, and only that origin', () => {
  for (const kind of ['imagine', 'product']) {
    const policy = policyFor(kind, env);
    const connect = /connect-src ([^;]+)/.exec(policy);
    assert.equal(connect && connect[1], "'self' https://fn.example", kind + ' names that origin and no other');
  }
});

test('an env with no functions origin fails closed, even for the kinds that call them', () => {
  assert.ok(!policyFor('imagine', {}).includes('connect-src'));
  assert.ok(!policyFor('product', { SUPABASE_URL: 'not a url' }).includes('connect-src'));
});

test('the pages the shop actually answers carry the policy of their own kind', async () => {
  const ASSETS = {
    async fetch(request) {
      const file = 'storefront/public' + new URL(request.url).pathname;
      const at = new URL('../../' + file, import.meta.url);
      if (!existsSync(at)) return new Response('', { status: 404 });
      return new Response(readFileSync(at));
    },
  };
  const read = async (name, args = {}) => {
    if (name === 'sf_links') return { rows: [], redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang || 'ar'], icon: shell.icon };
    return null;
  };
  const policyOf = async (path) => {
    const answer = await worker.fetch(new Request(shell.site + path), { ...env, SITE: shell.site, ASSETS, read });
    return answer.headers.get('content-security-policy') || '';
  };
  assert.ok((await policyOf('/ar/imagine/')).includes("connect-src 'self' https://fn.example"), 'the imagine page');
  assert.ok(!(await policyOf('/ar/')).includes('connect-src'), 'the home page keeps the strict one');
});
