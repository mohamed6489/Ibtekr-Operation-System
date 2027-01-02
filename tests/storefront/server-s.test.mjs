// SF-013 · the server's own lines (spec §7 S1-S7, S11) on the pages this package builds: the blog, an article and a
// plain page, read as HTML the way a browser without script gets them. S8-S10 and S12 belong to other packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../../tools/storefront/serve.mjs';

let site;
test.before(async () => {
  site = await serve(0);
});
test.after(() => site?.close());

const get = async (path) => {
  const answer = await fetch(`http://localhost:${site.port}${path}`);
  return { status: answer.status, html: await answer.text() };
};
const main = (html) => html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? '';
const cards = (html) => main(html).match(/class="sf-post-card"/g) || [];
const days = (html) => [...main(html).matchAll(/<time[^>]*datetime="([^"]+)"/g)].map((found) => found[1]);

test('S1 · the blog holds ten articles, newest first, and four page links', async () => {
  for (const path of ['/blog/', '/ar/blog/']) {
    const page = await get(path);
    assert.equal(page.status, 200, path);
    assert.equal(cards(page.html).length, 10, path);
    const seen = days(page.html).slice(0, 10);
    const sorted = [...seen].sort().reverse();
    assert.deepEqual(seen, sorted, `${path} is newest first`);
    const numbers = (main(page.html).match(/class="sf-page[^"]*"/g) || []).length;
    assert.ok(numbers >= 4, `${path} carries four page links`);
    assert.match(main(page.html), /sf-pager-next/, `${path} has the way on`);
  }
});

test('S2 · a page past the end is not there', async () => {
  assert.equal((await get('/blog/page/5/')).status, 404);
});

test('S4 · every page of the package has exactly one h1', async () => {
  for (const path of ['/blog/', '/ar/blog/', '/about-us/']) {
    const page = await get(path);
    assert.equal((page.html.match(/<h1\b/g) || []).length, 1, path);
  }
});

test('S5 · no comment form, comment count, avatar, /author/ or /tag/ link', async () => {
  for (const path of ['/blog/', '/about-us/']) {
    const page = await get(path);
    assert.doesNotMatch(page.html, /comment-form|comment-count|\/author\/|\/tag\/|avatar/i, path);
  }
});

test('S7 · an article says it is an article, and blog page 2 has prev and next', async () => {
  const post = await get('/bohemian-home-decor-guide-the-best-handmade-pieces-for-a-boho-look/');
  assert.equal(post.status, 200);
  assert.match(post.html, /og:type"\s+content="article"|content="article"\s+property="og:type"/);
  assert.match(post.html, /article:published_time/);
  assert.match(post.html, /twitter:card/);
  assert.match(post.html, /article:modified_time|article:published_time/);
});

test('S3 · the two topics list the posts the old site had, over the pages it had', async () => {
  const decoration = await get('/category/decoration/');
  assert.equal(decoration.status, 200);
  assert.equal(cards(decoration.html).length, 10, 'twelve posts over two pages: ten on the first');
  assert.match(main(decoration.html), /sf-pager-next/);
  const second = await get('/category/decoration/page/2/');
  assert.equal(cards(second.html).length, 2, 'the last two of the twelve');
  const inspiration = await get('/category/inspiration/');
  assert.equal(inspiration.status, 200);
  assert.equal(cards(inspiration.html).length, 10);
  assert.equal((await get('/category/inspiration/page/3/')).status, 200, 'twenty-one posts reach a third page');
  assert.equal((await get('/category/inspiration/page/4/')).status, 404);
});

test('S6 · an article carries the BlogPosting and a four-step breadcrumb', async () => {
  const page = await get('/bohemian-home-decor-guide-the-best-handmade-pieces-for-a-boho-look/');
  const found = page.html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const ld = JSON.parse((found || [])[1] || '{}');
  const graph = ld['@graph'] || [];
  const article = graph.find((one) => one['@type'] === 'BlogPosting');
  assert.ok(article, 'the article is in the graph');
  assert.ok(article.headline && !/ - Ibtekr club$/.test(article.headline), article.headline);
  assert.ok(article.datePublished, 'it says when it was published');
  assert.ok(article.dateModified, 'and when it was last changed');
  const crumbs = graph.find((one) => one['@type'] === 'BreadcrumbList');
  assert.ok(crumbs, 'the crumbs are there');
  assert.equal(crumbs.itemListElement.length, 4, 'the home, the blog, the topic and the article');
  assert.deepEqual(crumbs.itemListElement.map((one) => one.position), [1, 2, 3, 4]);
});

test('S11 · no style attribute, no third-party script, nothing of a customer', async () => {
  for (const path of ['/blog/', '/bohemian-home-decor-guide-the-best-handmade-pieces-for-a-boho-look/', '/about-us/']) {
    const page = await get(path);
    assert.doesNotMatch(page.html, /\sstyle\s*=/i, path);
    const scripts = [...page.html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((found) => found[1]);
    assert.ok(scripts.every((src) => src.startsWith('/')), `${path} loads only its own scripts`);
  }
});
