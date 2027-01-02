// SF-013 · the blog and the article, from the server: the address of a blog page, the ten articles of a page, and the
// blocks a post or a page draws for itself. The shell around them is ui/, the words are words/.
import { readCached } from './door.js';
import { HTML, notFound, PAGE_KEPT, sec } from './respond.js';
import { page as renderPage } from '../ui/shell.js';
import { shellWords } from '../words/shell.js';
import { draw as drawPosts } from '../pages/posts.js';
import { draw as drawPost } from '../pages/post.js';
import { draw as drawBlockPage } from '../pages/page.js';

const BLOG = /^(\/ar)?(?:\/blog\/|\/category\/([^/]+)\/)(?:page\/(\d+)\/)?$/;
const AR = /^\/ar(\/|$)/;

/** The part of a blog address that says which language it is in. */
const langOf = (arabic) => (arabic ? 'ar' : 'en');

/** The topic a blog address asks for, or null for the whole blog. */
function topicOf(part, lang) {
  if (!part) return null;
  return `${lang === 'ar' ? '/ar' : ''}/category/${part}/`;
}

/** The address of a blog page, read: the blog or one of its topics, in one language, at one page number. */
export function blogOf(pathname) {
  const at = BLOG.exec(pathname);
  if (!at) return null;
  const lang = langOf(at[1]);
  const page = at[3] ? Number(at[3]) : 1;
  if (!(page > 0)) return null;
  return { lang, topic: topicOf(at[2], lang), page, base: `${lang === 'ar' ? '/ar' : ''}/blog/` };
}

/** The name of the blog in the language of the page, when the catalogue does not name it. */
const nameOf = (head, words) => head.name || words.blogTitle || 'Blog';

/** Where the blog stands: the home, then the blog or the topic it is showing. */
function crumbOf({ ask, words, name }) {
  const home = ask.lang === 'ar' ? '/ar/' : '/';
  return [{ label: words.home, to: home }, { label: name, to: ask.topic || ask.base }];
}

/** The page the shell is given: the blog's own head, its articles drawn, and where it stands. */
function blogPageOf({ list, url, ask, words }) {
  const head = list.head || {};
  const name = nameOf(head, words);
  return {
    title: head.title || '',
    description: head.description || '',
    heading: name,
    html: drawPosts({ list, lang: ask.lang, path: url.pathname, title: name }),
    image: null,
    other: head.other || null,
    hreflang: {},
    breadcrumb: crumbOf({ ask, words, name }),
    url: String(url.site) + url.pathname,
  };
}

/** Whether the address asks for a page after the last one: a blog has no page there. */
const pastOf = (list, ask) => list.total > 0 && ask.page > (list.pages || 1);

/** The blog's answer, whole: the page the shell is given, the shell around it, and the status it goes out with. */
function blogAnswer({ env, url, head, ask, list, menus }) {
  const site = { ...menus, site: String(env.SITE) };
  const page = blogPageOf({ list, url: { ...url, site: env.SITE }, ask, words: shellWords(ask.lang) });
  const shell = { site: { ...site, ld: menus.ld, logo: menus.icon }, menus, lang: ask.lang };
  Object.assign(shell, { page, index: ask.page === 1, kind: 'posts' });
  return new Response(head ? null : renderPage(shell), {
    status: 200,
    headers: sec({ 'content-type': HTML, ...PAGE_KEPT }),
  });
}

/** The blog: its ten articles, its head, its pages, and the shell around them. */
export async function postsOf({ env, url, head, ask, lang }) {
  const menus = await readCached(env, 'sf_site', { lang: ask.lang });
  const list = await readCached(env, 'sf_posts', { ask: { lang: ask.lang, topic: ask.topic, page: ask.page } });
  const site = { ...menus, site: String(env.SITE) };
  if (!list || pastOf(list, ask)) return notFound({ env, site, lang: ask.lang, path: url.pathname, head });
  return blogAnswer({ env, url, head, ask, list, menus });
}

/** The headline a search engine is given: the page's title without the shop's own suffix. */
const headlineOf = (base) =>
  String(base.title || base.heading || '')
    .replace(/\s*[-|–]\s*Ibtekr club\s*$/i, '').trim();

/** An article as a search engine reads it: its headline, its two days, its picture, and who wrote it. */
function articleLd({ base, post }) {
  const ld = {
    '@type': 'BlogPosting',
    headline: headlineOf(base),
    author: { '@type': 'Organization', name: 'Ibtekr club' },
    publisher: { '@type': 'Organization', name: 'Ibtekr club' },
  };
  if (post && post.date) ld.datePublished = post.date;
  if (post && (post.modified || post.date)) ld.dateModified = post.modified || post.date;
  if (base.picture && base.picture.src) ld.image = base.picture.src;
  return ld;
}

/** An article's own page: its blocks drawn, its two days, and the BlogPosting a search engine reads. */
function postPageOf({ base, data, pageLang, path, heading }) {
  const page = { ...base, picture: data.picture || null };
  const post = data.post || null;
  return {
    html: drawPost({ page, post, blocks: data.blocks || [], lang: pageLang }),
    article: true,
    published: (post && post.date) || null,
    modified: (post && post.modified) || null,
    ld: articleLd({ base: page, post }),
    breadcrumb: articleCrumbs({ pageLang, path, heading, post }),
  };
}

/** The four crumbs of an article: the home, the blog, the topic it belongs to, and the article's own name. */
function articleCrumbs({ pageLang, path, heading, post }) {
  const words = shellWords(pageLang);
  const blog = pageLang === 'ar' ? '/ar/blog/' : '/blog/';
  const crumbs = [{ label: words.home, to: pageLang === 'ar' ? '/ar/' : '/' }, { label: words.blogTitle, to: blog }];
  if (post && post.topic && post.topic.to) crumbs.push({ label: post.topic.label, to: post.topic.to });
  crumbs.push({ label: heading, to: path });
  return crumbs;
}

/**
 * What a post or a page draws for itself: the blocks the import read, and for a post its own date, topic and the
 * articles beside it. A kind that draws nothing of its own leaves the catalogue's html where it is.
 */
export function drawnOf({ kind, base, data, pageLang, path = '', heading = '' }) {
  if (!data) return {};
  if (kind === 'post') return postPageOf({ base, data, pageLang, path, heading });
  if (kind === 'page' && Array.isArray(data.blocks) && data.blocks.length) {
    // the shell draws the page's one h1: the blocks stand under it, never beside a second one
    return { html: drawBlockPage({ page: base, blocks: data.blocks, lang: pageLang, withHeading: false }) };
  }
  return {};
}
