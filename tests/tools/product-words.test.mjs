// SF-025 §4: every reason `shop_product_check` can answer has an Egyptian line on the screen, and no line sits there
// for a reason nobody says. The list is read from the migration itself, so a new reason cannot arrive unworded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SQL = readFileSync(new URL('../../supabase/migrations/0488_shop_catalog.sql', import.meta.url), 'utf8');
// كل سطر في الفحص: `select '<الخانة>'::text, '<الكلمة>'::text, <stops>` — الكلمة هي التانية
const inSql = [...new Set([...SQL.matchAll(/'[a-z_]+'::text,\s*'([a-z][a-z_]{4,})'::text/g)].map((m) => m[1]))];

/** The page file is a browser script; it puts its words on `window`. */
function wordsOfPage() {
  const source = readFileSync(new URL('../../app/js/pages/product-words.js', import.meta.url), 'utf8');
  const win = {};
  vm.runInNewContext(source, { window: win });
  return win.IBProductWords;
}

test('25.6 every reason the check answers has its own Egyptian line', () => {
  const page = wordsOfPage();
  const missing = inSql.filter((word) => !page.WORDS[word]);
  assert.deepEqual(missing, [], 'a reason with no words reaches the screen as its own key');
});

test('25.6 no line sits on the screen for a reason the check never answers', () => {
  const page = wordsOfPage();
  const extra = Object.keys(page.WORDS).filter((word) => !inSql.includes(word));
  assert.deepEqual(extra, []);
});

test('25.6 a line is a sentence in both languages, and an unknown key says itself rather than nothing', () => {
  const page = wordsOfPage();
  for (const [key, one] of Object.entries(page.WORDS)) {
    assert.ok(one.ar.length > 8 && one.en.length > 8, `${key} is too short to be a sentence`);
    assert.ok(!/[<>]/.test(one.ar + one.en), `${key} carries markup`);
  }
  assert.equal(page.sayWord('not_a_reason', 'ar'), 'not_a_reason');
  assert.equal(page.sayWord('name_missing', 'en').startsWith('The product'), true);
});
