// SF-021 · «تخيّل» as the server answers it: the shell around the empty mount, its words, and the loader script the
// page asks for by name. Nothing of the old site's cart is here. Brief: brief-SF-021-v1.md §2.
import { readCached } from './door.js';
import { HTML, policyFor, sec } from './respond.js';
import { page as renderPage } from '../ui/shell.js';
import { draw } from '../pages/imagine.js';
import { imagineWords } from '../words/imagine.js';

/** Whether this address is «تخيّل», in both languages. */
export const isImagine = (found) => Boolean(found && found.kind === 'imagine');

/** The page whole: its words, its title, and the shell around the mount. A public page, so it is indexed. */
export async function imagineOf({ env, url, head, lang, titleOf, found }) {
  const pageLang = (found && found.lang) || lang;
  const words = imagineWords(pageLang);
  const menus = await readCached(env, 'sf_site', { lang: pageLang });
  const page = {
    title: '',
    description: words.intro,
    heading: words.title,
    image: null,
    other: null,
    html: draw({ lang: pageLang }),
    hreflang: {},
    breadcrumb: [],
    url: String(env.SITE) + url.pathname,
  };
  page.title = titleOf(menus, words.title);
  const site = { ...menus, site: String(env.SITE), ld: menus.ld, logo: menus.icon };
  const shell = { site, menus, lang: pageLang, page, index: true, kind: 'imagine' };
  // its page calls the imagine function from the browser, so its policy names the functions' origin
  const headers = sec({ 'content-type': HTML, 'content-security-policy': policyFor('imagine', env) });
  return new Response(head ? null : renderPage(shell), { status: 200, headers });
}
