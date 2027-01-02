// SF-021 21.1 and the CSP: the old site's three files are the bytes they were before this package, and the store's build
// reads the shopper's photo without a blob (the new CSP has none for pictures). Brief: brief-SF-021-v1.md §1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const sha = (text) => createHash('sha256').update(text).digest('hex');
// the three files as the delivered chain has them (base20 + SF-018 + SF-019 + SF-036 + the addendum + SF-020 v2 + 020b)
const BEFORE = {
  'app/imagine-embed.js': '8c9d9973971e',
  'app/imagine-buttons.js': '29dfe610d0d7',
  'app/smart-seller.js': '77068a70658b',
};

test('21.1 · the old site’s three files are the bytes they were', () => {
  for (const [file, before] of Object.entries(BEFORE)) {
    assert.equal(sha(read(file)).slice(0, 12), before, file);
  }
});

test('the store build reads the photo without a blob, and its only object URL is the download', () => {
  const js = read('storefront/public/imagine/imagine.js');
  assert.ok(js.includes('createImageBitmap(file)'), 'the photo goes through an ImageBitmap');
  assert.equal((js.match(/createObjectURL/g) || []).length, 1, 'one left');
  assert.match(js, /createObjectURL\(f\), a = document\.createElement\('a'\)/, 'and it is the download link');
});

test('the store build is the one the sources make today', () => {
  for (const file of ['storefront/public/imagine/imagine.js', 'storefront/public/imagine/imagine.css']) {
    const text = read(file);
    const [first, ...rest] = text.split('\n');
    const named = /^\/\* ([0-9a-f]{10}) \*\/$/.exec(first);
    assert.ok(named, file + ' names its content on the first line');
    assert.equal(sha(rest.join('\n')).slice(0, 10), named[1], file + ' is old: node tools/imagine/embed.mjs --store');
  }
});
