// The pages of the shop: the address is read by lib/route.js, the words and the menus come from the door, and what is
// around the page is the shell in ui/. One page, whole, from the server.
import { readCached } from './door.js';
import { tablesFor, tidy } from './links.js';
import { checkoutOf } from './checkout-page.js';
import { isThanks, thanksOf } from './thanks-page.js';
import { isLogin, loginOf } from './login-page.js';
import { accountOf, isAccount } from './account-page.js';
import { isTrack, trackOf } from './track-page.js';
import { imagineOf, isImagine } from './imagine-page.js';
import { HTML, MOVE_KEPT, notFound, PAGE_KEPT, policyFor, sec, waiting } from './respond.js';
import { stampForms } from './form-stamp.js';
import { previewEnv, previewResponse, tokenOf } from './preview.js';
import { page as renderPage } from '../ui/shell.js';
import { productLd } from '../ui/head.js';
import { shellWords } from '../words/shell.js';
import { draw as drawHome } from '../pages/home.js';
import { draw as drawList, questionOf } from '../pages/list.js';
import { draw as drawWishlist, idsOf } from '../pages/wishlist.js';
import { draw as drawCart } from '../pages/cart.js';
import { cartWords } from '../words/cart.js';
import { searchPage, suggestPage } from './search.js';
import { draw as drawProduct, load as loadProduct } from '../pages/product.js';
import { blogOf, drawnOf, postsOf } from './blog.js';
import { queryOf } from '../lib/list-ask.js';
import { cairoDay, moved } from './moved.js';
import '../lib/route.js'; // registers IBroute

const { route } = globalThis.IBRoute;
const BUILT = ['home', 'page', 'post', 'collection']; // SF-039: a collection is a page of its own
const LISTS = ['shop', 'category', 'brand', 'attribute', 'store']; // the five that are one screen
// the wishlist is a page whose cards come from the device's numbers
const WISH = ['/wishlist/', '/ar/wishlist/'];
// the cart is the page the device fills: its own words, and the region the script draws into
const CART = ['/cart/', '/ar/cart/'];
// SF-018: the checkout is the page the device fills too — its own words, and the region the script draws into
const CHECKOUT = ['/checkout/', '/ar/checkout/'];
// one product's own page
const PRODUCTS = ['product'];
const langOfPath = (p) => (/^\/ar(\/|$)/.test(p) ? 'ar' : 'en');
/** A page's title as the shop writes it: its own heading, then the shop's name. */
const titleOf = (menus, heading) => `${heading} - ${(menus && menus.name) || heading}`;

/** What the catalogue says about a page, asked at its own address (not the one that was typed). */
async function dataOf(env, kind, its) {
  if (!BUILT.includes(kind)) return null;
  // SF-039: a collection answers by its slug, in its own language, from its own read
  if (kind === 'collection') {
    const slug = String(its || '').split('/').filter(Boolean).pop() || '';
    return readCached(env, 'sf_collection', { slug, lang: langOfPath(its) });
  }
  const data = await readCached(env, 'sf_page', { path: its });
  // SF-023 23.7: a `coupons` block shows the codes that are public *now*, and the list is read here — the one place the
  // page and the preview both come through — so a code made private disappears from both, and the document itself never
  // stores a code. A page with no coupons block reads nothing extra.
  if (kind !== 'page' || !data || !Array.isArray(data.blocks)) return data;
  if (!data.blocks.some((one) => one && one.kind === 'coupons')) return data;
  const codes = await readCached(env, 'shop_public_codes', { most: 40 });
  return {
    ...data,
    blocks: data.blocks.map((
      one,
    ) => (one && one.kind === 'coupons' ? { ...one, codes: Array.isArray(codes) ? codes : [] } : one)),
  };
}

/** The page itself: what the catalogue gave, or the one a kind that is not built yet still has. */
function pageOf({ data, name, pageLang, path }) {
  if (!data) return waiting({ lang: pageLang, path, name });
  return {
    title: data.title || '',
    description: data.description || '',
    heading: data.heading || data.title || '',
    html: data.html || '',
    image: data.image || null,
  };
}

/** Whether the page is one Google may index, and the twin it points at: only a page that opens. */
function shownOf(data, rest, opens) {
  const index = Boolean(data) && !rest && data.index !== false;
  const other = data && data.other ? data.other : null;
  const twin = other && opens.has(tidy(other).toLowerCase()) ? other : null;
  return { index, twin };
}

/** What a search engine is told: the page's own address and its twin's, and the way back up a page has. */
function hintsOf({ pageLang, index, twin, url, path, heading, kind }) {
  const home = pageLang === 'ar' ? '/ar/' : '/';
  const other = pageLang === 'ar' ? 'en' : 'ar';
  const site = String(url.SITE ?? '');
  const pair = pageLang === 'ar' ? site + twin : site + path;
  const hreflang = index && twin ? { [pageLang]: site + path, [other]: site + twin, 'x-default': pair } : {};
  const up = [{ label: shellWords(pageLang).home, to: home }, { label: heading, to: path }];
  const breadcrumb = kind === 'page' && index ? up : [];
  return { hreflang, breadcrumb };
}

/** The list's page as the shell wants it: the words the catalogue gave, and the cards drawn into its html. */
function listPageOf({ list, pageLang, url, site, query, shop, layout = null, settings = null }) {
  const head = list.head || {};
  return {
    title: head.title || '',
    description: head.description || '',
    heading: head.name || '',
    html: drawList({ list, lang: pageLang, path: url.pathname, query, shop, layout, settings }),
    layout: layout || 'side',
    image: head.image || null,
    other: head.other || null,
    hreflang: {},
    breadcrumb: head.up || [],
    url: String(site || '') + url.pathname,
  };
}

/** A list: its head from the catalogue, its cards and its pages, and the shell around them. */
async function listOf({ env, url, head, found, links, lang, site, menus }) {
  const pageLang = found.lang || lang;
  const question = questionOf({
    kind: found.kind,
    id: found.id,
    lang: pageLang,
    search: url.search,
    links,
    page: found.page,
  });
  const list = await readCached(env, 'sf_list', question);
  if (!list) return notFound({ env, site, lang: pageLang, path: url.pathname, head });
  const shop = pageLang === 'ar' ? '/ar/shop/' : '/shop/';
  const asked = list.question || {};
  const query = queryOf(asked.ask, asked.view);
  const settings = (menus && menus.list) || null;
  const page = listPageOf({
    list: { ...list, question },
    pageLang,
    url,
    site: env.SITE,
    query,
    shop,
    layout: settings ? settings.variant : null,
    settings,
  });
  const index = list.index !== false;
  const shell = { site: { ...site, ld: menus.ld, logo: menus.icon }, menus, lang: pageLang };
  Object.assign(shell, { page, index, kind: found.kind });
  return new Response(head ? null : renderPage(shell), {
    status: 200,
    headers: sec({ 'content-type': HTML, ...PAGE_KEPT }),
  });
}

/** The wishlist: the page's own words from the catalogue, and the cards the device kept, never cached. */
async function wishlistOf({ env, url, head, found, links, lang }) {
  const pageLang = found.lang || lang;
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const site = { ...menus, site: String(env.SITE), track: (menus && menus.track) || null };
  const data = await readCached(env, 'sf_page', { path: url.pathname });
  const ids = idsOf(url.search);
  const cards = ids.length ? await readCached(env, 'sf_cards', { ids, lang: pageLang }) : [];
  const name = tablesFor(links).names.get(url.pathname.toLowerCase());
  const base = pageOf({ data, name, pageLang, path: url.pathname });
  const page = {
    ...base,
    other: (data && data.other) || null,
    hreflang: {},
    breadcrumb: [],
    url: String(env.SITE) + url.pathname,
  };
  page.html = drawWishlist({ cards: Array.isArray(cards) ? cards : [], lang: pageLang, saved: ids.length > 0 });
  const shell = { site: { ...site, ld: menus.ld, logo: menus.icon }, menus, lang: pageLang };
  Object.assign(shell, { page, index: false, kind: 'wishlist' });
  const headers = sec({ 'content-type': HTML, 'cache-control': 'no-store' });
  return new Response(head ? null : renderPage(shell), { status: 200, headers });
}

/** The cart: its own words from the catalogue, the three steps, and never kept. */
async function cartOf({ env, url, head, links, lang }) {
  const pageLang = /^\/ar(\/|$)/.test(url.pathname) ? 'ar' : lang;
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const site = { ...menus, site: String(env.SITE), track: (menus && menus.track) || null };
  const data = await readCached(env, 'sf_page', { path: url.pathname });
  const name = tablesFor(links).names.get(url.pathname.toLowerCase());
  const base = pageOf({ data, name, pageLang, path: url.pathname });
  const page = {
    ...base,
    other: (data && data.other) || null,
    hreflang: {},
    breadcrumb: [],
    url: String(env.SITE) + url.pathname,
  };
  page.html = drawCart({ lang: pageLang });
  // the cart's own words, not the old page's title: the band says what the page is
  page.heading = cartWords(pageLang).title;
  page.title = `${page.heading} - ${(menus && menus.name) || page.heading}`;
  const shell = { site: { ...site, ld: menus.ld, logo: menus.icon }, menus, lang: pageLang };
  Object.assign(shell, { page, index: false, kind: 'cart' });
  return new Response(head ? null : renderPage(shell), {
    status: 200,
    headers: sec({ 'content-type': HTML, 'cache-control': 'no-store' }),
  });
}

/** The numbers a `?seen=` address asks for: digits only, twenty at the most, and nothing else. */
function seenOf(search) {
  const asked = new URLSearchParams(search).get('seen');
  if (!asked) return [];
  return String(asked).split(',').map((one) => one.trim()).filter((one) => /^[0-9]{1,12}$/.test(one))
    .slice(0, 20).map(Number);
}

/** The product's page as the shell wants it: its own words, the drawn page, and what Google is told about it. */
function productPageOf({ product, site, pageLang, path, today, search, address, seen = null }) {
  const images = product.images || [];
  return {
    title: product.title || product.name,
    description: product.description || '',
    heading: product.name,
    html: drawProduct({ product, lang: pageLang, site: { ...site, contact: site.contact || {} }, today, search, seen }),
    image: (images[0] && images[0].src) || null,
    other: product.other || null,
    hreflang: {},
    // the crumbs Google reads are the ones the page shows: the home, the categories, and the product's own name
    breadcrumb: [{ label: shellWords(pageLang).home, to: pageLang === 'ar' ? '/ar/' : '/' }, ...(product.up || []), {
      label: product.name,
      to: product.path,
    }],
    url: String(address) + path,
    product: { id: product.id, price: product.price, stock: product.stock },
    ld: productLd(product, site, pageLang),
  };
}

/**
 * One product, whole: the catalogue's answer, the pictures and the buy column beside them, the panels under both, and
 * the shell around it. A product the catalogue does not answer with is the page that is not there.
 */
async function productOf({ env, url, head, found, lang }) {
  const pageLang = found.lang || lang;
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const site = { ...menus, site: String(env.SITE), track: (menus && menus.track) || null };
  const read = (name, args) => readCached(env, name, args);
  const product = await loadProduct({ read, id: found.id, lang: pageLang });
  if (!product) return notFound({ env, site, lang: pageLang, path: url.pathname, head });
  // ?seen= asks for the same page with the products this device saw before: never kept, always fresh
  const seenIds = seenOf(url.search);
  const seen = seenIds.length ? { items: await readCached(env, 'sf_cards', { ids: seenIds, lang: pageLang }) } : null;
  const page = productPageOf({
    product,
    site,
    pageLang,
    path: url.pathname,
    today: cairoDay(env),
    search: url.search,
    address: env.SITE,
    seen,
  });
  const shell = { site: { ...site, ld: menus.ld, logo: menus.icon }, menus, lang: pageLang };
  Object.assign(shell, { page, index: product.index !== false, kind: 'product' });
  // a page asked for with ?seen= is never kept: the row belongs to this device, not to the next visitor
  // a product's page calls the imagine function from the browser, so its policy names the functions' origin
  const policy = { 'content-security-policy': policyFor('product', env) };
  const headers = seen
    ? sec({ 'content-type': HTML, 'cache-control': 'no-store', ...policy })
    : sec({ 'content-type': HTML, ...PAGE_KEPT, ...policy });
  return new Response(head ? null : renderPage(shell), { status: 200, headers });
}

/** The home draws its blocks into the page it was given: the shell's h1, then the blocks in their order. */
const blocksOf = (kind, pageLang, data) => (kind === 'home' ? drawHome({ lang: pageLang, blocks: data?.blocks }) : '');

/**
 * One page of the shop, whole: the menus and the words around it, the data it was given, what Google is told about
 * it, and the shell drawn around all of that.
 */
async function answerOf({ env, url, head, found, links, lang }) {
  const { tables, names, opens, own } = tablesFor(links);
  const pageLang = found.lang || lang;
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const site = { ...menus, site: String(env.SITE), track: (menus && menus.track) || null };
  if (found.kind === 'missing') return notFound({ env, site, lang: pageLang, path: url.pathname, head });
  // the page's own address, not the one that was typed: /my-account/orders/ is the page /my-account/ with something
  // after it
  const its = own.get(`${found.kind} ${pageLang} ${found.id}`) || url.pathname;
  const data = await dataOf(env, found.kind, its);
  const unbuilt = BUILT.includes(found.kind) && !data && !found.rest;
  if (unbuilt) return notFound({ env, site, lang: pageLang, path: url.pathname, head });
  const base = pageOf({ data, name: names.get(tidy(its).toLowerCase()), pageLang, path: url.pathname });
  const { index, twin } = shownOf(data, found.rest, opens);
  const urlOf = String(env.SITE) + url.pathname;
  const heading = base.heading || base.title;
  const hints = hintsOf({ pageLang, index, twin, url: env, path: url.pathname, heading, kind: found.kind });
  const drawn = drawnOf({ kind: found.kind, base, data, pageLang, path: url.pathname, heading });
  const page = { ...base, other: twin, hreflang: hints.hreflang, breadcrumb: hints.breadcrumb, url: urlOf };
  // جهة الاتصال للفورم اللي من غير JavaScript: بتتحط قبل الرسم، والبلوك بيقراها
  globalThis.IBSiteContact = (site && site.contact) || {};
  const blocks = blocksOf(found.kind, pageLang, data);
  if (blocks) page.html = blocks;
  Object.assign(page, drawn);
  const shell = { site: { ...site, ld: menus.ld, logo: menus.icon }, menus, lang: pageLang };
  Object.assign(shell, { page, index, kind: found.kind });
  let body = renderPage(shell);
  // سكّ الفورم وقت الرد: التوكن بيتولد هنا، لأن اللي بيقيس الزمن لازم يكون السيرفر (SF-030)
  if (!head) {
    body = await stampForms(body, {
      secret: env && env.STORE_DOOR_SECRET,
      path: url.pathname,
      now: Math.floor(Date.now() / 1000),
    });
  }
  return new Response(head ? null : body, { status: 200, headers: sec({ 'content-type': HTML, ...PAGE_KEPT }) });
}

/** The pages the device fills (the wishlist, the cart, the checkout): the one this address names, or null. */
async function devicePageOf({ env, url, head, found, links, lang, pageOf, titleOf }) {
  if (WISH.includes(url.pathname)) return wishlistOf({ env, url, head, found, links, lang });
  if (CART.includes(url.pathname)) return cartOf({ env, url, head, links, lang });
  if (CHECKOUT.includes(url.pathname)) return checkoutOf({ env, url, head, lang, titleOf });
  if (isThanks(url.pathname)) return thanksOf({ env, url, head, lang, titleOf });
  if (isLogin(url.pathname)) return loginOf({ env, url, head, lang, titleOf });
  // SF-036: the account, one order, the address form and the tracking form — one screen each, both languages
  // the old site's own account addresses (/my-account/orders/, /my-account/view-order/<n>/) are this screen too
  const account = isAccount(found) || (found.rest && /^(\/ar)?\/my-account\//.test(url.pathname));
  if (account) return accountOf({ env, url, head, lang, titleOf, found });
  // SF-021: «تخيّل» is a plain screen too — it draws its own h1 inside the mount, and its code comes on a press
  const plain = [[isTrack, trackOf], [isImagine, imagineOf]].find(([is]) => is(found));
  if (plain) return plain[1]({ env, url, head, lang, titleOf, found });
  return null;
}

/** A search (or the panel under the field), a list, or a page of the site: what is left after the device's own. */
async function foundPageOf({ env, url, head, found, links, lang }) {
  if (found.kind === 'search') {
    return url.searchParams.get('part') === 'suggest'
      ? suggestPage({ env, url, found, links, lang })
      : searchPage({ env, url, head, found, links, lang });
  }
  if (!LISTS.includes(found.kind)) return answerOf({ env, url, head, found, links, lang });
  const pageLang = found.lang || lang;
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  return listOf({ env, url, head, found, links, lang, site: { ...menus, site: String(env.SITE) }, menus });
}

/** The pages of the shop: one page, whole, from the server. */
export const Pages = {
  async fetch(request, env) {
    const url = new URL(request.url);
    // SF-022 §4: a preview key makes every read go through sf_preview. A key that does not answer is no key at all:
    // the page is served exactly as it would be without one (22.2).
    const token = tokenOf(url);
    let preview = null;
    let live = env;
    if (token) {
      const probe = await readCached(previewEnv(env, token), 'sf_links', {});
      if (probe) {
        preview = token;
        live = previewEnv(env, token);
      }
    }
    env = live;
    globalThis.IBWordOver = {}; // SF-038 §4: filled by the door as the page reads its own language — no extra read
    const answer = await this.answer(request, env, url);
    return preview ? previewResponse(answer, preview, env) : answer;
  },

  async answer(request, env, url) {
    const links = await readCached(env, 'sf_links', {});
    const found = route(url.pathname + url.search, tablesFor(links).tables);
    const away = moved(found);
    if (away && !CHECKOUT.includes(url.pathname) && !isThanks(url.pathname)) return away;
    const lang = langOfPath(url.pathname);
    const head = request.method === 'HEAD';
    const device = await devicePageOf({ env, url, head, found, links, lang, pageOf, titleOf });
    if (device) return device;
    const blog = blogOf(url.pathname);
    if (blog) return postsOf({ env, url, head, ask: blog, lang });
    if (PRODUCTS.includes(found.kind)) return productOf({ env, url, head, found, lang });
    return foundPageOf({ env, url, head, found, links, lang });
  },
};
