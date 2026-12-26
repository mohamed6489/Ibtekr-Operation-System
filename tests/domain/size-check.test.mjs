import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
const window = {}; runInNewContext(readFileSync(new URL('../../app/js/pages/size-check.js', import.meta.url), 'utf8'), { window });
const S = window.IBSizeCheck;
// Instinct's audit classes, from his own examples (ibtekr-wrong-sizes.csv) — and fine sizes stay fine
test('the wrong sizes his audit proved, each with its reason', () => {
  assert.match(S.issueOf('12 in'), /البوصة/);
  assert.match(S.issueOf('1.83*2.14 in'), /البوصة/);
  assert.match(S.issueOf('30*30 / 35*35 / 40*40 cm'), /أكتر من مقاس/);
  assert.match(S.issueOf('25/50 cm'), /أكتر من مقاس/);
  assert.match(S.issueOf('23 * 30 B08FSPJ15F'), /كود/);
  assert.match(S.issueOf('10 - 12 cm × 8-6 cm'), /أكتر من مقاس/);
  assert.match(S.issueOf('200cm*160cm*2000cm'), /صفر زيادة/);
  assert.match(S.issueOf('160*120*30 cm', 'Bed'), /سرير/);
  assert.match(S.issueOf('150*150 Cm', 'relaxation bed'), /سرير/);
});
test('fine sizes, a bed that fits, and a product with no size', () => {
  for (const s of ['40*180 cm', '160*200*30 cm', 'M', '٥٠×٧٠ سم', '60 cm']) assert.equal(S.issueOf(s, s === '160*200*30 cm' ? 'Bed' : 'Lamp'), '', s);
  assert.equal(S.of({ attrs: {} }), 'none'); assert.equal(S.keyOf({ attrs: {} }), 'من غير مقاس');
  assert.equal(S.keyOf({ nameEn: 'Bed', attrs: { size: ['160*120*30 cm'] } }), 'محتاج مراجعة');
  assert.equal(S.keyOf({ nameEn: 'Lamp', attrs: { size: ['30*40 cm'] } }), '');
});
