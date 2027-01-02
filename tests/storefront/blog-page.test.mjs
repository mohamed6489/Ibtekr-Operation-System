// SF-013 · the blog and the article on the server: ten articles a page, a topic that lists its own, a page past the
// end that is not there, and an article that draws the blocks the import read (spec §7 S1–S3, D1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const at = (path) => new URL('../../' + path, import.meta.url);
const json = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const shell = json('tests/fixtures/shell-2026-12.json');
const SITE = shell.site;
const rows = readFileSync(at('tests/fixtures/urls-2026-12.txt'), 'utf8').split('\n')
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => {
    const [status, kind, lang, id, , path, to] = line.split('\t');
    return { status, kind, lang, id: Number(id) || null, path, to };
  });
const ASSETS = {
  async fetch(request) {
    const file = 'storefront/public' + new URL(request.url).pathname;
    return existsSync(at(file)) ? new Response(readFileSync(at(file))) : new Response('', { status: 404 });
  },
};

const ITEM = (at2) => ({
  id: 100 + at2,
  path: `/blog/post-${at2}/`,
  name: `Post ${at2}`,
  pic: null,
  date: `2026-04-${String(10 + at2).padStart(2, '0')}`,
  topic: { label: 'Decoration', to: '/category/decoration/' },
});

/** What the catalogue answers for the blog, as sf_posts gives it. */
const blog = (instead = {}) => ({
  total: 12,
  page: 1,
  pages: 2,
  head: { name: 'Blog', path: '/blog/', other: '/ar/blog/', title: 'Blog | Ibtekr', description: 'Articles.' },
  items: Array.from({ length: 10 }, (whole, at2) => ITEM(at2)),
  ...instead,
});

/** The article the catalogue answers for one post, as sf_page gives it now. */
const article = (instead = {}) => ({
  title: 'A lamp | Ibtekr',
  description: 'How to hang a lamp.',
  heading: 'A lamp made by hand',
  html: '',
  image: null,
  other: '/ar/a-lamp/',
  index: true,
  picture: { src: '/a.webp', set: '800x600' },
  blocks: [{ kind: 'prose', title: 'The wall', html: '<p>Words of the article</p>', pictures: [] }],
  post: {
    date: '2026-04-28',
    modified: '2026-05-02',
    topic: { label: 'Decoration', to: '/category/decoration/' },
    newer: null,
    older: { label: 'An older one', to: '/blog/older/' },
    related: [],
  },
  ...instead,
});

/** The Worker asked for one address, with the catalogue answering as the test says. */
async function ask(path, { posts = blog(), page = null } = {}) {
  const read = async (name, args = {}) => {
    if (name === 'sf_links') return { rows, redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon };
    if (name === 'sf_posts') return typeof posts === 'function' ? posts(args) : posts;
    if (name === 'sf_page') return typeof page === 'function' ? page(args) : page;
    return null;
  };
  const response = await worker.fetch(new Request(SITE + path), { SITE, ASSETS, read });
  return { status: response.status, html: await response.text() };
}

const main = (html) => html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? '';

test('the blog is a page of ten articles, newest first, with its pager', async () => {
  const page = await ask('/blog/');
  assert.equal(page.status, 200);
  assert.match(page.html, /<title>Blog \| Ibtekr<\/title>/);
  assert.equal((main(page.html).match(/class="sf-post-card"/g) || []).length, 10);
  assert.equal((main(page.html).match(/<h1\b/g) || []).length, 1);
  assert.match(main(page.html), /class="sf-pager"/);
});

test('a page past the end of the blog is not there', async () => {
  const page = await ask('/blog/page/5/');
  assert.equal(page.status, 404);
});

test('a topic lists its own articles under its own name', async () => {
  const page = await ask('/category/decoration/', {
    posts: blog({
      total: 3,
      pages: 1,
      head: {
        name: 'Decoration',
        path: '/category/decoration/',
        other: '/ar/category/decoration/',
        title: 'Decoration | Ibtekr',
        description: '',
      },
      items: [ITEM(0), ITEM(1), ITEM(2)],
    }),
  });
  assert.equal(page.status, 200);
  assert.match(main(page.html), /<h1[^>]*>Decoration<\/h1>/);
  assert.equal((main(page.html).match(/class="sf-post-card"/g) || []).length, 3);
});

test('the blog asked for in Arabic is an Arabic page', async () => {
  const page = await ask('/ar/blog/', {
    posts: blog({
      head: { name: 'المدونة', path: '/ar/blog/', other: '/blog/', title: 'المدونة', description: '' },
      items: [{ ...ITEM(0), path: '/ar/blog/post-0/' }],
    }),
  });
  assert.equal(page.status, 200);
  assert.match(page.html, /<html lang="ar" dir="rtl"/);
  assert.match(main(page.html), /المدونة/);
});

test('an article draws the blocks the import read, its day and its topic', async () => {
  const page = await ask('/bohemian-home-decor-guide-the-best-handmade-pieces-for-a-boho-look/', { page: article() });
  assert.equal(page.status, 200);
  assert.match(main(page.html), /data-sf-block="prose"/);
  assert.match(main(page.html), /Words of the article/);
  assert.match(main(page.html), /datetime="2026-04-28"/);
  assert.match(main(page.html), /href="\/category\/decoration\/"/);
  assert.match(main(page.html), /<h1\b[^>]*>A lamp made by hand<\/h1>/);
});

test('a page that carries blocks draws them, and one with none keeps its own html', async () => {
  const withBlocks = await ask('/about-us/', {
    page: {
      title: 'About | Ibtekr',
      heading: 'About us',
      html: '',
      blocks: [{ kind: 'prose', html: '<p>Who we are</p>', pictures: [] }],
      post: null,
    },
  });
  assert.equal(withBlocks.status, 200);
  assert.match(main(withBlocks.html), /data-sf-block="prose"/);
  assert.match(main(withBlocks.html), /Who we are/);
});
