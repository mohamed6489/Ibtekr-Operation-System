// 30.6ج — رابط «الأقسام الأشهر»: لازم مسار من الموقع أو https، والكلمة بتترفض على الصف مش عند الحفظ.
// العيب اللي الحارس ده اتولد منه: الشاشة كانت بتقبل أي كلام في خانة الرابط، والرفض كان بييجي من الشكل
// بمسار سكيما (`both.popular[1].to: not-a-link`) — مفتاح خام مكان جملة.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const g = { IBUI: { h: () => null }, IBPages: { render: () => {} }, IBShop: {} };
new Function('window', 'globalThis', readFileSync(join(root, 'app/js/pages/store-search.js'), 'utf8'))(g, g);
const S = g.IBStoreSearch;

test('30.6ج · المسار الصح بيعدي، والكلمة بتترفض بجملتها', () => {
  assert.equal(S.badPath('/ar/category/lighting/'), ''); // ok — a site path
  assert.equal(S.badPath('https://ibtekr.club/ar/x/'), ''); // ok — https
  assert.equal(S.badPath('أثاث'), 'لازم يبدأ بـ/ — ده مش رابط'); // ok — a word is not a link
  assert.equal(S.badPath('http://x.com/'), 'لازم يبدأ بـ/ — ده مش رابط'); // ok — http is not https
  assert.equal(S.badPath(''), 'محتاج رابط'); // ok — empty
  assert.equal(S.badPath('  '), 'محتاج رابط'); // ok — spaces only
});

test('30.6ج٢ · كلمة في مجموعتين بتترفض بالكلمة نفسها', () => {
  S.state.groups = [{ words: ['كنبة', 'sofa'] }, { words: ['لمبة', 'SOFA'] }];
  assert.equal(S.twice(), 'sofa'); // ok — the duplicate is named (the first spelling, whatever the case of the second)
  S.state.groups = [{ words: ['كنبة'] }, { words: ['لمبة'] }];
  assert.equal(S.twice(), ''); // ok — nothing twice
});
