// 14.14, the Worker's half: the key it sends, and what a closed door does to a page — the last copy, else a 503,
// and never a 404.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doorOf, readCached } from '../../storefront/server/door.js';

const realFetch = globalThis.fetch;
let seen = [];
const stub = (answer) => {
  globalThis.fetch = async (url, init) => {
    seen.push({ url, headers: init.headers, body: init.body });
    return { ok: true, json: async () => answer };
  };
};
const env = (n) => ({ SUPABASE_URL: `https://db${n}.example`, SUPABASE_ANON_KEY: 'anon', STORE_READ_KEY: 'the-key' });

test('14.14 the read key goes with every question', async () => {
  seen = [];
  stub({ live: true });
  const answer = await doorOf(env(1))('sf_site', { lang: 'en' });
  assert.deepEqual(answer, { live: true });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].headers['x-store-read'], 'the-key');
  assert.equal(seen[0].url, 'https://db1.example/rest/v1/rpc/sf_site');
});

test('14.14 no key set sends no header rather than an empty one', async () => {
  seen = [];
  stub({ live: true });
  await doorOf({ SUPABASE_URL: 'https://db2.example', SUPABASE_ANON_KEY: 'anon' })('sf_site', {});
  assert.equal('x-store-read' in seen[0].headers, false);
});

test('14.14 a null from sf_links or sf_site is the door refusing, not an empty shop', async () => {
  stub(null);
  await assert.rejects(() => doorOf(env(3))('sf_links', {}), /door is closed/);
  await assert.rejects(() => doorOf(env(4))('sf_site', {}), /door is closed/);
});

test('14.14 a null from sf_page is a page that is not there, and stays a null', async () => {
  stub(null);
  assert.equal(await doorOf(env(5))('sf_page', { path: '/nope' }), null);
});

test('14.14 a closed door serves the last copy it had', async () => {
  let asked = 0;
  const oneEnv = {
    read: async () => {
      asked += 1;
      if (asked === 1) return { menus: ['a'] };
      throw new Error('door is closed');
    },
  };
  assert.deepEqual(await readCached(oneEnv, 'sf_links', { lang: 'en' }), { menus: ['a'] });
  const realNow = Date.now;
  Date.now = () => realNow() + 61 * 1000; // the minute is over, so it goes back to the door
  try {
    assert.deepEqual(await readCached(oneEnv, 'sf_links', { lang: 'en' }), { menus: ['a'] });
    assert.equal(asked, 2); // it did ask again, and the refusal did not empty the page
  } finally {
    Date.now = realNow;
  }
});

test('14.14 a closed door with nothing behind it is a throw the gate turns into 503', async () => {
  const closed = {
    read: async () => {
      throw new Error('door is closed');
    },
  };
  await assert.rejects(() => readCached(closed, 'sf_links', { lang: 'en' }), /door is closed/);
});

test.after(() => {
  globalThis.fetch = realFetch;
});
