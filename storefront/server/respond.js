// What every answer of the shop says around the page: its headers, its policy, and the three pages that are not a
// page of the catalogue (not yet built, not there, not able to open).
import { page as renderPage } from '../ui/shell.js';
import { shellWords } from '../words/shell.js';

/** What a page of the shop is served as. */
export const HTML = 'text/html; charset=utf-8';

// how long an answer is kept: the browser's part, and the edge's in its own header (Cloudflare takes that one off).
// Never s-maxage: with it the edge makes the visitor wait each time a page is over, and has nothing to give him when
// the data is down.
/** How long a page is kept: the browser's part, and the edge's in its own header. */
export const PAGE_KEPT = {
  'cache-control': 'public, max-age=60',
  'cloudflare-cdn-cache-control': 'public, max-age=60, stale-while-revalidate=180, stale-if-error=86400',
};
/** How long a move is kept: a redirect is not asked twice. */
export const MOVE_KEPT = {
  'cache-control': 'public, max-age=300',
  'cloudflare-cdn-cache-control': 'public, max-age=3600',
};

// no script runs in a page but the shop's own files: a word typed in the dashboard cannot become one
import { trackCsp } from '../lib/track-csp.js';

const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' https: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');
/**
 * The kinds whose page calls the functions from the browser, and the one directive that lets them: named here so the
 * list can be read and tested. Everything else — and every kind this file has never heard of — keeps the strict policy.
 */
const CALLS_FUNCTIONS = new Set(['imagine', 'product']);

/** The functions' own origin, or nothing when this env has none: a page with no origin gets the strict policy. */
function functionsOrigin(env) {
  try {
    return env && env.SUPABASE_URL ? new URL(String(env.SUPABASE_URL)).origin : '';
  } catch (e) {
    return '';
  }
}

/** The old site's own origin, or nothing when this env has none (SF-026 §26.7: its pictures still load until they move). */
function oldSiteOrigin(env) {
  try {
    return env && env.OLD_SITE ? new URL(String(env.OLD_SITE)).origin : '';
  } catch (e) {
    return '';
  }
}

/**
 * The policy of one kind: the strict one, the old site's pictures while they are still there, and the functions' origin
 * only for the kinds that call them. A picture from anywhere else is refused — `https:` was wide enough for any host to
 * put its own picture in a page of ours.
 */
export function policyFor(kind, env, track) {
  const origin = functionsOrigin(env);
  const old = oldSiteOrigin(env);
  let policy = POLICY.replace("img-src 'self' https: data:", "img-src 'self' data:" + (old ? ' ' + old : ''));
  if (origin && CALLS_FUNCTIONS.has(kind)) policy = policy + `; connect-src 'self' ${origin}`;
  // التتبّع (SF-028): سطور مكتوبة لكل منصة شغّالة، وبتتحط على الصفحات المسموحة بس — والممنوعة مابيتحطهاش خالص
  const lines = trackCsp(track || {});
  if (!lines.length) return policy;
  // السطور بتحل محل التوجيهات اللي بنفس الاسم (script/img/frame)، والـconnect بيتضاف على اللي موجود
  const has = (name) => policy.split('; ').find((d) => d.startsWith(name + ' '));
  const replace = (line) => {
    const name = line.split(' ')[0];
    const found = has(name);
    if (name === 'connect-src' && found) {
      policy = policy.replace(found, found + ' ' + line.split(' ').slice(2).join(' '));
    } else if (found) policy = policy.replace(found, line);
    else policy = policy + '; ' + line;
  };
  lines.forEach(replace);
  return policy;
}

/** The headers every answer of the shop carries. */
export const sec = (given) => ({
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': POLICY,
  ...given,
});

/** The page a kind that is not built yet still has: its own name, in its own language, closed to Google. */
export function waiting({ lang, path, name }) {
  const words = shellWords(lang);
  const label = name || words.waiting.fallback;
  return {
    title: `${label} - ${words.club}`,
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

/** What is not there: a 404 in the page's language, with the search, the shop, the categories and the home. */
export async function notFound({ env, site, lang, path, head, seen, ctx }) {
  // SF-029 §4: العدّ في الذاكرة والإرسال في `waitUntil` — الصفحة مابتستناش حاجة
  if (seen && typeof seen.note === 'function') {
    seen.note(path);
    seen.flush(ctx);
  }
  const page = {
    title: shellWords(lang).missing.title,
    description: '',
    heading: shellWords(lang).missing.heading,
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

/** The data did not answer: a 503 with a retry, in the page's language, and nothing of the failure in it. */
export function busy({ env, lang, path, head }) {
  const page = {
    title: shellWords(lang).busy.title,
    description: '',
    heading: shellWords(lang).busy.heading,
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
