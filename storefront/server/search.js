// SF-012 · one search on the server: the word cut down, the index asked in memory, the list asked for those ids, and
// the two answers this screen gives — the page, and the fragment the panel swaps in (spec §2–§3).
import { askOf, queryOf } from '../lib/list-ask.js';
import '../lib/search-words.js'; // registers IBSearchWords
import { brandSlugs } from '../pages/list.js';
import { draw as drawSearch, noneHtml, startHtml } from '../pages/search.js';
import { suggestHtml } from '../ui/suggest.js';
import { docTitleOf, h1Of, searchWords } from '../words/search.js';
import { card } from '../ui/card.js';
import { indexesOf, searchOf } from './find.js';
import { readCached } from './door.js';
import { busy, HTML, PAGE_KEPT, sec } from './respond.js';
import { page as renderPage } from '../ui/shell.js';

const { indexOf, plain } = globalThis.IBSearchWords;

/** A word is read at most this far: eighty characters and eight words, before any work is done with it (12.6). */
const MAX_CHARS = 80;
const MAX_WORDS = 8;
/** The most ids one search may page through: the list's own ceiling. */
const MAX_IDS = 1000;
/** The panel answers from two characters, and says nothing at all under them. */
const FEWEST = 2;

/** The word as the shop reads it: trimmed, eight words at most, eighty characters at most. */
export function wordOf(text) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  return flat.split(' ').slice(0, MAX_WORDS).join(' ').slice(0, MAX_CHARS).trim();
}

/** The part of the address every link on this screen must keep: the word, and the old site's post_type. */
export const keepOf = (word) => `s=${encodeURIComponent(word)}&post_type=product`;

/** The question `sf_list` is asked for one search: the ids, the page, and the order and filters asked for. */
export function questionOf({ lang, ids = [], page = 1, asked = { ask: {} } }) {
  const question = { kind: 'search', lang, ids, page: Number(page) || 1 };
  const order = asked.ask || {};
  if (order.sort) question.sort = order.sort;
  if (order.filters) question.filters = order.filters;
  return question;
}

/** The ids one word finds, in the engine's order; null when the words could not be read at all. */
export async function foundOf({ read, lang, site, word }) {
  const indexes = await indexesOf(read, lang, site);
  if (!indexes) return null;
  const found = searchOf(indexes, word);
  const ids = found.products.map((one) => one.id).slice(0, MAX_IDS);
  const meant = (found.meant || []).map((one) => (typeof one === 'string' ? one : one && one.word)).filter(Boolean);
  return { ids, how: found.how, meant };
}

/** The category rows of one language, from the catalogue's own link table: the names the panel matches. */
const catsOf = (links, lang) =>
  ((links && links.rows) || [])
    .filter((row) => row && row.kind === 'category' && row.name && row.path && row.lang === lang);

/** The category names as an index, built once for one read of the links (a WeakMap, not a timer). */
const catIndexes = new WeakMap();
function catIndex(rows) {
  const had = catIndexes.get(rows);
  if (had) return had;
  const made = indexOf(rows.map((row) => ({ id: row.id, name: row.name })), []);
  catIndexes.set(rows, made);
  return made;
}

/**
 * The categories the panel offers for one word: whole words, a group word or a three-letter beginning, never a repair
 * and never a middle letter — and for each, the picture and the parent its own list gives (element 6).
 */
export async function catLinesOf({ read, lang, links, word }) {
  const rows = catsOf(links, lang);
  if (!rows.length || word.length < FEWEST) return [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const hit = plain(catIndex(rows), word).slice(0, 3).map((one) => byId.get(one.id)).filter(Boolean);
  const lists = await Promise.all(hit.map((row) => read('sf_list', { kind: 'category', id: row.id, lang })));
  return hit.map((row, i) => {
    const head = (lists[i] && lists[i].head) || {};
    const up = head.up || [];
    return {
      id: row.id,
      name: head.name || row.name,
      path: row.path,
      image: head.image || null,
      parent: up.length ? up[up.length - 1].label : '',
    };
  });
}

/** The shop's best sellers, drawn as the list draws them: the cards the start state and the empty answer show. */
const bestHtmlOf = (
  { items = [], lang },
) => (items.length
  ? `<ul class="sf-grid sf-grid-best">${
    items.slice(0, 8).map((item) => `<li class="sf-grid-item">${card(item, lang)}</li>`).join('')
  }</ul>`
  : '');

/** What the page around the results says about itself: its own address, the word, and Google kept out of it. */
function pageObjOf({ list = null, lang, site = '', path = '/', search = '', word = '', html = '', index = false }) {
  const words = searchWords(lang);
  const page = (list && list.page) || 1;
  const pages = (list && list.pages) || 1;
  const home = lang === 'ar' ? '/ar/' : '/';
  const shop = lang === 'ar' ? '/ar/shop/' : '/shop/';
  const crumbs = [{ label: words.crumbHome, to: home }, { label: words.crumbShop, to: shop }];
  if (word) crumbs.push({ label: words.crumbSearch(word), to: `${home}?${keepOf(word)}` });
  if (page > 1) crumbs.push({ label: words.crumbPage(page), to: `${home}page/${page}/?${keepOf(word)}` });
  const own = String(site) + path + search;
  const name = docTitleOf(words, { word, page, pages });
  return {
    title: name,
    description: '',
    heading: h1Of(words, { word, page }),
    html,
    image: null,
    other: null,
    hreflang: {},
    breadcrumb: crumbs,
    url: own,
    word,
    // the language link goes to the other language's shop, not to the other home (spec §3)
    other: lang === 'ar' ? '/shop/' : '/ar/shop/',
    ld: { '@type': 'SearchResultsPage', url: own, name, inLanguage: lang },
    index,
  };
}

/** The page as the shop serves it: the shell around it, and a minute at the edge. */
const answerOf = ({ env, site, menus, lang, page, head, kind = 'search', kept = PAGE_KEPT }) => {
  const shell = { site: { ...site, ld: menus.ld, logo: menus.icon }, menus, lang, page, index: false, kind };
  const body = renderPage(shell);
  return new Response(head ? null : body, { status: 200, headers: sec({ 'content-type': HTML, ...kept }) });
};

/**
 * The results page, whole: the band, the word in its field, the list of what the word found — or, with no word, the
 * start state, and with nothing found, the page that says so and offers the way on (elements 10–28).
 */
/** The page of a word that found nothing: the word, the near words, the categories, and the shop's best sellers. */
async function nonePage({ ctx, word, result, links, bestHtml }) {
  const cats = await catLinesOf({ read: ctx.read, lang: ctx.pageLang, links, word });
  const popular = ctx.menus.popular || [];
  const html = noneHtml({ word, meant: result.meant, children: cats, lang: ctx.pageLang, bestHtml, popular });
  return answerOf({ ...ctx.at, page: pageObjOf({ ...ctx.where, word, html }) });
}

/** The page of a word that found something: the list of those ids, drawn as the search screen draws it. */
async function foundPage({ ctx, word, result, asked, found }) {
  const list = await ctx.read('sf_list', questionOf({ lang: ctx.pageLang, ids: result.ids, page: found.page, asked }));
  if (!list) return busy({ env: ctx.env, lang: ctx.pageLang, path: ctx.path, head: ctx.head });
  const keep = keepOf(word);
  // the page's own query, the word first: the pager and "show more" append it to /page/N/ as it stands
  const query = [queryOf(asked.ask, asked.view), keep].filter(Boolean).join('&');
  const settings = ctx.menus.list || null;
  const html = drawSearch({
    list,
    lang: ctx.pageLang,
    path: ctx.path,
    query,
    shop: ctx.shop,
    settings,
    layout: settings && settings.variant,
    word,
    how: result.how,
    meant: result.meant,
    keep,
    children: ctx.children,
    popular: ctx.menus.popular || [],
  });
  return answerOf({ ...ctx.at, page: pageObjOf({ ...ctx.where, word, list, html }) });
}

/** The start state: no word yet, so nothing to search, nothing to count, and the shop's own way in. */
function startPage({ ctx, bestHtml, children }) {
  const html = startHtml({ lang: ctx.pageLang, children, bestHtml, popular: ctx.menus.popular || [] });
  return answerOf({ ...ctx.at, page: pageObjOf({ ...ctx.where, search: '', word: '', html }) });
}

/** The results page, whole: the start state, the word that found nothing, or the word that did. */
export async function searchPage({ env, url, head, found, links, lang }) {
  const pageLang = found.lang || lang;
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const site = { ...menus, site: String(env.SITE) };
  const read = (name, args) => readCached(env, name, args);
  const word = wordOf(url.searchParams.get('s'));
  const asked = askOf(url.search, { brandSlug: brandSlugs(links) });
  const ctx = {
    env,
    url,
    head,
    found,
    links,
    lang,
    pageLang,
    read,
    menus,
    path: url.pathname,
    word,
    asked,
    shop: pageLang === 'ar' ? '/ar/shop/' : '/shop/',
    children: [],
    at: { env, site, menus, lang: pageLang, head },
    where: { lang: pageLang, site: env.SITE, path: url.pathname, search: url.search },
  };
  const shopList = await read('sf_list', { kind: 'shop', lang: pageLang });
  if (!shopList) return busy({ env, lang: pageLang, path: url.pathname, head });
  const bestHtml = bestHtmlOf({ items: shopList.items || [], lang: pageLang });
  ctx.children = shopList.children || [];
  const children = ctx.children;
  if (!word) return startPage({ ctx, bestHtml, children });
  const result = await foundOf({ read, lang: pageLang, site: menus, word });
  if (!result) return busy({ env, lang: pageLang, path: url.pathname, head });
  if (!result.ids.length) return nonePage({ ctx, word, result, links, bestHtml });
  return foundPage({ ctx, word, result, asked, found });
}

/** The fragment the panel puts under the field: the same search, its own address, and never kept (spec §3). */
export async function suggestPage({ env, url, found, links, lang }) {
  const pageLang = found.lang || lang;
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const read = (name, args) => readCached(env, name, args);
  const word = wordOf(url.searchParams.get('s'));
  const headers = sec({ 'content-type': HTML, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
  const empty = `<div class="sf-sug" data-sf-suggest role="listbox"></div>`;
  if (word.length < FEWEST) return new Response(empty, { status: 200, headers });
  const result = await foundOf({ read, lang: pageLang, site: menus, word });
  if (!result) return busy({ env, lang: pageLang, path: url.pathname, head: false });
  const cats = await catLinesOf({ read, lang: pageLang, links, word });
  let items = [], total = 0;
  if (result.ids.length) {
    const list = await read('sf_list', { kind: 'search', lang: pageLang, ids: result.ids.slice(0, 24) });
    if (!list) return busy({ env, lang: pageLang, path: url.pathname, head: false });
    items = list.items || [];
    total = list.total ?? items.length;
  }
  const html = suggestHtml({ word, lang: pageLang, categories: cats, products: items, total, meant: result.meant });
  return new Response(html, { status: 200, headers });
}
