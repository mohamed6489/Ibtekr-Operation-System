// SF-037 · the Worker signs with `storefront/lib/store-sign.js` and the function checks with `_shared/store-sign.js`. They are
// meant to be the same bytes; nothing compared them, and they drifted: the function moved to v2 (the device in the line) and
// the Worker stayed on v1, so every signed call the new site makes would be refused. This test is the comparison.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));

/** Each copy as its own object, without touching this process's global: the file puts itself on whatever root it is given. */
function load(path) {
  const root = {};
  // eslint-disable-next-line no-new-func
  new Function('globalThis', readFileSync(at(path), 'utf8'))(root);
  return root.IBStoreSign;
}

const worker = load('../../storefront/lib/store-sign.js');
const fn = load('../../supabase/functions/_shared/store-sign.js');

const NOW = 1_767_000_000;
const parts = {
  time: NOW,
  id: 'req-1',
  action: 'quote',
  ip: '41.33.7.9',
  session: 'sess-1',
  device: 'dev-1',
  body: '{"lines":[]}',
  sign: '',
};

test('SF-037 · the two copies of the signature are the same bytes', () => {
  assert.equal(worker.PREFIX, fn.PREFIX, 'the version line the Worker writes is the one the function reads');
  assert.equal(
    readFileSync(at('../../storefront/lib/store-sign.js'), 'utf8'),
    readFileSync(at('../../supabase/functions/_shared/store-sign.js'), 'utf8'),
    'the two files are the same bytes, as the file says of itself',
  );
});

test('SF-037 · a call the Worker signs is a call the function accepts', async () => {
  const sign = await worker.signOf('secret-32-characters-long-enough', parts);
  const answer = await fn.checkOf({ ...parts, sign }, 'secret-32-characters-long-enough', NOW);
  assert.deepEqual(answer, { ok: true, why: null }, "the site's own call reaches the function");
});

test('SF-037 · and a body that changed after signing is still refused by both', async () => {
  const sign = await worker.signOf('secret-32-characters-long-enough', parts);
  assert.equal(
    (await fn.checkOf({ ...parts, body: '{"lines":[1]}', sign }, 'secret-32-characters-long-enough', NOW)).why,
    'signature',
  );
});
