// SF-025 · 25.7: «مش موجود» و«الموقع مردّش» مايتوحّدوش في سبب واحد.
// 404 من دالة الكتالوج معناها إن المنتج مش عندنا؛ 502 من ووكومرس معناها إن الموقع ماردّش. لو الاتنين بقوا سبب واحد،
// العضو بيقرا «منتجك مش موجود» وهو واقف على عطل شبكة، ويروح يعمل نسخة تانية من منتج موجود.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ADAPTER = readFileSync(new URL('../../app/js/adapter/products.js', import.meta.url), 'utf8');
const PAGE = readFileSync(new URL('../../app/js/pages/products.js', import.meta.url), 'utf8');

test('25.7 a 404 is «مش موجود» and a 502 is «الموقع مردّش» — two reasons, two sentences', () => {
  assert.match(ADAPTER, /s === 404 \? 'gone'/, 'a 404 must map to `gone`');
  assert.match(ADAPTER, /s === 502 \? [^\n]*'woo_down'/, 'a 502 must map to `woo_down`');
  const gone = /gone: '([^']+)'/.exec(PAGE);
  const down = /woo_down: '([^']+)'/.exec(PAGE);
  assert.ok(gone && down, 'both sentences must be on the page');
  assert.notEqual(gone[1], down[1], 'the two reasons must not read the same');
  assert.match(gone[1], /مش موجود/);
  assert.match(down[1], /مش بيرد|جرّب/);
});

test('25.7 the page falls back to a sentence for every reason it can be handed', () => {
  for (const reason of ['gone', 'woo_down', 'forbidden', 'invalid', 'no_translation', 'network']) {
    assert.ok(new RegExp(`${reason}: '`).test(PAGE), `${reason} has no sentence`);
  }
});
