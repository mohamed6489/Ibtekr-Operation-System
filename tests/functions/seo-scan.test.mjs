// The audit half of the merged assistant (Safwat 26 Dec): what a page says to a search engine, read from the page itself. Pure —
// the tick fetches, this reads — so the codes, the severities and the duplicates are testable without a network or a database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CODES, SCAN_CAP, THIN_WORDS, dupes, hashOf, issuesOf, normUrl, parsePage, planOf, sameUrl, severityOf } from '../../supabase/functions/_shared/seo-scan.js';

const GOOD = `<!doctype html><html lang="ar"><head>
<title>مفرش كتان مصري بخط اليد — إبتكر</title>
<meta name="description" content="مفرش كتان مصري بخط اليد من مبتكرين مصريين، مقاسات مختلفة وتوصيل لكل المحافظات.">
<link rel="canonical" href="https://ibtekr.club/product/mafrash-ketan/">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"BlogPosting"},{"@type":["Product","Thing"]}]}</script>
</head><body><h1>مفرش كتان</h1><a href="/shop">المتجر</a><a href="https://ibtekr.club/about">عننا</a><a href="#top">فوق</a>
<img src="a.jpg" alt="مفرش كتان على سرير"><img src="b.jpg" alt=""><p>${'كلمة '.repeat(THIN_WORDS)}</p></body></html>`;

test('a page is read the way a search engine reads it', () => {
  const p = parsePage(GOOD, 'https://ibtekr.club/product/mafrash-ketan/?utm_source=x#x', { status: 200 });
  assert.equal(p.url, 'https://ibtekr.club/product/mafrash-ketan', 'the campaign parameters and the trailing slash are not the page');
  assert.equal(p.title, 'مفرش كتان مصري بخط اليد — إبتكر');
  assert.match(p.description, /^مفرش كتان مصري/);
  assert.equal(p.h1, 1);
  assert.equal(p.canonical, 'https://ibtekr.club/product/mafrash-ketan');
  assert.deepEqual(p.schemaTypes, ['BlogPosting', 'Product', 'Thing'], 'the @graph and the array both count');
  assert.equal(p.links, 2, 'an anchor to the page itself is not a link');
  assert.deepEqual([p.altsOk, p.altsTotal], [1, 2]);
  assert.ok(p.words >= THIN_WORDS);
  assert.equal(p.robots, '');
  assert.equal(p.hash, hashOf(p));
  assert.deepEqual(issuesOf(p, {}), [{ code: 'alt_missing', severity: 'fyi', detail: { ok: 1, total: 2 } }]);
});

test('a page that did not answer has no other facts — one code, not a pile', () => {
  const p = parsePage('<html><head><title>404</title></head></html>', 'https://ibtekr.club/x', { status: 404 });
  assert.deepEqual(issuesOf(p).map((i) => i.code), ['http_4xx']);
  assert.deepEqual(issuesOf(parsePage('', 'https://ibtekr.club/y', { status: 503 })).map((i) => i.code), ['http_5xx']);
  assert.equal(severityOf('http_5xx'), 'hot');
  assert.equal(severityOf('noindex_live'), 'hot');
  assert.equal(severityOf('alt_missing'), 'fyi');
  assert.equal(severityOf('nope'), 'fyi');
});

test('the codes of a bad page: noindex, a canonical elsewhere, no title, no description, no h1, no schema, thin', () => {
  const p = parsePage('<html><head><meta name="robots" content="noindex,follow"><link rel="canonical" href="https://ibtekr.club/other"><title>قصير</title></head><body><h1>أ</h1><h1>ب</h1><p>كلمتين</p></body></html>', 'https://ibtekr.club/post/x', { status: 200 });
  p.kind = 'post';
  const codes = issuesOf(p).map((i) => i.code).sort();
  assert.deepEqual(codes, ['canonical_off', 'desc_missing', 'h1_missing', 'noindex_live', 'schema_missing', 'thin', 'title_missing', 'orphan'].sort());
  assert.equal(issuesOf(p).find((i) => i.code === 'h1_missing').detail.h1, 2, 'two h1s is a problem too');
});

test('a duplicate is the set\'s: two pages with one title are both marked, and neither is marked alone', () => {
  const a = parsePage('<title>مفرش كتان — إبتكر</title><meta name="description" content="وصف طويل بما يكفي للحكم عليه هنا.">', 'https://ibtekr.club/p/1', { status: 200 });
  const b = parsePage('<title>مفرش كتان — إبتكر</title><meta name="description" content="وصف طويل بما يكفي للحكم عليه هنا.">', 'https://ibtekr.club/p/2', { status: 200 });
  const d = { title: dupes([a, b], 'title'), desc: dupes([a, b], 'description') };
  assert.equal(d.title.size, 1); assert.equal(d.desc.size, 1);
  assert.ok(issuesOf(a, { dupes: d }).some((i) => i.code === 'title_dupe'));
  assert.ok(issuesOf(a, { dupes: d }).some((i) => i.code === 'desc_dupe'));
  const c = parsePage('<title>عنوان تاني خالص — إبتكر</title><meta name="description" content="وصف مختلف تمامًا عن التاني هنا.">', 'https://ibtekr.club/p/3', { status: 200 });
  assert.ok(!issuesOf(c, { dupes: { title: dupes([a, c], 'title'), desc: dupes([a, c], 'description') } }).some((i) => /dupe/.test(i.code)));
});

test('the crawl list: deduped, normalised, capped, and nothing that is not http(s)', () => {
  const list = planOf(['https://ibtekr.club/a/', 'https://ibtekr.club/a', 'https://ibtekr.club/b?utm_source=x', 'mailto:x@y', 'ftp://z', 42]);
  assert.deepEqual(list.map((x) => x.url), ['https://ibtekr.club/a', 'https://ibtekr.club/b']);
  assert.equal(planOf(Array.from({ length: 400 }, (_, i) => 'https://ibtekr.club/p/' + i)).length, SCAN_CAP, 'the budget is the cap');
  assert.equal(planOf(null).length, 0);
  assert.ok(sameUrl('https://ibtekr.club/x/', 'https://IBTEKR.club/x'));
  assert.ok(!sameUrl('https://ibtekr.club/x', 'https://ibtekr.club/y'));
  assert.equal(normUrl('https://ibtekr.club/x#frag'), 'https://ibtekr.club/x');
});

test('the codes are a closed set, and every one of them has a severity', () => {
  assert.equal(new Set(CODES).size, CODES.length);
  for (const c of CODES) assert.ok(['hot', 'digest', 'fyi'].includes(severityOf(c)), c);
  assert.ok(CODES.includes('off_base'), 'the writing half\'s code sits in the same set');
});
