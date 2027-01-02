// 29.2ب · 29.7 · 29.9 — الـsitemap وrobots: XML صالح، والنظير بيتكتب لما يكون فيه نظير، والتجربة بتقفل كل حاجة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAP_HEADERS, mapAnswer, robotsTxt, sitemapIndex, urlSet, xmlEsc } from '../../storefront/server/maps.js';

const SITE = 'https://ibtekr.club';

test('29.2ب · كل لينك مطلق ومهرّب، والنظير بيتكتب في الاتجاهين', () => {
  const xml = urlSet([
    { path: '/product/a&b/', at: '2027-01-01T10:00:00Z', twin: '/ar/product/a/' },
    { path: '/ar/product/a/', at: '2027-01-01T10:00:00Z', twin: '/product/a&b/' },
    { path: '/shop/', at: null, twin: null },
  ], SITE);
  assert.ok(xml.includes('<loc>https://ibtekr.club/product/a&amp;b/</loc>')); // ok — absolute and escaped
  assert.ok(xml.includes('<lastmod>2027-01-01</lastmod>'));
  assert.equal((xml.match(/xhtml:link/g) || []).length, 2); // ok — one per side, none for the page with no twin
  // الصفحة الإنجليزية بتشاور على العربية بـ`hreflang="ar"`، والعكس بـ`en` — والاتنين مهرّبين
  assert.ok(xml.includes('hreflang="ar" href="https://ibtekr.club/ar/product/a/"'));
  assert.ok(xml.includes('hreflang="en" href="https://ibtekr.club/product/a&amp;b/"'));
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
});

test('29.9 · التجربة: robots بيقفل كل حاجة ومفيش sitemap', () => {
  const trial = robotsTxt({ site: SITE, trial: true });
  assert.ok(trial.includes('Disallow: /')); // ok — everything closed
  assert.ok(!trial.includes('Sitemap:')); // ok — no sitemap in trial
  const live = robotsTxt({ site: SITE, trial: false });
  for (const p of ['/cart/', '/checkout/', '/my-account/', '/search/']) assert.ok(live.includes(`Disallow: ${p}`), p);
  assert.ok(live.includes('Disallow: /*?filter_'));
  assert.ok(live.includes('Disallow: /api/'));
  assert.ok(live.includes('Disallow: /*?preview='));
  assert.ok(live.endsWith(`Sitemap: ${SITE}/sitemap_index.xml\n`));
});

test('29.7 · الفهرس بيشيل الملفات الفاضية، وهيدرز العقد §8', () => {
  const idx = sitemapIndex([{ name: 'product-sitemap1', count: 1000 }, { name: 'brand', count: 0 }], SITE);
  assert.ok(idx.includes('<loc>https://ibtekr.club/product-sitemap1.xml</loc>'));
  assert.ok(!idx.includes('/brand.xml')); // ok — an empty file is not listed
  const res = mapAnswer(idx, 'xml');
  assert.equal(res.headers.get('cache-control'), MAP_HEADERS['cache-control']);
  assert.equal(res.headers.get('cloudflare-cdn-cache-control'), MAP_HEADERS['cloudflare-cdn-cache-control']);
});

test('29.2ب · الهروب: `&` الأول فمفيش هروب مزدوج', () => {
  assert.equal(xmlEsc('a&b<c>"d"'), 'a&amp;b&lt;c&gt;&quot;d&quot;');
});
