import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Safwat 27 Dec — the blog content type with its WPML pair (docs/superpowers/plans/2026-12-27-blog.md): the page's file and the
// server's are the same, the review that gates publishing, the pair, and what goes to the WordPress bridge.
const page = new URL('../../app/js/pages/blog-domain.js', import.meta.url);
const server = new URL('../../supabase/functions/_shared/blog.js', import.meta.url);
const G = {}; G.globalThis = G; runInNewContext(readFileSync(page, 'utf8'), G); const I = G.IBBlog;
const J = (x) => JSON.parse(JSON.stringify(x)); // the page's file runs in its own realm: its arrays are not this one's

const LONG = (n, w) => '<p>' + Array.from({ length: n }, () => w || 'كلمة').join(' ') + '</p>';
const good = (o) => Object.assign({
  title: 'دليل تزيين الصالون بالمكرمية: أفكار ومقاسات',
  slug: 'دليل-تزيين-الصالون-بالمكرمية',
  meta: 'المكرمية بتغيّر شكل الصالون من غير تجديد: مقاسات، وترتيب، وأفكار تناسب كل ميزانية — دليل عملي من ابتكر.',
  kw: 'المكرمية',
  body: '<p>المكرمية بتغيّر الصالون من غير تجديد.</p>' + LONG(320) + '<h3>اختار الحائط</h3><h3>المقاس</h3><h3>التنسيق</h3>' + '<p>شوف <a href="https://ibtekr.club/product/x/">المنتج</a></p>',
  cover: { path: 'blog/c1/cover.jpg', alt: 'لوحة مكرمية على حائط', width: 1200 },
  cat: 'inspiration',
  lang: 'ar',
}, o || {});
const goodEn = (o) => Object.assign({
  title: 'How to Style Your Living Room with Macrame',
  slug: 'how-to-style-your-living-room-with-macrame',
  meta: 'Macrame changes a living room without renovating: sizes, placement and ideas for every budget — a practical Ibtekr guide.',
  kw: 'macrame',
  body: '<p>Macrame changes a living room.</p>' + LONG(320, 'word') + '<h3>Pick the wall</h3><h3>Size</h3><h3>Styling</h3>' + '<p>See <a href="https://ibtekr.club/product/x/">the piece</a></p>',
  cover: { path: 'blog/c1/cover.jpg', alt: 'Macrame wall hanging', width: 1200 },
  cat: 'inspiration',
  lang: 'en',
}, o || {});

test('the page\'s file and the server\'s are byte for byte the same', () => {
  assert.equal(readFileSync(page, 'utf8'), readFileSync(server, 'utf8'));
});

test('the English link drops diacritics and punctuation', () => {
  assert.equal(I.slug('How to Style Your Living Room with Macramé', 'en'), 'how-to-style-your-living-room-with-macrame');
});
test('the Arabic link stays Arabic, without the diacritics', () => {
  assert.equal(I.slug('كيف تزيّني صالونك بالمكرمية: دليلك', 'ar'), 'كيف-تزيني-صالونك-بالمكرمية-دليلك');
});

test('a complete version has no block', () => {
  const r = I.check(good(), { slugs: [], titles: [] });
  assert.equal(r.blocks, 0, JSON.stringify(r.findings.filter((f) => f.level === 'block')));
  assert.ok(r.score >= 80);
});
test('no short description blocks publishing', () => {
  assert.ok(I.check(good({ meta: '' }), {}).findings.some((f) => f.key === 'meta' && f.level === 'block'));
});
test('the keyword has to be in the title and in the first paragraph', () => {
  const r = I.check(good({ title: 'دليل تزيين الصالون: أفكار ومقاسات', body: LONG(320) + '<h3>أ</h3><h3>ب</h3><h3>ج</h3>' }), {});
  assert.ok(r.findings.some((f) => f.key === 'kw.title'));
  assert.ok(r.findings.some((f) => f.key === 'kw.body'));
});
test('the article’s own link on the site is not a duplicate of itself; another article’s is', () => {
  const ctx = { ids: [7, 502], slugs: ['other', good().slug], titles: ['حاجة تانية خالص', good().title] };
  const has = (r, key) => r.findings.some((f) => f.key === key && f.level !== 'ok');
  for (const r of [I.check(good(), { ...ctx, own: 502 }), I.check(good({ wp: { wpId: 502 } }), ctx)]) assert.deepEqual([has(r, 'slug'), has(r, 'dup')], [false, false]);
  for (const r of [I.check(good(), ctx), I.check(good(), { ...ctx, own: 7 }), I.check(good({ wp: { wpId: 502 } }), { ...ctx, own: 0 })]) assert.deepEqual([has(r, 'slug'), has(r, 'dup')], [true, true]);
});
test('a link already used on the site blocks publishing', () => {
  assert.ok(I.check(good(), { slugs: ['دليل-تزيين-الصالون-بالمكرمية'] }).findings.some((f) => f.key === 'slug' && f.level === 'block'));
});
test('a thin body blocks, a short one warns', () => {
  assert.ok(I.check(good({ body: LONG(120) }), {}).findings.some((f) => f.key === 'body' && f.level === 'block'));
  assert.ok(I.check(good({ body: LONG(300) + '<h3>أ</h3><h3>ب</h3><h3>ج</h3>' }), {}).findings.some((f) => f.key === 'body' && f.level === 'warn'));
});
test('his articles carry no internal link today — the warning shows', () => {
  assert.ok(I.check(good({ body: LONG(320) + '<h3>أ</h3><h3>ب</h3><h3>ج</h3>' }), {}).findings.some((f) => f.key === 'links' && f.level === 'warn'));
});
test('a cover without alt blocks, a small one warns', () => {
  assert.ok(I.check(good({ cover: { path: 'x.jpg', width: 1200 } }), {}).findings.some((f) => f.key === 'cover.alt' && f.level === 'block'));
  assert.ok(I.check(good({ cover: { path: 'x.jpg', alt: 'لوحة', width: 800 } }), {}).findings.some((f) => f.key === 'cover.size' && f.level === 'warn'));
});
test('the status: draft · scheduled · published', () => {
  const now = Date.parse('2026-12-27T18:00:00+02:00');
  assert.equal(I.status({ status: 'draft' }, now), 'draft');
  assert.equal(I.status({ date: '2026-12-28T10:00:00+02:00' }, now), 'future');
  assert.equal(I.status({ status: 'publish' }, now), 'publish');
});

test('a new piece starts as two empty versions, its category from the campaign', () => {
  const p = I.piece(2, { cat: 'decoration' });
  assert.equal(p.id, 'B2');
  assert.equal(p.kind, 'مقال');
  assert.equal(p.cat, 'decoration');
  assert.deepEqual(J(Object.keys(p.langs)), ['ar', 'en']);
  assert.equal(p.langs.en.lang, 'en');
});
test('both versions have to be written — the missing one is named', () => {
  const p = I.piece(1, {});
  p.langs.ar = good();
  const r = I.pairCheck(p, {});
  assert.equal(r.ready, false);
  assert.deepEqual(J(r.missing), ['en']);
});
test('two complete versions are ready, and publish as two linked payloads', () => {
  const p = I.piece(1, {});
  p.langs.ar = good(); p.langs.en = goodEn();
  const r = I.pairCheck(p, {});
  assert.equal(r.blocks, 0, JSON.stringify([r.ar.findings, r.en.findings].flat().filter((f) => f.level === 'block')));
  assert.equal(r.ready, true);
  const [ar, en] = I.pairWp(p, { ar: { featured: 11 }, en: { translation_of: 500 } });
  assert.equal(ar.lang, 'ar');
  assert.equal(ar.featured_media, 11);
  assert.deepEqual(J(ar.categories), ['inspiration']);
  assert.equal(en.lang, 'en');
  assert.equal(en.translation_of, 500);
  assert.equal(en.rank_math.focus_keyword, 'macrame');
});
test('links are checked per language — the same slug may live in Arabic and English', () => {
  const p = I.piece(1, {});
  p.langs.ar = good({ slug: 'macrame-guide' });
  p.langs.en = goodEn({ slug: 'macrame-guide' });
  const r = I.pairCheck(p, { ar: { slugs: ['macrame-guide'] }, en: { slugs: [] } });
  assert.ok(r.ar.findings.some((f) => f.key === 'slug' && f.level === 'block'));
  assert.ok(!r.en.findings.some((f) => f.key === 'slug'));
});
test('a scheduled article goes out as future with its date', () => {
  const w = I.wp(good({ date: '2027-01-02T09:00:00+02:00' }), { now: Date.parse('2026-12-27T18:00:00+02:00') });
  assert.equal(w.status, 'future');
  assert.equal(w.date, '2027-01-02T09:00:00+02:00');
});
