// feeds: stream صفحة صفحة، الأعمدة من feed-row، والكاش زي العقد §8.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEED_HEADERS, feedAnswer } from '../../storefront/server/feeds.js';

const p = (i, extra = {}) => ({
  id: i,
  sku: 'S' + i,
  name: 'منتج ' + i,
  permalink: '/p/' + i + '/',
  regular_price: 100,
  image: 'https://ibtekr.club/img/' + i + '.jpg',
  stock_status: 'instock',
  ...extra,
});

test('28.8د · the answer is a stream: a prologue, one item per product, and a closing tag', async () => {
  const pages = { 1: [p(1), p(2)], 2: [p(3)], 3: [] };
  const res = await feedAnswer('/wp-content/uploads/feed.xml', {
    read: async (n) => pages[n] || [],
    site: 'https://ibtekr.club',
  });
  assert.ok(res);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=300'); // ok — the browser keeps 5 minutes
  assert.equal(res.headers.get('cloudflare-cdn-cache-control'), 'public, max-age=21600, stale-if-error=86400'); // ok — the edge 6 hours
  const text = await res.text();
  assert.ok(text.startsWith('<?xml')); // ok — a real XML file
  assert.equal((text.match(/<item>/g) || []).length, 3); // ok — every product on every page
  assert.ok(text.trimEnd().endsWith('</channel></rss>')); // ok — closed
  assert.deepEqual(Object.keys(FEED_HEADERS).sort(), ['cache-control', 'cloudflare-cdn-cache-control', 'content-type']);
});

test('28.8هـ · a product named with & and < comes out escaped in the stream', async () => {
  const res = await feedAnswer('/feed.xml', {
    read: async (n) => (n === 1 ? [p(9, { name: 'خشب & قماش <b>' })] : []),
    site: 'https://ibtekr.club',
  });
  const text = await res.text();
  assert.ok(text.includes('&amp;')); // ok — escaped
  assert.ok(text.includes('&lt;b&gt;')); // ok — escaped
  assert.ok(!text.includes('<b>')); // ok — nothing raw got through
});

test('28.8و · a path that is not in the document gets no feed at all', async () => {
  assert.equal(await feedAnswer('/nope.xml', { read: async () => null }), null); // ok — nothing to serve
});
