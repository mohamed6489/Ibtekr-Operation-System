// SF-013 · the blog list: ten articles a page, each with its day and its topic, real page numbers, and the sentence a
// list with nothing in it says (spec §2 elements 1–10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cardHtml, draw, listHtml, pagerHtml, PER_PAGE } from '../../storefront/pages/posts.js';
import { postWords } from '../../storefront/words/post.js';

const words = postWords('en');
const ITEM = {
  id: 7,
  path: '/blog/a-lamp/',
  name: 'A lamp made by hand',
  date: '2026-04-28',
  pic: { src: '/p.jpg', set: '400x300' },
  topic: { label: 'Decor', to: '/category/decor/' },
};

test('a card carries its picture, its day in a <time>, its topic, the title and the way to read it', () => {
  const html = cardHtml({ item: ITEM, words });
  assert.match(html, /href="\/blog\/a-lamp\/"/);
  assert.match(html, /<time class="sf-post-day" datetime="2026-04-28">28 April<\/time>/);
  assert.match(html, /href="\/category\/decor\/">Decor</);
  assert.match(html, /A lamp made by hand/);
  assert.match(html, /aria-label="Continue reading: A lamp made by hand"/);
  assert.match(html, /sizes="\(min-width:769px\) 320px, 100vw"/);
  // and nothing of the old site's: no author picture, no comment counter, no excerpt
  assert.ok(!/avatar|comment|excerpt/i.test(html), html);
});

test('the list holds ten a page, and says so when it holds nothing', () => {
  const many = Array.from({ length: 14 }, (whole, i) => ({ ...ITEM, id: i + 1, path: `/blog/p${i + 1}/` }));
  const html = listHtml({ list: { items: many }, lang: 'en' });
  assert.equal((html.match(/data-sf-post=/g) || []).length, PER_PAGE);
  assert.equal(PER_PAGE, 10);
  assert.match(listHtml({ list: { items: [] }, lang: 'en' }), /No articles here yet/);
  assert.match(listHtml({ list: { items: [] }, lang: 'ar' }), /لسه مفيش مقالات هنا/);
});

test('the page numbers are real links, the current one said so, and one page has none', () => {
  const three = pagerHtml({ list: { page: 2, pages: 3 }, path: '/blog/', words });
  assert.match(three, /href="\/blog\/"/);
  assert.match(three, /href="\/blog\/page\/2\/" aria-current="page"/);
  assert.match(three, /href="\/blog\/page\/3\/"/);
  assert.match(three, /rel="prev"/);
  assert.match(three, /rel="next"/);
  assert.equal(pagerHtml({ list: { page: 1, pages: 1 }, path: '/blog/', words }), '');
});

test('the page is the region the script swaps, with one h1 and the band over it', () => {
  const html = draw({ list: { items: [ITEM], page: 1, pages: 1 }, lang: 'en', path: '/blog/' });
  assert.match(html, /data-sf-region="posts"/);
  assert.equal((html.match(/<h1/g) || []).length, 1);
  assert.match(html, /<h1 class="sf-band-h">Blog<\/h1>/);
  const arabic = draw({
    list: { items: [], page: 1, pages: 1, head: { name: 'ديكور' } },
    lang: 'ar',
    path: '/ar/category/decor/',
  });
  assert.match(arabic, /<h1 class="sf-band-h">ديكور<\/h1>/);
});
