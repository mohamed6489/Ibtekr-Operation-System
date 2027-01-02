// SF-036 · the pages that are one screen the device fills: the login, the thanks, the account and the tracking form.
// Each is the shell drawn around its own template, with no index, nothing kept and no referrer — the four lines they
// shared, written once.
import { readCached } from './door.js';
import { HTML, sec } from './respond.js';
import { page as renderPage } from '../ui/shell.js';

/** The page whole: its words, its heading, and the shell around it. */
export async function plainOf({ env, url, head, titleOf, lang, kind, heading, html }) {
  const menus = await readCached(env, 'sf_site', { lang });
  const page = {
    title: '',
    description: '',
    heading,
    image: null,
    html,
    other: null,
    hreflang: {},
    breadcrumb: [],
    url: String(env.SITE) + url.pathname,
  };
  page.title = titleOf(menus, heading);
  const shell = {
    site: { ...menus, site: String(env.SITE), ld: menus.ld, logo: menus.icon },
    menus,
    lang,
    page,
    index: false,
    kind,
  };
  const kept = { 'content-type': HTML, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
  return new Response(head ? null : renderPage(shell), { status: 200, headers: sec(kept) });
}
