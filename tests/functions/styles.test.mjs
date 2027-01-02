import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCT_STYLES_MAX, styleNames, stylesOf } from '../../supabase/functions/_shared/ai-content.js';
// SF-031 §3 و31.7 — المنتج يمشي في 1 لـ3 ستايلات من ستايلات الموقع بس، والاسم بيتقري زي ما الموقع بيكتبه.
// كل تست هنا بيفشل لو `stylesOf` بقت بترجّع أول واحد بس، أو بتخترع اسم مش عند الموقع، أو بتعدّي التلاتة.
const SITE = [
  { en: 'Rustic', ar: 'روستيك' },
  { en: 'Modern', ar: 'عصري' },
  { en: 'Simple', ar: 'بسيط' },
  { en: 'Bohemian', ar: 'بوهيمي' },
];

test('31.7أ · خلية الشيت بتتقري بالفاصلتين — الإنجليزية والعربية', () => {
  assert.deepEqual(styleNames('Rustic, Modern'), ['Rustic', 'Modern']);
  assert.deepEqual(styleNames('Rustic، Modern'), ['Rustic', 'Modern']);
  assert.deepEqual(styleNames(['Rustic', ' Modern ', '']), ['Rustic', 'Modern']);
});

test('31.7ب · اسم مش عند الموقع مايتخترعش: بيرجع في unknown ومش في hit', () => {
  const one = stylesOf(SITE, 'Rustic, Nope');
  assert.deepEqual(one.hit, [{ en: 'Rustic', ar: 'روستيك' }]);
  assert.deepEqual(one.unknown, ['Nope']);
});

test('31.7ج · المكرر بيتلم مرة واحدة، بحروف كبيرة أو صغيرة', () => {
  const one = stylesOf(SITE, ['MODERN', 'modern', 'Modern']);
  assert.deepEqual(one.hit, [{ en: 'Modern', ar: 'عصري' }]);
  assert.deepEqual(one.unknown, []);
});

test('31.7د · أكتر من تلاتة: التلاتة الأولى و`over` بتقول إن فيه زيادة', () => {
  const one = stylesOf(SITE, 'Rustic, Modern, Simple, Bohemian');
  assert.equal(one.hit.length, PRODUCT_STYLES_MAX);
  assert.equal(one.over, true);
  assert.deepEqual(one.hit.map((x) => x.en), ['Rustic', 'Modern', 'Simple']);
});

test('31.7هـ · فاضي: مفيش ستايل ومفيش غلط', () => {
  for (const empty of ['', '   ', [], null, undefined]) {
    assert.deepEqual(stylesOf(SITE, empty), { hit: [], unknown: [], over: false });
  }
});

test('31.7و · العربي بيتقري بأشكاله: «بوهيمى» = «بوهيمي»، والفاصلة العربية', () => {
  assert.deepEqual(stylesOf(SITE, 'بوهيمى').hit, [{ en: 'Bohemian', ar: 'بوهيمي' }]);
  assert.deepEqual(stylesOf(SITE, 'روستيك، عصري').hit.map((x) => x.en), ['Rustic', 'Modern']);
});

test('31.7ز · مفيش قايمة من الموقع: ولا اسم بيتقبل', () => {
  const one = stylesOf([], 'Rustic');
  assert.deepEqual(one.hit, []);
  assert.deepEqual(one.unknown, ['Rustic']);
});

// ---------------------------------------------------------------- الذكاء الاصطناعي (SF-031 §3)
import { cleanStudio } from '../../supabase/functions/_shared/ai-content.js';
const SETS = { categoryIds: new Set(), colorCodes: new Set(), styles: SITE };
const clean = (answer) => cleanStudio({ material: 'Wood', materialAr: 'خشب', ...answer }, ['attrs'], SETS);

test('31.7ح · الذكاء الاصطناعي بيختار من ستايلات الموقع بس: اسم مخترع بيتشال ومابيتكتبش', () => {
  const off = clean({ styles: ['Futuristic'] });
  assert.ok(!('style' in off.fields) && !('styleAr' in off.fields));
  assert.ok(off.missing.includes('style'));
  const mixed = clean({ styles: ['Rustic', 'Futuristic'] });
  assert.equal(mixed.fields.style, 'Rustic');
});

test('31.7ط · خمسة ستايلات من الذكاء الاصطناعي: أول تلاتة، و`stylesCut` بتقول إنه قصّر', () => {
  const many = clean({ styles: ['Rustic', 'Modern', 'Simple', 'Bohemian', 'Futuristic'] });
  assert.equal(many.fields.style, 'Rustic, Modern, Simple');
  assert.equal(many.fields.styleAr, 'روستيك، عصري، بسيط');
  assert.equal(many.fields.stylesCut, true);
  assert.ok(!clean({ styles: ['Rustic'] }).fields.stylesCut, 'a short list is not cut');
});
