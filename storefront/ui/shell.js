// The shell around every page: the offer bar, the header (its links row, the logo and the search, the row of lists
// with the mega), the drawer, the page, the footer and the bottom bar. The look is the prototype's (build.py,
// storefront.css) in the system's own colours. A part is a function that returns its HTML; nothing here writes a
// script, an onclick or a style into the page.
import { esc, href } from './escape.js';
import { headBits } from './head.js';
import { assets } from './assets.js';
import { I, socialIcon } from './icons.js';

const AR = (lang) => lang === 'ar';
const T = (lang, en, ar) => (AR(lang) ? ar : en);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && x.to) : []);
const depthOf = (x) => Number(x.d || 0);
/** Every line under `list[i]`, by depth: 1 a list, 2 a heading, 3 a link under it. */
const under = (l, i) => {
  const d = depthOf(l[i]), out = [];
  for (let k = i + 1; k < l.length && depthOf(l[k]) > d; k += 1) out.push(l[k]);
  return out;
};
const link = (x, cls = '', extra = '') =>
  `<a${cls ? ` class="${cls}"` : ''} href="${href(x.to)}"${extra}>${esc(x.label)}</a>`;
const langOfHref = (to) => (/^\/ar(\/|$)/.test(String(to)) ? 'ar' : 'en');
const isTurn = (x) => /^(English|العربية)$/.test(String(x.label));

/** The offer bar: the shop's line, and a code that copies itself and says so. */
function offerBar(m, lang) {
  const o = m.offer || {};
  if (!o.text && !o.code) return '';
  return `<div class="sf-offer" data-sf-offer><div class="sf-wrap"><div class="sf-offer-in">
<p class="sf-offer-txt">${esc(o.text || '')}</p>${
    o.code
      ? `<button class="sf-copy" type="button" data-sf-copy="${esc(o.code)}" aria-label="${
        esc(T(lang, 'Copy the code ', 'انسخ الكود ') + o.code)
      }"><span class="sf-code">${
        esc(o.code)
      }</span><span class="sf-said" data-sf-said role="status" aria-live="polite"></span></button>`
      : ''
  }
</div></div></div>`;
}

/** The search the old site had, on the old site's address. */
function searchForm(lang, cls = 'sf-search') {
  const to = AR(lang) ? '/ar/' : '/';
  return `<form class="${cls}" action="${to}" method="get" role="search">
<input type="search" name="s" placeholder="${esc(T(lang, 'Search for products…', 'ابحث عن منتجات…'))}" aria-label="${
    esc(T(lang, 'Products search', 'بحث في المنتجات'))
  }" autocomplete="off"><input type="hidden" name="post_type" value="product">
<button class="sf-go" type="submit" aria-label="${esc(T(lang, 'Search', 'دوّر'))}">${I.search}</button></form>`;
}

/** The logo of the language: the shop's own drawing, its size kept so the page does not move when it arrives. */
const logo = (lang, site, cls = '') =>
  `<a class="sf-logo${cls ? ` ${cls}` : ''}" href="${AR(lang) ? '/ar/' : '/'}" data-sf-logo aria-label="${
    esc(site.name || 'Ibtekr club')
  }"><img src="${esc(assets.logo(lang))}" width="157" height="26" alt="${esc(site.name || 'Ibtekr club')}"></a>`;

const count = (kind) => `<span class="sf-count" data-sf-count="${kind}" hidden>0</span>`;

/** One list of the mega: its own page first, then a column for every heading under it. */
function pane(l, i) {
  const kids = under(l, i), heads = kids.filter((x, k) => kids[k + 1] && depthOf(kids[k + 1]) > depthOf(x));
  let body = link(l[i], 'sf-pane-own');
  if (heads.length > 1) {
    body += `<div class="sf-cols">${
      heads.map((h) => {
        const mine = under(l, l.indexOf(h)).filter((x) => depthOf(x) === depthOf(h) + 1);
        return `<div class="sf-col">${link(h, 'sf-col-h')}${mine.map((x) => link(x, 'sf-col-l')).join('')}</div>`;
      }).join('')
    }</div>`;
  } else {
    body += `<div class="sf-cols one">${
      kids.map((x) => link(x, depthOf(x) <= 1 ? 'sf-col-h' : 'sf-col-l')).join('')
    }</div>`;
  }
  return `<div class="sf-pane">${body}</div>`;
}

/**
 * The row of lists: a line opens its lists over the page, and every line of it is a press away without a script too.
 */
function navRow(m, lang) {
  const nav = list(m.nav);
  if (!nav.length) return '';
  const items = nav.map((x, i) => {
    if (depthOf(x) !== 0) return '';
    if (!under(nav, i).length) return `<li>${link(x, 'sf-nav-link')}</li>`;
    const lists = under(nav, i).filter((k) => depthOf(k) === 1),
      rail = lists.map((r, n) => {
        const at = nav.indexOf(r);
        return `<details class="sf-rail" name="sf-rail"${n === 0 ? ' open' : ''}><summary class="sf-rail-h">${
          esc(r.label)
        }${I.chev}</summary>${pane(nav, at)}</details>`;
      }).join('');
    return `<li class="sf-has-mega"><details class="sf-mega" data-sf-mega><summary class="sf-nav-link">${
      esc(x.label)
    }${I.chevD}</summary><div class="sf-mega-panel" data-sf-panel><div class="sf-wrap"><div class="sf-mega-in"><div class="sf-rail-list">${rail}<a class="sf-rail-all" href="${
      href(x.to)
    }" aria-label="${esc(`${T(lang, 'View all', 'عرض الكل')}: ${x.label}`)}">${
      esc(T(lang, 'View all', 'عرض الكل'))
    }</a></div></div></div></div></details></li>`;
  }).join('');
  const home = `<a class="sf-nav-ic" href="${AR(lang) ? '/ar/' : '/'}" aria-label="${
    esc(T(lang, 'Home', 'الرئيسية'))
  }">${I.home}</a>`;
  return `<nav class="sf-nav" aria-label="${esc(T(lang, 'Shop', 'تسوق'))}"><div class="sf-wrap"><div class="sf-nav-in">
${home}
<ul class="sf-nav-list">${items}</ul>
${list(m.member).map((x) => link(x, 'sf-member')).join('')}
</div></div></nav>`;
}

function header(m, lang, site, topBar) {
  const top = list(m.top), other = site.other || (AR(lang) ? '/' : '/ar/');
  const lead = top.slice(0, 2).map((x) => link(x, 'sf-util-link')).join('');
  const acct = top.slice(2).map((x) => link(x, 'sf-acct')).join('');
  return `${topBar}<header class="sf-hd">
<div class="sf-util"><div class="sf-wrap"><div class="sf-util-in">
<nav class="sf-util-nav" aria-label="${esc(T(lang, 'Links', 'روابط'))}">${lead}${
    m.tagline ? `<span class="sf-util-tag">${esc(m.tagline)}</span>` : ''
  }</nav>
<div class="sf-util-right">${acct}</div>
</div></div></div>
<div class="sf-bar"><div class="sf-wrap"><div class="sf-bar-in">
<button class="sf-ico sf-burger" type="button" data-sf-open aria-label="${
    esc(T(lang, 'Menu', 'القائمة'))
  }" aria-haspopup="dialog">${I.menu}<span class="sf-burger-w">${esc(T(lang, 'Menu', 'القائمة'))}</span></button>
${logo(lang, site)}
${searchForm(lang)}
<div class="sf-acts">
<a class="sf-lang" href="${href(other)}" hreflang="${langOfHref(other)}"><img src="${
    esc(assets.flag(lang))
  }" width="18" height="12" alt=""><span>${esc(AR(lang) ? 'العربية' : 'English')}</span>${I.chevD}</a>
<a class="sf-tool" href="${AR(lang) ? '/ar/wishlist/' : '/wishlist/'}" aria-label="${
    esc(T(lang, 'Wishlist', 'المفضلة'))
  }">${I.heart}${count('wishlist')}</a>
<button class="sf-ico sf-msearch" type="button" data-sf-find aria-expanded="false" aria-label="${
    esc(T(lang, 'Products search', 'بحث في المنتجات'))
  }">${I.search}</button>
<a class="sf-tool sf-cart" href="${AR(lang) ? '/ar/cart/' : '/cart/'}" aria-label="${
    esc(T(lang, 'Cart', 'عربة التسوق'))
  }">${I.bag}${count('cart')}</a>
</div>
</div></div></div>
${navRow(m, lang)}
</header>`;
}

function drawer(m, lang, site) {
  const nav = list(m.nav), other = site.other || (AR(lang) ? '/' : '/ar/');
  const rows = list(m.drawer).map((x) => {
    if (isTurn(x)) {
      return `<a class="sf-drow sf-turn" href="${href(other)}" hreflang="${langOfHref(other)}">${I.globe}<span>${
        esc(x.label)
      }</span></a>`;
    }
    const at = nav.findIndex((n) => depthOf(n) === 1 && n.to === x.to);
    if (at < 0) return link(x, 'sf-drow');
    const kids = under(nav, at).filter((k) => depthOf(k) >= 2);
    return `<details class="sf-drow sf-dgroup"><summary>${esc(x.label)}${I.chev}</summary><div class="sf-dkids">${
      link(x, 'sf-dkid sf-dkid-own')
    }${
      kids.map((k, i) => link(k, depthOf(kids[i + 1] || {}) > depthOf(k) ? 'sf-dkid sf-dkid-h' : 'sf-dkid')).join('')
    }</div></details>`;
  }).join('');
  return `<dialog class="sf-drawer" data-sf-drawer aria-label="${esc(T(lang, 'Menu', 'القائمة'))}">
<div class="sf-drawer-h">${logo(lang, site)}<button class="sf-ico" type="button" data-sf-close aria-label="${
    esc(T(lang, 'Close', 'اقفل'))
  }">${I.close}</button></div>
<div class="sf-drawer-b">${rows}</div>
</dialog>`;
}

function footer(m, lang, site) {
  const social = list(m.social).map((s) =>
    `<a class="sf-soc" href="${href(s.to)}" aria-label="${esc(s.label)}" rel="noopener">${socialIcon(s.label)}</a>`
  ).join('');
  const posts = list(m.posts).map((x) =>
    `<a class="sf-post" href="${href(x.to)}">${
      x.image ? `<img src="${esc(x.image)}" width="75" height="60" alt="" loading="lazy">` : ''
    }<span>${esc(x.label)}</span></a>`
  ).join('');
  const cols = (Array.isArray(m.lists) ? m.lists : []).map((l) =>
    `<nav class="sf-ft-col" aria-label="${esc(l.title)}"><h3 class="sf-ft-h">${
      esc(l.title)
    }</h3><ul class="sf-ft-links">${list(l.links).map((x) => `<li>${link(x)}</li>`).join('')}</ul></nav>`
  ).join('');
  return `<footer class="sf-ft"><div class="sf-wrap"><div class="sf-ft-in">
<div class="sf-ft-brand">${logo(lang, site)}<p class="sf-ft-tag">${
    esc(m.said || '')
  }</p><div class="sf-social">${social}</div></div>
<div class="sf-ft-posts"><h3 class="sf-ft-h">${esc(T(lang, 'Recent posts', 'المنشورات الأخيرة'))}</h3>${posts}</div>
${cols}
</div></div></footer>`;
}

function bottomBar(m, lang) {
  const icon = { wishlist: I.heart, cart: I.bag, account: I.user, shop: I.store };
  const kind = (to) =>
      ['wishlist', 'cart', 'account', 'shop'].find((k) => new RegExp(`/(?:my-)?${k}/$`).test(String(to))) || '',
    counted = ['wishlist', 'cart'];
  return `<nav class="sf-bottom" data-sf-bottom aria-label="${esc(T(lang, 'Quick links', 'روابط سريعة'))}"><ul>${
    list(m.bottom).map((x) =>
      `<li><a href="${href(x.to)}">${icon[kind(x.to)] || I.store}${
        counted.includes(kind(x.to)) ? count(kind(x.to)) : ''
      }<span class="sf-bn-lbl">${esc(x.label)}</span></a></li>`
    ).join('')
  }</ul></nav>`;
}

function mainOf(m, lang, p, kind) {
  if (kind === 'missing' || kind === 'busy') {
    let out = `<h1>${esc(p.heading || p.title)}</h1>`;
    if (kind !== 'missing') return out;
    const cats = list(m.nav).find((x) => depthOf(x) === 1) || { to: AR(lang) ? '/ar/' : '/' };
    out += `<p class="sf-note">${
      esc(
        T(
          lang,
          'The page you asked for is not here. Try the search, or one of these.',
          'الصفحة اللي بتدور عليها مش هنا. جرّب البحث، أو واحد من دول.',
        ),
      )
    }</p>`;
    out += searchForm(lang, 'sf-search sf-search-main');
    out += `<p class="sf-ways">${
      link({ label: T(lang, 'The shop', 'المتجر'), to: AR(lang) ? '/ar/shop/' : '/shop/' }, 'sf-btn')
    }${link({ label: T(lang, 'Categories', 'الأقسام'), to: cats.to }, 'sf-btn')}${
      link({ label: T(lang, 'Home', 'الرئيسية'), to: AR(lang) ? '/ar/' : '/' }, 'sf-btn')
    }</p>`;
    return out;
  }
  const h1 = `<h1>${esc(p.heading || p.title)}</h1>`;
  if (p.html) return h1 + `<div class="sf-body">${p.html}</div>`;
  return h1 + `<p class="sf-note">${esc(T(lang, 'This page is still being built.', 'الصفحة دي لسه بتتبني.'))}</p>`;
}

export function page({ site, menus: m, lang, page: p, index, kind }) {
  const other = p.other || (AR(lang) ? '/' : '/ar/');
  return `<!doctype html>
<html lang="${esc(lang)}" dir="${AR(lang) ? 'rtl' : 'ltr'}">
<head>${headBits({ site, page: p, lang, url: p.url, index, css: assets.css(), js: assets.js() })}</head>
<body>
<a class="sf-skip" href="#sf-main">${esc(T(lang, 'Skip to content', 'روح للمحتوى'))}</a>
${header(m, lang, { ...site, other }, offerBar(m, lang))}
${drawer(m, lang, { ...site, other })}
<main class="sf-page" id="sf-main"><div class="sf-wrap">${mainOf(m, lang, p, kind)}</div></main>
${footer(m, lang, site)}
${bottomBar(m, lang)}
</body></html>`;
}
