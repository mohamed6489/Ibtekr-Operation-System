// The storefront's Worker: every page of the site answered whole from the server. The address is read by route.js
// (the same file the site's own tests hold), the words and the menus come from three reads, and what is around the
// page is the shell in ui/.
import './lib/route.js'; // registers IBroute
import { page as renderPage } from './ui/shell.js';

const { route, tablesOf } = globalThis.IBRoute;
const MINUTE = 60 * 1000;
const HTML = 'text/html; charset=utf-8';
const BUILT = ['home', 'page'];
const CLUB = { en: 'Ibtekr club', ar: 'ابتكر كلوب' };
const tidy = (p) => String(p == null ? '/' : p).replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/';

// how long an answer is kept: the browser's part, and the edge's in its own header (Cloudflare takes that one off).
// Never s-maxage: with it the edge makes the visitor wait each time a page is over, and has nothing to give him when
// the data is down.
const PAGE_KEPT = {
  'cache-control': 'public, max-age=60',
  'cloudflare-cdn-cache-control': 'public, max-age=60, stale-while-revalidate=180, stale-if-error=86400',
};
const MOVE_KEPT = {
  'cache-control': 'public, max-age=300',
  'cloudflare-cdn-cache-control': 'public, max-age=3600',
};

// what was read, per env, for a minute: a refusal is never kept
const kept = new WeakMap();
let one = null;
const shared = () => (one || (one = new Map()));
const MOST = 400; // pages and menus kept at a time: what a visitor types does not fill the memory
const cacheOf = (env) => {
  let c = kept.get(env);
  if (!c) {
    c = new Map();
    kept.set(env, c);
  }
  return c;
};
async function readCached(env, name, args) {
  // with no env.read the door is one for the whole file, so what it keeps is one too (a visit may bring an env of its
  // own)
  const c = env.read ? cacheOf(env) : shared(), key = name + JSON.stringify(args || {});
  const at = c.get(key);
  if (at && Date.now() - at.t < MINUTE) return at.v;
  try {
    const v = await read(env, name, args);
    c.delete(key);
    if (c.size >= MOST) c.delete(c.keys().next().value); // the oldest goes
    c.set(key, { t: Date.now(), v });
    return v;
  } catch (e) {
    // the minute is over and the data does not answer: what we have is better than a closed shop
    if (at) return at.v;
    throw e;
  }
}

// the one door to the data: env.read when the host gives it, else Supabase's rpc by the same three names. Built once
// for the whole file — a door made per visit would forget what it keeps between one visit and the next.
const doors = new Map();
function doorOf(env) {
  if (env.read) return env.read;
  const url = String(env.SUPABASE_URL || ''), key = String(env.SUPABASE_ANON_KEY || '');
  const k = url + '\u0000' + key;
  if (!doors.has(k)) {
    doors.set(k, async (name, args = {}) => {
      const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(args),
      });
      if (!res.ok) throw new Error('the data did not answer');
      return res.json();
    });
  }
  return doors.get(k);
}
const read = (env, name, args) => doorOf(env)(name, args);

// the catalogue's tables, its names and the addresses that open: built once for one read of the list, not once for
// every visit (7,178 rows)
const built = new WeakMap();
function tablesFor(links) {
  const rows = Array.isArray(links && links.rows) ? links.rows : [];
  const had = built.get(rows);
  if (had) return had;
  const names = new Map(), opens = new Set(), own = new Map();
  for (const r of rows) {
    if (!r || !r.path) continue;
    const k = tidy(r.path).toLowerCase();
    opens.add(k);
    if (r.name) names.set(k, r.name);
    own.set(`${r.kind} ${r.lang} ${r.id}`, r.path);
  }
  const out = { tables: tablesOf(rows, (links && links.redirects) || []), names, opens, own };
  built.set(rows, out);
  return out;
}

const langOfPath = (p) => (/^\/ar(\/|$)/.test(p) ? 'ar' : 'en');
// no script runs in a page but the shop's own files: a word typed in the dashboard cannot become one
const POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' https: data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
const sec = (s) => ({
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': POLICY,
  ...s,
});

/** The page a kind that is not built yet still has: its own name, in its own language, closed to Google. */
function waiting({ lang, path, name }) {
  const label = name || (lang === 'ar' ? 'ابتكر كلوب' : 'Ibtekr club');
  return {
    title: `${label} - ${CLUB[lang]}`,
    description: '',
    heading: label,
    html: '',
    image: null,
    other: null,
    hreflang: {},
    breadcrumb: [],
    url: '',
    index: false,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname + url.search;
    const lang = langOfPath(url.pathname);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: sec({ allow: 'GET, HEAD' }) });
    }
    // a file of the shell: its name carries its content, so it is kept forever — unless it is not there at all
    if (url.pathname.startsWith('/_sf/')) {
      const hit = await env.ASSETS.fetch(request);
      const out = new Response(hit.body, hit);
      out.headers.set('cache-control', hit.status === 200 ? 'public, max-age=31536000, immutable' : 'no-store');
      out.headers.set('x-content-type-options', 'nosniff');
      return out;
    }
    try {
      const links = await readCached(env, 'sf_links', {});
      const { tables, names, opens, own } = tablesFor(links);
      const r = route(path, tables);
      if (r.redirect) {
        return new Response(null, {
          status: r.code || 301,
          headers: sec({ location: r.redirect, ...MOVE_KEPT }),
        });
      }
      if (r.guest) {
        return new Response(null, {
          status: 302,
          headers: sec({ location: r.guest || r.to, 'cache-control': 'no-store' }),
        });
      }
      const pageLang = r.lang || lang;
      const menus = await readCached(env, 'sf_site', { lang: pageLang });
      const site = { ...menus, site: String(env.SITE) };
      if (r.kind === 'missing') {
        return notFound({ env, site, lang: pageLang, path: url.pathname, head: request.method === 'HEAD' });
      }
      // the page's own address, not the one that was typed: /my-account/orders/ is the page /my-account/ with something
      // after it
      const its = own.get(`${r.kind} ${pageLang} ${r.id}`) || url.pathname, key = tidy(its).toLowerCase();
      let data = null;
      if (BUILT.includes(r.kind)) data = await readCached(env, 'sf_page', { path: its });
      if (BUILT.includes(r.kind) && !data && !r.rest) {
        return notFound({ env, site, lang: pageLang, path: url.pathname, head: request.method === 'HEAD' });
      }
      const base = data
        ? {
          title: data.title || '',
          description: data.description || '',
          heading: data.heading || data.title || '',
          html: data.html || '',
          image: data.image || null,
        }
        : waiting({ lang: pageLang, path: url.pathname, name: names.get(key) });
      const index = data && !r.rest ? data.index !== false : false;
      // the twin: a page that opens, or the language's home — never a link to a page that is not there
      const twin = data && data.other && opens.has(tidy(data.other).toLowerCase()) ? data.other : null;
      const home = pageLang === 'ar' ? '/ar/' : '/';
      const urlOf = String(env.SITE) + url.pathname;
      const hreflang = index && twin
        ? {
          [pageLang]: urlOf,
          [pageLang === 'ar' ? 'en' : 'ar']: String(env.SITE) + twin,
          'x-default': String(env.SITE) + (pageLang === 'ar' ? twin : url.pathname),
        }
        : {};
      const breadcrumb = data && r.kind === 'page' && index
        ? [{ label: pageLang === 'ar' ? 'الرئيسية' : 'Home', to: home }, {
          label: base.heading || base.title,
          to: url.pathname,
        }]
        : [];
      const page = { ...base, other: twin, hreflang, breadcrumb, url: urlOf };
      const body = renderPage({
        site: { ...site, ld: menus.ld, logo: menus.icon },
        menus,
        lang: pageLang,
        page,
        index,
        kind: r.kind,
      });
      const head = request.method === 'HEAD';
      return new Response(head ? null : body, {
        status: 200,
        headers: sec({ 'content-type': HTML, ...PAGE_KEPT }),
      });
    } catch (e) {
      return busy({ env, lang, path: url.pathname, head: request.method === 'HEAD' });
    }
  },
};

/** What is not there: a 404 in the page's language, with the search, the shop, the categories and the home. */
async function notFound({ env, site, lang, path, head }) {
  const page = {
    title: lang === 'ar' ? 'الصفحة مش موجودة - ابتكر كلوب' : 'Page Not Found - Ibtekr club',
    description: '',
    heading: lang === 'ar' ? 'الصفحة اللي بتدور عليها مش موجودة' : 'This is somewhat embarrassing, isn’t it?',
    html: '',
    image: null,
    other: null,
    hreflang: {},
    breadcrumb: [],
    url: String(env.SITE) + path,
  };
  const body = renderPage({
    site: { ...site, ld: site.ld, logo: site.icon },
    menus: site,
    lang,
    page,
    index: false,
    kind: 'missing',
  });
  return new Response(head ? null : body, {
    status: 404,
    headers: sec({ 'content-type': HTML, 'cache-control': 'no-store' }),
  });
}

/** The data did not answer: a 503 with a retry, in the page's language, and nothing of the failure in it. */
function busy({ env, lang, path, head }) {
  const page = {
    title: lang === 'ar' ? 'ثانية ونرجع - ابتكر كلوب' : 'One moment - Ibtekr club',
    description: '',
    heading: lang === 'ar' ? 'الموقع مش قادر يجيب الصفحة دلوقتي' : 'The shop could not open this page just now',
    html: '',
    image: null,
    other: null,
    hreflang: {},
    breadcrumb: [],
    url: String(env.SITE) + path,
  };
  const menus = {
    offer: null,
    top: [],
    nav: [],
    drawer: [],
    bottom: [],
    lists: [],
    posts: [],
    social: [],
    tagline: '',
    said: '',
  };
  const body = renderPage({ site: { site: String(env.SITE), ld: [] }, menus, lang, page, index: false, kind: 'busy' });
  return new Response(head ? null : body, {
    status: 503,
    headers: sec({ 'content-type': HTML, 'cache-control': 'no-store', 'retry-after': '60' }),
  });
}
