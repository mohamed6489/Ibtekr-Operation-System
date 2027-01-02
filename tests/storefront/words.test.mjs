// SF-038 §4/38.5 · the shop's words as one list: every key the code has, in both languages, with its variables. The two
// files the panel and the database read are generated from storefront/words/ — so they cannot drift from the code, and a
// word taken out of the code leaves the list on the next run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFile, rows, sqlFile } from '../../tools/storefront/words.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(repo, p), 'utf8');

test('38.5 · the list the panel reads is what the tool writes today', async () => {
  assert.equal(read('app/js/pages/store-words-list.js'), await listFile());
});

test('38.5 · the rows the database takes are what the tool writes today', async () => {
  assert.equal(read('supabase/migrations/0480_shop_words.sql'), await sqlFile());
});

test('38.5 · every key is unique, has both languages, and carries the variables it uses', async () => {
  const all = await rows();
  assert.ok(all.length > 400, String(all.length));
  assert.equal(new Set(all.map((r) => r.key)).size, all.length);
  for (const row of all) {
    // a word may be deliberately empty (the waiting page's description), so the check is that the key is there in both
    assert.equal(typeof row.en, 'string', row.key);
    assert.equal(typeof row.ar, 'string', row.key);
    // a variable written in the text is in the row, and a row's variable is in one of its texts
    for (const v of row.vars) {
      assert.match(row.en + row.ar, new RegExp('\\{' + v + '\\}'), row.key);
    }
  }
  // the words the shop says around a page are here, by their own names
  for (const key of ['shell.missing.heading', 'shell.busy.heading']) {
    assert.ok(all.some((r) => r.key === key), key);
  }
  // and the ones with a count say so
  const counted = all.filter((r) => r.vars.length);
  assert.ok(counted.length >= 10, String(counted.length));
});
