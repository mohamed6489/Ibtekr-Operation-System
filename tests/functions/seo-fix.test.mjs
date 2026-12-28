// seo-fix: the improving half — the words it proposes, the links it picks, and the exact request each approval turns into.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, capOf, modeOf, clip, titleOf, descOf, altOf, linksOf, fixesOf, applyOf, wordsOf } from '../../supabase/functions/_shared/seo-fix.js';

const page = (x = {}) => ({ url: 'https://ibtekr.club/makrama', h1: 'إزاي تختار مكرمية', keywords: ['مكرمية'], links: [], wp_id: 42, ...x });

test('the two modes, one line each: the full check only when he asks, a light pass at most weekly, nothing daily', () => {
  assert.deepEqual(Object.keys(MODES).sort(), ['on_demand', 'weekly']);
  assert.equal(MODES.on_demand.days, 0); assert.equal(MODES.weekly.days, 7);
  assert.equal(capOf('on_demand'), 250); assert.equal(capOf('weekly'), 25);
  assert.equal(modeOf('weekly'), 'weekly'); assert.equal(modeOf('daily'), 'on_demand'); assert.equal(modeOf(''), 'on_demand');
  for (const m of Object.values(MODES)) assert.ok(m.what.length > 20 && !/كل يوم|يومي/.test(m.what), m.what);
});

test('a title is cut at a word, never mid-word, and carries the site once', () => {
  assert.equal(clip('كلمة كلمة كلمة كلمة', 12), 'كلمة كلمة');
  assert.equal(titleOf(page(), { site: 'ابتكر' }), 'إزاي تختار مكرمية | ابتكر');
  assert.equal(titleOf(page({ h1: 'ابتكر — إزاي تختار مكرمية' }), { site: 'ابتكر' }), 'ابتكر — إزاي تختار مكرمية');
  assert.equal(titleOf({ url: 'x' }, { keyword: 'مكرمية' }), 'مكرمية');
  assert.equal(titleOf({ url: 'x' }), ''); // nothing to say, no invented title
});

test('a description uses the page\'s own lead when it has one, else its heading — and is never longer than 158', () => {
  const lead = 'المكرمية بتتعلق في البيت بطرق كتير، وكل طريقة ليها أدوات ومقاسات، والاختيار بيفرق في الشكل والقيمة.';
  assert.equal(descOf(page({ lead }), { keyword: 'مكرمية' }), clip(lead, 158));
  assert.match(descOf(page(), { keyword: 'مكرمية', site: 'ابتكر' }), /^إزاي تختار مكرمية على ابتكر/);
  assert.equal(descOf({ url: 'x' }), '');
  assert.ok(descOf(page({ lead: 'ا'.repeat(400) })).length <= 158);
});

test('alt text is what the picture is of — the product\'s or the article\'s own name, nothing invented', () => {
  assert.equal(altOf({ name: 'مكرمية قطن' }, { kind: 'product' }), 'مكرمية قطن — صورة المنتج');
  assert.equal(altOf({ name: 'مكرمية قطن' }, { kind: 'post' }), 'مكرمية قطن — صورة من المقال');
  assert.equal(altOf({}, {}), '');
});

test('internal links: the articles that share its keywords, never one it already links to, three at most', () => {
  const others = [
    { url: 'https://ibtekr.club/a', title: 'أ', keywords: ['مكرمية', 'ديكور'] },
    { url: 'https://ibtekr.club/b', title: 'ب', keywords: ['مكرمية'] },
    { url: 'https://ibtekr.club/c', title: 'ج', keywords: ['طبخ'] },
    { url: 'https://ibtekr.club/d', title: 'د', keywords: ['مكرمية', 'ديكور', 'هدايا'] },
    { url: 'https://ibtekr.club/e', title: 'هـ', keywords: ['مكرمية', 'ديكور', 'هدايا', 'بيت'] },
  ];
  const got = linksOf(page(), others);
  assert.equal(got.length, 3);
  assert.equal(got.some((x) => x.url === 'https://ibtekr.club/c'), false); // shares no word: not proposed
  assert.equal(got[0].url, 'https://ibtekr.club/a'); // one shared word each: the address decides, the same way every run
  assert.deepEqual(linksOf(page({ keywords: ['مكرمية', 'ديكور'] }), others).map((x) => x.url),
    ['https://ibtekr.club/a', 'https://ibtekr.club/d', 'https://ibtekr.club/e']); // the one sharing a single word is left out
  assert.equal(linksOf(page({ links: ['https://ibtekr.club/d'] }), others).some((x) => x.url === 'https://ibtekr.club/d'), false);
  assert.deepEqual(linksOf(page({ keywords: [] }), others), []);
  assert.deepEqual(linksOf(page(), [{ url: 'https://ibtekr.club/c', title: 'ج', keywords: ['طبخ'] }]), []);
});

test('each issue becomes one proposal with its exact words, its level and its request', () => {
  const fixes = fixesOf(page(), { issues: ['title_missing', 'desc_missing', 'alt_missing', 'orphan'], site: 'ابتكر', keyword: 'مكرمية',
    images: [{ name: 'مكرمية قطن' }], others: [{ url: 'https://ibtekr.club/b', title: 'ب', keywords: ['مكرمية'] }] });
  assert.deepEqual(fixes.map((f) => f.kind), ['seo_title', 'seo_desc', 'seo_alt', 'seo_links']);
  assert.equal(fixes[0].change.value, 'إزاي تختار مكرمية | ابتكر');
  assert.equal(fixes[0].level, 'digest'); assert.equal(fixes[2].level, 'fyi');
  assert.equal(fixes[3].change.value, 'https://ibtekr.club/b');
  assert.equal(fixesOf({ url: '' }, { issues: ['title_missing'] }).length, 0); // nothing to attach a change to
  assert.equal(fixesOf(page(), { issues: ['title_dupe'] })[0].why.includes('بتشارك عنوانها'), true);
});

test('the request each approval turns into: core REST for a page, Woo for a product, media for alt text', () => {
  const [title, desc, alt, links] = fixesOf(page(), { issues: ['title_missing', 'desc_missing', 'alt_missing', 'orphan'], site: 'ابتكر',
    images: [{ name: 'مكرمية قطن' }], others: [{ url: 'https://ibtekr.club/b', title: 'ب', keywords: ['مكرمية'] }] });
  assert.deepEqual(applyOf(title), { auth: 'wp', method: 'POST', path: '/wp-json/wp/v2/posts/42', body: { title: 'إزاي تختار مكرمية | ابتكر' } });
  assert.equal(applyOf(desc).body.excerpt.length > 10, true); // Rank Math falls back to the excerpt when its own is empty
  assert.deepEqual(applyOf(alt).path, '/wp-json/wp/v2/media/42');
  assert.equal(applyOf(links).body.links.length, 1);
  const prod = { ...title, entity_type: 'product' };
  assert.deepEqual(applyOf(prod), { auth: 'woo', method: 'PUT', path: '/wp-json/wc/v3/products/42', body: { name: 'إزاي تختار مكرمية | ابتكر' } });
  assert.equal(applyOf({ ...title, wp_id: null, change: { ...title.change, wp_id: null } }), null); // no id, no request: nothing is guessed
  assert.equal(applyOf({ kind: 'seo_unknown', wp_id: 1, change: { value: 'x' } }), null);
});

test('the approval row\'s one line says what changes and where', () => {
  assert.equal(wordsOf({ kind: 'seo_title', entity_id: 'https://ibtekr.club/makrama' }), 'عنوان — https://ibtekr.club/makrama');
  assert.equal(wordsOf({ kind: 'seo_links', entity_id: 'p', change: { value: 'a\nb' } }), 'لينكات داخلية (2) — p');
  assert.equal(wordsOf({}), '');
});
