// 29.5ج · 29.11ب — الشاشتين: السطر الغلط بيبان برقمه وسببه، والعدّاد بيعدّ اللي هيتحفظ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const load = (file) => {
  const win = { IBUI: { h: (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids }) }, IBShop: {}, IBPages: null };
  new Function('window', readFileSync(join(repo, 'app/js/pages', file), 'utf8'))(win);
  return win;
};

test('29.5ج · السطر الغلط في رقم 37: الشاشة بتقول رقمه والقديم والجديد والسبب', () => {
  const win = load('store-moves.js');
  const rows = Array.from({ length: 50 }, (_, i) => ({ from: '/old-' + (i + 1) + '/', to: '/ar/', ok: true, why: '' }));
  rows[36] = { from: '/old-37/', to: '/nowhere/', ok: false, why: 'الهدف مش بيفتح على الموقع' };
  win.IBStoreMoves.state.rows = rows;
  win.IBStoreMoves.state.checked = rows; // زي ما الفحص بيرجّعهم
  const tree = JSON.stringify(win.IBStoreMoves.view());
  assert.ok(tree.includes('#37'), 'row number missing'); // ok — the merchant sees the number, not just an attribute
  assert.ok(tree.includes('/old-37/') && tree.includes('/nowhere/')); // ok — both paths are on screen
  assert.ok(tree.includes('الهدف مش بيفتح على الموقع')); // ok — and the reason, in the merchant's words
  assert.ok(tree.includes('مفيش حجة') === false);
  assert.ok(tree.includes('سطر مش سليم')); // ok — the summary says the batch will not save
});

test('29.11ب · العدّاد: 60 حرف مضبوط، و61 أطول — والأرقام هي أرقام النص', () => {
  const win = load('store-google.js');
  const { countOf, stateOf } = win.IBStoreGoogle;
  const sixty = 'ا'.repeat(60);
  const sixtyOne = 'ا'.repeat(61);
  assert.equal(countOf(sixty), 60);
  assert.equal(stateOf('title', sixty).state, 'ok'); // ok — exactly at the limit is fine
  assert.equal(stateOf('title', sixtyOne).state, 'long'); // ok — one over is not
  assert.equal(stateOf('title', '').state, 'empty'); // ok — empty takes the template
  const view = JSON.stringify(
    win.IBStoreGoogle.view({
      path: '/ar/x/',
      seoTitle: sixtyOne,
      seoDescription: 'وصف',
      titleTemplate: '{الاسم} — ابتكر',
    }),
  );
  assert.ok(view.includes('61 / 60')); // ok — the counter shows the saved text's length
  assert.ok(view.includes('أطول من 60'));
  assert.ok(view.includes('{الاسم} — ابتكر') === false); // ok — the template is filled, not printed
});
