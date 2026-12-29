// What stands around every page (package SF-008 is held to it): the menus of both languages, each link with the
// address it must carry on the new site, and what the <head> of a page of every kind says today, which is what Google
// and the shares read.
//
//   node tools/storefront/shell.mjs       reads the live site again and rewrites tests/fixtures/shell-2026-12.json
//
// The lists that show nothing are known from titles.mjs, which runs first: a menu leaves them out. 42 plain GETs of
// public pages, three at a time (15 seconds); no script of the site runs, so no visitor is counted. Reads only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HOST, langOf, pathOf, readFile, readRedirects } from './links-core.mjs';
import { readTitles } from './titles.mjs';

const at = (f) => fileURLToPath(new URL(`../../tests/fixtures/${f}`, import.meta.url));
const FILE = at('shell-2026-12.json');
const UA = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';

/**
 * One page of every kind, English then Arabic. A name is the kind; what follows it is what is special about the page.
 */
export const PAGES = [
  ['home', '/', '/ar/'],
  ['shop', '/shop/', '/ar/shop/'],
  ['shop page 2', '/shop/page/2/', '/ar/shop/page/2/'],
  ['shop filtered', '/shop/?filter_color=black', '/ar/shop/?filter_color=%d8%a3%d8%a8%d9%8a%d8%b6'],
  ['category', '/product-category/furniture/', '/ar/product-category/furniture-ar/'],
  ['category page 2', '/product-category/decor/page/2/', '/ar/product-category/decor-ar/page/2/'],
  [
    'product variable',
    '/product/fiberglass-pendant-light-a108/',
    '/ar/product/%d9%86%d8%ac%d9%81%d8%a9-%d9%85%d8%b9%d9%84%d9%82%d8%a9-%d9%81%d8%a7%d9%8a%d8%a8%d8%b1-%d8%ac%d9%84%d8%a7%d8%b3-a108/',
  ],
  ['brand', '/brand/home-accessories/', '/ar/brand/home-accessories/'],
  ['attribute', '/color/black/', '/ar/color/%d8%a3%d8%a8%d9%8a%d8%b6/'],
  ['store', '/store/antekama/', '/ar/store/antekama/'],
  ['page', '/delivery-and-return/', '/ar/delivery-and-return/'],
  ['page of a style', '/rustic/', '/ar/rustic/'],
  ['blog', '/blog/', '/ar/blog/'],
  // its Arabic address is read from the file, by its translation
  ['post', '/how-to-style-your-living-room-with-macrame-wall-decor/', null],
  ['topic', '/category/decoration/', '/ar/category/decoration-ar/'],
  ['search', '/?s=mirror&post_type=product', '/ar/?s=%d9%85%d8%b1%d8%a7%d9%8a%d8%a9&post_type=product'],
  ['cart', '/cart/', '/ar/cart/'],
  ['checkout', '/checkout/', '/ar/checkout/'],
  ['account', '/my-account/', '/ar/my-account/'],
  ['wishlist', '/wishlist/', '/ar/wishlist/'],
  ['missing', '/there-is-no-such-page/', '/ar/there-is-no-such-page/'],
];

// Words of the menus printed wrong today: spelling, and a column named Fashion that opens the accessories of Decor
// while all under it is of Fashion.
export const SPELL = {
  'Shop by categorey': 'Shop by category',
  Fahion: 'Fashion',
  'الآثاث': 'الأثاث',
  'حسابى': 'حسابي',
  'بنى': 'بني',
  'رمادى': 'رمادي',
  'أباجوره مكتب': 'أباجورة مكتب',
  'النمط الريفى': 'النمط الريفي',
  'النمط البوهيمى': 'النمط البوهيمي',
  'النمط الكلاسيكى': 'النمط الكلاسيكي',
  'حسب لون': 'حسب اللون',
  'Extra 10% Off On your first order': 'Extra 10% off on your first order',
  'خصم اضافي 10% علي أول طلب': 'خصم إضافي 10% على أول طلب',
  'خصم اضافى 10% على طلبك الأول': 'خصم إضافي 10% على أول طلب',
  'الشروط و الاحكام': 'الشروط والأحكام',
};
export const LEADS = { Fashion: '/product-category/fashion/', 'فاشون': '/ar/product-category/fashion-ar/' };
/** The line of the offer bar → { text, code }: «EXTRA 10% OFF ON YOUR FIRST ORDER USE CODE : Ibtekr10». */
export function offerOf(line) {
  const m = String(line ?? '').match(/^(.*?)\s*(?:use code|كود الخصم|[إا]ستخدم كود)\s*:?\s*([\w-]+)/i);
  return m ? { text: SPELL[m[1]] ?? m[1], code: m[2] } : null;
}
const SOCIAL = {
  'www.facebook.com': 'Facebook',
  'www.instagram.com': 'Instagram',
  'www.youtube.com': 'YouTube',
  'www.linkedin.com': 'LinkedIn',
  'www.tiktok.com': 'TikTok',
};
/** A label the theme's CSS made capital, or that was typed small: «CONTaCT US», «decor» → a sentence's own case. */
export const cased = (t) =>
  (/^[A-Z]{3,}|^[a-z]/.test(t) ? t[0].toUpperCase() + t.slice(1).toLowerCase() : t).replace(/\bibtekr\b/gi, 'Ibtekr');

const words = (p) => {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
};
const key = (p) => words(p).toLowerCase().replace(/\/*$/, '/');

/**
 * The link file and the redirect table as one question: which address opens this one's page, or null when nothing is
 * there. `empty` = lists with no product in them (titles.mjs).
 */
export function opener(rows, redirects, empty = new Set()) {
  const open = new Map(
      rows.filter((r) => (r.status === 200 || r.status === 302) && !empty.has(r.path)).map((
        r,
      ) => [key(r.path), r.path]),
    ),
    on = new Map(redirects.map((r) => [key(r.from), r.to]));
  return (href) => {
    const u = new URL(href, HOST);
    if (u.origin !== HOST) {
      // a social page, without the share's own marks
      return u.origin + u.pathname + (u.searchParams.has('id') ? `?id=${u.searchParams.get('id')}` : '');
    }
    const brand = u.searchParams.get('filter_brand'),
      path = brand ? `${langOf(u.pathname) === 'ar' ? '/ar' : ''}/brand/${brand}/` : u.pathname;
    const to = on.get(key(path)) ?? open.get(key(path)) ?? null;
    return empty.has(to) ? null : to;
  };
}

/**
 * The links of one menu as the page has them → { links, gone }: as the new site prints them, and the ones that open
 * nothing.
 * `raw` [{ d, label, href, turn }] (d = how deep, turn = the switch to the other language) · `opens` = opener() ·
 * `lang` of the page ·
 * `same` = label → address, from the rest of that language's menus · `names` = address → the name of what it opens (a
 * brand, whose
 * link is only a picture). A link that leaves the page's language goes to the same page in it. What was changed stands
 * beside it in `was`.
 */
export function menuOf(raw, opens, lang, same = {}, names = {}) {
  const links = [], gone = [], last = (p) => words(p).split('?')[0].split('/').filter(Boolean).pop()?.toLowerCase();
  for (const x of raw) {
    const old = x.href.startsWith(HOST) ? pathOf(x.href) : x.href,
      said = cased(SPELL[x.label] ?? x.label),
      own = old.startsWith('/');
    let to = opens(x.href);
    // an empty category: the site sends it to the one above, a menu leaves it out
    if (own && to && /\/product-category\//.test(old) && last(old) !== last(to)) to = null;
    if (own && to && langOf(to) !== lang && !x.turn) to = same[said] ?? null;
    if (own && to && LEADS[said] && x.d === 2) to = LEADS[said];
    if (!to) {
      gone.push(`${said || last(old.replace('?filter_brand=', '/'))}: ${words(old)}`);
      continue;
    }
    const label = names[to] ?? (own ? said : SOCIAL[new URL(to).host] ?? said),
      was = {
        ...(x.label && label !== x.label ? { label: x.label } : {}),
        ...(own && words(old) !== words(to) ? { href: words(old) } : {}),
      };
    if (!links.some((y) => y.d === x.d && y.to === to)) {
      links.push({ d: x.d, label, to, ...(Object.keys(was).length ? { was } : {}) });
    }
  }
  return { links, gone };
}

// ---- what is read inside the page (the browser parses the text; nothing of it runs) ----
/* c8 ignore start */
function menusIn(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (
    const s of d.querySelectorAll(
      'style,script,template,.elementor-hidden-desktop.elementor-hidden-tablet.elementor-hidden-mobile',
    )
  ) s.remove(); // the last: hidden on every size, an old campaign's line still in the page
  const text = (e) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const links = (root, depth = () => 0) =>
    [...(root?.querySelectorAll('a[href]') ?? [])].filter((a) => !/^#/.test(a.getAttribute('href'))).map((a) => ({
      d: depth(a),
      label: text(a).replace(/^\d+( items)?\s*/, ''),
      href: new URL(a.getAttribute('href'), 'https://ibtekr.club').href,
    }));
  const nav = d.querySelector('.whb-header-bottom .menu'),
    bar = d.querySelector('.whb-top-bar'),
    foot = d.querySelector('.main-footer');
  const depth = (a) => {
    const li = a.closest('li.menu-item'), top = li?.classList.contains('item-level-0');
    if (top) return 0;
    if (li?.classList.contains('item-level-1') && a.parentElement === li) return 1;
    return a.closest('.sub-sub-menu') ? 3 : 2;
  };
  const lists = [];
  let title = '', said = ''; // the footer in its own order: a title, then the list under it
  for (const e of foot?.querySelectorAll('.wd-text-block,ul.wd-list') ?? []) {
    if (e.tagName === 'UL') {
      if (links(e).some((x) => x.href.startsWith('https://ibtekr.club'))) lists.push({ title, links: links(e) });
    } else {
      title = text(e);
      if (!said && title.length > 30) said = title;
    }
  }
  return {
    offer: [...(d.querySelector('.header-banner')?.querySelectorAll('.e-parent,.elementor-top-section') ?? [])].map(
      text,
    ),
    tagline: text(bar?.querySelector('.wd-header-text')),
    said,
    top: links(bar).filter((x) => x.href.startsWith('https://ibtekr.club')),
    social: links(foot).filter((x) => !x.href.startsWith('https://ibtekr.club')),
    nav: links(nav, depth),
    member: links(d.querySelector('.whb-header-bottom')).slice(-1),
    drawer: links(d.querySelector('[data-elementor-type="popup"]')),
    bottom: links(d.querySelector('.wd-toolbar')),
    posts: links(foot?.querySelector('.woodmart-recent-posts')),
    images: [...(foot?.querySelectorAll('.recent-posts-thumbnail') ?? [])].map((
      a,
    ) => [
      a.getAttribute('href'),
      a.querySelector('img')?.getAttribute('data-lazy-src') ?? a.querySelector('img')?.getAttribute('src'),
    ]),
    lists,
  };
}
function headIn(html) {
  const d = new DOMParser().parseFromString(html, 'text/html'),
    one = (q, a = 'content') => d.querySelector(q)?.getAttribute(a) ?? null;
  const metas = (p) =>
    Object.fromEntries(
      [...d.querySelectorAll(`meta[property^="${p}"],meta[name^="${p}"]`)].map((
        m,
      ) => [m.getAttribute('property') ?? m.getAttribute('name'), m.getAttribute('content')]),
    );
  return {
    lang: d.documentElement.lang,
    dir: d.documentElement.dir || null,
    title: d.title.trim(),
    description: one('meta[name="description"]'),
    robots: one('meta[name="robots"]'),
    canonical: one('link[rel="canonical"]', 'href'),
    hreflang: Object.fromEntries(
      [...d.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.hreflang, l.getAttribute('href')]),
    ),
    prev: one('link[rel="prev"]', 'href'),
    next: one('link[rel="next"]', 'href'),
    og: metas('og:'),
    h1: [...d.querySelectorAll('h1')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean),
    ld: [...d.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
    icon: one('link[rel="icon"]', 'href'),
    theme: one('meta[name="theme-color"]'),
    viewport: one('meta[name="viewport"]'),
    verify: one('meta[name="google-site-verification"]'),
  };
}
/* c8 ignore stop */

/**
 * A node of the site's JSON-LD: its fields, long text cut, a list's first two, and nothing of a person — the theme
 * prints the account that wrote the page.
 */
export function tidy(v) {
  if (Array.isArray(v)) return v.slice(0, 2).map(tidy);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v).filter(([k]) =>
        !/^(author|telephone|faxNumber|email|address|geo|contactPoint|review)$/i.test(k)
      ).map(([a, b]) => [a, tidy(b)]),
    );
  }
  return typeof v === 'string' && v.length > 160 ? v.slice(0, 157) + '…' : v;
}
/** All the nodes of a page's blocks, in order. A block that is not JSON is told, not skipped. */
export const nodesOf = (blocks) =>
  blocks.flatMap((b) => {
    let j;
    try {
      j = JSON.parse(b);
    } catch {
      return [{ '@type': 'broken' }];
    }
    return Array.isArray(j) ? j : j['@graph'] ?? [j];
  });

/** The file: whatever fits in a line stands on one, so a change of a link is a change of one line. */
export function textOf(v, pad = '') {
  const line = JSON.stringify(v);
  if (v === null || typeof v !== 'object' || line.length <= 180) return line;
  const list = Array.isArray(v),
    rows = list
      ? v.map((x) => textOf(x, pad + ' '))
      : Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${textOf(x, pad + ' ')}`);
  return `${list ? '[' : '{'}\n${rows.map((r) => `${pad} ${r}`).join(',\n')}\n${pad}${list ? ']' : '}'}`;
}

async function main() {
  const { chromium } = await import('@playwright/test'), local = '/opt/pw-browsers/chromium';
  const { rows } = readFile(readFileSync(at('urls-2026-12.txt'), 'utf8')),
    redirects = readRedirects(readFileSync(at('redirects-2026-12.txt'), 'utf8')),
    empty = new Set(
      readTitles(readFileSync(at('titles-2026-12.txt'), 'utf8')).filter((r) => r.found === 0).map((r) => r.path),
    ),
    opens = opener(rows, redirects, empty);
  const get = async (path) => {
    const r = await fetch(HOST + path, {
      headers: { 'User-Agent': UA },
      redirect: 'manual',
      signal: AbortSignal.timeout(40000),
    });
    if ([403, 429, 503].includes(r.status)) throw new Error(`the site said ${r.status}: stopping`);
    return { status: r.status, to: r.headers.get('location'), html: await r.text() };
  };
  const browser = await chromium.launch(existsSync(local) ? { executablePath: local } : {}),
    page = await browser.newPage();
  try {
    const jobs = PAGES.flatMap(([kind, en, ar]) => [{ kind, lang: 'en', path: en }, { kind, lang: 'ar', path: ar }]),
      menus = {};
    const post = jobs.find((j) => j.kind === 'post' && j.lang === 'en'),
      read = async (j) => {
        j.got = await get(j.path);
        j.head = await page.evaluate(headIn, j.got.html);
        if (j.kind === 'home') j.menus = await page.evaluate(menusIn, j.got.html);
        delete j.got.html;
      };
    await read(post);
    jobs.find((j) => !j.path).path = pathOf(post.head.hreflang.ar);
    const left = jobs.filter((j) => j !== post);
    await Promise.all([1, 2, 3].map(async () => {
      for (let j; (j = left.shift());) await read(j);
    }));
    for (const { lang, menus: m } of jobs.filter((x) => x.kind === 'home')) {
      const near = [...m.top, ...m.nav, ...m.bottom, ...m.lists.flatMap((l) => l.links)].map((
          x,
        ) => [cased(SPELL[x.label] ?? x.label), opens(x.href)]
        ).filter(([l, to]) => l && to && langOf(to) === lang),
        same = Object.fromEntries(near.reverse());
      const names = Object.fromEntries([
          ...rows.filter((r) => r.kind === 'brand' && r.lang === lang).map((r) => [r.path, r.name]),
          ...near.filter(([, to]) => /shop-by-brand/.test(to)).map(([l, to]) => [to, l]),
        ]),
        gone = [];
      const menu = (list) => {
        const r = menuOf(
          list.filter((x) => x.label || /filter_brand/.test(x.href)).map((x) => ({
            ...x,
            turn: /^(English|العربية)$/.test(x.label),
          })),
          opens,
          lang,
          same,
          names,
        );
        gone.push(...r.gone);
        return r.links;
      };
      menus[lang] = {
        offer: m.offer.map(offerOf).find(Boolean) ?? null,
        tagline: m.tagline,
        said: m.said,
        top: menu(m.top),
        nav: menu(m.nav),
        member: menu(m.member),
        drawer: menu(m.drawer),
        bottom: menu(m.bottom),
        lists: m.lists.map((l) => ({ title: l.title, links: menu(l.links) })),
        posts: menu(m.posts).map((x) => ({ ...x, image: m.images.find(([h]) => opens(h) === x.to)?.[1] ?? null })),
        social: menu(m.social),
        gone,
      };
    }
    const home = jobs.find((j) => j.kind === 'home').head,
      nodes = (kind) => nodesOf(jobs.find((j) => j.kind === kind && j.lang === 'ar').head.ld),
      pick = (kind, ...types) => nodes(kind).filter((n) => types.includes(n['@type'])).map(tidy);
    const heads = jobs.map(({ kind, lang, path, got, head: h }) => ({
      kind,
      lang,
      path,
      status: got.status,
      ...(got.to ? { to: pathOf(got.to) } : {
        title: h.title,
        description: h.description,
        robots: h.robots,
        canonical: h.canonical,
        hreflang: h.hreflang,
        prev: h.prev,
        next: h.next,
        h1: h.h1,
        og: { type: h.og['og:type'], locale: h.og['og:locale'], image: h.og['og:image'] ?? null },
        ld: nodesOf(h.ld).map((n) => [n['@type']].flat().join(' ')),
      }),
    }));
    const ld = [
      ...pick('home', 'Organization', 'WebSite'),
      ...pick('category', 'CollectionPage', 'BreadcrumbList'),
      ...pick('product variable', 'ItemPage', 'Product', 'ProductGroup'),
      ...pick('post', 'BlogPosting'),
    ];
    writeFileSync(
      FILE,
      textOf({
        taken: new Date().toISOString().slice(0, 10),
        site: HOST,
        verify: home.verify,
        theme: home.theme,
        icon: home.icon,
        viewport: home.viewport,
        menus,
        heads,
        ld,
      }) + '\n',
    );
    console.log(`${heads.length} pages: ${heads.map((h) => h.status).join(' ')}`);
  } finally {
    await browser.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
