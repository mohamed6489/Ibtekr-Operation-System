// SF-018 · the checkout's page as the server answers it: the shell around the template, its own heading, the shop's
// governorates drawn into the field, and the areas a chosen governorate brings. It lives here so `pages.js` keeps one
// job — reading the address and choosing the page.
import { readCached } from './door.js';
import { HTML, sec } from './respond.js';
import { page as renderPage } from '../ui/shell.js';
import { draw } from '../pages/checkout.js';
import { checkoutWords } from '../words/checkout.js';

const JSON_T = 'application/json; charset=utf-8';
const STATE = /^[A-Z]{2}-[0-9]{2}$/;

/** The areas of one governorate, in the page's language: the list the area field searches, and nothing else. */
async function areasOf(env, url, lang) {
  const state = String(url.searchParams.get('state') || '');
  const read = STATE.test(state) ? await readCached(env, 'sf_areas', { state, lang }) : [];
  const areas = Array.isArray(read) ? read : [];
  return new Response(JSON.stringify({ ok: true, areas }), {
    status: 200,
    headers: sec({ 'content-type': JSON_T, 'cache-control': 'no-store' }),
  });
}

/** The page whole: its data, its words, and the shell drawn around it. `pageOf` and `titleOf` are the router's own. */
export async function checkoutOf({ env, url, head, lang, titleOf }) {
  const pageLang = /^\/ar(\/|$)/.test(url.pathname) ? 'ar' : lang;
  if (url.searchParams.get('part') === 'areas') return areasOf(env, url, pageLang);
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const shop = await readCached(env, 'sf_checkout', { lang: pageLang }).catch(() => null);
  // the page's own words are this file's, not the old site's row: the checkout is drawn, never copied
  const page = {
    title: '',
    description: '',
    heading: '',
    image: null,
    html: '',
    other: null,
    hreflang: {},
    breadcrumb: [],
    url: String(env.SITE) + url.pathname,
  };
  page.html = draw({
    lang: pageLang,
    data: shop,
    sitekey: String(env.TURNSTILE_SITE_KEY || ''),
    wa: String((menus && (menus.wa || menus.whatsapp)) || ''),
  });
  page.heading = checkoutWords(pageLang).title;
  page.title = titleOf(menus, page.heading);
  const shell = {
    site: { ...menus, site: String(env.SITE), ld: menus.ld, logo: menus.icon },
    menus,
    lang: pageLang,
    page,
    index: false,
    kind: 'checkout',
  };
  return new Response(head ? null : renderPage(shell), {
    status: 200,
    headers: sec({ 'content-type': HTML, 'cache-control': 'no-store' }),
  });
}
